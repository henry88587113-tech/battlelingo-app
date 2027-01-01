// 2026-12-30 🛠️ R16-1 P0~P2 수리 회귀 테스트 (점수 증발·국기·시간 캡·기록지 시간초과·관제탑 배지·중계 기준 배지)
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/r16-1-fix-1230-tests.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/* ── localStorage · fetch 대역 ────────────────────────────────────────── */
const localStore = new Map();
globalThis.localStorage = {
  getItem: (key) => (localStore.has(key) ? localStore.get(key) : null),
  setItem: (key, value) => {
    localStore.set(key, String(value));
  },
  removeItem: (key) => {
    localStore.delete(key);
  },
};
globalThis.fetch = async () => {
  throw new Error("offline-test");
};

// 주의: Date.now 는 패치하지 않는다 — 서버 waitForRtbPendingScores 가 실제 시계(Date.now)로 대기 상한을 잰다.
const src = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

const { normalizeCountry, countryOf, flagEmoji, flagUrl, COUNTRIES } = await import("@/lib/countries");
const { publishJoin, playerRecord } = await import("@/lib/rtdbArena");
const { rtdbGet } = await import("@/lib/firebase");
const {
  enqueuePendingScore,
  pendingScoreCount,
  clearPendingScores,
  readPendingScoreQueue,
  PENDING_QUEUE_KEY,
} = await import("@/lib/pendingScores");
const { createPendingScoreFlushEngine, installPendingScoreAutoFlush, subscribePendingScoreFlush } = await import(
  "@/lib/pendingScoreFlush"
);
const { buildScoreSheet, buildBroadcastModel } = await import("@/lib/broadcast");
const { roundElapsedOf } = await import("@/lib/roundElapsed");
const { controlMatchBadge } = await import("@/lib/controlBadge");
const { rtbScoreMismatchOf, finishRoomFor, submitRoomScore, startRoomRoundFor } = await import("@/lib/arena.server");

/* ── 인메모리 base44 (relay-scoring-fix-tests 와 같은 대역) ─────────────── */
function makeBase44() {
  const collections = new Map();
  let seq = 0;
  const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
  const matchQuery = (doc, query) => Object.entries(query || {}).every(([k, v]) => doc[k] === v);
  function entity(name) {
    if (collections.has(name)) return collections.get(name);
    const map = new Map();
    const api = {
      async get(id) {
        const doc = map.get(String(id));
        if (!doc) throw Object.assign(new Error(`${name} not found`), { status: 404 });
        return clone(doc);
      },
      async create(data) {
        const id = data?.id ? String(data.id) : `${name}_${++seq}`;
        const doc = { created_date: new Date().toISOString(), updated_date: new Date().toISOString(), ...clone(data), id };
        map.set(id, doc);
        return clone(doc);
      },
      async update(id, patch) {
        const doc = map.get(String(id));
        if (!doc) throw new Error(`${name}.update: not found ${id}`);
        Object.assign(doc, clone(patch), { updated_date: new Date().toISOString() });
        return clone(doc);
      },
      async updateIf(id, guard, patch) {
        const doc = map.get(String(id));
        if (!doc || !guard(clone(doc))) return { applied: false, current: doc ? clone(doc) : null };
        const next = typeof patch === "function" ? patch(clone(doc)) : patch || {};
        Object.assign(doc, clone(next), { updated_date: new Date().toISOString() });
        return { applied: true, current: clone(doc) };
      },
      async setMerge(id, data) {
        const key = String(id);
        const doc = { ...(map.get(key) || { id: key, created_date: new Date().toISOString() }), ...clone(data), id: key };
        map.set(key, doc);
        return clone(doc);
      },
      async delete(id) {
        map.delete(String(id));
        return true;
      },
      async filter(query = {}, opts = {}) {
        let rows = [...map.values()].filter((doc) => matchQuery(doc, query));
        if (opts.limit) rows = rows.slice(0, opts.limit);
        return { items: clone(rows) };
      },
      async list() {
        return { items: clone([...map.values()]) };
      },
      async count(query = {}) {
        return [...map.values()].filter((doc) => matchQuery(doc, query)).length;
      },
      _map: map,
    };
    collections.set(name, api);
    return api;
  }
  const entities = new Proxy({}, { get: (_, name) => entity(String(name)) });
  return { asServiceRole: { entities }, _collections: collections };
}

/* ═══════════════════════════════════════════════════════════════════════
 * ③ P1 — 나이지리아 국기 🇰🇷 기본값 버그 (countries · publishJoin · broadcast)
 * ═══════════════════════════════════════════════════════════════════════ */
