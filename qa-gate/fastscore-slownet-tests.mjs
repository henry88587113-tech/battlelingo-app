// 2026-12-25 ⚡ submitScore fastscore 회귀 테스트 — 고지연(Slow 3G · 250~300ms RTT) 시뮬레이션
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/fastscore-slownet-tests.mjs
//
// 검증:
//  ① 고지연 280ms RTT 에서 submitRoomScore 왕복 수(RTT)와 응답시간(수치 출력) — 직렬 8 → 4~5
//  ② 진행 스로틀 1,000ms + 문제 전환 즉시 · 진행 표시는 가벼운 머지(publishPlayerLight)
//  ③ 방 화면 구독 범위 — GameScore(room_id)·MatchRoom(code) 조건 구독만(전체 컬렉션 구독 제거)
//  ④ rtdbSubscribe 스냅샷 — firestoreRead 재질의 없이 스냅샷 문서 재활용
//  ⑤ 타임아웃 정합 — 안쪽 submitScore 상한 14초 < 바깥 start-shim 20초
//  ⑥ auth.me() — User 컬렉션 전체 대신 세션 userId 단건 조회
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const RTT = Number(process.env.SIM_RTT_MS || 280);
const store = new Map();
const rtdbGetItemDelay = { ms: 0, count: 0 };
globalThis.localStorage = {
  getItem: (key) => {
    if (key === "bl.rtdb.v1" && rtdbGetItemDelay.ms > 0) {
      // RTDB(_rt) 읽기 1회 = 왕복 1번으로 모델링(동기 대기로 실제 지연을 겹친다).
      rtdbGetItemDelay.count += 1;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, rtdbGetItemDelay.ms);
    }
    return store.has(key) ? store.get(key) : null;
  },
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
};

const src = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

const { submitRoomScore } = await import("@/lib/arena.server");

const RELAY = ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"];
const RED = [
  { email: "jjuni6178@gmail.com", name: "jjuni6178" },
  { email: "guddmsdk54@gmail.com", name: "guddmsdk54" },
];
const BLUE = [
  { email: "minaah@example.com", name: "Minaah" },
  { email: "sulli@example.com", name: "Sulli" },
];

// 고지연 Firestore 대역 — 모든 호출이 RTT 만큼 걸리고 왕복 수를 센다.
// updateIf(트랜잭션)는 읽기 1왕복 + 커밋 1왕복 = 2로 센다(실제 Firestore 트랜잭션과 같다).
function makeLatentBase44(rtt = RTT) {
  const collections = new Map();
  const counters = { rtt: 0, calls: [] };
  let seq = 0;
  const hit = async (label, kind = "read") => {
    counters.rtt += 1;
    counters.calls.push(`${label}:${kind}`);
    await sleep(rtt);
  };
  function entity(name) {
    if (collections.has(name)) return collections.get(name);
    const map = new Map();
    const api = {
      async get(id) {
        await hit(`${name}.get`);
        const doc = map.get(String(id));
        if (!doc) throw Object.assign(new Error(`${name} not found`), { status: 404 });
        return clone(doc);
      },
      async create(data) {
        await hit(`${name}.create`, "write");
        const id = data?.id ? String(data.id) : `${name}_${++seq}`;
        const doc = { created_date: new Date().toISOString(), updated_date: new Date().toISOString(), ...clone(data), id };
        map.set(id, doc);
        return clone(doc);
      },
      async bulkCreate(list) {
        const out = [];
        for (const row of list || []) out.push(await api.create(row));
        return out;
      },
      async update(id, patch) {
        await hit(`${name}.update`, "write");
        const doc = map.get(String(id));
        if (!doc) throw new Error(`${name}.update: not found ${id}`);
        Object.assign(doc, clone(patch), { updated_date: new Date().toISOString() });
        return clone(doc);
      },
      async bulkUpdate(list) {
        const out = [];
        for (const patch of list || []) out.push(await api.update(patch.id, patch));
        return out;
      },
      async updateIf(id, guard, patch) {
        await hit(`${name}.updateIf`, "tx-read");
        const doc = map.get(String(id));
        if (!doc || !guard(clone(doc))) return { applied: false, current: doc ? clone(doc) : null };
        await hit(`${name}.updateIf`, "tx-commit");
        const next = typeof patch === "function" ? patch(clone(doc)) : patch || {};
        Object.assign(doc, clone(next), { updated_date: new Date().toISOString() });
        return { applied: true, current: clone(doc) };
      },
      async setMerge(id, data) {
        await hit(`${name}.setMerge`, "write");
        const key = String(id);
        const doc = { ...(map.get(key) || { id: key, created_date: new Date().toISOString() }), ...clone(data), id: key };
        map.set(key, doc);
        return clone(doc);
      },
      async delete(id) {
        map.delete(String(id));
        return { id };
      },
      async filter(query = {}, opts = {}) {
        await hit(`${name}.filter`);
        let rows = [...map.values()].filter((doc) => Object.entries(query || {}).every(([k, v]) => doc[k] === v));
        if (opts.limit) rows = rows.slice(0, opts.limit);
        return { items: clone(rows) };
      },
      async list() {
        await hit(`${name}.list`);
        return { items: clone([...map.values()]) };
      },
      async count(query = {}) {
        return [...map.values()].filter((doc) => Object.entries(query || {}).every(([k, v]) => doc[k] === v)).length;
      },
      _map: map,
    };
    collections.set(name, api);
    return api;
  }
  const entities = new Proxy({}, { get: (_, name) => entity(String(name)) });
  return { base44: { asServiceRole: { entities }, entities }, counters };
}

