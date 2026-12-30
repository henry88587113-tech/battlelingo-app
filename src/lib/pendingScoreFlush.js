/**
 * pendingScoreFlush.js — 2026-12-30 (R16-1 P0①) 미전송 점수(localStorage 큐)의 "전역" 재전송 엔진.
 *
 * 왜 필요했나: 예전에는 재전송 타이머(온라인 복귀·탭 복귀·8초 주기)가 RoomArena 컴포넌트 안에만 있었다.
 * 방이 끝나 결과 화면("아쉽게 탈락했어요")으로 넘어가거나 다른 페이지로 이동하면 RoomArena 가 언마운트되어
 * 큐가 localStorage 에 남은 채 영원히 전송되지 않았다(12/30 R16-1: BLUE-2 R4·R5 50점×2 증발 의심).
 *
 * 이제 앱 루트(main.jsx)가 이 엔진을 한 번 설치한다:
 *   · 시작 즉시 · 온라인 복귀 · 탭 복귀(visibilitychange/focus/pageshow) · 8초 주기 · 다른 탭의 큐 변경(storage)
 *     때마다 큐에 남은 모든 (방·계정) 항목을 다시 보낸다.
 *   · 보내기: ① RTDB 라이브 점수 트리(arenaV5/live) 먼저 → ② Firestore submitScore(확정 후면 서버가 late_reconcile).
 *   · 성공하면 큐에서 지우고, "bl:pending-score-flushed" 이벤트로 살아 있는 화면(RoomArena 등)에 알려 새로고침한다.
 *
 * 단위 테스트: createPendingScoreFlushEngine({ send }) 로 send 만 주입해 검증한다.
 */
import {
  PENDING_QUEUE_KEY,
  flushPendingScores,
  readPendingScoreQueue,
} from "@/lib/pendingScores";
import { publishLiveScore } from "@/lib/rtdbLiveScores";
import { submitScore } from "@/lib/server-fns";
import { withRetry, withTimeout, adaptiveTimeoutMs, isPermanentError } from "@/lib/asyncGuard";
import { publishState } from "@/lib/rtdbArena";

const DEFAULT_INTERVAL_MS = 8000;
const RETRY_MS = 4000;

// 화면 쪽(RoomArena·결과 패널)이 구독하는 알림 — 전역 플러시가 무언가를 보냈을 때.
const flushListeners = new Set();

export function subscribePendingScoreFlush(listener) {
  if (typeof listener !== "function") return () => {};
  flushListeners.add(listener);
  return () => flushListeners.delete(listener);
}

function notifyFlushed(detail) {
  for (const listener of [...flushListeners]) {
    try {
      listener(detail);
    } catch {
      /* 구독자 오류가 재전송을 막지 않는다 */
    }
  }
  try {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent("bl:pending-score-flushed", { detail }));
    }
  } catch {
    /* noop */
  }
}

/**
 * 전역 재전송 엔진(순수 — 타이머·이벤트는 installPendingScoreAutoFlush 가 붙인다).
 * @param {{ send: (item: object) => Promise<any>, isPermanent?: (error: any) => boolean }} options
 */
