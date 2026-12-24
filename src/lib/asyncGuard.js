/**
 * asyncGuard.js — 서버/네트워크 await 에 반드시 상한 시간을 씌운다.
 *
 * 2026-12-21 KHUN92: Firestore SDK 는 네트워크가 끊기면 실패 대신 재시도하며
 * Promise 를 무한히 붙잡는다. 그래서 "기록 저장 중…" 화면이 영원히 멈췄다.
 * 여기서는 시간이 지나면 reject 해서 호출자가 즉시 다음 단계(낙관적 전환 +
 * 재시도 큐)로 넘어가게 한다.
 */

export const DEFAULT_TIMEOUT_MS = 8000;

export function withTimeout(promise, ms = DEFAULT_TIMEOUT_MS, label = "network") {
  const timeout = Math.max(50, Number(ms) || DEFAULT_TIMEOUT_MS);
  let timer = null;
  const guard = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error(`${label} 응답 시간 초과 (${Math.round(timeout / 1000)}초)`);
      error.code = "timeout";
      error.status = 504;
      error.isTimeout = true;
      reject(error);
    }, timeout);
  });
  return Promise.race([Promise.resolve(promise), guard]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

/**
 * 2026-12-24: 느린 모바일 망용 적응형 타임아웃.
 * R16-1 실전에서 submitScore 가 7초 고정 타임아웃에 걸렸다(iPhone Safari×2 · Android Chrome×1).
 * navigator.connection 의 회선 종류·RTT 를 보고 상한을 늘린다(빠른 망은 그대로).
 */
export function adaptiveTimeoutMs(baseMs = DEFAULT_TIMEOUT_MS, { maxMs = 20000 } = {}) {
  const base = Math.max(50, Number(baseMs) || DEFAULT_TIMEOUT_MS);
  const conn =
    typeof navigator !== "undefined"
      ? navigator.connection || navigator.mozConnection || navigator.webkitConnection
      : null;
  const type = String(conn?.effectiveType || "").toLowerCase();
  const rtt = Number(conn?.rtt) || 0;
  let factor = 1;
  if (type === "slow-2g" || type === "2g") factor = 2.4;
  else if (type === "3g") factor = 1.8;
  else if (rtt >= 400) factor = 2;
  else if (rtt >= 150) factor = 1.4;
  return Math.min(maxMs, Math.max(base, Math.round(base * factor)));
}

/**
 * 멱등(같은 요청을 다시 보내도 결과가 같음) 서버 함수 재시도 — 지수 백오프.
 * 점수 저장(submitScore)은 결정적 idemKey + max 유지라 타임아웃 뒤 다시 보내도 안전하다.
 */
export async function withRetry(
  fn,
  { attempts = 2, baseDelayMs = 700, timeoutMs = 0, label = "network", shouldRetry = () => true } = {},
) {
  let lastError = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const call = Promise.resolve().then(() => fn(attempt));
      return timeoutMs ? await withTimeout(call, timeoutMs, label) : await call;
    } catch (error) {
      lastError = error;
      if (attempt >= attempts || !shouldRetry(error)) break;
      await new Promise((resolve) => setTimeout(resolve, baseDelayMs * 2 ** (attempt - 1)));
    }
  }
  throw lastError;
}

/** 다시 보내도 결과가 바뀌지 않는 영구 실패(잘못된 요청·권한 없음 등).
 *  2026-12-22: 409(이미 종료된 방)는 영구 실패로 보지 않는다 — 서버가 지연 점수
 *  구제(late reconcile) 창을 두고, buf 밖이면 서버가 200 + lateExpired 로 응답한다.
 *  그래서 클라이언트의 pendingScores 큐를 409 때문에 지우지 않는다. */
export function isPermanentError(error) {
  const status = Number(error?.status) || 0;
  const code = String(error?.code || "");
  if (code.includes("permission-denied") || code.includes("invalid-argument") || code.includes("not-found")) {
    return true;
  }
  if (code === "timeout") return false;
  return status >= 400 && status < 500 && status !== 408 && status !== 409 && status !== 429;
}