test("③-1 normalizeCountry('') === '' (KR 억지 기본값 금지) · 유효 코드는 정규화", () => {
  assert.equal(normalizeCountry(""), "", "빈 값은 빈 값");
  assert.equal(normalizeCountry("   "), "");
  assert.equal(normalizeCountry(null), "");
  assert.equal(normalizeCountry(undefined), "");
  assert.equal(normalizeCountry("XX"), "", "미등록 코드에도 KR 을 붙이지 않는다");
  assert.equal(normalizeCountry("ng"), "NG", "소문자는 대문자로");
  assert.equal(normalizeCountry("KR"), "KR");
  assert.ok(COUNTRIES.some((c) => c.code === "NG"), "나이지리아(NG) 코드 존재");
  // 국기 헬퍼: 빈 값이면 국기 없음
  assert.equal(flagEmoji(""), "");
  assert.equal(flagUrl(""), "");
  assert.equal(flagEmoji("NG"), "🇳🇬");
  // 국가명 표시: 빈 값은 중립 문구(COUNTRIES[0]=대한민국 아님)
  assert.equal(countryOf("").code, "");
  assert.notEqual(countryOf("").ko, "대한민국");
  assert.equal(countryOf("NG").ko, "나이지리아");
});

test("③-2 playerRecord — 프로필 국가가 없으면 'KR' 이 아니라 '' 로 기록된다", () => {
  const rec = playerRecord({ email: "blue1@example.com", nickname: "Blue1" }, "blue");
  assert.equal(rec.country, "");
  const ng = playerRecord({ email: "blue1@example.com", nickname: "Blue1", country: "NG" }, "blue");
  assert.equal(ng.country, "NG");
});

test("③-3 publishJoin — 프로필 country 로 기록하고, 기존 'KR' 노드도 프로필과 다르면 최신 값으로 갱신", async () => {
  localStore.clear();
  const room = {
    code: "4Z8XK3",
    red_emails: ["red1@example.com", "red2@example.com"],
    blue_emails: ["blue1@example.com", "blue2@example.com"],
  };
  // ① 새 좌석: 프로필 country NG
  await publishJoin(room, { id: "u-blue1", email: "blue1@example.com", nickname: "Blue1", country: "NG" }, "blue");
  let node = await rtdbGet("arenaV5/rooms/4Z8XK3/players/u-blue1");
  assert.equal(node.country, "NG", "프로필 국가 NG 로 기록");

  // ② 프로필 국가 없이 다시 join 해도 기존 NG 유지(빈 값으로 덮지 않는다)
  await publishJoin(room, { id: "u-blue1", email: "blue1@example.com", nickname: "Blue1" }, "blue");
  node = await rtdbGet("arenaV5/rooms/4Z8XK3/players/u-blue1");
  assert.equal(node.country, "NG", "빈 프로필 국가로 기존 값을 지우지 않는다");

  // ③ 예전 기본값 "KR" 로 굳은 노드 — 프로필 NG 로 join 하면 NG 로 갱신
  await publishJoin(room, { id: "u-blue2", email: "blue2@example.com", nickname: "Blue2", country: "KR" }, "blue");
  node = await rtdbGet("arenaV5/rooms/4Z8XK3/players/u-blue2");
  assert.equal(node.country, "KR");
  await publishJoin(room, { id: "u-blue2", email: "blue2@example.com", nickname: "Blue2", country: "NG" }, "blue");
  node = await rtdbGet("arenaV5/rooms/4Z8XK3/players/u-blue2");
  assert.equal(node.country, "NG", "프로필과 다르면 최신 프로필 값으로 갱신");
});

