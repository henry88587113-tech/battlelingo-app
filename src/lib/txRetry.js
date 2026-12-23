/**
 * txRetry.js — Firestore 트랜잭션 동시 쓰기 충돌 재시도 + 지수 백오프.
 *
 * 2026-12-23 실전 테스트(SF-1·FINAL-1)에서 클라이언트 점수 제출의
 * `MatchRoom.updateIf` 트랜잭션이
 *   `FAILED_PRECONDITION: stored version does not match the required base version`
 * 로 간헐 실패했다. Firestore Web SDK 도 내부 재시도(기본 최대 5회·1초 시작 1.5배
 * 백오프)가 있지만, 호출부의 8초 상한이 그 재시도를 중간에 끊고 있었고
 * 앱 쪽에는 추가 재시도가 없었다.
 *
 * 여기서는 SDK 내부 재시도를 짧게(2회) 묶고, 충돌(FAILED_PRECONDITION · ABORTED ·
 * ALREADY_EXISTS · UNAVAILABLE …)이 계속되면 지터를 섞은 지수 백오프로 다시 시도한다.
 * guard 실패처럼 "다시 해도 같은" 중단(__casAbort/__rtdbAbort)과
 * 권한·인자 오류는 즉시 그대로 던진다.
 *
 * 순수 함수만 둔다(firebase 의존 없음) → qa-gate/tx-retry-tests.mjs 로 검증.
 */

const RETRYABLE_CODES = [
  "aborted",
  "failed-precondition",
  "already-exists",
  "unavailable",
  "resource-exhausted",
  "deadline-exceeded",
  "internal",
  "cancelled",
  "unknown",
];

export function isRetryableTxError(error) {
  if (!error) return false;
  if (error.__casAbort || error.__rtdbAbort) return false;
  // 호출부 withTimeout 이 먼저 끊은 경우 — 트랜잭션은 아직 뒤에서 돌 수 있지만,
  // 다시 시도해도 guard/최신값 기준으로 멱등하게 다시 계산된다.
  if (error.isTimeout || error.code === "timeout") return true;
  const code = String(error.code || "").toLowerCase();
  if (!code) return false;
  return RETRYABLE_CODES.some((candidate) => code === candidate || code.endsWith(`/${candidate}`));
}

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** 지수 백오프 + 지터(0.5~1.5배). attempt 는 0부터(첫 재시도 = 0). */
export function txBackoffDelay(attempt, { baseMs = 300, maxMs = 2000, rand = Math.random } = {}) {
  const exp = Math.min(maxMs, baseMs * 2 ** Math.max(0, attempt));
  const jitter = 0.5 + rand() * 1.0;
  return Math.max(0, Math.round(exp * jitter));
}

/**
 * run(attempt) 을 재시도 가능한 충돌 오류에 한해 지수 백오프로 다시 실행한다.
 *
 * options:
 *   attempts   최대 시도 횟수(기본 4)
 *   baseMs     첫 백오프 기준(기본 300ms)
 *   maxMs      백오프 상한(기본 2000ms)
 *   deadlineMs 이 시간(경과)을 넘기면 새 시도는 시작하지 않는다(기본 9000ms)
 *   sleep / now / rand / onRetry  테스트 주입용
 */
export async function withTxRetry(run, options = {}) {
  const {
    attempts = 4,
    baseMs = 300,
    maxMs = 2000,
    deadlineMs = 9000,
    sleep = defaultSleep,
    now = () => Date.now(),
    rand = Math.random,
    onRetry = null,
  } = options;
  const startedAt = now();
  let lastError = null;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (attempt > 0) {
      const delay = txBackoffDelay(attempt - 1, { baseMs, maxMs, rand });
      if (now() - startedAt + delay > deadlineMs) break;
      if (typeof onRetry === "function") {
        try {
          onRetry(attempt, lastError, delay);
        } catch {
          /* 관찰용 콜백 오류는 재시도에 영향을 주지 않는다 */
        }
      }
      await sleep(delay);
    }
    try {
      return await run(attempt);
    } catch (error) {
      if (!isRetryableTxError(error)) throw error;
      lastError = error;
    }
  }
  throw lastError || new Error("transaction retry exhausted");
}
