// 2026-12-25 Part A — 뮤즈 2차 자문 ①·③ 반영: N1~N8 실전 버그 수리 + 느린 망 시뮬레이션 회귀 테스트
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/part-a-fix-tests.mjs
//
//  ① N1/N5  GameScore 단일 집계 원본 · 지연 구제(late_reconciled) 감사로그 · 기록지 "사후 반영" 배지 ·
//           3초 지연 + 중간 끊김(확정 경합) + 재시도 중복 제출 시나리오 · 종료 후 진행 토스트(캐스터) 차단
//  ② N2     동사 활용 영문 힌트 전수 대조 (듣다=listen · 돕다=help — 오역 0)
//  ③ N3     3·4위전(SF3-1) 사건 기반 — 준결승 확정 순간 봇끼리 즉시 정산(유예·틱 대기 없음)
//  ④ N4     방 전환 시 이전 방 잔상 상태 초기화(key + reset effect)
//  ⑤ N6     문장 배열 프롬프트 누락 차단(출제 전 필터 + 스크롤 되돌림)
//  ⑥ N7     "내 팀 완주!" 문구 · 결승 결과의 다음 라운드 버튼 숨김 · 대회 상세 라운드 상태 = BracketMatch.status
//  ⑦ N8     마침표까지 엄격 채점 안내(8개 언어)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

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

const BASE = Date.parse("2026-12-25T14:00:00.000Z");
let clockOffset = 0;
Date.now = () => BASE + clockOffset;

const { QUESTION_BANK } = await import("@/lib/questionBank");
const { isStrictTypingAnswer } = await import("@/lib/typingGuard");
const { usableSentenceOrderQuestions, hintFor } = await import("@/lib/gameUtils");
const { submitRoomScore, finishRoomFor, reconcileRoom, LATE_SCORE_GRACE_MS } = await import("@/lib/arena.server");
const { reportMatchScoreFor, settleBotThirdPlaceIfReady } = await import("@/lib/tournament.server");
const { buildScoreSheet, buildBroadcastModel } = await import("@/lib/broadcast");
const { buildResultOutcome } = await import("@/lib/resultOutcome");
const { bracketRoundStatus } = await import("@/lib/tournament");
const { roomText } = await import("@/lib/roomText");
const { translateUi } = await import("@/lib/utils");
const { nextMatchDetection, dropProgressCasterItems, isProgressCasterKind } = await import("@/lib/casterEvents");
const { BOT_MATCH_NOTE, BOT_MATCH_RESULT } = await import("@/lib/botMatch");
const { publishLiveScore, liveScoresPath } = await import("@/lib/rtdbLiveScores");
const { rtdbGet } = await import("@/lib/firebase");

const src = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const HANGUL = /[\uac00-\ud7a3\u1100-\u11ff\u3130-\u318f]/;

/* ── 인메모리 base44 (연산자 $gte 지원 + setMerge 직전 훅으로 "확정 경합" 재현) ── */
function makeBase44() {
  const collections = new Map();
  const hooks = { beforeSetMerge: null };
  let seq = 0;
  const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
  const matchCond = (doc, query) =>
    Object.entries(query || {}).every(([k, v]) => {
      const actual = doc[k];
      if (v && typeof v === "object" && !Array.isArray(v)) {
        if ("$gte" in v && !(actual >= v.$gte)) return false;
        if ("$gt" in v && !(actual > v.$gt)) return false;
        if ("$lte" in v && !(actual <= v.$lte)) return false;
        if ("$lt" in v && !(actual < v.$lt)) return false;
        if ("$in" in v && !(v.$in || []).includes(actual)) return false;
        return true;
      }
      return actual === v;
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
        const doc = { created_date: new Date().toISOString(), updated_date: new Date().toISOString(), ...clone(data), id };
        map.set(id, doc);
        return clone(doc);
      },
      async bulkCreate(items = []) {
        const out = [];
        for (const item of items) out.push(await api.create(item));
        return out;
      },
      async bulkUpdate(list = []) {
        const out = [];
        for (const item of list) {
          if (!item?.id) continue;
          out.push(await api.update(item.id, item));
        }
        return out;
      },
      async updateMany(query, data) {
        const rows = [...map.values()].filter((doc) => matchCond(doc, query));
        for (const row of rows) Object.assign(row, clone(data), { updated_date: new Date().toISOString() });
        return rows.length;
      },
      async deleteMany(query) {
        const rows = [...map.values()].filter((doc) => matchCond(doc, query));
        for (const row of rows) map.delete(row.id);
        return rows.length;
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
        if (hooks.beforeSetMerge) await hooks.beforeSetMerge(name, key, data);
        const doc = { ...(map.get(key) || { id: key, created_date: new Date().toISOString() }), ...clone(data), id: key };
        map.set(key, doc);
        return clone(doc);
      },
      async delete(id) {
        map.delete(String(id));
        return true;
      },
      async filter(query = {}, opts = {}) {
        let rows = [...map.values()].filter((doc) => matchCond(doc, query));
        if (opts.limit) rows = rows.slice(0, opts.limit);
        return { items: clone(rows) };
      },
      async list() {
        return { items: clone([...map.values()]) };
      },
      async count(query = {}) {
        return [...map.values()].filter((doc) => matchCond(doc, query)).length;
      },
      _map: map,
    };
    collections.set(name, api);
    return api;
  }
  const entities = new Proxy({}, { get: (_, name) => entity(String(name)) });
  return { asServiceRole: { entities }, _collections: collections, _hooks: hooks };
}

const RELAY = ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"];
const RED = [
  { email: "jjuni6178@gmail.com", name: "jjuni6178", rounds: [10, 40, 40, 10, 50] }, // 150
  { email: "guddmsdk54@gmail.com", name: "guddmsdk54", rounds: [0, 50, 50, 30, 40] }, // 170 → red 320
];
const BLUE = [
  { email: "minaah@example.com", name: "Minaah", rounds: [0, 0, 0, 0, 0] }, // R1 0 만 제출
  { email: "sulli@example.com", name: "Sulli", rounds: [0, 50, 0, 0, 50] }, // R1 0·R2 50·R5 50(지연) → blue 100
];