export function createPendingScoreFlushEngine({ send, isPermanent = () => false } = {}) {
  let inflight = null;
  let retryTimer = 0;
  let stopped = false;
  let timer = 0;

  function hasPending() {
    return readPendingScoreQueue().length > 0;
  }

  async function runOnce() {
    const items = readPendingScoreQueue();
    if (!items.length) return { sent: 0, left: 0 };
    // (방, 계정) 묶음으로 flushPendingScores 를 호출한다(같은 기능의 단위 함수 재사용).
    const groups = new Map();
    for (const item of items) {
      const roomId = String(item?.roomId || "");
      const email = String(item?.email || "").toLowerCase();
      if (!roomId || !email) continue;
      const key = `${roomId}::${email}`;
      if (!groups.has(key)) groups.set(key, { roomId, email });
    }
    let sent = 0;
    let left = 0;
    for (const group of groups.values()) {
      const res = await flushPendingScores(group.roomId, group.email, send, { isPermanent }).catch(() => ({
        sent: 0,
        left: 1,
      }));
      sent += Number(res?.sent) || 0;
      left += Number(res?.left) || 0;
    }
    if (sent > 0) notifyFlushed({ sent, left });
    if (left > 0 && !stopped) {
      if (retryTimer) clearTimeout(retryTimer);
      retryTimer = setTimeout(() => {
        retryTimer = 0;
        if (!stopped) flushNow().catch(() => {});
      }, RETRY_MS);
      if (typeof retryTimer?.unref === "function") retryTimer.unref();
    }
    return { sent, left };
  }

  // 동시에 하나만 — 온라인 복귀·타이머·방 이벤트가 겹쳐도 같은 항목을 두 번 보내지 않는다.
  function flushNow() {
    if (inflight) return inflight;
    inflight = runOnce()
      .catch(() => ({ sent: 0, left: 0 }))
      .finally(() => {
        inflight = null;
      });
    return inflight;
  }

  function stop() {
    stopped = true;
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = 0;
    if (timer) clearInterval(timer);
    timer = 0;
  }

  function start({ intervalMs = DEFAULT_INTERVAL_MS, setIntervalImpl, clearIntervalImpl } = {}) {
    stopped = false;
    const setI = setIntervalImpl || setInterval;
    const clearI = clearIntervalImpl || clearInterval;
    if (typeof setI !== "function") return () => {};
    if (timer) clearI(timer);
    timer = setI(() => {
      if (!stopped && hasPending()) flushNow().catch(() => {});
    }, intervalMs);
    if (typeof timer?.unref === "function") timer.unref();
    return () => {
      if (timer) clearI(timer);
      timer = 0;
    };
  }

  return { flushNow, hasPending, stop, start };
}

/* ─────────────────────────────────────────────────────────────────────────
 * 앱 루트 설치 — 실제 전송 함수(RTDB 라이브 점수 + submitScore 서버 함수)와 이벤트 연결.
 * ───────────────────────────────────────────────────────────────────────── */

const SAVE_TIMEOUT_MS = 12000;
const SAVE_TIMEOUT_MAX_MS = 14000;

// 큐 항목 하나를 실제로 다시 보낸다. (실패하면 throw → 큐에 남아 다음 기회에 재시도)
export async function sendQueuedScore(item) {
  if (!item?.roomId || !item?.email) return { skipped: true };
  const roundIndex = Number(item.roundIndex) || 1;
  const email = String(item.email || "").toLowerCase();
  // ① RTDB 라이브 점수 트리(경기 중·종료 직후 모두 같은 경로) — 실패하면 큐에 남겨 재시도한다.
  const liveSaved = await publishLiveScore({
    code: item.roomCode || "",
    email: item.email,
    roundIndex,
    score: item.score,
    accuracy: item.accuracy,
    combo: item.combo,
    elapsedMs: item.elapsedMs || 0,
    cappedElapsedMs: item.cappedElapsedMs || 0,
    timedOut: item.timedOut === true,
    total: item.total || 0,
    correct: Math.max(0, Math.round((Number(item.total) || 0) * ((Number(item.accuracy) || 0) / 100))),
    submittedAt: item.submittedAt || item.at || Date.now(),
    idemKey: item.idemKey || `${item.roomId}:${email}:${roundIndex}`,
    gameType: item.gameType || "",
    team: item.team || "",
    name: item.name || "",
  }).catch(() => null);
  if (!liveSaved) throw new Error("rtdb-live-score-retry");
  // ② Firestore GameScore(submitScore) — 방이 이미 확정됐으면 서버가 late_reconcile 로 반영한다.
  const saved = await withRetry(
    () =>
      submitScore({
        data: {
          roomId: item.roomId,
          gameType: item.gameType,
          score: item.score,
          accuracy: item.accuracy,
          combo: item.combo,
          roundIndex,
          elapsedMs: item.elapsedMs || 0,
          ...(item.cappedElapsedMs ? { cappedElapsedMs: item.cappedElapsedMs } : {}),
          ...(item.timedOut === true ? { timedOut: true } : {}),
          submittedAt: item.submittedAt || item.at || Date.now(),
          total: item.total || 0,
          idemKey: item.idemKey || `${item.roomId}:${email}:${roundIndex}`,
        },
      }),
    {
      attempts: 2,
      baseDelayMs: 900,
      timeoutMs: adaptiveTimeoutMs(SAVE_TIMEOUT_MS, { maxMs: SAVE_TIMEOUT_MAX_MS }),
      label: "submitScore",
      shouldRetry: (e) => !isPermanentError(e),
    },
  );
  if (saved?.autoFinished || saved?.room?.status === "finished") {
    await withTimeout(
      publishState(saved.room, { phase: "finished", timerEndsAt: 0 }, { status: "finished" }),
      4000,
      "publishState",
    ).catch(() => {});
  }
  return saved;
}