async function seed(base44) {
  const admin = base44.asServiceRole;
  await admin.entities.MatchRoom.create({
    id: "room-sim",
    code: "SIM25X",
    title: "Slow 3G 시뮬 · R16-1",
    status: "live",
    format: "relay5",
    mode: "2v2",
    team_size: 2,
    language: "ko",
    difficulty: "intermediate",
    questions_per_game: 5,
    relay_games: RELAY,
    total_rounds: 5,
    round_index: 1,
    host_email: RED[0].email,
    red_emails: RED.map((p) => p.email),
    blue_emails: BLUE.map((p) => p.email),
    red_names: RED.map((p) => p.name),
    blue_names: BLUE.map((p) => p.name),
    red_score: 0,
    blue_score: 0,
    tournament_id: "t-sim",
    bracket_match_id: "room-sim__R16-1",
  });
  // 앞선 선수들의 R1 행(이미 저장된 상태)
  await admin.entities.GameScore.setMerge("gs_room-sim_jjuni6178_gmail_com_1", {
    room_id: "room-sim", player_email: RED[0].email, team: "red", player_name: RED[0].name,
    round_index: 1, game_type: "typing", score: 10, accuracy: 100, elapsed_ms: 20000,
  });
  await admin.entities.GameScore.setMerge("gs_room-sim_guddmsdk54_gmail_com_1", {
    room_id: "room-sim", player_email: RED[1].email, team: "red", player_name: RED[1].name,
    round_index: 1, game_type: "typing", score: 0, accuracy: 0, elapsed_ms: 20000,
  });
  await admin.entities.GameScore.setMerge("gs_room-sim_sulli_example_com_1", {
    room_id: "room-sim", player_email: BLUE[1].email, team: "blue", player_name: BLUE[1].name,
    round_index: 1, game_type: "typing", score: 0, accuracy: 0, elapsed_ms: 20000,
  });
}