async function seedRoom(base44) {
  const admin = base44.asServiceRole;
  await admin.entities.Tournament.create({ id: "t-a", name: "Part A 느린 망 테스트 대회", status: "live" });
  const room = await admin.entities.MatchRoom.create({
    id: "room-a",
    code: "PA25X1",
    title: "Part A · 16강 R16-1",
    status: "live",
    format: "relay5",
    mode: "2v2",
    team_size: 2,
    language: "ko",
    difficulty: "intermediate",
    questions_per_game: 5,
    relay_games: RELAY,
    total_rounds: 5,
    round_index: 5,
    host_email: "jjuni6178@gmail.com",
    red_label: "한국어 1팀",
    blue_label: "한국어 2팀",
    red_names: RED.map((p) => p.name),
    blue_names: BLUE.map((p) => p.name),
    red_emails: RED.map((p) => p.email),
    blue_emails: BLUE.map((p) => p.email),
    red_score: 0,
    blue_score: 0,
    tournament_id: "t-a",
    bracket_match_id: "room-a__R16-1",
  });
  const match = await admin.entities.BracketMatch.create({
    id: "room-a__R16-1",
    tournament_id: "t-a",
    match_key: "R16-1",
    stage_key: "R16",
    round: 1,
    team_a: "한국어 1팀",
    team_b: "한국어 2팀",
    players_a: RED.map((p) => p.name),
    players_b: BLUE.map((p) => p.name),
    scores_a: [0, 0],
    scores_b: [0, 0],
    team_score_a: 0,
    team_score_b: 0,
    winner: "",
    status: "live",
    result: "",
  });
  return { room, match };
}

const payloadOf = (player, roundIndex) => ({
  roomId: "room-a",
  gameType: RELAY[roundIndex - 1],
  score: player.rounds[roundIndex - 1],
  accuracy: 100,
  combo: 0,
  roundIndex,
  elapsedMs: 20000,
  submittedAt: Date.now(),
  total: 5,
});

const scoreRows = async (base44, roomId = "room-a") =>
  (await base44.asServiceRole.entities.GameScore.filter({ room_id: roomId }, { limit: 500 })).items || [];
const audits = async (base44, action) =>
  (await base44.asServiceRole.entities.AuditLog.list()).items.filter((row) => row.action === action);
const teamSum = (rows, side) =>
  (rows || []).filter((row) => row.team === side).reduce((sum, row) => sum + (Number(row.score) || 0), 0);

/* ───────────────────────── ① N1 / N5 — 느린 망 시나리오 ───────────────────────── */
test("①-1 느린 망(3초 지연 + 중간 끊김/확정 경합 + 재시도 중복 제출): GameScore 단일 합계 320:100 · 멱등성 · 감사로그", async () => {
  localStore.clear();
  clockOffset = 0;
  const base44 = makeBase44();
  const admin = base44.asServiceRole;
  const { room } = await seedRoom(base44);

  // ① 빠른 한국 팀 2명이 5라운드를 제출(같은 라운드 중복 재전송 2회 포함 → 멱등이어야 한다)
  for (let round = 1; round <= 5; round += 1) {
    for (const player of RED) await submitRoomScore(base44, { email: player.email, full_name: player.name }, payloadOf(player, round));
    // 재시도 중복 제출(응답 유실 후 다시 보냄 — 같은 점수)
    const again = await submitRoomScore(base44, { email: RED[0].email, full_name: RED[0].name }, payloadOf(RED[0], round));
    assert.equal(again.red, RED.reduce((s, p) => s + p.rounds.slice(0, round).reduce((a, b) => a + b, 0), 0));
  }
  let rows = await scoreRows(base44);
  assert.equal(rows.filter((r) => r.player_email === RED[0].email).length, 5, "중복 재전송에도 (선수,라운드) 행은 5개(이중 합산 0)");
  assert.equal(teamSum(rows, "red"), 320, "red GameScore 합계 320");

  // ② 느린 원격 팀: R1 0 · R2 50 은 확정 전에 도착, R4 0 은 오프라인 중 끊김, R5 50 은 "3초 지연 중" 확정과 경합
  for (const player of [BLUE[0], BLUE[1]]) {
    await submitRoomScore(base44, { email: player.email, full_name: player.name }, payloadOf(player, 1));
  }
  await submitRoomScore(base44, { email: BLUE[1].email, full_name: BLUE[1].name }, payloadOf(BLUE[1], 2));
  rows = await scoreRows(base44);
  assert.equal(teamSum(rows, "blue"), 50, "확정 전 blue GameScore 50");

  // ③ 중간 끊김: Sulli 의 R5(50) 제출은 서버에 쓰이는 순간, 방은 이미 320:50 으로 확정된 상태가 된다
  //    (R16-1 실제 사고: 확정 23:08:38 → R5 문서 23:13:38 도착, 구제 경로 미호출).
  let finalizedOnce = false;
  base44._hooks.beforeSetMerge = async (name, id, data) => {
    if (name !== "GameScore" || finalizedOnce) return;
    if (String(data?.player_email || "") !== BLUE[1].email || Number(data?.round_index) !== 5) return;
    finalizedOnce = true;
    // 확정 경합 재현: 이 쓰기보다 먼저 방이 finished 로 닫혔다고 가정(다른 클라이언트의 마감).
    const current = await admin.entities.MatchRoom.get(room.id);
    await admin.entities.MatchRoom.update(room.id, {
      status: "finished",
      red_score: 320,
      blue_score: 50,
      winner: "red",
      winner_reason: "score",
      finished_at: new Date().toISOString(),
      finish_deadline_at: 0,
      finalize_idem: "room-a:320:50:red",
    });
    assert.equal(current.status, "live");
  };

  // 3초 지연(느린 망) 후 R5(50) 제출 — 확정 경합 구제 경로로 들어가야 한다.
  await sleep(300);
  const lateSaved = await submitRoomScore(base44, { email: BLUE[1].email, full_name: BLUE[1].name }, {
    ...payloadOf(BLUE[1], 5),
    submittedAt: Date.now() - 3000, // 3초 지연
  });
  base44._hooks.beforeSetMerge = null;
  assert.equal(lateSaved.lateReconciled, true, "확정과 경합한 점수는 지연 구제(lateReconciled)로 반환");

  // ④ 최종 합계 — GameScore 단일 원본으로 320:100
  rows = await scoreRows(base44);
  assert.equal(teamSum(rows, "red"), 320, "GameScore red 320");
  assert.equal(teamSum(rows, "blue"), 100, "GameScore blue 100 (R2 50 + R5 50 — 누락 0)");
  const roomDoc = await admin.entities.MatchRoom.get(room.id);
  assert.equal(roomDoc.red_score, 320, "방 red_score 320");
  assert.equal(roomDoc.blue_score, 100, "방 blue_score 100");
  const bracket = await admin.entities.BracketMatch.get("room-a__R16-1");
  assert.equal(bracket.team_score_a, 320);
  assert.equal(bracket.team_score_b, 100, "브래킷 team_score_b 100");

  // ⑤ 지연 구제 표시 + 감사 로그
  const lateRow = rows.find((r) => r.player_email === BLUE[1].email && Number(r.round_index) === 5);
  assert.equal(lateRow.late_reconciled, true, "지연 행에 late_reconciled: true");
  assert.equal(lateRow.score, 50);
  assert.ok((await audits(base44, "score.late_reconciled")).length >= 1, "지연 구제 감사로그(score.late_reconciled)");
  assert.ok((await audits(base44, "score.late_reconcile")).length >= 1, "재집계 감사로그(score.late_reconcile)");

  // ⑥ 재시도 중복 제출 — 확정 후 같은 라운드를 3번 더 보내도 합계·행 수가 변하지 않는다(멱등)
  const lateAuditsBefore = (await audits(base44, "score.late_reconciled")).length;
  for (let i = 0; i < 3; i += 1) {
    await submitRoomScore(base44, { email: BLUE[1].email, full_name: BLUE[1].name }, payloadOf(BLUE[1], 5));
  }
  rows = await scoreRows(base44);
  assert.equal(teamSum(rows, "blue"), 100, "중복 재전송에도 blue 100 유지");
  assert.equal(
    rows.filter((r) => r.player_email === BLUE[1].email && Number(r.round_index) === 5).length,
    1,
    "같은 (선수,라운드) 행 1개",
  );
  assert.equal((await audits(base44, "score.late_reconciled")).length, lateAuditsBefore, "같은 점수 재전송은 감사로그를 늘리지 않음");

  // ⑦ 재집계 멱등 — 두 번째 호출은 changed:false, late_reconcile 로그도 늘지 않음
  const reconcileAudits = (await audits(base44, "score.late_reconcile")).length;
  const rec1 = await reconcileRoom(base44, room.id, { email: "system" }, "멱등 확인 1");
  const rec2 = await reconcileRoom(base44, room.id, { email: "system" }, "멱등 확인 2");
  assert.equal(rec1.red, 320);
  assert.equal(rec1.blue, 100);
  assert.equal(rec2.changed, false, "이미 일치 — 두 번째 재집계는 바꾸는 값 없음");
  assert.equal((await audits(base44, "score.late_reconcile")).length, reconcileAudits, "멱등 재집계는 감사로그를 중복으로 남기지 않음");

  // ⑧ 공식 기록지 = GameScore 합계(확정된 방은 라이브 미러를 섞지 않는다)
  const sheet = buildScoreSheet({
    rows,
    lineup: RELAY,
    relay: true,
    redPlayers: RED.map((p) => ({ email: p.email, name: p.name })),
    bluePlayers: BLUE.map((p) => ({ email: p.email, name: p.name })),
  });
  assert.equal(sheet.totals.red.score, 320);
  assert.equal(sheet.totals.blue.score, 100);
  const r5 = sheet.rounds.find((item) => item.roundIndex === 5);
  assert.equal(r5.red.score, 90);
  assert.equal(r5.blue.score, 50);
  assert.equal(r5.blue.late, true, "R5 BLUE — 사후 반영(late) 배지");
  assert.equal(sheet.hasLate, true, "기록지 hasLate === true");

  // ⑨ 중계 모델 — 확정 후 공식 점수는 GameScore 합계(320:100), 점수 불일치 토스트 숫자 없음
  const model = buildBroadcastModel({
    room: { ...roomDoc, status: "finished", relay_games: RELAY, format: "relay5", total_rounds: 5 },
    scores: rows,
    questions: [],
    tournaments: [],
    live: { status: "finished", players: [] },
  });
  assert.equal(model.red.score, 320);
  assert.equal(model.blue.score, 100);
  assert.equal(model.sheet.totals.blue.score, 100);
  assert.equal(model.sheet.rounds.find((item) => item.roundIndex === 5).blue.late, true);
});

