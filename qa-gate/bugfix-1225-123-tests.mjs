// 2026-12-25 — 12/25 2차 1:1 300명 대회에서 확인된 3건 버그 수리 회귀 테스트
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/bugfix-1225-123-tests.mjs
//
// ① 진출(승격) red/blue ↔ team_a/team_b 매핑 — 1:1 · 2:2 · 3:3 · 방 라벨 정상/뒤집힘 모두
//    (DGWJYL R16-7: 방 red=쑤니/blue=봇009, 늦은 점수로 승자가 쑤니로 뒤집혔는데 QF-2 에 패자 봇009 가 남은 사고)
//    + 사람 vs 봇 조기 정산이 RTDB 라이브 점수를 합쳐 계산하는지(30:200 오판 재발 방지)
// ② /mypage 히어로 — 16강 승리 후 8강 대기 중에도 "예선 완료" 로 되돌아가지 않는다
//    + 캐시 무효(fresh) + 끝난 방 입장 버튼 차단
// ③ 대회 상세의 노란 3:3 방탈출 팀전 배너 — 1:1·2:2 에서 숨김, 3:3 에서만 표시
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const localStore = new Map();
globalThis.localStorage = {
  getItem: (key) => (localStore.has(key) ? localStore.get(key) : null),
  setItem: (key, value) => localStore.set(key, String(value)),
  removeItem: (key) => localStore.delete(key),
};

const {
  sameTeam,
  roomSideForSlot,
  slotForRoomSide,
  roomSideForTeam,
  resolveWinnerTeam,
  promotionPatch,
  thirdPlacePatch,
} = await import("@/lib/bracketPromotion");
const { reportMatchScoreFor, recordMatchResultFor, reconcilePromotionFor } = await import("@/lib/tournament.server");
const { reconcileRoom } = await import("@/lib/arena.server");
const { runTournamentSchedulerFor } = await import("@/lib/tournamentScheduler.server");
const { rtdbUpdate } = await import("@/lib/firebase");
const { buildTournamentHero } = await import("@/lib/tournamentHero");
const { myTournamentHeroFor } = await import("@/lib/tournament.server");
const { showEscapeEventBannerFor } = await import("@/lib/escapeEvent");

