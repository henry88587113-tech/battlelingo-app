/**
 * rtdbLiveScores.js — 경기 중 점수의 단일 통로(RTDB 실시간) + 종료 시 Firestore 1회 일괄 확정 저장.
 *
 *  · 경기 중: 각 라운드 제출은 RTDB `arenaV5/live/{roomCode}/scores/{safeEmail}/R{roundIndex}` 에
 *    가볍게 즉시 기록한다(값: score·elapsedMs·correct·total·submittedAt·roundIndex·email·idemKey).
 *    같은 (선수, 라운드)는 결정적 경로 + max(score) 단조 유지 → 몇 번을 다시 보내도 이중 합산 없음.
 *  · 참가자 폰·16:9 중계: 같은 RTDB 점수 트리를 read/구독해 기존 liveScoreBoard 헬퍼의 rows 로 넣는다
 *    → 팀 합계 === 개인 카드 합 === 중계 스코어보드.
 *  · 종료: finalizeRoom 이 이 트리(전원·전 라운드 최종 점수)를 읽어 GameScore·MatchRoom·BracketMatch
 *    에 1회 일괄 저장한다. 확정 후 5분 구제창 안에 RTDB 에 늦게 도착한 점수도 같은 경로로 반영된다.
 *
 *  ※ RTDB 는 읽기 과금 0(공식 한도) · 경로는 기존 arenaV5 네임스페이스 규칙을 따른다.
 */
import { rtdbGet, rtdbSet, rtdbSubscribe } from "@/lib/firebase";
import { serverNow } from "@/lib/serverClock";

// 같은 브라우저(탭)에서 이 경로에 이미 보낸 가장 높은 점수 — 낮은 재전송을 건너뛴다(max 단조).
// (페이지를 새로 열면 비어 있지만, 대기 큐가 라운드별 max 를 유지하고 최종 집계는 max 로 합친다.)
const floorByPath = new Map();

export const LIVE_ROOT = "arenaV5/live";

const upper = (code) => String(code || "").trim().toUpperCase();
const emailKeyOf = (email) => String(email || "").trim().toLowerCase();

export const liveRoomPath = (code) => `${LIVE_ROOT}/${upper(code)}`;
export const liveScoresPath = (code) => `${liveRoomPath(code)}/scores`;
// RTDB 키에는 . # $ [ ] / 를 쓸 수 없다 — 이메일을 안전한 키로 바꾼다.
export const safeEmailKey = (email) =>
  String(email || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "") || "player";
export const roundKeyOf = (roundIndex) => `R${Math.max(1, Math.round(Number(roundIndex) || 1))}`;
export const liveRoundPath = (code, email, roundIndex) =>
  `${liveScoresPath(code)}/${safeEmailKey(email)}/${roundKeyOf(roundIndex)}`;

/**
 * 한 라운드 점수를 RTDB 단일 경로에 기록한다(멱등 · max 단조).
 * @returns {Promise<object|null>} 저장된(또는 유지된) 엔트리. 네트워크 실패 시 null(호출자가 큐에 남긴다).
 */
export async function publishLiveScore({
  code,
  email,
  roundIndex,
  score = 0,
  accuracy = 0,
  combo = 0,
  elapsedMs = 0,
  cappedElapsedMs = 0,
  timedOut = false,
  total = 0,
  correct = 0,
  submittedAt = 0,
  idemKey = "",
  gameType = "",
  team = "",
  name = "",
} = {}) {
  if (!upper(code) || !emailKeyOf(email)) return null;
  const round = Math.max(1, Math.round(Number(roundIndex) || 1));
  const nextScore = Math.max(0, Math.round(Number(score) || 0));
  const submitted = Number(submittedAt) || serverNow();
  const path = liveRoundPath(code, email, round);
  // 로컬 max 단조 가드: 이미 더 높은 점수를 이 경로에 보냈으면 낮은 재전송은 무시한다.
  const floor = floorByPath.get(path) || null;
  if (floor && Number(floor.score) > nextScore) return floor;
  const entry = {
    score: nextScore,
    elapsedMs: Math.max(0, Math.round(Number(elapsedMs) || 0)),
    // 2026-12-30 (R16-1 P1④): 실제 경과(elapsedMs)와 별개로 상한 캡·시간초과 표시를 함께 보존한다.
    ...(Number(cappedElapsedMs) > 0 ? { cappedElapsedMs: Math.max(0, Math.round(Number(cappedElapsedMs) || 0)) } : {}),
    ...(timedOut === true ? { timedOut: true } : {}),
    correct: Math.max(0, Math.round(Number(correct) || 0)),
    total: Math.max(0, Math.round(Number(total) || 0)),
    accuracy: Math.max(0, Math.round(Number(accuracy) || 0)),
    combo: Math.max(0, Math.round(Number(combo) || 0)),
    submittedAt: submitted,
    roundIndex: round,
    email: emailKeyOf(email),
    idemKey: idemKey || `${upper(code)}:${emailKeyOf(email)}:${round}`,
    gameType: gameType || "",
    team: team === "red" || team === "blue" ? team : "",
    name: name || "",
  };
  const saved = await rtdbSet(path, entry);
  if (!saved) return null; // 네트워크 실패 — 호출자가 localStorage 큐에 남기고 재연결 시 재전송
  const stored = { ...entry, firstSubmittedAt: Number(floor?.firstSubmittedAt) || submitted, updatedAt: serverNow() };
  floorByPath.set(path, stored);
  return stored;
}