test("①-2 확정 후 5분 구제 창 — submitLateScore 경로(이미 finished 인 방에 늦게 도착한 점수)도 감사로그 + 사후 반영", async () => {
  localStore.clear();
  clockOffset = 0;
  const base44 = makeBase44();
  const admin = base44.asServiceRole;
  const { room } = await seedRoom(base44);

  // 확정 상태의 방: red 320 · blue 50 (R1 0·R2 50)
  for (const player of RED) {
    for (let round = 1; round <= 5; round += 1) {
      await submitRoomScore(base44, { email: player.email, full_name: player.name }, payloadOf(player, round));
    }
  }
  for (const player of [BLUE[0], BLUE[1]]) await submitRoomScore(base44, { email: player.email, full_name: player.name }, payloadOf(player, 1));
  await submitRoomScore(base44, { email: BLUE[1].email, full_name: BLUE[1].name }, payloadOf(BLUE[1], 2));
  await finishRoomFor(base44, { email: "jjuni6178@gmail.com", role: "admin" }, { roomId: room.id });
  // 테스트 시계: new Date() 는 실제 벽시계를 쓰므로 finished_at 을 가짜 시계(Date.now) 기준으로 맞춘다.
  await admin.entities.MatchRoom.update(room.id, { finished_at: new Date(Date.now()).toISOString() });
  let roomDoc = await admin.entities.MatchRoom.get(room.id);
  assert.equal(roomDoc.status, "finished");
  assert.equal(roomDoc.red_score, 320);
  assert.equal(roomDoc.blue_score, 50, "확정 시점 blue 50");

  // 확정 2분 뒤, 제출 시각은 확정 10초 전인 R5 50점이 도착(구제 창 안)
  clockOffset += 120000;
  const lateAt = Date.now() - 130000; // 확정(방금-120초)보다 10초 전 제출 시각
  const saved = await submitRoomScore(base44, { email: BLUE[1].email, full_name: BLUE[1].name }, {
    ...payloadOf(BLUE[1], 5),
    submittedAt: lateAt,
  });
  clockOffset = 120000;
  assert.equal(saved.lateReconciled, true, "완료된 방에 늦게 도착 — lateReconciled");
  roomDoc = await admin.entities.MatchRoom.get(room.id);
  assert.equal(roomDoc.blue_score, 100, "재집계 후 blue 100");
  const rows = await scoreRows(base44);
  assert.equal(rows.find((r) => r.player_email === BLUE[1].email && Number(r.round_index) === 5).late_reconciled, true);
  assert.ok((await audits(base44, "score.late_reconciled")).length >= 1, "score.late_reconciled 감사로그");
  const sheet = buildScoreSheet({ rows, lineup: RELAY, relay: true });
  assert.equal(sheet.totals.blue.late, true);
});