/**
 * main.jsx 에서 한 번 호출 — 앱이 살아 있는 동안(방 화면을 떠나도) 큐를 계속 재전송한다.
 * 반환값으로 flushNow() 를 꺼내 쓸 수 있다(방·결과 화면 이벤트에서 즉시 재전송 트리거).
 */
export function installPendingScoreAutoFlush(options = {}) {
  if (typeof window === "undefined") return null;
  // 2026-12-31 (뮤즈 재검수 #6): index.html 조기 스텁(__stub)은 진짜 핸들이 아니다 — 교체 대상으로 본다.
  const prior = window.__blPendingScoreFlush;
  if (prior && !prior.__stub) return prior;
  const engine = createPendingScoreFlushEngine({
    send: options.send || sendQueuedScore,
    isPermanent: options.isPermanent || ((error) => isPermanentError(error)),
  });
  const flush = () => {
    if (engine.hasPending()) engine.flushNow().catch(() => {});
  };
  const flushAlways = () => {
    engine.flushNow().catch(() => {});
  };
  const onVisible = () => {
    if (typeof document === "undefined" || document.visibilityState === "visible") flush();
  };
  const onStorage = (event) => {
    if (event?.key === PENDING_QUEUE_KEY) flush();
  };
  window.addEventListener("online", flush);
  window.addEventListener("pageshow", flush);
  window.addEventListener("focus", onVisible);
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("storage", onStorage);
  const stopInterval = engine.start({ intervalMs: options.intervalMs || DEFAULT_INTERVAL_MS });
  flushAlways(); // 앱 시작 즉시 이전에 남은 큐를 한 번 보낸다.
  const handle = {
    engine,
    flushNow: () => engine.flushNow(),
    stop: () => {
      stopInterval?.();
      engine.stop();
      window.removeEventListener("online", flush);
      window.removeEventListener("pageshow", flush);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("storage", onStorage);
    },
  };
  window.__blPendingScoreFlush = handle;
  // 스텁 시절에 걸려 있던 flushNow() 요청을 진짜 핸들로 이어서 실행한다.
  try {
    prior?.__resolveQueued?.(handle);
  } catch {
    /* 스텁 정리 실패는 무시 */
  }
  return handle;
}

// 방·결과 화면에서 즉시 재전송을 걸 때 쓰는 진입점(설치 전이면 no-op).
export function flushPendingScoresGlobalNow() {
  try {
    const handle = typeof window !== "undefined" ? window.__blPendingScoreFlush : null;
    if (!handle?.flushNow) return Promise.resolve({ sent: 0, left: 0 });
    return handle.flushNow();
  } catch {
    return Promise.resolve({ sent: 0, left: 0 });
  }
}