test("③-4 RoomArena — 모든 publishJoin 호출이 프로필 country(myCountry())를 넘긴다", () => {
  const arena = src("components/rooms/RoomArena.jsx");
  const indexes = [...arena.matchAll(/publishJoin\(/g)].map((m) => m.index);
  assert.ok(indexes.length >= 5, `publishJoin 호출 ${indexes.length}곳`);
  for (const at of indexes) {
    const chunk = arena.slice(at, at + 600);
    assert.match(chunk, /country: myCountry\(\)/, `publishJoin 호출에 country 전달 누락: ${chunk.slice(0, 120)}`);
  }
  assert.match(arena, /const myCountry = \(\) => normalizeCountry\(dirRow\?\.country \|\| user\?\.country \|\| ""\)/);
  // CountryFlag 는 국가 코드가 비면 국기를 그리지 않는다
  const flag = src("components/profile/CountryFlag.jsx");
  assert.match(flag, /if \(!cc\) return null;/);
});

test("③-5 중계 모델 — 프로필 디렉터리 국가가 우선(예전 'KR' 노드보다 NG 프로필)", () => {
  const room = {
    id: "room-r16-1",
    code: "4Z8XK3",
    title: "한국어 1팀 vs 나이지리아 1팀",
    status: "waiting",
    format: "relay5",
    mode: "2v2",
    team_size: 2,
    language: "ko",
    relay_games: ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"],
    total_rounds: 5,
    round_index: 1,
    red_label: "한국어 1팀",
    blue_label: "나이지리아 1팀",
    red_emails: ["red1@example.com", "red2@example.com"],
    blue_emails: ["blue1@example.com", "blue2@example.com"],
  };
  const live = {
    status: "waiting",
    players: [
      { email: "red1@example.com", name: "Red1", team: "red", country: "KR", ready: true, score: 0 },
      { email: "red2@example.com", name: "Red2", team: "red", country: "KR", ready: true, score: 0 },
      { email: "blue1@example.com", name: "Blue1", team: "blue", country: "KR", ready: true, score: 0 }, // 예전 기본값 오염
      { email: "blue2@example.com", name: "Blue2", team: "blue", country: "NG", ready: true, score: 0 },
    ],
  };
  const profiles = {
    byEmail: {
      "blue1@example.com": { email: "blue1@example.com", nickname: "Blue1", country: "NG" },
      "blue2@example.com": { email: "blue2@example.com", nickname: "Blue2", country: "NG" },
      "red1@example.com": { email: "red1@example.com", nickname: "Red1", country: "KR" },
      "red2@example.com": { email: "red2@example.com", nickname: "Red2", country: "KR" },
    },
    byName: {},
  };
  const model = buildBroadcastModel({ room, scores: [], config: null, questions: [], tournaments: [], live, profiles });
  const blue1 = model.blue.players.find((p) => p.email === "blue1@example.com");
  assert.equal(blue1.country, "NG", "프로필 NG 가 노드의 낡은 KR 을 이긴다");
  assert.equal(model.blue.players.find((p) => p.email === "blue2@example.com").country, "NG");
  assert.equal(model.red.players.every((p) => p.country === "KR"), true);
});

/* ═══════════════════════════════════════════════════════════════════════
 * ① P0 — pendingScores 전역 재전송 (RoomArena 언마운트/결과 화면 이동 뒤에도 계속)
 * ═══════════════════════════════════════════════════════════════════════ */
function sampleItem(over = {}) {
  return {
    roomId: "room-1",
    roomCode: "4Z8XK3",
    email: "blue2@example.com",
    gameType: "image-click",
    roundIndex: 5,
    score: 50,
    accuracy: 100,
    combo: 1,
    elapsedMs: 11375,
    cappedElapsedMs: 11375,
    timedOut: false,
    total: 5,
    submittedAt: Date.now() - 1000,
    idemKey: "room-1:blue2@example.com:5",
    team: "blue",
    name: "Blue2",
    ...over,
  };
}

test("①-1 전역 엔진 — RoomArena 없이(언마운트 뒤) 큐에 남은 점수를 재전송하고 큐에서 지운다", async () => {
  localStore.clear();
  enqueuePendingScore(sampleItem({ roundIndex: 4 }));
  enqueuePendingScore(sampleItem({ roundIndex: 5 }));
  assert.equal(pendingScoreCount("room-1", "blue2@example.com"), 2);
  const sent = [];
  const engine = createPendingScoreFlushEngine({
    send: async (item) => {
      sent.push(item.roundIndex);
      return { ok: true };
    },
  });
  const events = [];
  const unsub = subscribePendingScoreFlush((detail) => events.push(detail));
  // (화면 컴포넌트는 하나도 마운트되어 있지 않다 — 앱 루트 전역 엔진만 존재)
  const res = await engine.flushNow();
  unsub();
  assert.deepEqual(res, { sent: 2, left: 0 });
  assert.deepEqual(sent.sort(), [4, 5]);
  assert.equal(readPendingScoreQueue().length, 0, "성공한 항목은 큐에서 지운다");
  assert.equal(events.length, 1, "구독자에게 1회 알림");
  assert.equal(events[0].sent, 2);
});

test("①-2 전역 엔진 — 재전송 실패(타임아웃)하면 큐에 남기고, 다음 기회에 성공하면 지운다", async () => {
  localStore.clear();
  enqueuePendingScore(sampleItem({ roundIndex: 5 }));
  let fail = true;
  const engine = createPendingScoreFlushEngine({
    send: async () => {
      if (fail) throw Object.assign(new Error("timeout"), { code: "timeout" });
      return { ok: true };
    },
  });
  const first = await engine.flushNow();
  assert.equal(first.sent, 0);
  assert.equal(first.left, 1);
  assert.equal(readPendingScoreQueue().length, 1, "실패 항목은 큐에 남는다");
  fail = false;
  const second = await engine.flushNow();
  assert.equal(second.sent, 1);
  assert.equal(readPendingScoreQueue().length, 0);
  engine.stop();
});

test("①-3 전역 엔진 — 영구 오류(isPermanent)는 큐에서 버린다", async () => {
  localStore.clear();
  enqueuePendingScore(sampleItem({ roundIndex: 5 }));
  const engine = createPendingScoreFlushEngine({
    send: async () => {
      throw Object.assign(new Error("forbidden"), { status: 403 });
    },
    isPermanent: (error) => Number(error?.status) === 403,
  });
  const res = await engine.flushNow();
  assert.equal(res.sent, 0);
  assert.equal(res.left, 0, "영구 오류는 재시도하지 않는다");
  assert.equal(readPendingScoreQueue().length, 0);
  engine.stop();
});

test("①-4 앱 루트 설치 — 시작 즉시 · online 이벤트 · 8초 주기가 전역 엔진을 돌린다(방 화면과 무관)", async () => {
  localStore.clear();
  enqueuePendingScore(sampleItem({ roundIndex: 4 }));
  enqueuePendingScore(sampleItem({ roundIndex: 5 }));
  // 최소 window/document 대역(EventTarget) — 설치 함수가 붙는 리스너를 실제로 발화시킨다.
  const win = new EventTarget();
  const doc = new EventTarget();
  doc.visibilityState = "visible";
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  globalThis.window = win;
  globalThis.document = doc;
  try {
    const sent = [];
    const handle = installPendingScoreAutoFlush({
      send: async (item) => {
        sent.push(item.roundIndex);
        return { ok: true };
      },
      intervalMs: 60_000,
    });
    assert.ok(handle, "설치 핸들");
    // 시작 즉시 1회 flushNow 가 비동기로 돈다
    await handle.flushNow();
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(readPendingScoreQueue().length, 0, "앱 시작 즉시 큐를 비운다");
    assert.deepEqual(sent.sort(), [4, 5]);

    // 새로 큐에 쌓인 항목 — online 이벤트로 전역 재전송(방 화면은 없다)
    enqueuePendingScore(sampleItem({ roundIndex: 4 }));
    win.dispatchEvent(new Event("online"));
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(readPendingScoreQueue().length, 0, "online 이벤트로 재전송");
    assert.equal(sent.filter((r) => r === 4).length, 2);
    handle.stop();
  } finally {
    delete globalThis.window.__blPendingScoreFlush;
    globalThis.window = prevWindow;
    globalThis.document = prevDocument;
  }
});

test("①-5 배선 확인 — main.jsx 가 전역 엔진을 설치하고, RoomArena/결과 패널이 전역 flush 를 쓴다", () => {
  assert.match(src("main.jsx"), /installPendingScoreAutoFlush\(\)/);
  const arena = src("components/rooms/RoomArena.jsx");
  assert.doesNotMatch(arena, /setInterval\(\(\) => \{\s*if \(pendingScoreCount/, "RoomArena 자체 8초 타이머 제거");
  assert.match(arena, /flushPendingScoresGlobalNow\(\)/);
  assert.match(arena, /subscribePendingScoreFlush\(\(\) => onChanged\?\.\(\)\)/);
  const panel = src("components/rooms/RoomResultPanel.jsx");
  assert.match(panel, /flushPendingScoresGlobalNow\(\)/, "결과 화면 재접속 시 재전송 트리거");
  const engine = src("lib/pendingScoreFlush.js");
  assert.match(engine, /window\.addEventListener\("online", flush\)/);
  assert.match(engine, /document\.addEventListener\("visibilitychange", onVisible\)/);
  assert.match(engine, /const stopInterval = engine\.start\(/);
  assert.match(engine, /subscribePendingScoreFlush/);
});

/* ── ① P0② — 서버: 선수 노드 roundIndex/score 불일치 확장 + finalize 불일치 마킹 ── */
test("①-6 rtbScoreMismatchOf — BLUE-2(제출 240 vs GameScore 140) 불일치를 잡는다 · 정상 선수는 0건", () => {
  const rows = [
    { player_email: "blue2@example.com", team: "blue", round_index: 1, score: 40 },
    { player_email: "blue2@example.com", team: "blue", round_index: 2, score: 50 },
    { player_email: "blue2@example.com", team: "blue", round_index: 3, score: 50 },
    { player_email: "blue1@example.com", team: "blue", round_index: 1, score: 30 },
    { player_email: "blue1@example.com", team: "blue", round_index: 2, score: 50 },
    { player_email: "blue1@example.com", team: "blue", round_index: 3, score: 50 },
    { player_email: "red1@example.com", team: "red", round_index: 5, score: 200 },
  ];
  const t0 = Date.now();
  const players = [
    { email: "blue2@example.com", status: "submitted", score: 240, roundIndex: 5, roundScore: 50, lastSeen: t0 },
    // 확정 시점 BLUE-1: R4 진행 중(roundScore 50) — 제출 상태는 아님, node score 130 == GameScore 합
    { email: "blue1@example.com", status: "playing", score: 130, roundIndex: 4, roundScore: 50, lastSeen: t0 },
    { email: "red1@example.com", status: "submitted", score: 200, roundIndex: 5, roundScore: 50, lastSeen: t0 },
  ];
  const mismatch = rtbScoreMismatchOf(rows, players);
  const blue2 = mismatch.find((m) => m.player_email === "blue2@example.com");
  assert.ok(blue2, "BLUE-2 불일치 검출");
  assert.equal(blue2.node_score, 240);
  assert.equal(blue2.saved_sum, 140);
  assert.equal(blue2.saved_rounds, 3);
  assert.ok(blue2.reasons.includes("score_gap"), "score_gap");
  assert.ok(blue2.reasons.includes("missing_round_row"), "roundIndex 5 행 없음");
  // 확정 시점 "submitted 인데 GameScore 가 비어 있는 선수" 필터(finialize 마킹 대상)
  const submittedMismatch = mismatch.filter((m) => m.status === "submitted" || m.reasons.includes("submitted_without_gamescore"));
  assert.deepEqual(submittedMismatch.map((m) => m.player_email), ["blue2@example.com"], "BLUE-1(진행 중)은 마킹 대상 아님");
  // 정상 선수(RED-1)는 불일치 없음
  assert.equal(mismatch.some((m) => m.player_email === "red1@example.com"), false);
  // 제출 상태인데 행이 하나도 없는 선수
  const empty = rtbScoreMismatchOf([], [{ email: "x@example.com", status: "submitted", score: 50, roundIndex: 1 }]);
  assert.equal(empty[0].reasons.includes("submitted_without_gamescore"), true);
});

async function seedLiveRoom(base44) {
  const admin = base44.asServiceRole;
  await admin.entities.Tournament.create({ id: "t-r16", name: "R16-1 재현 대회", status: "live" });
  const room = await admin.entities.MatchRoom.create({
    id: "room-r16",
    code: "R16FIX",
    title: "한국어 1팀 vs 나이지리아 1팀",
    status: "live",
    format: "relay5",
    mode: "2v2",
    team_size: 2,
    language: "ko",
    difficulty: "beginner",
    questions_per_game: 5,
    relay_games: ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"],
    total_rounds: 5,
    round_index: 1,
    host_email: "red1@example.com",
    red_label: "한국어 1팀",
    blue_label: "나이지리아 1팀",
    red_names: ["Red1", "Red2"],
    blue_names: ["Blue1", "Blue2"],
    red_emails: ["red1@example.com", "red2@example.com"],
    blue_emails: ["blue1@example.com", "blue2@example.com"],
    red_score: 450,
    blue_score: 140,
    tournament_id: "t-r16",
    bracket_match_id: "room-r16__R16-1",
  });
  const match = await admin.entities.BracketMatch.create({
    id: "room-r16__R16-1",
    tournament_id: "t-r16",
    match_key: "R16-1",
    stage_key: "R16",
    round: 1,
    team_a: "한국어 1팀",
    team_b: "나이지리아 1팀",
    players_a: ["Red1", "Red2"],
    players_b: ["Blue1", "Blue2"],
    scores_a: [200, 250],
    scores_b: [140, 140],
    team_score_a: 450,
    team_score_b: 140,
    winner: "",
    status: "live",
    result: "",
  });
  // GameScore: RED 전원 5라운드 450 · BLUE-2 는 R1~R3 만 140 (R4·R5 는 미저장 — R16-1 사고 재현)
  const gs = admin.entities.GameScore;
  let n = 0;
  const put = async (email, team, round, score, extra = {}) => {
    n += 1;
    await gs.setMerge(`gs_room-r16_${email.replace(/[^a-z0-9]/g, "_")}_${round}`, {
      room_id: "room-r16",
      room_code: "R16FIX",
      tournament_id: "t-r16",
      player_email: email,
      player_name: email,
      team,
      round_index: round,
      game_type: ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"][round - 1],
      score,
      accuracy: 100,
      elapsed_ms: 20000,
      ...extra,
    });
    return n;
  };
  for (let r = 1; r <= 5; r += 1) await put("red1@example.com", "red", r, 40, r === 1 ? { timed_out: true, capped_elapsed_ms: 90000 } : {});
  for (let r = 1; r <= 5; r += 1) await put("red2@example.com", "red", r, 50);
  await put("blue1@example.com", "blue", 1, 30);
  await put("blue2@example.com", "blue", 1, 40);
  await put("blue2@example.com", "blue", 2, 50);
  await put("blue2@example.com", "blue", 3, 50);
  return { room, match };
}

test("①-7 finishRoomFor — 제출 상태인데 GameScore 가 비어 있는 선수 있으면 불일치 경고·재시도 마킹(finalize_mismatch·rescore_pending) · 이후 late_reconcile 로 해제", async () => {
  localStore.clear();
  const base44 = makeBase44();
  const { room } = await seedLiveRoom(base44);
  const admin = base44.asServiceRole;
  // RTDB 선수 노드(폰이 스스로 기록한 값) — BLUE-2: submitted·score 240·roundIndex 5 (R4·R5 미저장)
  const setPlayer = async (uid, value) => {
    const tree = JSON.parse(localStorage.getItem("bl.rtdb.v1") || '{"arenaV5":{}}');
    tree.arenaV5.rooms = tree.arenaV5.rooms || {};
    tree.arenaV5.rooms.R16FIX = tree.arenaV5.rooms.R16FIX || {};
    tree.arenaV5.rooms.R16FIX.players = tree.arenaV5.rooms.R16FIX.players || {};
    tree.arenaV5.rooms.R16FIX.players[uid] = value;
    localStorage.setItem("bl.rtdb.v1", JSON.stringify(tree));
  };
  const nowMs = Date.now();
  await setPlayer("u-red1", { email: "red1@example.com", status: "submitted", score: 200, roundIndex: 5, roundScore: 40, lastSeen: nowMs });
  await setPlayer("u-red2", { email: "red2@example.com", status: "submitted", score: 250, roundIndex: 5, roundScore: 50, lastSeen: nowMs });
  await setPlayer("u-blue1", { email: "blue1@example.com", status: "playing", score: 30, roundIndex: 2, roundScore: 0, lastSeen: nowMs });
  await setPlayer("u-blue2", { email: "blue2@example.com", status: "submitted", score: 240, roundIndex: 5, roundScore: 50, lastSeen: nowMs });

  const finished = await finishRoomFor(base44, { email: "red1@example.com", role: "admin" }, { roomId: room.id });
  assert.equal(finished.room.status, "finished");
  assert.equal(finished.room.red_score, 450);
  assert.equal(finished.room.blue_score, 170, "BLUE = blue1 R1 30 + blue2 R1~R3 140");
  assert.equal(finished.room.rescore_pending, true, "재시도 마킹");
  assert.ok(finished.room.finalize_mismatch, "불일치 기록");
  assert.equal(finished.room.finalize_mismatch.count, 1);
  assert.equal(finished.room.finalize_mismatch.players[0].player_email, "blue2@example.com");
  assert.ok(finished.room.finalize_mismatch.players[0].reasons.includes("score_gap"));
  // 감사 로그(score.finalize_mismatch) — 관제탑·운영진 확인용
  const logs = (await admin.entities.AuditLog.filter({ action: "score.finalize_mismatch" })).items || [];
  assert.equal(logs.length, 1, "불일치 경고 감사 로그 1건");

  // 확정 뒤 BLUE-2 R4·R5 지연 도착(구제 창 안) → late_reconcile 로 반영되고 불일치가 해소되면 rescore_pending 해제
  const late4 = await submitRoomScore(base44, { email: "blue2@example.com", full_name: "Blue2" }, {
    roomId: room.id, gameType: "verb-typing", score: 50, accuracy: 100, combo: 1, roundIndex: 4,
    elapsedMs: 41234, cappedElapsedMs: 13250, timedOut: false, submittedAt: nowMs - 8000, total: 5,
  });
  assert.equal(late4.lateReconciled, true);
  const late5 = await submitRoomScore(base44, { email: "blue2@example.com", full_name: "Blue2" }, {
    roomId: room.id, gameType: "image-click", score: 50, accuracy: 100, combo: 1, roundIndex: 5,
    elapsedMs: 11375, cappedElapsedMs: 11375, timedOut: false, submittedAt: nowMs - 7000, total: 5,
  });
  assert.equal(late5.lateReconciled, true);
  const after = await admin.entities.MatchRoom.get(room.id);
  assert.equal(after.blue_score, 270, "BLUE 170 + R4 50 + R5 50 = 270 반영");
  assert.equal(after.rescore_pending, false, "불일치 해소 → 재시도 마킹 해제");
});

test("①-8 startRoomRoundFor — 라운드 시작 시 BracketMatch.status = live (관제탑 '준비' 배지 원인 제거)", async () => {
  localStore.clear();
  const base44 = makeBase44();
  const admin = base44.asServiceRole;
  await admin.entities.Tournament.create({ id: "t-badge", name: "배지 동기화 대회", status: "live" });
  await admin.entities.MatchRoom.create({
    id: "room-badge", code: "BDG123", status: "ready", game_type: "typing", round_index: 1,
    tournament_id: "t-badge", bracket_match_id: "match-badge",
  });
  await admin.entities.BracketMatch.create({ id: "match-badge", tournament_id: "t-badge", status: "ready", match_key: "R16-1" });
  await startRoomRoundFor(base44, { roomId: "room-badge", gameType: "typing", roundIndex: 1 });
  const match = await admin.entities.BracketMatch.get("match-badge");
  assert.equal(match.status, "live");
  // 이미 종료된 경기는 그대로
  await admin.entities.BracketMatch.update("match-badge", { status: "finished" });
  await admin.entities.MatchRoom.update("room-badge", { status: "ready" });
  await startRoomRoundFor(base44, { roomId: "room-badge", gameType: "typing", roundIndex: 1 });
  assert.equal((await admin.entities.BracketMatch.get("match-badge")).status, "finished", "종료 경기는 건드리지 않는다");
});

/* ═══════════════════════════════════════════════════════════════════════
 * ④ P1 — 라운드 소요시간 동일 캡 버그 · timed_out "(시간 초과)" 배지
 * ═══════════════════════════════════════════════════════════════════════ */
test("④-1 roundElapsedOf — 기록용 elapsedMs 는 실제 경과(raw) · 캡은 cappedElapsedMs 에만 · timedOut 보존", () => {
  // R16-1 R2 문장 배열: 라운드 상한 20833+2000=22833 — 선수마다 실제 경과가 달랐다(23900 / 41400)
  const a = roundElapsedOf({ rawElapsed: 23900, roundLimitMs: 20833, gameId: "sentence-order" });
  const b = roundElapsedOf({ rawElapsed: 41400, roundLimitMs: 20833, gameId: "sentence-order" });
  assert.equal(a.elapsedMs, 23900, "실제 경과 그대로");
  assert.equal(b.elapsedMs, 41400, "캡으로 깎지 않는다");
  assert.notEqual(a.elapsedMs, b.elapsedMs, "선수마다 다른 값");
  assert.equal(a.cappedElapsedMs, 22833, "상한 캡은 별도 필드에 보존");
  assert.equal(b.cappedElapsedMs, 22833);
  assert.equal(a.timedOut, false);
  // R1 타이핑 90초 만료 — raw 90168 ≈ 90초
  const c = roundElapsedOf({ rawElapsed: 90168, roundLimitMs: 90000, gameId: "typing", timedOut: true });
  assert.equal(c.elapsedMs, 90168);
  assert.equal(c.cappedElapsedMs, 90168, "상한(92000)보다 짧은 실제 값은 그대로");
  assert.equal(c.timedOut, true, "시간 만료 자동 제출 표시");
  // 싹 정리 스피드는 게임 값 그대로(60초 상한)
  const tidy = roundElapsedOf({ rawElapsed: 59000, roundLimitMs: 60000, gameId: "tidy-speed", resultElapsedMs: 100 });
  assert.equal(tidy.elapsedMs, 100);
});

test("④-2 buildScoreSheet — timed_out 행이 있는 라운드에 timedOut 표시(기록지 '(시간 초과)' 배지 근거)", () => {
  const rows = [
    { player_email: "red1@example.com", team: "red", round_index: 1, score: 40, elapsed_ms: 90168, accuracy: 100, timed_out: true },
    { player_email: "blue1@example.com", team: "blue", round_index: 1, score: 30, elapsed_ms: 12500, accuracy: 100 },
    { player_email: "blue2@example.com", team: "blue", round_index: 2, score: 50, elapsed_ms: 41400, accuracy: 100, timed_out: false },
  ];
  const sheet = buildScoreSheet({
    rows,
    lineup: ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"],
    relay: true,
  });
  assert.equal(sheet.rounds[0].red.timedOut, true, "RED R1 시간 초과");
  assert.equal(sheet.rounds[0].blue.timedOut, false, "BLUE R1 정상 제출");
  assert.equal(sheet.rounds[0].red.ms, 90168, "기록지 시간은 실제 경과");
  assert.equal(sheet.rounds[1].blue.ms, 41400, "캡(22833) 아닌 실제 경과 41.4초");
  assert.equal(sheet.rounds[1].blue.timedOut, false);
});

test("④-3 소스 확인 — RoomArena 이 roundElapsedOf 로 실제 경과를 저장하고, 기록지 두 곳이 (시간 초과) 배지를 그린다", () => {
  const arena = src("components/rooms/RoomArena.jsx");
  assert.match(arena, /roundElapsedOf\(\{/);
  assert.match(arena, /cappedElapsedMs,/);
  assert.match(arena, /timedOut: result\.timedOut === true/);
  assert.doesNotMatch(arena, /Math\.min\(rawElapsed, roundMsOf\(playedGame \|\| gameForStart\) \+ 2000\)/, "예전 캡 공식 제거");
  const victory = src("components/broadcast/BroadcastVictoryOverlay.jsx");
  assert.match(victory, /\(시간 초과\)/);
  assert.match(victory, /timeout-badge-/);
  const panel = src("components/rooms/RoomResultPanel.jsx");
  assert.match(panel, /\(시간 초과\)/);
  assert.match(panel, /timeout-badge-/);
  const typing = src("components/games/TypingBattle.jsx");
  assert.match(typing, /timedOut: timedOut === true/);
  assert.match(typing, /if \(timeLeft <= 0\) finish\(true\)/, "타이머 만료 자동 제출 = timedOut");
  // 서버: submitScore validator · submitRoomScore · submitLateScore 모두 새 필드를 보존
  const fns = src("lib/server-fns.js");
  assert.match(fns, /cappedElapsedMs: z\.number\(\)\.min\(0\)\.max\(3600000\)\.optional\(\)/);
  assert.match(fns, /timedOut: z\.boolean\(\)\.optional\(\)/);
  const server = src("lib/arena.server.js");
  assert.match(server, /capped_elapsed_ms: cappedElapsedMs/);
  assert.match(server, /timed_out: true/);
});

/* ═══════════════════════════════════════════════════════════════════════
 * ⑥⑦ P2 — 관제탑 배지 · 중계 상단 '선두(RN) 기준' 배지
 * ═══════════════════════════════════════════════════════════════════════ */
test("⑥-1 controlMatchBadge — 방이 live 인데 대진표가 ready 면 '진행중' · 봇 자동 경기는 '종료 (봇 자동)'", () => {
  // R16-1 사고: BracketMatch.status 'ready' + 방(라이브) → 진행중
  const live = controlMatchBadge({ match: { status: "ready" }, room: { status: "live" } });
  assert.equal(live.key, "live");
  assert.equal(live.label, "진행중");
  assert.equal(live.live, true);
  const countdown = controlMatchBadge({ match: { status: "ready" }, room: { status: "countdown" } });
  assert.equal(countdown.label, "진행중");
  // 아직 방이 대기면 준비
  assert.equal(controlMatchBadge({ match: { status: "ready" }, room: { status: "waiting" } }).label, "준비");
  // 사람 경기 종료
  const done = controlMatchBadge({ match: { status: "finished", result: "NORMAL", decided_by: "auto" }, room: { status: "finished" }, botMatch: false });
  assert.equal(done.label, "종료");
  // 봇 자동 경기 종료
  const bot = controlMatchBadge({ match: { status: "finished", result: "NORMAL", decided_by: "auto" }, room: { status: "finished" }, botMatch: true });
  assert.equal(bot.label, "종료 (봇 자동)");
  assert.equal(bot.done, true);
  // 진행중(대진표가 직접 live)
  assert.equal(controlMatchBadge({ match: { status: "live" } }).label, "진행중");
  assert.equal(controlMatchBadge({ match: { status: "void" } }).label, "무효");
  // ControlTower 가 배지 헬퍼를 쓴다
  const tower = src("components/admin/ControlTower.jsx");
  assert.match(tower, /controlMatchBadge\(\{ match, room, botMatch \}\)/);
  assert.match(tower, /badge\.label/);
});

test("⑦-1 중계 모델 questionBasis — relay5 에서 상단 문제가 '가장 앞선 선수(선두)' 라운드 스냅샷임을 알려 준다", () => {
  const room = {
    id: "room-live",
    code: "4Z8XK3",
    title: "한국어 1팀 vs 나이지리아 1팀",
    status: "live",
    format: "relay5",
    mode: "2v2",
    team_size: 2,
    language: "ko",
    relay_games: ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"],
    total_rounds: 5,
    round_index: 1,
    red_label: "한국어 1팀",
    blue_label: "나이지리아 1팀",
    red_emails: ["red1@example.com", "red2@example.com"],
    blue_emails: ["blue1@example.com", "blue2@example.com"],
  };
  const live = {
    status: "live",
    players: [
      {
        email: "red1@example.com", name: "Red1", team: "red", status: "playing", roundIndex: 5, score: 150,
        liveView: { gameId: "image-click", roundIndex: 5, prompt: "개", options: ["개", "고양이", "물고기", "새"], questionIndex: 0, totalQuestions: 5, score: 0, at: Date.now() },
      },
      {
        email: "red2@example.com", name: "Red2", team: "red", status: "playing", roundIndex: 2, score: 50,
        liveView: { gameId: "sentence-order", roundIndex: 2, prompt: "오늘 날씨가 정말 좋아요", options: ["오늘", "날씨가", "정말", "좋아요"], questionIndex: 0, totalQuestions: 5, score: 0, at: Date.now() },
      },
      { email: "blue1@example.com", name: "Blue1", team: "blue", status: "playing", roundIndex: 2, score: 30, liveView: null },
    ],
  };
  const model = buildBroadcastModel({ room, scores: [], config: null, questions: [], tournaments: [], live, profiles: { byEmail: {}, byName: {} } });
  assert.ok(model.questionBasis, "questionBasis 존재");
  assert.equal(model.questionBasis.round, 5, "가장 앞선 라운드(R5) 기준");
  assert.equal(model.questionBasis.name, "Red1");
  assert.equal(model.gameId, "image-click");
  assert.deepEqual(model.question.options, ["개", "고양이", "물고기", "새"]);
  // 단판 경기(single)는 기준 배지 없음
  const single = buildBroadcastModel({
    room: { ...room, format: "single", relay_games: [], game_type: "typing" },
    scores: [], config: null, questions: [], tournaments: [], live, profiles: { byEmail: {}, byName: {} },
  });
  assert.equal(single.questionBasis, null, "relay5 가 아니면 배지 없음");
  // BroadcastQuestion 이 배지를 그린다 + 보기 배지 LETTERS 에도 data-no-i18n
  const q = src("components/broadcast/BroadcastQuestion.jsx");
  assert.match(q, /data-testid="question-basis-badge"/);
  assert.match(q, /선두\(R\$\{model\.questionBasis\.round\}\) 기준/);
  assert.match(q, /<span data-no-i18n className="grid h-6 w-6 shrink-0 place-items-center rounded-md border border-amber-200\/40/);
});

test("⑧ SW_VERSION — 2026-12-30-r16fix.1 로 범프", () => {
  const sw = src("../public/sw.js");
  assert.match(sw, /const SW_VERSION = "(?:2026-12-30-r16fix\.\d+|2026-12-31-muse\d+\.\d+|2027-01-01-(?:audit|dwell)\d*\.\d+)";/);
});