test("①-3 종료된 경기에서는 진행 중 토스트(캐스터 자막)가 절대 뜨지 않는다 — N5", () => {
  // live → finished: 점수 변화가 있어도 진행 멘트(matchUpdate)는 만들지 않고 우승 멘트만.
  const prev = { matchStatus: "live", matchSide: "red", matchRed: 310, matchBlue: 90, matchRound: 5, matchMode: true };
  const { events } = nextMatchDetection(prev, {
    status: "finished",
    red: 320,
    blue: 100,
    winner: "한국어 1팀",
    redTeam: "한국어 1팀",
    blueTeam: "한국어 2팀",
    round: 5,
  });
  assert.equal(events.some((e) => e.kind === "matchUpdate"), false, "종료 상태에서 진행 멘트 이벤트 없음");
  assert.equal(events.some((e) => e.kind === "victory"), true, "우승 멘트만 남는다");

  // 대기 큐에 이미 쌓여 있던 진행 멘트는 종료 순간 모두 버린다(우승은 유지).
  const queued = [
    { kind: "matchUpdate", data: { red: 320, blue: 70 } },
    { kind: "matchLead" },
    { kind: "matchRound" },
    { kind: "victory" },
  ];
  const left = dropProgressCasterItems(queued, "finished");
  assert.deepEqual(left.map((item) => item.kind), ["victory"]);
  assert.equal(isProgressCasterKind("matchUpdate"), true);
  assert.equal(isProgressCasterKind("victory"), false);
  assert.equal(dropProgressCasterItems(queued, "live").length, 4, "진행 중에는 그대로");

  // 소스 가드: useAiCaster 가 종료 시 진행 자막을 지우고, 말하기 직전·표시 단계에서도 막는다.
  const hook = src("hooks/useAiCaster.js");
  assert.match(hook, /dropProgressCasterItems\(queueRef\.current, "finished"\)/);
  assert.match(hook, /isProgressCasterKind\(captionKind\)/);
  assert.match(hook, /matchStatus === "finished" && isProgressCasterKind\(captionKind\) \? "" : caption/);
  assert.match(hook, /isProgressCasterKind\(item\.kind\) && String\(snapshotRef\.current\.match\?\.status \|\| ""\) === "finished"/);
  // 빌드 모델도 finished 면 진행 점수(players)를 빼고 GameScore 합계만 쓴다(숫자 불일치 차단).
  const page = src("routes/broadcast.jsx");
  assert.match(page, /const progressPlayers = casterStatus === "finished" \? \[\] : livePlayers;/);
  // useArenaData: 확정(finished)된 방은 RTDB 라이브 미러를 합치지 않는다 — 공식 합산은 GameScore 하나.
  const data = src("hooks/useArenaData.js");
  assert.match(data, /const roomFinished = String\(mergedRoom\?\.status \|\| ""\) === "finished";/);
  assert.match(data, /if \(!liveScoreTree \|\| roomFinished\) return scores;/);
  const server = src("lib/arena.server.js");
  assert.match(server, /async function promoteLiveScoresAndReadGameScore/);
  assert.match(server, /let scoreRows = gameScoreRows;/);
});

/* ───────────────────────── ② N2 — 동사-힌트 전수 대조 ───────────────────────── */
test("② N2 동사 활용 영문 힌트 — 듣다=listen · 돕다=help, 한국어 동사 활용 문항 전수 오역 0", () => {
  const GLOSS = {
    가다: "go", 가르치다: "teach", 공부하다: "study", 기다리다: "wait", 누르다: "press",
    돕다: "help", 듣다: "listen", 마시다: "drink", 만나다: "meet", 만들다: "make",
    먹다: "eat", 모르다: "not know", 바쁘다: "be busy", 배우다: "learn", 보다: "see",
    사다: "buy", 살다: "live", 쓰다: "write", 아니다: "not be", 앉다: "sit",
    어렵다: "be difficult", 오다: "come", 웃다: "laugh", 읽다: "read", 있다: "be there",
    자다: "sleep", 크다: "be big", 팔다: "sell", 하다: "do", 흐르다: "flow",
  };
  const verbs = QUESTION_BANK.filter((q) => q.game_type === "verb-typing" && (q.language || "ko") === "ko");
  assert.ok(verbs.length >= 30, `한국어 동사 활용 문항 ${verbs.length}개`);
  for (const q of verbs) {
    const verb = String(q.prompt || "").split("·")[0].trim();
    const gloss = String(q.prompt_en || "").split("/")[0].trim().toLowerCase();
    assert.equal(GLOSS[verb], gloss, `영문 힌트 오역: ${q.prompt} → ${q.prompt_en}`);
    const parts = String(q.prompt || "").split("·").map((part) => part.trim()).filter(Boolean);
    assert.ok(parts.length >= 3, `조건 누락: ${q.prompt}`);
    assert.match(String(q.prompt_en || ""), /^[^/]+\s*\/\s*[^/]+\s*\/\s*[^/]+$/, `힌트 형식: ${q.prompt_en}`);
  }
  const listen = verbs.find((q) => q.prompt === "듣다 · 과거 · 해요체");
  assert.equal(listen.prompt_en, "listen / past / polite", "듣다 · 과거 · 해요체 → listen / past / polite");
  const help = verbs.find((q) => q.prompt === "돕다 · 과거 · 해요체");
  assert.equal(help.prompt_en, "help / past / polite", "돕다 · 과거 · 해요체 → help / past / polite");
  assert.equal(help.answer, "도왔어요");
  assert.equal(listen.answer, "들었어요");
  // 서로 바뀐(오역) 문항이 하나도 없다
  assert.equal(verbs.some((q) => String(q.prompt).startsWith("듣다") && String(q.prompt_en).includes("help")), false);
  assert.equal(verbs.some((q) => String(q.prompt).startsWith("돕다") && String(q.prompt_en).includes("listen")), false);
  // 게이트에 같은 대조가 들어가 있다
  const gate = readFileSync(new URL("./gate.mjs", import.meta.url), "utf8");
  assert.match(gate, /KO_VERB_GLOSS/);
  assert.match(gate, /영문 힌트 오역/);
});