test("① 고지연(280ms RTT) submitScore — 왕복 수·응답시간 수치(직렬 8 → 4~5왕복)", async () => {
  store.clear();
  const { base44, counters } = makeLatentBase44(RTT);
  await seed(base44);
  counters.rtt = 0;
  counters.calls = [];
  rtdbGetItemDelay.ms = RTT; // _rt(라이브 점수 트리) 읽기 1왕복도 같은 지연으로 센다
  rtdbGetItemDelay.count = 0;

  const t0 = performance.now();
  const saved = await submitRoomScore(base44, { email: BLUE[0].email, full_name: "Minaah" }, {
    roomId: "room-sim",
    gameType: "typing",
    score: 40,
    accuracy: 100,
    combo: 0,
    roundIndex: 1,
    elapsedMs: 20000,
    submittedAt: Date.now(),
    total: 5,
  });
  const elapsed = Math.round(performance.now() - t0);
  const rtt = counters.rtt + rtdbGetItemDelay.count;
  const criticalRtt = Math.max(1, Math.round(elapsed / RTT));
  console.log(
    `[SLOW-SIM] RTT=${RTT}ms · 총 호출 왕복=${rtt}(Firestore ${counters.rtt} + _rt ${rtdbGetItemDelay.count}) · 임계경로 ≈ ${criticalRtt}왕복 · 응답시간=${elapsed}ms · 호출순서=${counters.calls.join(" → ")}`,
  );

  assert.equal(saved.red, 10, "red 합계 = 기존 10");
  assert.equal(saved.blue, 40, "blue 합계 = 이번 40");
  assert.equal(saved.submittedPlayers, 4, "R1 제출 선수 4명(RED 2 + BLUE 2)");
  // 병렬 묶음: (MatchRoom.get ‖ GameScore.filter) → (setMerge ‖ _rt 읽기) → updateIf(tx 2왕복)
  // 임계경로 4왕복(인증 1왕복 포함 5) — 예전 직렬 8왕복.
  assert.ok(criticalRtt <= 5, `고지연 임계경로 <= 5왕복 (실제 ${criticalRtt})`);
  assert.ok(rtt <= 6, `총 호출 왕복 <= 6 (실제 ${rtt})`);
  assert.ok(elapsed < 2200, `응답시간 2.2초 미만 (실제 ${elapsed}ms)`);
  const row = base44.asServiceRole.entities.GameScore._map.get("gs_room-sim_minaah_example_com_1");
  assert.equal(row.score, 40, "결정적 문서 ID 로 저장");
});