/* ── 인메모리 base44 (Firestore 엔티티 대역) ─────────────────────────────── */
function makeBase44() {
  const collections = new Map();
  let seq = 0;
  const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
  const cmp = (a, b) => {
    if (typeof a === "number" && typeof b === "number") return a - b;
    return String(a ?? "").localeCompare(String(b ?? ""));
  };
  const matchQuery = (doc, query) =>
    Object.entries(query || {}).every(([k, v]) => {
      if (v && typeof v === "object" && !Array.isArray(v)) {
        if ("$gte" in v) return String(doc[k] ?? "") >= String(v.$gte);
        return false;
      }
      return doc[k] === v;
    });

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
        const doc = { created_date: new Date().toISOString(), ...clone(data), id };
        map.set(id, doc);
        return clone(doc);
      },
      async bulkCreate(list) {
        const out = [];
        for (const row of list || []) out.push(await api.create(row));
        return out;
      },
      async update(id, patch) {
        const doc = map.get(String(id));
        if (!doc) throw new Error(`${name}.update: not found ${id}`);
        Object.assign(doc, clone(patch));
        return clone(doc);
      },
      async bulkUpdate(patches) {
        const out = [];
        for (const patch of patches || []) out.push(await api.update(patch.id, patch));
        return out;
      },
      async updateMany(query, { $set } = {}) {
        for (const doc of map.values()) {
          if (matchQuery(doc, query)) Object.assign(doc, clone($set || {}));
        }
        return true;
      },
      async updateIf(id, guard, patch) {
        const doc = map.get(String(id));
        if (!doc || !guard(clone(doc))) return { applied: false, current: doc ? clone(doc) : null };
        const next = typeof patch === "function" ? patch(clone(doc)) : patch || {};
        Object.assign(doc, clone(next));
        return { applied: true, current: clone(doc) };
      },
      async setMerge(id, data) {
        const key = String(id);
        const prev = map.get(key) || { id: key };
        const doc = { ...prev, ...clone(data), id: key };
        map.set(key, doc);
        return clone(doc);
      },
      async delete(id) {
        map.delete(String(id));
        return true;
      },
      async deleteMany(query) {
        for (const [id, doc] of [...map.entries()]) if (matchQuery(doc, query)) map.delete(id);
        return true;
      },
      async filter(query = {}, opts = {}) {
        let rows = [...map.values()].filter((doc) => matchQuery(doc, query));
        if (opts.sort) {
          const desc = String(opts.sort).startsWith("-");
          const key = String(opts.sort).replace(/^[-+]/, "");
          rows.sort((a, b) => (desc ? -1 : 1) * cmp(a[key], b[key]));
        }
        if (opts.limit) rows = rows.slice(0, opts.limit);
        return { items: clone(rows) };
      },
      async list(opts = {}) {
        let rows = [...map.values()];
        if (opts.sort) {
          const desc = String(opts.sort).startsWith("-");
          const key = String(opts.sort).replace(/^[-+]/, "");
          rows.sort((a, b) => (desc ? -1 : 1) * cmp(a[key], b[key]));
        }
        if (opts.limit) rows = rows.slice(0, opts.limit);
        return { items: clone(rows) };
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

const RELAY = ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"];
const iso = (msOffset = 0) => new Date(Date.now() + msOffset).toISOString();

/* ═══════════════════════════════════════════════════════════════════════
 * ① 진출 red/blue ↔ team_a/team_b 매핑
 * ═══════════════════════════════════════════════════════════════════════ */

test("①-a 방 라벨↔대진표 슬롯: 정상(red=team_a)·뒤집힘(red=team_b) 모두 이름으로 맞춘다", () => {
  const match = { team_a: "쑤니", team_b: "봇009" };
  const normal = { red_label: "쑤니", blue_label: "봇009" };
  assert.equal(roomSideForSlot(normal, match, "a"), "red");
  assert.equal(roomSideForSlot(normal, match, "b"), "blue");
  assert.equal(slotForRoomSide(normal, match, "red"), "a");
  assert.equal(slotForRoomSide(normal, match, "blue"), "b");
  assert.equal(roomSideForTeam(normal, "쑤니"), "red");

  const inverted = { red_label: "봇009", blue_label: "쑤니" };
  assert.equal(roomSideForSlot(inverted, match, "a"), "blue");
  assert.equal(roomSideForSlot(inverted, match, "b"), "red");
  assert.equal(slotForRoomSide(inverted, match, "red"), "b");
  assert.equal(slotForRoomSide(inverted, match, "blue"), "a");
  assert.equal(roomSideForTeam(inverted, "쑤니"), "blue");

  // 라벨이 비거나 오래됐으면 기존 기본값(a=red, b=blue)으로 안전하게 돌아간다.
  assert.equal(roomSideForSlot({}, match, "a"), "red");
  assert.equal(roomSideForSlot({}, match, "b"), "blue");
  assert.equal(roomSideForSlot({ red_label: "쑤니" }, match, "b"), "blue");

  // 승자 팀 이름은 방 진영 라벨 → 대진표 슬롯 순으로 확정한다.
  assert.equal(resolveWinnerTeam({ match, room: normal, winnerRoomSide: "red" }), "쑤니");
  assert.equal(resolveWinnerTeam({ match, room: normal, winnerRoomSide: "blue" }), "봇009");
  assert.equal(resolveWinnerTeam({ match, room: inverted, winnerRoomSide: "blue" }), "쑤니");
  assert.equal(resolveWinnerTeam({ match, room: inverted, winnerRoomSide: "red" }), "봇009");
  // 이름이 직접 들어오면 그 이름이 최우선.
  assert.equal(resolveWinnerTeam({ match, winnerTeam: "쑤니", winnerSlot: "b" }), "쑤니");
  assert.equal(sameTeam(" 쑤니 ", "쑤니"), true);
});

test("①-b promotionPatch: 빈 슬롯·잘못 올라간 패자는 승자로, 낯선 팀은 건드리지 않는다", () => {
  const match = { team_a: "쑤니", team_b: "봇009", players_a: ["쑤니"], players_b: ["봇009"], next_slot: "b" };
  const emptyNext = { status: "pending", team_a: "봇013", team_b: "" };
  const p1 = promotionPatch({ match, nextMatch: emptyNext, winnerTeam: "쑤니", loserTeam: "봇009" });
  assert.deepEqual(p1.patch, { team_b: "쑤니", players_b: ["쑤니"], status: "scheduled" });

  // 패자가 잘못 앉아 있는 슬롯은 승자로 바꾼다.
  const wrongNext = { status: "scheduled", team_a: "봇013", team_b: "봇009", players_b: ["봇009"] };
  const p2 = promotionPatch({ match, nextMatch: wrongNext, winnerTeam: "쑤니", loserTeam: "봇009" });
  assert.equal(p2.patch.team_b, "쑤니");
  assert.deepEqual(p2.patch.players_b, ["쑤니"]);
  assert.equal(p2.patch.status, undefined, "이미 양쪽이 차 있으면 상태는 그대로");

  // 이미 승자가 있으면 손대지 않는다.
  assert.equal(
    promotionPatch({ match, nextMatch: { status: "scheduled", team_a: "봇013", team_b: "쑤니" }, winnerTeam: "쑤니", loserTeam: "봇009" }),
    null,
  );
  // 낯선 팀(운영진 수동 배정)은 건드리지 않는다.
  assert.equal(
    promotionPatch({ match, nextMatch: { status: "scheduled", team_a: "봇013", team_b: "운영진팀" }, winnerTeam: "쑤니", loserTeam: "봇009" }),
    null,
  );
  // 끝난 다음 경기는 건드리지 않는다.
  assert.equal(
    promotionPatch({ match, nextMatch: { status: "finished", team_a: "봇013", team_b: "봇009" }, winnerTeam: "쑤니", loserTeam: "봇009" }),
    null,
  );

  // 4강 패자 → 3·4위전: 이전 패자(뒤집힌 승자)가 앉아 있으면 새 패자로 바꾼다.
  const sf = { match_key: "SF-1", team_a: "쑤니", team_b: "봇012", players_a: ["쑤니"], players_b: ["봇012"] };
  const wrongThird = { status: "scheduled", team_a: "쑤니", team_b: "봇004", players_a: ["쑤니"] };
  const p3 = thirdPlacePatch({ match: sf, thirdMatch: wrongThird, winnerTeam: "쑤니", loserTeam: "봇012" });
  assert.equal(p3.slot, "a");
  assert.deepEqual(p3.patch, { team_a: "봇012", players_a: ["봇012"] });
  // SF-2 는 3·4위전 b 슬롯.
  const sf2 = { match_key: "SF-2", team_a: "쑤니", team_b: "봇004", players_a: ["쑤니"], players_b: ["봇004"] };
  const p4 = thirdPlacePatch({ match: sf2, thirdMatch: { status: "pending", team_a: "", team_b: "" }, winnerTeam: "쑤니", loserTeam: "봇004" });
  assert.equal(p4.slot, "b");
  assert.deepEqual(p4.patch, { team_b: "봇004", players_b: ["봇004"] });
});

// 2:2 · 3:3 · 1:1 공통 — 방 라벨이 뒤집혀 있어도(red=team_b) 운영진 점수 확정이 올바른 팀을 올린다.
const MODES = [
  { mode: "1v1", size: 1, teamA: "쑤니", teamB: "봇009", playersA: ["쑤니"], playersB: ["봇009"], scoresA: [50], scoresB: [30] },
  { mode: "2v2", size: 2, teamA: "말랑팀", teamB: "봇팀", playersA: ["말랑", "수아"], playersB: ["봇1", "봇2"], scoresA: [50, 40], scoresB: [30, 20] },
  { mode: "3v3", size: 3, teamA: "드래곤", teamB: "타이거", playersA: ["가", "나", "다"], playersB: ["라", "마", "바"], scoresA: [50, 50, 40], scoresB: [30, 30, 20] },
];

for (const spec of MODES) {
  test(`①-c ${spec.mode} 방 라벨 뒤집힘(red=${spec.teamB})인데 ${spec.teamA} 가 이기면 — 방 winner=blue·다음 라운드 ${spec.teamA} · 3·4위전 슬롯 정상`, async () => {
    const base44 = makeBase44();
    const admin = base44.asServiceRole;
    const TID = `t-${spec.mode}-inv`;
    await admin.entities.Tournament.create({
      id: TID,
      name: `[QA] ${spec.mode} 뒤집힌 방`,
      pipeline: "team_bracket",
      mode: spec.mode,
      size: 4,
      status: "live",
      language: "ko",
      format: "relay5",
      relay_games: RELAY,
      questions_per_game: 5,
      walkover_grace_minutes: 5,
      teams: [spec.teamA, spec.teamB, "상대팀", "다른팀"],
      team_rosters: [spec.teamA, spec.teamB].map((label) => ({
        label,
        members: [(label === spec.teamA ? spec.playersA : spec.playersB)].flat().map((name, i) => ({
          name,
          email: `${label === spec.teamA ? "a" : "b"}${i}@test.local`,
          joined: true,
        })),
      })),
      champion: "",
    });
    await admin.entities.TournamentStage.bulkCreate([
      { tournament_id: TID, key: "ENTRY", order: 1, status: "CONFIRMED" },
      { tournament_id: TID, key: "QUALIFIER", order: 2, status: "CONFIRMED" },
      { tournament_id: TID, key: "SF", order: 5, status: "IN_PROGRESS", open_at: iso(-600000) },
      { tournament_id: TID, key: "FINAL", order: 6, status: "LOCKED", open_at: iso(600000) },
    ]);
    const sf1 = await admin.entities.BracketMatch.create({
      id: `${TID}__SF-1`,
      tournament_id: TID,
      match_key: "SF-1",
      stage_key: "SF",
      round: 1,
      round_label: "4강",
      team_a: spec.teamA,
      team_b: spec.teamB,
      players_a: spec.playersA,
      players_b: spec.playersB,
      status: "ready",
      winner: "",
      next_match_key: "FINAL-1",
      next_slot: "a",
      scheduled_at: iso(-600000),
    });
    await admin.entities.BracketMatch.create({
      id: `${TID}__FINAL-1`,
      tournament_id: TID,
      match_key: "FINAL-1",
      stage_key: "FINAL",
      round: 2,
      round_label: "결승",
      team_a: "",
      team_b: "",
      players_a: [],
      players_b: [],
      status: "pending",
      winner: "",
      next_match_key: "",
    });
    await admin.entities.BracketMatch.create({
      id: `${TID}__SF3-1`,
      tournament_id: TID,
      match_key: "SF3-1",
      stage_key: "SF",
      round: 1,
      round_label: "3·4위전",
      team_a: "",
      team_b: "",
      players_a: [],
      players_b: [],
      status: "pending",
      winner: "",
    });
    // 방: 라벨이 뒤집혀 있다 — red = team_b(봇), blue = team_a(사람 팀)
    const room = await admin.entities.MatchRoom.create({
      id: `room-${TID}`,
      code: "INVM01",
      title: "뒤집힌 방",
      mode: spec.mode,
      team_size: spec.size,
      format: "relay5",
      relay_games: RELAY,
      questions_per_game: 5,
      language: "ko",
      difficulty: "beginner",
      status: "ready",
      red_label: spec.teamB,
      blue_label: spec.teamA,
      red_names: spec.playersB,
      blue_names: spec.playersA,
      red_emails: spec.playersB.map((_, i) => `b${i}@test.local`),
      blue_emails: spec.playersA.map((_, i) => `a${i}@test.local`),
      red_score: 0,
      blue_score: 0,
      tournament_id: TID,
      bracket_match_id: sf1.id,
    });
    await admin.entities.BracketMatch.update(sf1.id, { room_id: room.id, room_code: room.code });

    await reportMatchScoreFor(base44, { email: "admin@battlelingo.app", role: "admin" }, {
      matchId: sf1.id,
      scoresA: spec.scoresA,
      scoresB: spec.scoresB,
    });

    const done = await admin.entities.BracketMatch.get(sf1.id);
    assert.equal(done.status, "finished");
    assert.equal(done.winner, spec.teamA, "승자는 team_a 이름");
    assert.equal(done.team_score_a, spec.scoresA.reduce((a, b) => a + b, 0));
    assert.equal(done.team_score_b, spec.scoresB.reduce((a, b) => a + b, 0));

    const roomAfter = await admin.entities.MatchRoom.get(room.id);
    assert.equal(roomAfter.winner, "blue", "사람 팀은 방의 blue 진영 — winner=blue");
    assert.equal(roomAfter.red_score, spec.scoresB.reduce((a, b) => a + b, 0), "red_score 는 red(봇) 점수");
    assert.equal(roomAfter.blue_score, spec.scoresA.reduce((a, b) => a + b, 0), "blue_score 는 blue(사람) 점수");

    const final = await admin.entities.BracketMatch.get(`${TID}__FINAL-1`);
    assert.equal(final.team_a, spec.teamA, "결승 a 슬롯 = 승자");
    assert.deepEqual(final.players_a, spec.playersA);
    const third = await admin.entities.BracketMatch.get(`${TID}__SF3-1`);
    assert.equal(third.team_a, spec.teamB, "3·4위전 a 슬롯 = 패자");
    assert.deepEqual(third.players_a, spec.playersB);
  });
}

test("①-d recordMatchResultFor: winnerTeam 이름으로 올린다 — 3:3 SF-2 승자 → FINAL b · 패자 → 3·4위전 b", async () => {
  const base44 = makeBase44();
  const admin = base44.asServiceRole;
  const TID = "t-3v3-rec";
  await admin.entities.Tournament.create({ id: TID, name: "[QA] 3:3", pipeline: "team_bracket", mode: "3v3", size: 4, status: "live", team_rosters: [], champion: "" });
  await admin.entities.TournamentStage.bulkCreate([
    { tournament_id: TID, key: "ENTRY", order: 1, status: "CONFIRMED" },
    { tournament_id: TID, key: "QUALIFIER", order: 2, status: "CONFIRMED" },
    { tournament_id: TID, key: "SF", order: 5, status: "IN_PROGRESS", open_at: iso(-600000) },
    { tournament_id: TID, key: "FINAL", order: 6, status: "LOCKED", open_at: iso(600000) },
  ]);
  const sf2 = await admin.entities.BracketMatch.create({
    id: `${TID}__SF-2`,
    tournament_id: TID,
    match_key: "SF-2",
    stage_key: "SF",
    round: 1,
    round_label: "4강",
    team_a: "C팀",
    team_b: "D팀",
    players_a: ["c1", "c2", "c3"],
    players_b: ["d1", "d2", "d3"],
    status: "ready",
    winner: "",
    next_match_key: "FINAL-1",
    next_slot: "b",
    scheduled_at: iso(-600000),
  });
  await admin.entities.BracketMatch.create({
    id: `${TID}__FINAL-1`,
    tournament_id: TID,
    match_key: "FINAL-1",
    stage_key: "FINAL",
    round: 2,
    round_label: "결승",
    team_a: "A팀",
    team_b: "",
    players_a: ["a1", "a2", "a3"],
    players_b: [],
    status: "pending",
    winner: "",
  });
  await admin.entities.BracketMatch.create({
    id: `${TID}__SF3-1`,
    tournament_id: TID,
    match_key: "SF3-1",
    stage_key: "SF",
    round: 1,
    round_label: "3·4위전",
    team_a: "B팀",
    team_b: "",
    players_a: ["b1", "b2", "b3"],
    players_b: [],
    status: "pending",
    winner: "",
  });

  const res = await recordMatchResultFor(base44, { email: "system" }, {
    matchId: sf2.id,
    winnerTeam: "D팀",
    scoresA: [10, 10, 10],
    scoresB: [20, 20, 20],
  });
  assert.equal(res.winner, "D팀", "슬롯(b)이 아니라 이름으로 승자를 정한다");

  const final = await admin.entities.BracketMatch.get(`${TID}__FINAL-1`);
  assert.equal(final.team_b, "D팀", "결승 b 슬롯 = SF-2 승자");
  assert.deepEqual(final.players_b, ["d1", "d2", "d3"]);
  assert.ok(["scheduled", "ready"].includes(final.status), `양쪽 슬롯이 차면 scheduled/ready (${final.status})`);
  const third = await admin.entities.BracketMatch.get(`${TID}__SF3-1`);
  assert.equal(third.team_b, "C팀", "3·4위전 b 슬롯 = SF-2 패자");
  assert.deepEqual(third.players_b, ["c1", "c2", "c3"]);
  assert.ok(["scheduled", "ready"].includes(third.status), `3·4위전 양쪽이 차면 scheduled/ready (${third.status})`);
});

test("①-e reconcileRoom: DGWJYL R16-7 — 늦은 점수로 승자가 쑤니로 뒤집히면 QF-2 에 잘못 올라간 패자 봇009 를 쑤니로 고친다", async () => {
  const base44 = makeBase44();
  const admin = base44.asServiceRole;
  const TID = "0b65265f391e3decec149ded";
  await admin.entities.Tournament.create({ id: TID, name: "[QA] DGWJYL", pipeline: "open", mode: "1v1", size: 16, status: "live", language: "ko", team_rosters: [], champion: "" });
  await admin.entities.BracketMatch.create({
    id: `${TID}__R16-7`,
    tournament_id: TID,
    match_key: "R16-7",
    stage_key: "R16",
    round: 1,
    round_label: "16강",
    team_a: "쑤니",
    team_b: "봇009",
    players_a: ["쑤니"],
    players_b: ["봇009"],
    team_score_a: 30, // 사람 첫 라운드만 먼저 도착한 순간 — 봇이 200:30 으로 잘못 확정됐다
    team_score_b: 200,
    scores_a: [30],
    scores_b: [200],
    winner: "봇009",
    status: "finished",
    result: "NORMAL",
    next_match_key: "QF-2",
    next_slot: "b",
    room_id: "room-dgwjyl",
    room_code: "DGWJYL",
  });
  await admin.entities.BracketMatch.create({
    id: `${TID}__QF-2`,
    tournament_id: TID,
    match_key: "QF-2",
    stage_key: "QF",
    round: 2,
    round_label: "8강",
    team_a: "봇013",
    team_b: "봇009", // ← 패자가 잘못 올라가 있음
    players_a: ["봇013"],
    players_b: ["봇009"],
    status: "pending",
    winner: "",
  });
  await admin.entities.MatchRoom.create({
    id: "room-dgwjyl",
    code: "DGWJYL",
    title: "16강 R16-7",
    mode: "1v1",
    team_size: 1,
    format: "relay5",
    relay_games: RELAY,
    questions_per_game: 5,
    language: "ko",
    difficulty: "beginner",
    status: "finished",
    winner: "red",
    winner_reason: "score",
    red_label: "쑤니",
    blue_label: "봇009",
    red_names: ["쑤니"],
    blue_names: ["봇009"],
    red_emails: ["guddmsdk54@gmail.com"],
    blue_emails: ["open1225b-bot-009@bot.battlelingo.local"],
    red_score: 210,
    blue_score: 200,
    tournament_id: TID,
    bracket_match_id: `${TID}__R16-7`,
    finished_at: iso(-60000),
  });
  // 쑤니 5게임 = 210점(늦게 도착), 봇009 5게임 = 200점
  for (const [i, score] of [30, 50, 50, 30, 50].entries()) {
    await admin.entities.GameScore.setMerge(`gs_room-dgwjyl_suda_${i + 1}`, {
      room_id: "room-dgwjyl",
      room_code: "DGWJYL",
      tournament_id: TID,
      player_email: "guddmsdk54@gmail.com",
      player_name: "쑤니",
      team: "red",
      round_index: i + 1,
      score,
      late_reconciled: true,
    });
  }
  for (const [i, score] of [20, 50, 40, 40, 50].entries()) {
    await admin.entities.GameScore.setMerge(`gs_room-dgwjyl_bot_${i + 1}`, {
      room_id: "room-dgwjyl",
      room_code: "DGWJYL",
      tournament_id: TID,
      player_email: "open1225b-bot-009@bot.battlelingo.local",
      player_name: "봇009",
      team: "blue",
      round_index: i + 1,
      score,
    });
  }

  await reconcileRoom(base44, "room-dgwjyl", { email: "system" }, "지연 도착 점수 반영");

  const r16 = await admin.entities.BracketMatch.get(`${TID}__R16-7`);
  assert.equal(r16.winner, "쑤니");
  assert.equal(r16.team_score_a, 210);
  assert.equal(r16.team_score_b, 200);
  const qf2 = await admin.entities.BracketMatch.get(`${TID}__QF-2`);
  assert.equal(qf2.team_b, "쑤니", "QF-2 b 슬롯: 패자 봇009 → 실제 승자 쑤니");
  assert.deepEqual(qf2.players_b, ["쑤니"]);
  const room = await admin.entities.MatchRoom.get("room-dgwjyl");
  assert.equal(room.winner, "red");
  assert.equal(room.red_score, 210);
  assert.equal(room.blue_score, 200);
  const audits = (await admin.entities.AuditLog.filter({ tournament_id: TID }, { limit: 50 })).items;
  assert.ok(audits.some((row) => row.action === "match.promotion_fix"), "진출 정정 감사 로그가 남는다");

  // 재호출해도 같다(멱등).
  await reconcileRoom(base44, "room-dgwjyl", { email: "system" }, "재시도");
  const qf2Again = await admin.entities.BracketMatch.get(`${TID}__QF-2`);
  assert.equal(qf2Again.team_b, "쑤니");
});

test("①-f reconcileRoom: 3:3 · 2:2 에서도 늦은 점수 승자 뒤집힘 → 4강 승자 결승 · 새 패자 3·4위전 (뒤집힌 방 포함)", async () => {
  for (const spec of [
    { mode: "2v2", teamA: "말랑팀", teamB: "봇팀", playersA: ["말랑", "수아"], playersB: ["봇1", "봇2"], inverted: true },
    { mode: "3v3", teamA: "드래곤", teamB: "타이거", playersA: ["가", "나", "다"], playersB: ["라", "마", "바"], inverted: false },
  ]) {
    const base44 = makeBase44();
    const admin = base44.asServiceRole;
    const TID = `t-${spec.mode}-flip`;
    await admin.entities.Tournament.create({ id: TID, name: "[QA]", pipeline: "team_bracket", mode: spec.mode, size: 4, status: "live", team_rosters: [], champion: "" });
    await admin.entities.BracketMatch.create({
      id: `${TID}__SF-1`,
      tournament_id: TID,
      match_key: "SF-1",
      stage_key: "SF",
      round: 1,
      round_label: "4강",
      team_a: spec.teamA,
      team_b: spec.teamB,
      players_a: spec.playersA,
      players_b: spec.playersB,
      team_score_a: 30,
      team_score_b: 200,
      winner: spec.teamB, // 잘못 확정된 승자
      status: "finished",
      result: "NORMAL",
      next_match_key: "FINAL-1",
      next_slot: "a",
      room_id: `room-${TID}`,
      room_code: "FLIP01",
    });
    await admin.entities.BracketMatch.create({
      id: `${TID}__FINAL-1`,
      tournament_id: TID,
      match_key: "FINAL-1",
      stage_key: "FINAL",
      round: 2,
      round_label: "결승",
      team_a: spec.teamB, // 잘못 올라간 패자
      team_b: "다른팀",
      players_a: spec.playersB,
      players_b: ["x"],
      status: "scheduled",
      winner: "",
    });
    await admin.entities.BracketMatch.create({
      id: `${TID}__SF3-1`,
      tournament_id: TID,
      match_key: "SF3-1",
      stage_key: "SF",
      round: 1,
      round_label: "3·4위전",
      team_a: spec.teamB, // 이전 패자(=지금 승자) — 잘못 앉음
      team_b: "다른팀패자",
      players_a: spec.playersB,
      players_b: ["y"],
      status: "scheduled",
      winner: "",
    });
    const redLabel = spec.inverted ? spec.teamB : spec.teamA;
    const blueLabel = spec.inverted ? spec.teamA : spec.teamB;
    await admin.entities.MatchRoom.create({
      id: `room-${TID}`,
      code: "FLIP01",
      title: "4강",
      mode: spec.mode,
      team_size: spec.playersA.length,
      format: "relay5",
      relay_games: RELAY,
      questions_per_game: 5,
      language: "ko",
      difficulty: "beginner",
      status: "finished",
      winner: spec.inverted ? "blue" : "red",
      winner_reason: "score",
      red_label: redLabel,
      blue_label: blueLabel,
      red_names: spec.inverted ? spec.playersB : spec.playersA,
      blue_names: spec.inverted ? spec.playersA : spec.playersB,
      red_emails: spec.inverted ? spec.playersB.map((_, i) => `b${i}@t`) : spec.playersA.map((_, i) => `a${i}@t`),
      blue_emails: spec.inverted ? spec.playersA.map((_, i) => `a${i}@t`) : spec.playersB.map((_, i) => `b${i}@t`),
      red_score: spec.inverted ? 200 : 250,
      blue_score: spec.inverted ? 250 : 200,
      tournament_id: TID,
      bracket_match_id: `${TID}__SF-1`,
      finished_at: iso(-30000),
    });
    // 사람 팀 점수 = 250 (한 명당 5게임 50점: 2명 → 5행씩 합계 250)
    const humanEmails = spec.playersA.map((_, i) => `a${i}@t`);
    for (const email of humanEmails) {
      for (let r = 1; r <= 5; r += 1) {
        await admin.entities.GameScore.setMerge(`gs_${TID}_${email}_${r}`, {
          room_id: `room-${TID}`,
          tournament_id: TID,
          player_email: email,
          team: spec.inverted ? "blue" : "red",
          round_index: r,
          score: Math.round(250 / (5 * humanEmails.length)),
          late_reconciled: true,
        });
      }
    }
    for (let r = 1; r <= 5; r += 1) {
      await admin.entities.GameScore.setMerge(`gs_${TID}_bot_${r}`, {
        room_id: `room-${TID}`,
        tournament_id: TID,
        player_email: "bot@bot.battlelingo.local",
        team: spec.inverted ? "red" : "blue",
        round_index: r,
        score: 40,
      });
    }

    await reconcileRoom(base44, `room-${TID}`, { email: "system" }, "지연 도착 점수 반영");
    const sf = await admin.entities.BracketMatch.get(`${TID}__SF-1`);
    assert.equal(sf.winner, spec.teamA, `${spec.mode}: 승자 ${spec.teamA}`);
    const final = await admin.entities.BracketMatch.get(`${TID}__FINAL-1`);
    assert.equal(final.team_a, spec.teamA, `${spec.mode}: 결승 a 슬롯 = 실제 승자`);
    assert.deepEqual(final.players_a, spec.playersA);
    const third = await admin.entities.BracketMatch.get(`${TID}__SF3-1`);
    assert.equal(third.team_a, spec.teamB, `${spec.mode}: 3·4위전 a 슬롯 = 새 패자`);
    assert.deepEqual(third.players_a, spec.playersB);
  }
});

// 사람 vs 봇 조기 정산: 사람 5게임이 RTDB 라이브에만 있고 Firestore 가 비어 있던 순간에도
// 사람 점수를 0/일부로 세지 않고 merged(라이브+Firestore) 합계로 판정한다.
for (const variant of [
  { id: "t-bot-1v1", mode: "1v1", size: 1, inverted: false },
  { id: "t-bot-1v1-inv", mode: "1v1", size: 1, inverted: true },
  { id: "t-bot-2v2", mode: "2v2", size: 2, inverted: false },
  { id: "t-bot-3v3", mode: "3v3", size: 3, inverted: false },
]) {
  test(`①-g 사람 vs 봇 조기 정산(${variant.mode}${variant.inverted ? " · 방 라벨 뒤집힘" : ""}): RTDB 라이브 5게임 합계로 계산 — 사람 승`, async () => {
    const base44 = makeBase44();
    const admin = base44.asServiceRole;
    const TID = variant.id;
    const human = Array.from({ length: variant.size }, (_, i) => ({ name: `사람${i + 1}`, email: `human${i}@test.local` }));
    const bots = Array.from({ length: variant.size }, (_, i) => ({ name: `봇${i + 1}`, email: `bot${i}@bot.battlelingo.local` }));
    const teamA = "쑤니팀";
    const teamB = "봇팀";
    await admin.entities.Tournament.create({
      id: TID,
      name: `[QA] ${variant.mode} 사람 vs 봇`,
      pipeline: "team_bracket",
      mode: variant.mode,
      size: 2,
      status: "live",
      language: "ko",
      format: "relay5",
      relay_games: RELAY,
      questions_per_game: 5,
      skip_qualifier: true,
      walkover_grace_minutes: 10,
      wave_size: 8,
      starts_at: iso(-3600000),
      ends_at: iso(3600000),
      teams: [teamA, teamB],
      team_rosters: [
        { label: teamA, members: human.map((m) => ({ ...m, joined: true })) },
        { label: teamB, members: bots.map((m) => ({ ...m, joined: true })) },
      ],
      champion: "",
    });
    await admin.entities.TournamentStage.bulkCreate([
      { tournament_id: TID, key: "ENTRY", order: 1, status: "CONFIRMED", open_at: iso(-3600000), close_at: iso(-3600000) },
      { tournament_id: TID, key: "QUALIFIER", order: 2, status: "CONFIRMED", open_at: iso(-3600000), close_at: iso(-3600000) },
      { tournament_id: TID, key: "FINAL", order: 6, status: "OPEN", open_at: iso(-1800000), close_at: iso(1800000) },
    ]);
    const redLabel = variant.inverted ? teamB : teamA;
    const blueLabel = variant.inverted ? teamA : teamB;
    const redRoster = variant.inverted ? bots : human;
    const blueRoster = variant.inverted ? human : bots;
    const room = await admin.entities.MatchRoom.create({
      id: `room-${TID}`,
      code: "BOTX01",
      title: "사람 vs 봇",
      mode: variant.mode,
      team_size: variant.size,
      format: "relay5",
      relay_games: RELAY,
      questions_per_game: 5,
      language: "ko",
      difficulty: "beginner",
      status: "live",
      red_label: redLabel,
      blue_label: blueLabel,
      red_names: redRoster.map((m) => m.name),
      blue_names: blueRoster.map((m) => m.name),
      red_emails: redRoster.map((m) => m.email),
      blue_emails: blueRoster.map((m) => m.email),
      red_score: 0,
      blue_score: 0,
      tournament_id: TID,
      bracket_match_id: `${TID}__FINAL-1`,
      opened_at: iso(-15 * 60000),
      scheduled_at: iso(-15 * 60000),
      walkover_grace_minutes: 10,
    });
    await admin.entities.BracketMatch.create({
      id: `${TID}__FINAL-1`,
      tournament_id: TID,
      match_key: "FINAL-1",
      stage_key: "FINAL",
      round: 1,
      round_label: "결승",
      team_a: teamA,
      team_b: teamB,
      players_a: human.map((m) => m.name),
      players_b: bots.map((m) => m.name),
      mode: variant.mode,
      team_score_a: 0,
      team_score_b: 0,
      winner: "",
      status: "ready",
      room_id: room.id,
      room_code: room.code,
      scheduled_at: iso(-15 * 60000),
      auto_open_minutes: 10,
      grace_minutes: 5,
    });

    // 사람 5게임(전부 50점) 은 RTDB 라이브 점수 트리에만 있고 Firestore GameScore 는 아직 비어 있다.
    const humanTeamKey = variant.inverted ? "blue" : "red";
    for (const member of human) {
      const safe = member.email.replace(/[^a-z0-9]+/g, "_");
      for (let r = 1; r <= 5; r += 1) {
        await rtdbUpdate(`arenaV5/live/BOTX01/scores/${safe}`, {
          [`R${r}`]: { email: member.email, name: member.name, roundIndex: r, score: 50, accuracy: 100, combo: 5, elapsedMs: 9000, team: humanTeamKey, submittedAt: Date.now() - 60000 },
        });
      }
    }
    const before = (await admin.entities.GameScore.filter({ room_id: room.id }, { limit: 100 })).items;
    assert.equal(before.length, 0, "GameScore 는 아직 비어 있다(Firestore 지연)");

    await runTournamentSchedulerFor(base44, { email: "system" }, TID);

    const match = await admin.entities.BracketMatch.get(`${TID}__FINAL-1`);
    assert.equal(match.status, "finished", "사람 5게임 완주 → 봇 자동 정산으로 경기가 끝난다");
    assert.equal(match.winner, teamA, "사람 팀이 이긴다(라이브 점수 250×n > 봇 시뮬레이션)");
    assert.equal(match.team_score_a, 250 * variant.size, "사람 팀 점수 = 라이브 5게임 합계");
    assert.ok(match.team_score_b > 0 && match.team_score_b < 250 * variant.size, "봇 점수는 시뮬레이션 값");
    const roomAfter = await admin.entities.MatchRoom.get(room.id);
    assert.equal(roomAfter.status, "finished");
    assert.equal(roomAfter.winner, variant.inverted ? "blue" : "red", "방 진영(뒤집힘 포함)도 올바르게 기록");
    const botRows = (await admin.entities.GameScore.filter({ room_id: room.id }, { limit: 100 })).items;
    const botTeamKey = variant.inverted ? "red" : "blue";
    assert.equal(botRows.length, 5 * variant.size, "봇 5게임 행이 기록된다");
    assert.ok(botRows.every((row) => row.team === botTeamKey), "봇 행의 team 은 방의 봇 진영");
  });
}

/* ═══════════════════════════════════════════════════════════════════════
 * ② /mypage 히어로 — 16강 승리 후 8강 대기 상태 + 캐시/finished 방 가드
 * ═══════════════════════════════════════════════════════════════════════ */

const HERO_NOW = Date.parse("2026-12-25T06:25:00Z"); // 15:25 KST

function openTournament() {
  return {
    id: "t-open-hero",
    name: "[12/25 2차] 1:1 · 300명 예선 → 16강 본선",
    pipeline: "open",
    mode: "1v1",
    status: "live",
    language: "ko",
    qualify_teams: 16,
  };
}
function openEntry() {
  return { id: "e1", tournament_id: "t-open-hero", email: "guddmsdk54@gmail.com", nickname: "쑤니", status: "APPROVED", team_label: "", total_score: 220, rank: 7 };
}
const OPEN_STAGES = [
  { key: "ENTRY", status: "CONFIRMED" },
  { key: "QUALIFIER", status: "CONFIRMED" },
  { key: "TOP100", status: "CONFIRMED" },
  { key: "TOP32", status: "CONFIRMED" },
  { key: "GROUP", status: "CONFIRMED" },
  { key: "R16", status: "IN_PROGRESS", open_at: "2026-12-25T06:21:00Z" },
  { key: "QF", status: "OPEN", open_at: "2026-12-25T06:31:00Z" },
  { key: "SF", status: "LOCKED", open_at: "2026-12-25T06:41:00Z" },
  { key: "FINAL", status: "LOCKED", open_at: "2026-12-25T06:51:00Z" },
];
function heroMatch(extra = {}) {
  return {
    tournament_id: "t-open-hero",
    match_key: "R16-7",
    stage_key: "R16",
    round: 1,
    round_label: "16강",
    team_a: "쑤니",
    team_b: "봇009",
    players_a: ["쑤니"],
    players_b: ["봇009"],
    team_score_a: 210,
    team_score_b: 200,
    winner: "쑤니",
    status: "finished",
    result: "NORMAL",
    room_code: "",
    scheduled_at: "2026-12-25T06:21:00Z",
    ...extra,
  };
}

test("②-a 1:1 open — 16강 승리(210:200) 후 8강 대진에 아직 내 이름이 없어도 '예선 완료'로 되돌아가지 않는다", () => {
  const hero = buildTournamentHero({
    email: "guddmsdk54@gmail.com",
    tournament: openTournament(),
    entry: openEntry(),
    stages: OPEN_STAGES,
    matches: [
      heroMatch(),
      // QF-2 에는 아직 쑤니가 없다(늦은 진출 반영 전 — 15:14 사고 순간)
      { tournament_id: "t-open-hero", match_key: "QF-2", stage_key: "QF", round: 2, round_label: "8강", team_a: "봇013", team_b: "", players_a: ["봇013"], players_b: [], team_score_a: 0, team_score_b: 0, winner: "", status: "pending", room_code: "", scheduled_at: "2026-12-25T06:31:00Z" },
    ],
    now: HERO_NOW,
  });
  assert.equal(hero.phase, "round-won-waiting");
  assert.equal(hero.title, "✅ 16강 승리 (210 : 200) · 8강 대기 중");
  assert.doesNotMatch(hero.title, /예선 완료/);
  assert.match(hero.sub, /다음 라운드 대기 중/);
  assert.equal(hero.currentStepKey, "QF");
  assert.equal(hero.cta, null);
  assert.deepEqual(
    hero.steps.map((step) => step.state),
    ["done", "done", "done", "current", "upcoming", "upcoming"],
  );
  assert.equal(hero.steps.filter((step) => step.state === "current").length, 1);
});

test("②-b 1:1 open — 16강 승리 후 8강 대진에 내가 있으면 '✅ 16강 승리 (210 : 200) · 8강 15:31 시작' + vs 봇013", () => {
  const hero = buildTournamentHero({
    email: "guddmsdk54@gmail.com",
    tournament: openTournament(),
    entry: openEntry(),
    stages: OPEN_STAGES,
    matches: [
      heroMatch(),
      { tournament_id: "t-open-hero", match_key: "QF-2", stage_key: "QF", round: 2, round_label: "8강", team_a: "봇013", team_b: "쑤니", players_a: ["봇013"], players_b: ["쑤니"], team_score_a: 0, team_score_b: 0, winner: "", status: "pending", room_code: "", scheduled_at: "2026-12-25T06:31:00Z" },
    ],
    now: HERO_NOW,
  });
  assert.equal(hero.phase, "next-round");
  assert.equal(hero.title, "✅ 16강 승리 (210 : 200) · 8강 15:31 시작");
  assert.equal(hero.sub, "vs 봇013");
  assert.equal(hero.cta, null);
  assert.equal(hero.currentStepKey, "QF");
  assert.equal(hero.timing?.target, "2026-12-25T06:31:00Z");
});

test("②-b2 1:1 open — 8강도 이기고(210:140) 4강 대진 전 → '✅ 8강 승리 (210 : 140) · 4강 대기 중'", () => {
  const hero = buildTournamentHero({
    email: "guddmsdk54@gmail.com",
    tournament: openTournament(),
    entry: openEntry(),
    stages: OPEN_STAGES,
    matches: [
      heroMatch(),
      heroMatch({ match_key: "QF-2", stage_key: "QF", round: 2, round_label: "8강", team_a: "봇013", team_b: "쑤니", players_a: ["봇013"], players_b: ["쑤니"], team_score_a: 140, team_score_b: 210, winner: "쑤니" }),
    ],
    now: HERO_NOW,
  });
  assert.equal(hero.phase, "round-won-waiting");
  assert.equal(hero.title, "✅ 8강 승리 (210 : 140) · 4강 대기 중");
  assert.equal(hero.currentStepKey, "SF");
});

function teamFixture(mode, size) {
  const members = Array.from({ length: size }, (_, i) => ({ name: `선수${i + 1}`, email: `p${i + 1}@t.local`, joined: true }));
  const tournament = {
    id: "t-team-hero",
    name: `[QA] ${mode} 팀 대회`,
    pipeline: "team_bracket",
    mode,
    size: 16,
    status: "live",
    language: "ko",
    qualify_teams: 16,
    team_rosters: [{ label: "드래곤", ko: "드래곤", members }],
  };
  const entry = { email: "p1@t.local", nickname: "선수1", status: "APPROVED", team_label: "드래곤" };
  const stages = [
    { key: "ENTRY", status: "CONFIRMED" },
    { key: "QUALIFIER", status: "CONFIRMED" },
    { key: "R16", status: "IN_PROGRESS", open_at: "2026-12-25T06:10:00Z" },
    { key: "QF", status: "OPEN", open_at: "2026-12-25T06:30:00Z" },
    { key: "SF", status: "LOCKED", open_at: "2026-12-25T06:40:00Z" },
    { key: "FINAL", status: "LOCKED", open_at: "2026-12-25T06:50:00Z" },
  ];
  const players = members.map((m) => m.name);
  const r16 = {
    tournament_id: "t-team-hero",
    match_key: "R16-1",
    stage_key: "R16",
    round: 1,
    round_label: "16강",
    team_a: "드래곤",
    team_b: "불꽃",
    players_a: players,
    players_b: Array.from({ length: size }, (_, i) => `적${i + 1}`),
    team_score_a: 180,
    team_score_b: 150,
    winner: "드래곤",
    status: "finished",
    room_code: "",
    scheduled_at: "2026-12-25T06:10:00Z",
  };
  return { tournament, entry, stages, r16, players };
}

for (const [mode, size] of [["2v2", 2], ["3v3", 3]]) {
  test(`②-c ${mode} team_bracket — 16강 승리 후 8강 대진 전: '✅ 16강 승리 (180 : 150) · 8강 대기 중' (예선 완료 아님)`, () => {
    const f = teamFixture(mode, size);
    const hero = buildTournamentHero({
      email: "p1@t.local",
      tournament: f.tournament,
      entry: f.entry,
      stages: f.stages,
      matches: [
        f.r16,
        { tournament_id: "t-team-hero", match_key: "QF-1", stage_key: "QF", round: 2, round_label: "8강", team_a: "다른팀", team_b: "", players_a: [], players_b: [], team_score_a: 0, team_score_b: 0, winner: "", status: "pending", room_code: "" },
      ],
      now: HERO_NOW,
    });
    assert.equal(hero.phase, "round-won-waiting");
    assert.equal(hero.title, "✅ 16강 승리 (180 : 150) · 8강 대기 중");
    assert.ok(["done", "done"].every((s, i) => hero.steps[i].state === s), "신청·팀 합류 완료");
    assert.equal(hero.steps.find((s) => s.key === "R16").state, "done");
    assert.equal(hero.currentStepKey, "QF");
    assert.equal(hero.steps.filter((s) => s.state === "current").length, 1);
  });
}

test("②-d 3:3 team_bracket — 4강 승리 후 결승 대진 전: '✅ 4강 승리 (200 : 170) · 결승 대기 중'", () => {
  const f = teamFixture("3v3", 3);
  const sf = {
    ...f.r16,
    match_key: "SF-1",
    stage_key: "SF",
    round: 3,
    round_label: "4강",
    team_a: "드래곤",
    team_b: "질풍",
    team_score_a: 200,
    team_score_b: 170,
    winner: "드래곤",
    next_match_key: "FINAL-1",
    next_slot: "a",
  };
  const qf = { ...f.r16, match_key: "QF-1", stage_key: "QF", round: 2, round_label: "8강", team_b: "질풍", team_score_a: 190, team_score_b: 160 };
  const hero = buildTournamentHero({
    email: "p1@t.local",
    tournament: f.tournament,
    entry: f.entry,
    stages: f.stages.map((s) => (s.key === "SF" ? { ...s, status: "IN_PROGRESS" } : s)),
    matches: [
      f.r16,
      qf,
      sf,
      { tournament_id: "t-team-hero", match_key: "FINAL-1", stage_key: "FINAL", round: 4, round_label: "결승", team_a: "", team_b: "", players_a: [], players_b: [], team_score_a: 0, team_score_b: 0, winner: "", status: "pending", room_code: "" },
    ],
    now: HERO_NOW,
  });
  assert.equal(hero.phase, "round-won-waiting");
  assert.equal(hero.title, "✅ 4강 승리 (200 : 170) · 결승 대기 중");
  assert.equal(hero.currentStepKey, "FINAL");
});

test("②-e 서버 함수 fresh: true → 대진표·단계 캐시를 건너뛴다(force) / 기본은 maxAge 캐시 유지", async () => {
  const calls = [];
  const tournament = openTournament();
  const stages = OPEN_STAGES;
  const matches = [
    heroMatch({
      status: "finished",
      team_a: "쑤니",
      team_b: "봇009",
      team_score_a: 210,
      team_score_b: 200,
      winner: "쑤니",
    }),
  ];
  const base44 = {
    asServiceRole: {
      entities: {
        TournamentEntry: { filter: async () => ({ items: [openEntry()] }) },
        Tournament: { get: async () => tournament },
        TournamentStage: { filter: async (query, options) => { calls.push({ coll: "TournamentStage", options }); return { items: stages }; } },
        BracketMatch: { filter: async (query, options) => { calls.push({ coll: "BracketMatch", options }); return { items: matches }; } },
      },
    },
  };
  await myTournamentHeroFor(base44, { email: "guddmsdk54@gmail.com" });
  const cached = calls.find((c) => c.coll === "BracketMatch");
  assert.equal(cached.options.maxAge, 15000, "기본은 15초 캐시");

  calls.length = 0;
  await myTournamentHeroFor(base44, { email: "guddmsdk54@gmail.com" }, { fresh: true });
  const fresh = calls.find((c) => c.coll === "BracketMatch");
  assert.equal(fresh.options.force, true, "fresh: true → force 로 방금 읽는다");
  assert.equal(fresh.options.maxAge, undefined);
  const freshStage = calls.find((c) => c.coll === "TournamentStage");
  assert.equal(freshStage.options.force, true);
});

test("②-f 서버 함수: 대진표 캐시가 'ready + 방코드'인데 그 방이 이미 finished 면 — 입장 버튼을 다시 띄우지 않고 결과로 다시 계산", async () => {
  const tournament = openTournament();
  const entry = openEntry();
  const staleMatches = [
    heroMatch({ status: "ready", winner: "", room_code: "DGWJYL", team_score_a: 0, team_score_b: 0 }),
    // QF 는 아직 쑤니가 반영되지 않은 상태
    { tournament_id: "t-open-hero", match_key: "QF-2", stage_key: "QF", round: 2, round_label: "8강", team_a: "봇013", team_b: "", players_a: ["봇013"], players_b: [], team_score_a: 0, team_score_b: 0, winner: "", status: "pending", room_code: "" },
  ];
  let roomStatus = "live";
  const base44 = {
    asServiceRole: {
      entities: {
        TournamentEntry: { filter: async () => ({ items: [entry] }) },
        Tournament: { get: async () => tournament },
        TournamentStage: { filter: async () => ({ items: OPEN_STAGES }) },
        BracketMatch: { filter: async () => ({ items: staleMatches }) },
        MatchRoom: {
          filter: async (query) => ({
            items: [
              {
                id: "room-dgwjyl",
                code: "DGWJYL",
                status: roomStatus,
                winner: "red",
                red_label: "쑤니",
                blue_label: "봇009",
                red_emails: ["guddmsdk54@gmail.com"],
                blue_emails: ["open1225b-bot-009@bot.battlelingo.local"],
                red_score: 210,
                blue_score: 200,
              },
            ],
          }),
        },
      },
    },
  };

  // ① 방이 진행 중(live) 이면 그대로 입장 버튼.
  const live = await myTournamentHeroFor(base44, { email: "guddmsdk54@gmail.com" }, { fresh: true });
  assert.equal(live.phase, "match");
  assert.equal(live.cta?.params?.code, "DGWJYL");

  // ② 방이 끝났는데 대진표가 아직 ready 면 — 입장 버튼 금지 · 16강 승리 + 8강 대기.
  roomStatus = "finished";
  const done = await myTournamentHeroFor(base44, { email: "guddmsdk54@gmail.com" }, { fresh: true });
  assert.notEqual(done.phase, "match", "끝난 방은 입장 버튼을 다시 띄우지 않는다");
  assert.equal(done.cta, null, "입장 CTA 없음(또 게임 방지)");
  assert.equal(done.title, "✅ 16강 승리 (210 : 200) · 8강 대기 중");
});

/* ═══════════════════════════════════════════════════════════════════════
 * ③ 대회 상세 노란 3:3 방탈출 팀전 배너 — 3:3 대회에서만
 * ═══════════════════════════════════════════════════════════════════════ */

test("③-a 3:3 방탈출 팀전 배너: 1:1·2:2 에서 숨김, 3:3 에서만 표시", () => {
  assert.equal(showEscapeEventBannerFor({ mode: "1v1", pipeline: "open" }), false);
  assert.equal(showEscapeEventBannerFor({ mode: "2v2", pipeline: "team_bracket" }), false);
  assert.equal(showEscapeEventBannerFor({ mode: "3v3", pipeline: "team_bracket" }), true);
  assert.equal(showEscapeEventBannerFor({ mode: "3:3" }), true);
  assert.equal(showEscapeEventBannerFor({ team_size: 1 }), false);
  assert.equal(showEscapeEventBannerFor({ team_size: 2 }), false);
  assert.equal(showEscapeEventBannerFor({ team_size: 3 }), true);
  assert.equal(showEscapeEventBannerFor(null), false);
});

test("③-b 대회 상세 화면 소스: EscapeEventLink 는 showEscapeEventBannerFor(tournament) 조건 안에만 있다", () => {
  const src = readFileSync(new URL("../src/routes/_authed/tournaments.$tournamentId.jsx", import.meta.url), "utf8");
  const links = src.match(/<EscapeEventLink\b/g) || [];
  assert.equal(links.length, 1, "대회 상세에 EscapeEventLink 는 한 곳만");
  assert.match(src, /showEscapeEventBannerFor\(tournament\)\s*&&\s*\(\s*<EscapeEventLink/);
});