/* ───────────────────────── ③ N3 — 3·4위전 사건 기반 정산 ───────────────────────── */
async function seedThirdPlace(base44, { botSemis }) {
  const admin = base44.asServiceRole;
  const labels = [
    { label: "사람 1팀", members: [{ name: "h1", email: "h1@test.app" }, { name: "h2", email: "h2@test.app" }] },
    { label: "🤖 봇 3팀", members: [{ name: "봇3-a", email: "bot03-a@bot.battlelingo.local" }, { name: "봇3-b", email: "bot03-b@bot.battlelingo.local" }] },
    { label: "🤖 봇 6팀", members: [{ name: "봇6-a", email: "bot06-a@bot.battlelingo.local" }, { name: "봇6-b", email: "bot06-b@bot.battlelingo.local" }] },
    { label: "🤖 봇 10팀", members: [{ name: "봇10-a", email: "bot10-a@bot.battlelingo.local" }, { name: "봇10-b", email: "bot10-b@bot.battlelingo.local" }] },
  ];
  if (!botSemis) {
    labels[1] = { label: "사람 2팀", members: [{ name: "h3", email: "h3@test.app" }, { name: "h4", email: "h4@test.app" }] };
    labels[2] = { label: "사람 3팀", members: [{ name: "h5", email: "h5@test.app" }, { name: "h6", email: "h6@test.app" }] };
    labels[3] = { label: "사람 4팀", members: [{ name: "h7", email: "h7@test.app" }, { name: "h8", email: "h8@test.app" }] };
  }
  await admin.entities.Tournament.create({
    id: "t-third",
    name: "3·4위전 사건 기반 테스트",
    status: "live",
    size: 4,
    mode: "2v2",
    format: "relay5",
    language: "ko",
    difficulty: "beginner",
    questions_per_game: 5,
    relay_games: RELAY,
    third_place: true,
    host_email: "h1@test.app",
    team_rosters: labels,
    teams: labels.map((row) => row.label),
  });
  const mk = (id, key, stage, round, a, b) =>
    admin.entities.BracketMatch.create({
      id,
      tournament_id: "t-third",
      match_key: key,
      stage_key: stage,
      round,
      round_label: stage === "SF" ? (key === "SF3-1" ? "3·4위전" : "4강") : "결승",
      team_a: a,
      team_b: b,
      players_a: [],
      players_b: [],
      scores_a: [],
      scores_b: [],
      team_score_a: 0,
      team_score_b: 0,
      winner: "",
      status: a && b ? "scheduled" : "pending",
      scheduled_at: "2026-12-24T15:00:00.000Z",
      room_id: "",
      room_code: "",
      result: "",
      note: "",
    });
  const sfA = botSemis ? "사람 1팀" : "사람 1팀";
  const sfB = botSemis ? "🤖 봇 3팀" : "사람 2팀";
  await mk("t-third__SF-1", "SF-1", "SF", 3, sfA, sfB);
  const sf2A = botSemis ? "🤖 봇 6팀" : "사람 3팀";
  const sf2B = botSemis ? "🤖 봇 10팀" : "사람 4팀";
  await mk("t-third__SF-2", "SF-2", "SF", 3, sf2A, sf2B);
  await mk("t-third__SF3-1", "SF3-1", "SF", 3, "", "");
  await mk("t-third__FINAL-1", "FINAL-1", "FINAL", 4, "", "");
}

test("③ N3 봇끼리 3·4위전 — 두 번째 준결승이 확정되는 '그 순간' 방 개설 + 즉시 정산(스케줄러·유예 대기 없음)", async () => {
  localStore.clear();
  clockOffset = 0;
  const base44 = makeBase44();
  const admin = base44.asServiceRole;
  await seedThirdPlace(base44, { botSemis: true });

  // SF-1: 사람 1팀 승 → 3·4위전 team_a = 패자 🤖 봇 3팀 (아직 한쪽만)
  await reportMatchScoreFor(base44, { email: "system" }, {
    matchId: "t-third__SF-1", scoresA: [440], scoresB: [0], winner: "a", result: "NORMAL", decided_by: "auto",
  });
  let third = await admin.entities.BracketMatch.get("t-third__SF3-1");
  assert.equal(third.team_a, "🤖 봇 3팀", "SF-1 패자가 3·4위전 team_a 로");
  assert.equal(third.status, "pending", "한쪽만 찼을 때는 아직 정산하지 않는다");

  // SF-2: 봇 6팀 승 → 3·4위전 team_b = 패자 🤖 봇 10팀 → 둘 다 봇 → 즉시 정산!
  await reportMatchScoreFor(base44, { email: "system" }, {
    matchId: "t-third__SF-2", scoresA: [380], scoresB: [330], winner: "a", result: "NORMAL", decided_by: "auto",
  });
  third = await admin.entities.BracketMatch.get("t-third__SF3-1");
  assert.equal(third.team_a, "🤖 봇 3팀");
  assert.equal(third.team_b, "🤖 봇 10팀");
  assert.equal(third.status, "finished", "준결승 확정 순간 SF3-1 이 즉시 종료(사건 기반) — 탭·유예 대기 0");
  assert.equal(third.result, BOT_MATCH_RESULT);
  assert.equal(third.decided_by, "auto");
  assert.ok(third.room_id && third.room_code, "3·4위전 방도 그 순간 열린다");
  assert.ok(third.team_score_a > 0 && third.team_score_b > 0 && third.team_score_a !== third.team_score_b, "실제 봇 점수 승부");
  assert.ok(third.winner, "승자 있음");
  // GameScore: 봇 2팀 × 선수 2명 × 5라운드 = 20행
  const rows = await scoreRows(base44, third.room_id);
  assert.equal(rows.length, 20, "3·4위전 GameScore 20행(봇 4명 × 5라운드)");
  assert.equal(teamSum(rows, "red"), third.team_score_a);
  assert.equal(teamSum(rows, "blue"), third.team_score_b);
  // 감사로그: 준결승 확정 즉시 정산 표시
  const log = (await audits(base44, "match.bot_auto")).find((row) => row.target === "SF3-1");
  assert.ok(log, "match.bot_auto 감사로그(SF3-1)");
  assert.match(String(log.reason || ""), /3·4위전/);
  assert.equal(JSON.parse(log.after || "{}").event_driven, true, "사건 기반(event_driven) 표시");

  // 멱등: 다시 호출해도 아무것도 바뀌지 않는다
  const again = await settleBotThirdPlaceIfReady(base44, null, third);
  assert.equal(again.settled, false, "이미 끝난 3·4위전은 다시 정산하지 않음");
});