test("② 진행 쓰기 폭주 진정 — 1,000ms 스로틀 + 문제 전환 즉시 + 가벼운 머지(publishPlayerLight)", () => {
  const arena = src("components/rooms/RoomArena.jsx");
  assert.match(arena, /const PROGRESS_THROTTLE_MS = 1000;/);
  assert.match(arena, /elapsed >= PROGRESS_THROTTLE_MS \|\| indexChanged/);
  assert.match(arena, /progressSentIndexRef/);
  assert.doesNotMatch(arena, /elapsed >= 120\b/);
  // 진행 표시(flushProgress)는 publishPlayerLight — 무거운 트랜잭션 publishPlayer 아님
  const flushAt = arena.indexOf("const flushProgress = () =>");
  const flushEnd = arena.indexOf("const handleProgress = (progress) =>", flushAt);
  const flushBlock = arena.slice(flushAt, flushEnd);
  assert.match(flushBlock, /publishPlayerLight\(room\.code, user\.id, \{/);
  assert.doesNotMatch(flushBlock, /\bpublishPlayer\(/);
  // 최종 완료(handleComplete)는 정확한 쓰기(publishPlayer 트랜잭션) 유지
  const completeAt = arena.indexOf("const handleComplete = (result) =>");
  const completeBlock = arena.slice(completeAt, completeAt + 6000);
  assert.match(completeBlock, /publishPlayer\(room\.code, user\.id, \{/);

  const rtdb = src("lib/rtdbArena.js");
  const lightAt = rtdb.indexOf("export function publishPlayerLight");
  assert.ok(lightAt > 0, "publishPlayerLight 존재");
  const lightBlock = rtdb.slice(lightAt, lightAt + 700);
  assert.match(lightBlock, /rtdbUpdate\(/);
  assert.doesNotMatch(lightBlock, /rtdbTransaction\(/);
});

test("③ 구독 범위 한정 — useRoom 은 GameScore(room_id)·MatchRoom(code) 조건 구독만 쓴다", () => {
  const hook = src("hooks/useArenaData.js");
  const roomSrc = hook.slice(hook.indexOf("export function useRoom(code"));
  assert.match(roomSrc, /MatchRoom\.subscribeWhere\(\{ code \}/);
  assert.match(roomSrc, /GameScore\.subscribeWhere\(\{ room_id: scoreRoomId \}/);
  // 전체 컬렉션 구독(무필터 subscribe) 제거
  assert.doesNotMatch(roomSrc, /entities\.GameScore\.subscribe\(/);
  assert.doesNotMatch(roomSrc, /entities\.MatchRoom\.subscribe\(/);
  // 다른 훅(useRooms 등)은 그대로 동작하도록 전체 subscribe 는 남아 있다
  const local = src("api/localClient.js");
  assert.match(local, /subscribe\(callback\) \{\s*return subscribeEntity\(name, null, callback\);/);
  assert.match(local, /subscribeWhere\(query, callback\)/);
  assert.match(local, /filteredSubscriptionTarget/);
});

test("④ rtdbSubscribe — 스냅샷마다 firestoreRead 범위질의를 다시 날리지 않는다", () => {
  const fb = src("lib/firebase.js");
  const subAt = fb.indexOf("export function rtdbSubscribe");
  const sub = fb.slice(subAt, fb.indexOf("export async function rtdbSet", subAt));
  assert.match(sub, /callback\(rtdbValueFromDocs\(p, snap\.docs\)\)/);
  assert.doesNotMatch(sub, /firestoreRead\(p\)/);
  // firestoreRead 자체도 같은 헬퍼를 쓴다(규칙 동일)
  assert.match(fb, /function rtdbValueFromDocs\(path, docs\)/);
});

test("⑤ 타임아웃 정합 — 안쪽 submitScore 상한 14초 < 바깥 start-shim 20초", async () => {
  const arena = src("components/rooms/RoomArena.jsx");
  const shim = src("local/start-shim.jsx");
  const inner = Number(/const SAVE_TIMEOUT_MAX_MS = (\d+);/.exec(arena)?.[1]);
  const outer = Number(/const SERVER_FN_TIMEOUT_MS = (\d+);/.exec(shim)?.[1]);
  assert.equal(inner, 14000);
  assert.equal(outer, 20000);
  assert.ok(inner < outer, `안쪽 ${inner} < 바깥 ${outer}`);

  // 같은 비율로 줄인 축소 시뮬레이션: 함수가 상한보다 오래 걸리면 "안쪽 라벨"이 먼저 터진다.
  const { withTimeout, withRetry, adaptiveTimeoutMs } = await import("@/lib/asyncGuard");
  const nav = { connection: { effectiveType: "slow-2g", rtt: 900 } };
  const prev = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", { value: nav, configurable: true, writable: true });
  const slowMs = adaptiveTimeoutMs(12000, { maxMs: inner });
  Object.defineProperty(globalThis, "navigator", prev || { value: undefined, configurable: true });
  assert.equal(slowMs, 14000, "slow-2g 에서도 상한 14초");

  let attempts = 0;
  const fakeServerFn = (ms) => withTimeout(sleep(ms), 200, "서버 함수"); // 바깥(20초→200ms로 축소)
  const t0 = performance.now();
  await assert.rejects(
    () =>
      withRetry(
        () => {
          attempts += 1;
          return withTimeout(fakeServerFn(600), 140, "submitScore"); // 안쪽(14초→140ms로 축소)
        },
        { attempts: 2, baseDelayMs: 30, label: "submitScore", shouldRetry: (e) => e?.code === "timeout" },
      ),
    (err) => /submitScore 응답 시간 초과/.test(err.message),
  );
  const took = performance.now() - t0;
  assert.equal(attempts, 2, "안쪽 타임아웃 뒤 멱등 재시도 1회");
  assert.ok(took < 400, `바깥 상한이 아닌 안쪽 상한이 먼저(축소 시뮬 ${Math.round(took)}ms < 400ms)`);
});

test("⑥ auth.me() — User 컬렉션 전체를 읽지 않고 세션 userId 문서 하나만 읽는다", () => {
  const local = src("api/localClient.js");
  const meAt = local.indexOf("async me() {");
  const meBlock = local.slice(meAt, local.indexOf("async logout(redirectUrl)", meAt));
  assert.match(meBlock, /fetchUserById\(session\.userId\)/);
  assert.doesNotMatch(meBlock, /loadCollection\("User"/);
  const helperAt = local.indexOf("async function fetchUserById");
  assert.ok(helperAt > 0, "fetchUserById 헬퍼");
  const helper = local.slice(helperAt, helperAt + 700);
  assert.match(helper, /getDoc\(doc\(fbDb, "User", String\(id\)\)\)/);
  // 트랜잭션 재시도 예산 축소
  assert.match(local, /const TX_ATTEMPTS = 2;/);
  assert.match(local, /const TX_ATTEMPT_TIMEOUT_MS = 2500;/);
  assert.match(local, /const TX_DEADLINE_MS = 4000;/);
});