/**
 * RTDB 점수 트리(arenaV5/live/{code}/scores) → GameScore 행 모양의 rows.
 * 기존 liveScoreBoard({ rows, players, room }) 에 그대로 넣을 수 있는 형태.
 */
export function flattenLiveScoreTree(tree, room) {
  if (!tree || typeof tree !== "object") return [];
  const sideOf = (email) => {
    const key = emailKeyOf(email);
    if ((room?.red_emails || []).some((value) => emailKeyOf(value) === key)) return "red";
    if ((room?.blue_emails || []).some((value) => emailKeyOf(value) === key)) return "blue";
    return "";
  };
  const rows = [];
  Object.entries(tree).forEach(([emailSafe, rounds]) => {
    if (!rounds || typeof rounds !== "object") return;
    Object.entries(rounds).forEach(([roundKey, entry]) => {
      if (!entry || typeof entry !== "object") return;
      const email = String(entry.email || "").trim().toLowerCase() || emailSafe;
      const roundIndex = Number(entry.roundIndex) || Number(String(roundKey).replace(/^R/i, "")) || 1;
      rows.push({
        player_email: email,
        player_name: entry.name || "",
        team: entry.team === "red" || entry.team === "blue" ? entry.team : sideOf(email),
        round_index: roundIndex,
        score: Math.max(0, Math.round(Number(entry.score) || 0)),
        accuracy: Math.max(0, Math.round(Number(entry.accuracy) || 0)),
        combo_max: Math.max(0, Math.round(Number(entry.combo) || 0)),
        elapsed_ms: Math.max(0, Math.round(Number(entry.elapsedMs) || 0)),
        ...(Number(entry.cappedElapsedMs) > 0 ? { capped_elapsed_ms: Math.max(0, Math.round(Number(entry.cappedElapsedMs) || 0)) } : {}),
        ...(entry.timedOut === true ? { timed_out: true } : {}),
        game_type: entry.gameType || "",
        submitted_at: Number(entry.submittedAt) || 0,
        idem_key: entry.idemKey || "",
        source: "rtdb",
      });
    });
  });
  return rows;
}

/**
 * GameScore 행(Firestore) + RTDB 점수 트리 행 → 단일 rows.
 * 같은 (선수, 라운드)는 하나의 행으로 합치고 점수는 max — 어느 쪽이 늦게 도착해도 표시가 줄지 않는다.
 */
export function mergeScoreRows(dbRows = [], liveRows = []) {
  const map = new Map();
  const keyOf = (row) => `${emailKeyOf(row?.player_email)}|${Number(row?.round_index) || 1}`;
  (dbRows || []).forEach((row) => {
    if (!row) return;
    map.set(keyOf(row), { ...row });
  });
  (liveRows || []).forEach((row) => {
    if (!row) return;
    const key = keyOf(row);
    const prev = map.get(key);
    if (!prev) {
      map.set(key, { ...row });
      return;
    }
    const dbScore = Number(prev.score) || 0;
    const liveScore = Number(row.score) || 0;
    const base = liveScore > dbScore ? { ...prev, ...row } : prev;
    map.set(key, {
      ...base,
      player_email: prev.player_email || row.player_email,
      team: prev.team || row.team || "",
      round_index: Number(prev.round_index) || Number(row.round_index) || 1,
      score: Math.max(dbScore, liveScore),
      source: liveScore > dbScore ? "rtdb" : prev.source || "firestore",
    });
  });
  return [...map.values()].sort(
    (a, b) =>
      (Number(a.round_index) || 1) - (Number(b.round_index) || 1) ||
      String(a.player_email || "").localeCompare(String(b.player_email || "")),
  );
}

/** 서버(확정·재집계)용: 방 코드로 RTDB 점수 트리를 읽어 rows 로 돌려준다. 실패 시 []. */
export async function rtdbLiveScoreRowsOf(room) {
  if (!room?.code) return [];
  try {
    const tree = await rtdbGet(liveScoresPath(room.code));
    return flattenLiveScoreTree(tree, room);
  } catch {
    return [];
  }
}

/** RTDB 점수 트리 구독(참가자 폰·16:9 중계 공용). */
export function subscribeLiveScores(code, callback, onError) {
  if (!upper(code)) return () => {};
  return rtdbSubscribe(
    liveScoresPath(code),
    (value) => callback(value && typeof value === "object" ? value : null),
    onError,
  );
}

/**
 * 연결 상태 구독 — RTDB `.info/connected` 가 있으면 그것을, 없으면(이 배포판의 에뮬레이션)
 * 브라우저 online/offline 이벤트를 쓴다. 정상 온라인일 땐 항상 true → 배너가 뜨지 않는다.
 */
export function subscribeConnectionState(callback) {
  if (typeof window === "undefined") {
    callback(true);
    return () => {};
  }
  let rtdbConnected = null;
  let stopInfo = () => {};
  try {
    stopInfo = rtdbSubscribe(
      ".info/connected",
      (value) => {
        if (typeof value === "boolean") {
          rtdbConnected = value;
          emit();
        }
      },
      () => {},
    );
  } catch {
    /* .info/connected 미지원 — online/offline 이벤트로 대체 */
  }
  function emit() {
    const online = typeof navigator === "undefined" ? true : navigator.onLine !== false;
    callback(rtdbConnected === null ? online : online && rtdbConnected);
  }
  emit();
  window.addEventListener("online", emit);
  window.addEventListener("offline", emit);
  return () => {
    window.removeEventListener("online", emit);
    window.removeEventListener("offline", emit);
    try {
      stopInfo?.();
    } catch {
      /* noop */
    }
  };
}