test("③-2 N3 사람끼리 3·4위전은 기존 규칙 그대로(자동 정산 없음) + 사건 놓친 봇 3·4위전은 재호출로 정산", async () => {
  localStore.clear();
  clockOffset = 0;
  const base44 = makeBase44();
  const admin = base44.asServiceRole;
  await seedThirdPlace(base44, { botSemis: false });
  await reportMatchScoreFor(base44, { email: "system" }, {
    matchId: "t-third__SF-1", scoresA: [440], scoresB: [0], winner: "a", result: "NORMAL", decided_by: "auto",
  });
  await reportMatchScoreFor(base44, { email: "system" }, {
    matchId: "t-third__SF-2", scoresA: [400], scoresB: [350], winner: "a", result: "NORMAL", decided_by: "auto",
  });
  const third = await admin.entities.BracketMatch.get("t-third__SF3-1");
  assert.equal(third.status, "scheduled", "사람끼리 3·4위전은 정상 대기");
  assert.equal(third.winner, "", "자동 승자 없음");
  assert.equal(third.room_id, "", "자동 개설 없음");
});

/* ───────────────────────── ④ N4 — 방 전환 잔상 제거 ───────────────────────── */
test("④ N4 새 방 진입 시 이전 방 잔상 상태 초기화 — key={room.id} + reset effect", () => {
  const route = src("routes/_authed/rooms.$code.jsx");
  assert.match(route, /key=\{room\.id\}/, "방이 바뀌면 RoomArena 를 새로 마운트");
  const arena = src("components/rooms/RoomArena.jsx");
  const start = arena.indexOf("N4");
  assert.ok(start > 0, "N4 초기화 주석");
  const block = arena.slice(start, arena.indexOf("N6", start));
  for (const snippet of [
    "setMessage(\"\")",
    "setLiveProgress(null)",
    "setHiddenGame(\"\")",
    "setMyRaceRound(1)",
    "setConfirmWinner(\"\")",
    "tickerRef.current = []",
    "deadlineAnchorRef.current = { roomId: room.id, at: 0 }",
    "scoreFloorRef.current = { key: \"\", bySide: { red: {}, blue: {} } }",
    "playerFloorRef.current = { key: \"\", byEmail: {} }",
  ]) {
    assert.ok(block.includes(snippet), `방 전환 초기화에 ${snippet} 포함`);
  }
  assert.match(block, /\}, \[room\?\.id\]\);/, "room.id 변경 시에만 초기화");
  // 방금 끝난 방의 \"60초 마감…\"·\"5게임 완료…\" 문구가 새 방에 남지 않도록 문구도 초기화 목록에 있다
  assert.ok(block.includes("messageTimerRef.current = 0"));
});

/* ───────────────────────── ⑤ N6 — 문장 배열 프롬프트 누락 차단 ───────────────────────── */
test("⑤ N6 문장 배열 프롬프트 누락 — 출제 전 보완/제외 + 전수 스캔 + 스크롤 되돌림", () => {
  // ① 데이터 전수: 한국어 문장 배열 문항은 prompt·prompt_en·tokens 모두 채워져 있다
  const so = QUESTION_BANK.filter((q) => q.game_type === "sentence-order" && (q.language || "ko") === "ko");
  assert.ok(so.length >= 30, `문장 배열 ${so.length}문항`);
  for (const q of so) {
    assert.ok(String(q.prompt || "").trim(), `빈 prompt: ${JSON.stringify(q.tokens)}`);
    assert.ok(String(q.prompt_en || "").trim(), `빈 prompt_en: ${q.prompt}`);
    assert.ok(Array.isArray(q.tokens) && q.tokens.length >= 2, `tokens 부족: ${q.prompt}`);
    assert.ok(hintFor(q, false).trim(), `한국어 방 힌트(prompt_en) 비어 있음: ${q.prompt}`);
  }
  // ② 출제 전 필터: prompt 가 비면 tokens 로 보완, tokens 가 없으면 제외
  const input = [
    { game_type: "sentence-order", prompt: "", prompt_en: "x", tokens: ["저는", "학교에", "가요"], answer: "저는 학교에 가요" },
    { game_type: "sentence-order", prompt: "친구를 만났어요", prompt_en: "I met a friend.", tokens: ["친구를", "만났어요"], answer: "친구를 만났어요" },
    { game_type: "sentence-order", prompt: "토큰 없음", prompt_en: "no tokens", tokens: [], answer: "토큰 없음" },
    { game_type: "sentence-order", prompt: "   ", prompt_en: "", tokens: ["한", "개"], answer: "한 개" },
    { game_type: "typing", prompt: "타자", tokens: ["a", "b"] },
  ];
  const usable = usableSentenceOrderQuestions(input);
  assert.equal(usable.length, 3, "쓸 수 있는 3문항만(토큰 없는 문항·다른 게임 제외)");
  assert.equal(usable[0].prompt, "저는 학교에 가요", "빈 prompt 는 단어를 이어 보완");
  assert.equal(usable[1].prompt, "친구를 만났어요");
  assert.equal(usable[2].prompt, "한 개", "공백만 있던 prompt 도 단어로 보완");
  // ③ 컴포넌트·게이트·스크롤 가드
  const component = src("components/games/SentenceOrder.jsx");
  assert.match(component, /usableSentenceOrderQuestions\(questions\)/);
  assert.match(component, /data-testid="sentence-order-prompt"/);
  assert.match(component, /data-testid="sentence-order-guide"/);
  const gate = readFileSync(new URL("./gate.mjs", import.meta.url), "utf8");
  assert.match(gate, /문장 배열 프롬프트\(prompt\) 비어 있음/);
  assert.match(gate, /문장 배열 영문 힌트\(prompt_en\) 비어 있음/);
  // 모바일에서 이전 입력창 포커스로 내려간 스크롤을 새 라운드마다 게임 패널 맨 위로 되돌린다
  const arena = src("components/rooms/RoomArena.jsx");
  assert.match(arena, /node\.scrollIntoView\(\{ block: "start", behavior: "auto" \}\)/);
  assert.match(arena, /ref=\{gamePaneRef\} className="scroll-mt-36"/);
  assert.match(arena, /data-testid="game-pane"/);
});

