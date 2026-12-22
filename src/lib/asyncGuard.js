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
