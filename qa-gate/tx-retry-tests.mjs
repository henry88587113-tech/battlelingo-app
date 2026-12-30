// 2026-12-23 실전 테스트(SF-1·FINAL-1) 수리 회귀 테스트 —
//   Firestore 트랜잭션 동시 쓰기 충돌(FAILED_PRECONDITION / ABORTED) 재시도 + 지수 백오프
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/tx-retry-tests.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { withTxRetry, isRetryableTxError, txBackoffDelay } from "@/lib/txRetry";

const txError = (code) => Object.assign(new Error(`Firestore: ${code}`), { name: "FirebaseError", code });

test("재시도 대상 오류 분류 — FAILED_PRECONDITION·ABORTED 등은 재시도, 권한·인자·guard 중단은 즉시 종료", () => {
  for (const code of ["failed-precondition", "aborted", "already-exists", "unavailable", "resource-exhausted", "deadline-exceeded", "internal", "unknown"]) {
    assert.equal(isRetryableTxError(txError(code)), true, `${code} should retry`);
    assert.equal(isRetryableTxError(Object.assign(new Error("x"), { code: `firestore/${code}` })), true, `prefix ${code} should retry`);
  }
  assert.equal(isRetryableTxError(Object.assign(new Error("응답 시간 초과"), { code: "timeout", isTimeout: true })), true, "our timeout is retryable");
  assert.equal(isRetryableTxError(txError("permission-denied")), false);
  assert.equal(isRetryableTxError(txError("invalid-argument")), false);
  assert.equal(isRetryableTxError(txError("not-found")), false);
  assert.equal(isRetryableTxError(Object.assign(new Error("cas-guard-failed"), { __casAbort: true })), false, "guard abort is not retried");
  assert.equal(isRetryableTxError(Object.assign(new Error("rtdb-transaction-abort"), { __rtdbAbort: true })), false, "rtdb abort is not retried");
  assert.equal(isRetryableTxError(null), false);
});

test("지수 백오프 — 시도가 늘수록 커지고 상한(maxMs)을 넘지 않는다(지터 0.5~1.5배)", () => {
  const low = (attempt) => txBackoffDelay(attempt, { baseMs: 300, maxMs: 2000, rand: () => 0 });
  const high = (attempt) => txBackoffDelay(attempt, { baseMs: 300, maxMs: 2000, rand: () => 1 });
  assert.deepEqual([0, 1, 2, 3, 4].map(low), [150, 300, 600, 1000, 1000]);
  assert.deepEqual([0, 1, 2, 3, 4].map(high), [450, 900, 1800, 3000, 3000]);
  // 기본 rand 도 상한(1.5×maxMs)을 지킨다
  for (let i = 0; i < 50; i += 1) {
    const d = txBackoffDelay(5);
    assert.ok(d >= 1000 && d <= 3000, `delay out of range: ${d}`);
  }
});

test("withTxRetry — 첫 시도 성공이면 기다리지 않는다", async () => {
  const sleeps = [];
  const out = await withTxRetry(async () => "ok", { sleep: async (ms) => sleeps.push(ms) });
  assert.equal(out, "ok");
  assert.deepEqual(sleeps, []);
});

test("withTxRetry — FAILED_PRECONDITION 3번 뒤 성공: 지수 백오프로 다시 돌고 결과를 돌려준다", async () => {
  const sleeps = [];
  const calls = [];
  const out = await withTxRetry(
    async (attempt) => {
      calls.push(attempt);
      if (attempt < 3) throw txError("failed-precondition");
      return { applied: true, attempt };
    },
    {
      attempts: 4,
      baseMs: 300,
      maxMs: 2000,
      rand: () => 0.5, // 지터 1.0배
      sleep: async (ms) => sleeps.push(ms),
      now: () => 0,
    },
  );
  assert.deepEqual(out, { applied: true, attempt: 3 });
  assert.deepEqual(calls, [0, 1, 2, 3]);
  assert.deepEqual(sleeps, [300, 600, 1200]);
});

test("withTxRetry — 재시도 불가 오류(permission-denied)는 한 번 만에 그대로 던진다", async () => {
  let calls = 0;
  const sleeps = [];
  await assert.rejects(
    () =>
      withTxRetry(
        async () => {
          calls += 1;
          throw txError("permission-denied");
        },
        { sleep: async (ms) => sleeps.push(ms) },
      ),
    (error) => error.code === "permission-denied",
  );
  assert.equal(calls, 1);
  assert.deepEqual(sleeps, []);
});

test("withTxRetry — 계속 실패하면 최대 시도(attempts)에서 멈추고 마지막 오류를 던진다", async () => {
  let calls = 0;
  const sleeps = [];
  await assert.rejects(
    () =>
      withTxRetry(
        async () => {
          calls += 1;
          throw txError("aborted");
        },
        { attempts: 4, baseMs: 100, maxMs: 500, rand: () => 0.5, sleep: async (ms) => sleeps.push(ms), now: () => 0 },
      ),
    (error) => error.code === "aborted",
  );
  assert.equal(calls, 4);
  assert.deepEqual(sleeps, [100, 200, 400]);
});