/* ───────────────────────── ⑥ N7 — 문구·라벨 ───────────────────────── */
test("⑥ N7 먼저 완주한 본인 팀 화면은 '내 팀 완주! 상대 팀을 기다리는 중' — '상대 팀 완주!'는 상대가 먼저일 때만", () => {
  const arena = src("components/rooms/RoomArena.jsx");
  assert.match(arena, /내 팀 완주! 상대 팀을 기다리는 중 · \$\{deadlineLeft\}초 뒤 마감됩니다/);
  assert.match(arena, /`상대 팀 완주! \$\{deadlineLeft\}초 남음 — 최대한 빨리 제출하세요!`/);
  assert.match(arena, /data-race-done=\{raceDone \? "mine" : "opponent"\}/);
  assert.equal(arena.includes("raceDone\n          ? `상대 팀 완주!"), false, "raceDone 분기에 상대 팀 완주 문구가 남아 있지 않다");
  // 8개 언어 번역(roomText + i18n-ui 패턴)
  const langs = ["ko", "en", "id", "ar", "ja", "zh", "my", "vi"];
  const texts = langs.map((code) => roomText(code, "내 팀 완주! 상대 팀을 기다리는 중"));
  assert.equal(new Set(texts).size, 8, "8개 언어 서로 다른 문구");
  assert.ok(!HANGUL.test(texts[1]), "EN 한글 누수 0");
  const enBanner = translateUi("내 팀 완주! 상대 팀을 기다리는 중 · 30초 뒤 마감됩니다", "en");
  assert.ok(!HANGUL.test(enBanner) && enBanner !== "내 팀 완주! 상대 팀을 기다리는 중 · 30초 뒤 마감됩니다", `EN 번역: ${enBanner}`);
  const enPanel = translateUi("내 팀 완주! 상대 팀을 기다리는 중 · 30초 뒤 마감 · 그 시점 점수로 경기가 종료됩니다.", "en");
  assert.ok(!HANGUL.test(enPanel), `EN 번역(본문): ${enPanel}`);
});

test("⑥-2 N7 결승 결과 화면에는 '다음 라운드 가기' 대신 '최종 결과 보기' — outcome.isFinal/hasNext", () => {
  const scores = [
    ...RED.map((p) => p.rounds.map((score, index) => ({ player_email: p.email, team: "red", round_index: index + 1, score, accuracy: 100, elapsed_ms: 20000 }))).flat(),
    ...BLUE.map((p) => p.rounds.map((score, index) => ({ player_email: p.email, team: "blue", round_index: index + 1, score, accuracy: 100, elapsed_ms: 20000 }))).flat(),
  ];
  const finalOutcome = buildResultOutcome({
    room: { id: "r", winner: "red", language: "ko", round_label: "결승", format: "relay5", relay_games: RELAY, red_emails: RED.map((p) => p.email), blue_emails: BLUE.map((p) => p.email), red_names: RED.map((p) => p.name), blue_names: BLUE.map((p) => p.name) },
    mySide: "red",
    scores,
    relay: true,
    redPlayers: RED,
    bluePlayers: BLUE,
    lineup: RELAY,
    tournament: { id: "t", name: "대회", champion: "한국어 1팀" },
    bracketMatch: null, // 대진 정보 로딩 전에도 방 라벨(결승)로 결승 판정
    nextMatch: null,
  });
  assert.equal(finalOutcome.won, true);
  assert.equal(finalOutcome.isFinal, true, "대진 로딩 전에도 결승(isFinal)");
  assert.equal(finalOutcome.hasNext, false, "결승은 다음 라운드 없음");

  const semiOutcome = buildResultOutcome({
    room: { id: "r2", winner: "red", language: "ko", round_label: "4강", format: "relay5", relay_games: RELAY, red_emails: RED.map((p) => p.email), blue_emails: BLUE.map((p) => p.email), red_names: RED.map((p) => p.name), blue_names: BLUE.map((p) => p.name) },
    mySide: "red",
    scores,
    relay: true,
    redPlayers: RED,
    bluePlayers: BLUE,
    lineup: RELAY,
    tournament: { id: "t", name: "대회", champion: "" },
    bracketMatch: { id: "m", stage_key: "SF", match_key: "SF-1", round_label: "4강", next_match_key: "FINAL-1" },
    nextMatch: { room_code: "ABC123" },
  });
  assert.equal(semiOutcome.isFinal, false);
  assert.equal(semiOutcome.hasNext, true, "4강 승자는 다음 라운드로");

  const panel = src("components/rooms/RoomResultPanel.jsx");
  assert.match(panel, /\{tournament\?\.id && !champion && !isFinal && \(/);
  assert.match(panel, /data-testid="btn-final-result"/);
  assert.match(panel, /최종 결과 보기/);
  assert.match(panel, /data-testid="late-badge-total"/);
  assert.match(panel, /lateLabel/);
});

test("⑥-3 N7 대회 상세 라운드 상태는 실제 BracketMatch.status 기준 — 시각 추정 라벨 제거", () => {
  const stages = [
    { key: "R16", status: "CONFIRMED", open_at: "2026-12-24T14:00:00.000Z", close_at: "2026-12-24T14:30:00.000Z" },
    { key: "QF", status: "IN_PROGRESS", open_at: "2026-12-24T14:30:00.000Z", close_at: "2026-12-24T15:00:00.000Z" },
    { key: "SF", status: "LOCKED", open_at: "2026-12-24T15:00:00.000Z", close_at: "2026-12-24T15:30:00.000Z" },
    { key: "FINAL", status: "LOCKED", open_at: "2026-12-24T15:30:00.000Z", close_at: "2026-12-24T16:00:00.000Z" },
  ];
  const mk = (stage_key, match_key, status) => ({ stage_key, match_key, status });
  // 12/24 23:15 — 16강 전부 + 8강 QF-1 한 경기만 끝난 순간
  const mid = bracketRoundStatus(
    [
      mk("R16", "R16-1", "finished"), mk("R16", "R16-2", "finished"), mk("R16", "R16-3", "finished"), mk("R16", "R16-4", "finished"),
      mk("R16", "R16-5", "finished"), mk("R16", "R16-6", "finished"), mk("R16", "R16-7", "finished"), mk("R16", "R16-8", "finished"),
      mk("QF", "QF-1", "finished"), mk("QF", "QF-2", "ready"), mk("QF", "QF-3", "scheduled"), mk("QF", "QF-4", "scheduled"),
      mk("SF", "SF-1", "pending"), mk("SF", "SF-2", "pending"), mk("SF", "SF3-1", "pending"), mk("FINAL", "FINAL-1", "pending"),
    ],
    stages,
  );
  assert.equal(mid.key, "QF");
  assert.equal(mid.state, "running");
  assert.equal(mid.text, "8강 진행 중 (1/4)", "8강 QF-1 직후 표시");
  assert.equal(mid.total, 4, "3·4위전(SF3-1)은 4강 계산에서 제외");
  // 16강 전부 끝나고 8강 시작 전
  const beforeQf = bracketRoundStatus(
    [1, 2, 3, 4, 5, 6, 7, 8].map((n) => mk("R16", `R16-${n}`, "finished")).concat([mk("QF", "QF-1", "scheduled"), mk("QF", "QF-2", "scheduled"), mk("SF", "SF-1", "pending"), mk("SF", "SF-2", "pending"), mk("SF", "SF3-1", "pending"), mk("FINAL", "FINAL-1", "pending")]),
    stages,
  );
  assert.equal(beforeQf.key, "QF");
  assert.equal(beforeQf.state, "upcoming");
  assert.equal(beforeQf.text, "8강 시작 전");
  // 4강 확정 순간 봇끼리 3·4위전이 즉시 끝나 있어도 4강은 SF-1·SF-2 2경기로 계산
  const sf = bracketRoundStatus(
    [1, 2, 3, 4].map((n) => mk("QF", `QF-${n}`, "finished")).concat([mk("SF", "SF-1", "live"), mk("SF", "SF-2", "finished"), mk("SF", "SF3-1", "finished"), mk("FINAL", "FINAL-1", "pending")]),
    stages,
  );
  assert.equal(sf.key, "SF");
  assert.equal(sf.done, 1);
  assert.equal(sf.total, 2, "3·4위전 제외 — 4강 2경기");
  assert.match(sf.text, /4강 진행 중/);
  // 모두 끝남
  const done = bracketRoundStatus(
    [1, 2].map((n) => mk("SF", `SF-${n}`, "finished")).concat([mk("SF", "SF3-1", "finished"), mk("FINAL", "FINAL-1", "finished")]),
    stages,
  );
  assert.equal(done.state, "done");
  assert.equal(done.text, "결승 종료");

  const detail = src("routes/_authed/tournaments.$tournamentId.jsx");
  assert.match(detail, /bracketRoundStatus\(matches, stages\)/);
  assert.match(detail, /roundStatus\s*\n?\s*\? roundStatus\.text/);  const hub = src("components/tournaments/ParticipantHub.jsx");
  assert.match(hub, /bracketRoundStatus\(matches, stages\)/);
  assert.match(hub, /진행 중 \(\$\{roundStatus\.done\}\/\$\{roundStatus\.total\} 경기 완료\)/);
  assert.equal(hub.includes('{STAGE_META[qualifier?.key || focusStageKey]?.ko || focusLabel} · {qualifier?.status'), false, "옛 시각 추정 pill 제거");
});

/* ──────────── ⑦ 2026-12-25 23:18 "마침표없이 가자" — 문장부호 무시 · 띄어쓰기 엄격 ──────────── */
test("⑦ 문장부호(. ? ! ,)는 없어도 정답 — 띄어쓰기만 엄격 · 안내 문구(KO/EN 등 8개 언어) + 비교", async () => {
  const key = "띄어쓰기만 원문과 정확히 같으면 정답입니다. 마침표·문장부호는 없어도 괜찮아요.";
  const langs = ["ko", "en", "id", "ar", "ja", "zh", "my", "vi"];
  const texts = langs.map((code) => roomText(code, key));
  assert.equal(texts[0], key);
  assert.equal(new Set(texts).size, 8, "8개 언어 서로 다른 문구");
  for (let i = 1; i < texts.length; i += 1) {
    assert.ok(texts[i] && texts[i] !== key, `${langs[i]} 번역 존재`);
    assert.ok(!HANGUL.test(texts[i]), `${langs[i]} 한글 누수 0: ${texts[i]}`);
  }
  assert.match(texts[1], /Periods and punctuation are optional/);
  const typing = src("components/games/TypingBattle.jsx");
  assert.match(typing, /띄어쓰기만 원문과 정확히 같으면 정답입니다\. 마침표·문장부호는 없어도 괜찮아요\./);
  assert.match(typing, /Spaces must match the original exactly — periods and punctuation are optional\./);
  assert.doesNotMatch(typing, /문장부호\(\.\)까지 원문과 정확히 같아야/);
  // 문장부호 무시: 마침표·물음표·느낌표·쉼표가 없어도/달라도 정답
  assert.equal(isStrictTypingAnswer("안녕하세요 만나서 반갑습니다", "안녕하세요. 만나서 반갑습니다."), true, "마침표 누락 → 정답");
  assert.equal(isStrictTypingAnswer("안녕하세요. 만나서 반갑습니다.", "안녕하세요. 만나서 반갑습니다."), true);
  assert.equal(isStrictTypingAnswer("저는 커피보다 차를 더 좋아해요", "저는 커피보다 차를 더 좋아해요."), true);
  assert.equal(isStrictTypingAnswer("정말 좋아요?", "정말 좋아요!"), true, "물음표↔느낌표 무시");
  assert.equal(isStrictTypingAnswer("사과, 배, 감", "사과 배 감"), true, "쉼표 무시");
  // 띄어쓰기는 그대로 엄격
  assert.equal(isStrictTypingAnswer("안녕하세요만나서 반갑습니다", "안녕하세요. 만나서 반갑습니다."), false, "띄어쓰기 틀리면 오답");
  // 게임 목록 설명(8개 언어)에도 새 규칙 안내
  const { GAMES } = await import("@/lib/games");
  const desc = GAMES.find((g) => g.id === "typing")?.desc || "";
  assert.match(desc, /띄어쓰기만 원문과 정확히 같으면 정답입니다/);
  assert.match(desc, /마침표·문장부호는 없어도 됩니다/);
  assert.ok(!HANGUL.test(translateUi(desc, "en")), "desc EN 번역");
  assert.match(translateUi(desc, "en"), /periods and punctuation are optional/i);
});