test("withTxRetry — 전체 시간 예산(deadlineMs)을 넘길 재시도는 시작하지 않는다", async () => {
  let calls = 0;
  let clock = 0;
  const sleeps = [];
  await assert.rejects(
    () =>
      withTxRetry(
        async () => {
          calls += 1;
          clock += 4000; // 시도마다 4초 소요
          throw txError("deadline-exceeded");
        },
        {
          attempts: 5,
          baseMs: 300,
          maxMs: 2000,
          deadlineMs: 9000,
          rand: () => 0.5,
          sleep: async (ms) => {
            sleeps.push(ms);
            clock += ms;
          },
          now: () => clock,
        },
      ),
    (error) => error.code === "deadline-exceeded",
  );
  // 0s 시도 실패 → 4.3s 재시도 실패 → 8.9s 재시도(4.0+0.3+4.0+0.6=8.9 ≤ 9s) 성공/실패
  // 그 다음 8.9+4.0+1.2 = 14.1s > 9s → 중단
  assert.equal(calls, 3);
  assert.deepEqual(sleeps, [300, 600]);
});

test("동시 쓰기 시나리오 — 두 기기가 같은 문서를 동시에 CAS 갱신해도 재시도로 둘 다 반영된다 (한 건도 잃지 않음)", async () => {
  // 버전 있는 문서 + 트랜잭션(읽음 시점 버전과 커밋 시점 버전이 다르면 FAILED_PRECONDITION)
  let doc = { version: 0, red_score: 0, blue_score: 0, round_index: 1, finish_deadline_at: 0 };
  const txRun = (guard, patch) =>
    new Promise((resolve, reject) => {
      const readVersion = doc.version;
      // 비동기 읽기 지연 — 그 사이 다른 커밋이 버전을 올린다
      setTimeout(() => {
        if (doc.version !== readVersion) {
          reject(txError("failed-precondition"));
          return;
        }
        if (!guard(doc)) {
          const abort = new Error("cas-guard-failed");
          abort.__casAbort = true;
          abort.__casCurrent = doc;
          reject(abort);
          return;
        }
        const write = typeof patch === "function" ? patch(doc) : patch;
        doc = { ...doc, ...write, version: doc.version + 1 };
        resolve({ applied: true, current: doc });
      }, 5);
    });
  const updateIf = async (guard, patch) => {
    try {
      return await withTxRetry(() => txRun(guard, patch), {
        attempts: 4,
        baseMs: 20,
        maxMs: 60,
        deadlineMs: 3000,
        rand: () => 0.5,
      });
    } catch (error) {
      if (error?.__casAbort) return { applied: false, current: error.__casCurrent };
      throw error;
    }
  };
  // 네 선수가 거의 동시에 각자 점수를 더한다(읽기-커밋 사이 지연으로 첫 시도는 충돌)
  const results = await Promise.all([
    updateIf((c) => c.red_score < 1000, (c) => ({ red_score: c.red_score + 10, round_index: Math.max(c.round_index, 1) })),
    updateIf((c) => c.red_score < 1000, (c) => ({ red_score: c.red_score + 20, round_index: Math.max(c.round_index, 2) })),
    updateIf((c) => c.blue_score < 1000, (c) => ({ blue_score: c.blue_score + 30, round_index: Math.max(c.round_index, 1) })),
    updateIf((c) => c.blue_score < 1000, (c) => ({ blue_score: c.blue_score + 40, round_index: Math.max(c.round_index, 2) })),
  ]);
  assert.equal(results.filter((r) => r.applied).length, 4, "모든 갱신이 반영되어야 한다");
  // 합계는 순서와 무관하게 더하기라 100/70 — lost update 0
  assert.equal(doc.red_score, 30, "red 합계");
  assert.equal(doc.blue_score, 70, "blue 합계");
  assert.equal(doc.round_index, 2);
  assert.equal(doc.version, 4);
});

test("소스 가드 — localClient.updateIf 와 firebase.rtdbTransaction 이 withTxRetry 를 쓰고 SDK 재시도는 2회로 묶는다", () => {
  const lc = readFileSync(new URL("../src/api/localClient.js", import.meta.url), "utf8");
  assert.match(lc, /import \{ withTxRetry \} from "@\/lib\/txRetry"/);
  const upd = lc.slice(lc.indexOf("async updateIf("), lc.indexOf("// Base44 SDK 와 같은 이름"));
  assert.match(upd, /withTxRetry\(/);
  assert.match(upd, /\{ maxAttempts: TX_SDK_MAX_ATTEMPTS \}/);
  assert.match(lc, /const TX_ATTEMPTS = 2;/);
  assert.match(lc, /const TX_ATTEMPT_TIMEOUT_MS = 2500;/);
  assert.match(lc, /const TX_DEADLINE_MS = 4000;/);
  const fb = readFileSync(new URL("../src/lib/firebase.js", import.meta.url), "utf8");
  const tx = fb.slice(fb.indexOf("export async function rtdbTransaction"), fb.indexOf("// RTDB 의 onDisconnect"));
  assert.match(tx, /withTxRetry\(/);
  assert.match(tx, /\{ maxAttempts: 2 \}/);
  // 2026-12-30 (R16-1 P0①): 실패로 큐에 남은 점수는 앱 루트 전역 엔진(pendingScoreFlush.js)이 계속 다시 보낸다
  const flushEngine = readFileSync(new URL("../src/lib/pendingScoreFlush.js", import.meta.url), "utf8");
  assert.match(flushEngine, /res\?\.left/);
  assert.match(flushEngine, /retryTimer = setTimeout\(/);
  const arena = readFileSync(new URL("../src/components/rooms/RoomArena.jsx", import.meta.url), "utf8");
  assert.match(arena, /flushPendingScoresGlobalNow\(\)/);
});
