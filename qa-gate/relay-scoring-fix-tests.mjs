// 2026-12-23 23:00 실전 버그 5건 + 주은 양 피드백 2건 회귀 테스트
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/relay-scoring-fix-tests.mjs
//
// ① 중계 0:0 무승부 방지(settling · DB 폴백)   ② late_reconcile 재집계 + late 점수 구제
// ③ 팀 합계 === 개인 카드 합 단일화               ④ 타이핑 90초 종료 전 15·10·5초 경고
// ⑤ 띄어쓰기 엄격 채점                          ⑥ IME 허용 + 음성 버스트/붙여넣기 차단
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// localStorage 대역 (RTDB·설정 저장용)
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

const { buildBroadcastModel } = await import("@/lib/broadcast");
const { liveScoreBoard, liveCardScore, savedTotalOf } = await import("@/lib/scoreMath");
const { roomText } = await import("@/lib/roomText");
const {
  normalizeTypingText,
  isStrictTypingAnswer,
  isStrictTypingAnswerAny,
  isSpacingOnlyMismatch,
  createTypingGuard,
  addedTextLength,
  timerWarnMark,
  TIMER_WARN_MARKS,
  readTimerSoundEnabled,
  writeTimerSoundEnabled,
  playTimerBeep,
  DICTATION_BURST_CHARS,
} = await import("@/lib/typingGuard");
const { reconcileRoom, submitRoomScore, LATE_SCORE_GRACE_MS } = await import("@/lib/arena.server");
const { mergeLiveRoom } = await import("@/lib/roomMerge");

const src = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

/* ── 인메모리 base44 (외부 DB·네트워크 없음) ─────────────────────────── */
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
        const doc = { created_date: new Date().toISOString(), ...clone(data), id };
        map.set(id, doc);
        return clone(doc);
      },
      async update(id, patch) {
        const doc = map.get(String(id));
        if (!doc) throw new Error(`${name}.update: not found ${id}`);
        Object.assign(doc, clone(patch));
        return clone(doc);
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
        const doc = { ...(map.get(key) || { id: key }), ...clone(data), id: key };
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

// 서버 시계 대역
const BASE = Date.now();
let clockOffset = 0;
Date.now = () => BASE + clockOffset;
const at = (ms) => new Date(BASE + ms).toISOString();

/* ── ① 중계 0:0 무승부 방지 ─────────────────────────────────────────── */
const finishedRoom = {
  id: "room-rn",
  code: "RN2Z7U",
  status: "finished",
  format: "relay5",
  mode: "2v2",
  team_size: 2,
  language: "ko",
  relay_games: ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"],
  total_rounds: 5,
  round_index: 5,
  red_label: "한국어 1팀",
  blue_label: "한국어 2팀",
  red_names: ["jjuni6178", "guddmsdk54"],
  blue_names: ["Minaah", "Sulli"],
  red_emails: ["jjuni6178@gmail.com", "guddmsdk54@gmail.com"],
  blue_emails: ["opecoded2018@gmail.com", "nigerianseolli@gmail.com"],
  red_score: 490,
  blue_score: 0,
  winner: "red",
  winner_reason: "score",
  red_elapsed_ms: 0,
  blue_elapsed_ms: 0,
};

const redRows = [
  ["jjuni6178@gmail.com", 1, 50], ["jjuni6178@gmail.com", 2, 50], ["jjuni6178@gmail.com", 3, 50],
  ["jjuni6178@gmail.com", 4, 50], ["jjuni6178@gmail.com", 5, 50],
  ["guddmsdk54@gmail.com", 1, 50], ["guddmsdk54@gmail.com", 2, 50], ["guddmsdk54@gmail.com", 3, 50],
  ["guddmsdk54@gmail.com", 4, 40], ["guddmsdk54@gmail.com", 5, 50],
].map(([email, round, score]) => ({ player_email: email, team: "red", round_index: round, score, elapsed_ms: 20000, accuracy: 100 }));
const blueRows = [
  ["opecoded2018@gmail.com", 1, 40], ["opecoded2018@gmail.com", 2, 50], ["opecoded2018@gmail.com", 3, 50],
  ["opecoded2018@gmail.com", 4, 50], ["opecoded2018@gmail.com", 5, 50],
].map(([email, round, score]) => ({ player_email: email, team: "blue", round_index: round, score, elapsed_ms: 30000, accuracy: 100, late_reconciled: true }));
const allRows = [...redRows, ...blueRows];

test("①-1 종료된 방인데 scores 아직 로딩 전(scoresLoading) → 결과 확정 금지(집계 중), 0:0 무승부 아님", () => {
  const model = buildBroadcastModel({ room: finishedRoom, scores: [], scoresLoading: true, questions: [], tournaments: [] });
  assert.equal(model.finished, true);
  assert.equal(model.settling, true);
  assert.equal(model.winnerSide, null, "집계 전에는 승자/무승부를 확정하지 않는다");
  assert.equal(model.decision.reason, "pending");
  assert.notEqual(model.decision.side, "draw");
  // 화면 문구가 '집계 중'이다
  assert.match(model.ticker[0], /집계/);
  // BroadcastStage 는 settling 이면 결과지 대신 집계 중 패널을 그리고 세리머니를 열지 않는다
  const stage = src("components/broadcast/BroadcastStage.jsx");
  assert.match(stage, /model\.settling \? \(/);
  assert.match(stage, /<BroadcastSettling model=\{model\} \/>/);
  assert.match(stage, /model\.finished \|\| model\.demo \|\| model\.settling/);
  assert.match(stage, /!model\.settling && !hideCeremony && model\.winnerSide/);
});

test("①-2 행이 비었지만 DB 요약(red_score/blue_score/winner)이 있으면 그 값으로 폴백 — 0:0 무승부 0건", () => {
  const model = buildBroadcastModel({ room: finishedRoom, scores: [], scoresLoading: false, questions: [], tournaments: [] });
  assert.equal(model.settling, false);
  assert.equal(model.dbFallback, true);
  assert.equal(model.red.score, 490);
  assert.equal(model.blue.score, 0);
  assert.equal(model.winnerSide, "red");
  assert.notEqual(model.winnerSide, "draw");
  assert.equal(model.decidedDetailOk ?? true, true);
  assert.match(model.decision.detail, /490/);
});

test("①-3 GameScore 행이 있으면 그 합이 단일 진실 — 490:240 정상 렌더", () => {
  const model = buildBroadcastModel({ room: finishedRoom, scores: allRows, scoresLoading: false, questions: [], tournaments: [] });
  assert.equal(model.settling, false);
  assert.equal(model.dbFallback, false);
  assert.equal(model.red.score, 490);
  assert.equal(model.blue.score, 240);
  assert.equal(model.winnerSide, "red");
  assert.equal(model.sheet.totals.red.score, 490);
  assert.equal(model.sheet.totals.blue.score, 240);
});

test("①-4 행도 없고 DB 점수·승자도 없는 진짜 0:0 종료 → '무승부'가 아니라 '무득점 종료'", () => {
  const zeroRoom = { ...finishedRoom, red_score: 0, blue_score: 0, winner: "", winner_reason: "" };
  const model = buildBroadcastModel({ room: zeroRoom, scores: [], scoresLoading: false, questions: [], tournaments: [] });
  assert.equal(model.winnerSide, null);
  assert.equal(model.decision.reason, "none");
  assert.notEqual(model.decision.side, "draw");
});

test("①-5 useRoom 은 방 점수를 다 읽기 전까지 scoresLoading 을 true 로 유지한다", () => {
  const hook = src("hooks/useArenaData.js");
  assert.match(hook, /scoresLoading: Boolean\(room\) && !scoresReady/);
  assert.match(hook, /scoresRoomId === room\.id/);
  const route = src("routes/broadcast.jsx");
  assert.match(route, /scoresLoading=\{scoresLoading\}/);
});

/* ── ② late_reconcile 재집계 + late 점수 구제 ──────────────────────── */
async function seedFinishedRoom(base44, { roomId, code, matchKey, finishedAt }) {
  const admin = base44.asServiceRole;
  const room = await admin.entities.MatchRoom.create({
    id: roomId,
    code,
    title: `테스트 · ${matchKey}`,
    status: "finished",
    format: "relay5",
    mode: "2v2",
    team_size: 2,
    language: "ko",
    relay_games: ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"],
    round_index: 5,
    red_label: "한국어 1팀",
    blue_label: "한국어 2팀",
    red_names: ["jjuni6178", "guddmsdk54"],
    blue_names: ["Minaah", "Sulli"],
    red_emails: ["jjuni6178@gmail.com", "guddmsdk54@gmail.com"],
    blue_emails: ["opecoded2018@gmail.com", "nigerianseolli@gmail.com"],
    red_score: 490,
    blue_score: 0,
    winner: "red",
    winner_reason: "score",
    finished_at: finishedAt,
    tournament_id: "t-test",
    bracket_match_id: `${roomId}__${matchKey}`,
  });
  const match = await admin.entities.BracketMatch.create({
    id: `${roomId}__${matchKey}`,
    tournament_id: "t-test",
    match_key: matchKey,
    stage_key: "R16",
    team_a: "한국어 1팀",
    team_b: "한국어 2팀",
    players_a: ["jjuni6178", "guddmsdk54"],
    players_b: ["Minaah", "Sulli"],
    scores_a: [250, 240],
    scores_b: [0, 0],
    team_score_a: 490,
    team_score_b: 0,
    winner: "한국어 1팀",
    status: "finished",
    result: "",
    decided_by: "auto",
    note: "경기방 자동 확정",
  });
  await admin.entities.Tournament.create({ id: "t-test", name: "테스트 대회", status: "live" });
  return { room, match };
}

async function seedRedRows(base44, roomId, code) {
  const admin = base44.asServiceRole;
  for (const row of redRows) {
    const [email, round, score] = [row.player_email, row.round_index, row.score];
    await admin.entities.GameScore.setMerge(`gs_${roomId}_${email.replace(/[^a-z0-9]/g, "_")}_${round}`, {
      ...row,
      room_id: roomId,
      room_code: code,
      tournament_id: "t-test",
    });
  }
}

test("②-1 reconcileRoom: 늦은 점수 행을 합쳐 방·브래킷(점수·winner·result NORMAL) + 감사로그(score.late_reconcile)", async () => {
  const base44 = makeBase44();
  const { room, match } = await seedFinishedRoom(base44, {
    roomId: "room-reconcile",
    code: "RCN001",
    matchKey: "R16-1",
    finishedAt: at(-10_000),
  });
  await seedRedRows(base44, room.id, room.code);
  for (const row of blueRows) {
    await base44.asServiceRole.entities.GameScore.setMerge(
      `gs_${room.id}_${row.player_email.replace(/[^a-z0-9]/g, "_")}_${row.round_index}`,
      { ...row, room_id: room.id, room_code: room.code, tournament_id: "t-test" },
    );
  }
  const res = await reconcileRoom(base44, room.id, { email: "system" }, "late 5행");
  assert.equal(res.red, 490);
  assert.equal(res.blue, 240);
  assert.equal(res.changed, true);
  const freshRoom = await base44.asServiceRole.entities.MatchRoom.get(room.id);
  assert.equal(freshRoom.blue_score, 240);
  assert.equal(freshRoom.red_score, 490);
  const freshMatch = await base44.asServiceRole.entities.BracketMatch.get(match.id);
  assert.equal(freshMatch.team_score_a, 490);
  assert.equal(freshMatch.team_score_b, 240);
  assert.deepEqual(freshMatch.scores_b, [240, 0]);
  assert.equal(freshMatch.result, "NORMAL", "자동 확정 result 빈값 → NORMAL");
  assert.equal(freshMatch.winner, "한국어 1팀");
  const audits = (await base44.asServiceRole.entities.AuditLog.list()).items;
  assert.ok(audits.some((row) => row.action === "score.late_reconcile" && /490/.test(String(row.after)) && /240/.test(String(row.after))));
});

test("②-2 submitRoomScore(확정 400초 뒤 도착): 클라이언트 제출 시각(submittedAt)이 구제 창 안이면 받아들이고 재집계한다", async () => {
  const base44 = makeBase44();
  const finishedAt = at(-400_000); // 확정 400초 경과 — 서버 시각만 보면 창 밖
  const { room, match } = await seedFinishedRoom(base44, {
    roomId: "room-late",
    code: "LAT001",
    matchKey: "R16-2",
    finishedAt,
  });
  await seedRedRows(base44, room.id, room.code);
  const res = await submitRoomScore(
    base44,
    { email: "nigerianseolli@gmail.com", full_name: "Sulli" },
    {
      roomId: room.id,
      gameType: "typing",
      score: 50,
      accuracy: 100,
      combo: 0,
      roundIndex: 2,
      elapsedMs: 1200,
      // 폰이 라운드를 마친 시각 = 확정 5초 전 — 창 안(기기 시계가 느려도 구제된다)
      submittedAt: BASE - 405_000,
    },
  );
  assert.equal(res.lateReconciled, true);
  assert.equal(res.lateExpired, false);
  assert.equal(res.blue, 50);
  const saved = await base44.asServiceRole.entities.GameScore.get(
    `gs_${room.id}_${"nigerianseolli@gmail.com".replace(/[^a-z0-9]/g, "_")}_2`,
  );
  assert.equal(saved.late_reconciled, true);
  assert.equal(saved.idempotency_key, `${room.id}:nigerianseolli@gmail.com:2`);
  const freshRoom = await base44.asServiceRole.entities.MatchRoom.get(room.id);
  assert.equal(freshRoom.blue_score, 50);
  const freshMatch = await base44.asServiceRole.entities.BracketMatch.get(match.id);
  assert.equal(freshMatch.team_score_b, 50);
  assert.equal(freshMatch.result, "NORMAL");
  const audits = (await base44.asServiceRole.entities.AuditLog.list()).items;
  assert.ok(audits.some((row) => row.action === "score.late_reconcile"));
  assert.ok(!audits.some((row) => row.action === "score.late_expired"));
});

test("②-3 창 밖 재시도라도 이미 저장된 행이 있으면 버리지 않고 재집계만 다시 돌려 자가 치유한다", async () => {
  const base44 = makeBase44();
  const finishedAt = at(-900_000);
  const { room } = await seedFinishedRoom(base44, {
    roomId: "room-heal",
    code: "HEAL01",
    matchKey: "R16-3",
    finishedAt,
  });
  await seedRedRows(base44, room.id, room.code);
  const email = "opecoded2018@gmail.com";
  const scoreId = `gs_${room.id}_${email.replace(/[^a-z0-9]/g, "_")}_3`;
  // 창 안에서 저장됐지만 재집계가 실패해 방·브래킷이 490:0 으로 남은 상태
  await base44.asServiceRole.entities.GameScore.setMerge(scoreId, {
    room_id: room.id,
    room_code: room.code,
    tournament_id: "t-test",
    player_email: email,
    team: "blue",
    round_index: 3,
    score: 50,
    late_reconciled: true,
  });
  const res = await submitRoomScore(
    base44,
    { email, full_name: "Minaah" },
    { roomId: room.id, gameType: "typing", score: 50, accuracy: 100, combo: 0, roundIndex: 3, elapsedMs: 800, submittedAt: BASE - 950_000 },
  );
  assert.equal(res.lateReconciled, true);
  assert.equal(res.lateExpired, false);
  assert.equal(res.blue, 50);
  const freshRoom = await base44.asServiceRole.entities.MatchRoom.get(room.id);
  assert.equal(freshRoom.blue_score, 50);
  const audits = (await base44.asServiceRole.entities.AuditLog.list()).items;
  assert.ok(audits.some((row) => row.action === "score.late_reconcile"));
});

test("②-4 submitScore validator 가 submittedAt·total·idemKey 를 지우지 않는다(과거 zod strip 버그) + 구제 창 5분", () => {
  const fns = src("lib/server-fns.js");
  const block = fns.slice(fns.indexOf("export const submitScore"), fns.indexOf("export const saveSolo"));
  assert.match(block, /submittedAt:\s*z\.union/);
  assert.match(block, /total:\s*z\.number/);
  assert.match(block, /idemKey:\s*z\.string/);
  assert.ok(LATE_SCORE_GRACE_MS >= 300000, "구제 창 5분 이상");
  const arena = src("lib/arena.server.js");
  assert.match(arena, /reconcileWithRetry/);
  assert.match(arena, /idempotency_key/);
  assert.match(arena, /result: resultCode/);
});

/* ── ③ 팀 합계 === 개인 카드 합 단일화 ─────────────────────────────── */
test("③-1 liveScoreBoard: 팀 합계는 언제나 소속 선수 카드 점수 합과 정확히 같다", () => {
  const rows = [{ player_email: "jjuni6178@gmail.com", team: "red", round_index: 1, score: 50 }];
  const players = [
    { email: "jjuni6178@gmail.com", team: "red", score: 999, liveView: { roundIndex: 2, roundScore: 30, totalQuestions: 5 } },
    { email: "guddmsdk54@gmail.com", team: "red", score: 190, liveView: { roundIndex: 2, roundScore: 20, totalQuestions: 5 } },
    { email: "opecoded2018@gmail.com", team: "blue", score: 0, liveView: { roundIndex: 1, roundScore: 0, totalQuestions: 5 } },
    { email: "nigerianseolli@gmail.com", team: "blue", score: 50, liveView: { roundIndex: 1, roundScore: 30, totalQuestions: 5 } },
  ];
  const room = {
    red_emails: ["jjuni6178@gmail.com", "guddmsdk54@gmail.com"],
    blue_emails: ["opecoded2018@gmail.com", "nigerianseolli@gmail.com"],
  };
  const board = liveScoreBoard({ rows, players, room, finished: false });
  for (const side of ["red", "blue"]) {
    const sum = Object.values(board[side].byEmail).reduce((a, b) => a + b, 0);
    assert.equal(board[side].total, sum, `${side}: 팀 합계 === 카드 합`);
    board[side].emails.forEach((email) => assert.equal(typeof board[side].byEmail[email], "number"));
  }
  // RTDB player.score(999 · 190)를 절대 섞지 않는다
  assert.equal(board.red.byEmail["jjuni6178@gmail.com"], 80); // 50 저장 + 30 진행
  assert.equal(board.red.byEmail["guddmsdk54@gmail.com"], 20); // 저장 0 + 20 진행
  assert.equal(board.red.total, 100);
  assert.equal(board.blue.byEmail["opecoded2018@gmail.com"], 0);
  assert.equal(board.blue.total, 30);
});

test("③-2 종료( finished ) 후에는 진행 점수를 빼고 저장 GameScore 합계만 — 카드 합 = 팀 합계", () => {
  const board = liveScoreBoard({
    rows: allRows,
    players: [
      { email: "jjuni6178@gmail.com", team: "red", score: 999, liveView: { roundIndex: 5, roundScore: 50, totalQuestions: 5 } },
    ],
    room: finishedRoom,
    finished: true,
  });
  assert.equal(board.red.total, 490);
  assert.equal(board.blue.total, 240);
  assert.equal(board.red.byEmail["jjuni6178@gmail.com"], 250);
  assert.equal(board.red.byEmail["guddmsdk54@gmail.com"], 240);
  assert.equal(board.red.byEmail["jjuni6178@gmail.com"] + board.red.byEmail["guddmsdk54@gmail.com"], board.red.total);
  assert.equal(board.blue.byEmail["opecoded2018@gmail.com"] + board.blue.byEmail["nigerianseolli@gmail.com"], board.blue.total);
});

test("③-3 라운드 정보가 없는 선수는 RTDB score 대신 저장 GameScore 만 쓴다(출처 단일화)", () => {
  const score = liveCardScore([{ player_email: "a@b.c", team: "red", round_index: 1, score: 40 }], { email: "a@b.c", team: "red", score: 500 });
  assert.equal(score, 40);
  const board = liveScoreBoard({
    rows: [],
    players: [{ email: "a@b.c", team: "red", score: 500 }],
    room: { red_emails: ["a@b.c"], blue_emails: [] },
  });
  assert.equal(board.red.total, 0);
  assert.equal(board.red.total, board.red.byEmail["a@b.c"]);
});

test("③-4 RoomArena·RoomTeamPanel 이 단일 스코어보드를 쓴다(팀 합계=카드 합)", () => {
  const arena = src("components/rooms/RoomArena.jsx");
  assert.match(arena, /liveScoreBoard\(\{ rows: scores, players, room/);
  assert.doesNotMatch(arena, /teamLiveScore\(scores, players, "red"\)/);
  assert.match(arena, /const liveTotals = useMemo\(\(\) => \(\{ red: scoreBoard\.red\.total, blue: scoreBoard\.blue\.total \}\)/);
  assert.match(arena, /scoreBoard=\{scoreBoard\}/);
  const panel = src("components/rooms/RoomTeamPanel.jsx");
  assert.match(panel, /const boardSide = scoreBoard \?/);
  assert.match(panel, /boardSide\.byEmail/);
});

/* ── ④ 타이핑 90초 종료 전 경고 ─────────────────────────────────────── */
test("④-1 15·10·5초에만 경고 마크가 선다", () => {
  assert.deepEqual(TIMER_WARN_MARKS, [15, 10, 5]);
  assert.equal(timerWarnMark(15), 15);
  assert.equal(timerWarnMark(10), 10);
  assert.equal(timerWarnMark(5), 5);
  assert.equal(timerWarnMark(14), 0);
  assert.equal(timerWarnMark(6), 0);
  assert.equal(timerWarnMark(0), 0);
});

test("④-2 TypingBattle: 경고 배너·비프음(토글 존중)·7개국어 문구가 들어 있다", () => {
  const typing = src("components/games/TypingBattle.jsx");
  assert.match(typing, /typing-time-warning/);
  assert.match(typing, /playTimerBeep\(mark\)/);
  assert.match(typing, /if \(soundOnRef\.current\) playTimerBeep\(mark\)/);
  assert.match(typing, /readTimerSoundEnabled/);
  assert.match(typing, /writeTimerSoundEnabled/);
  assert.match(typing, /typing-sound-toggle/);
  for (const lang of ["ko", "en", "id", "ar", "ja", "zh", "my", "vi"]) {
    const text = roomText(lang, "{n}초 남았습니다 · 곧 다음 게임으로 이동합니다", { n: 10 });
    assert.ok(text && text.includes("10"), `경고 문구 ${lang}`);
    assert.notEqual(text, "{n}초 남았습니다 · 곧 다음 게임으로 이동합니다");
  }
  // 사용자 토글 꺼짐 → 비프음 무음
  writeTimerSoundEnabled(false);
  assert.equal(readTimerSoundEnabled(), false);
  assert.equal(playTimerBeep(5), false);
  writeTimerSoundEnabled(true);
  assert.equal(readTimerSoundEnabled(), true);
});

/* ── ⑤ 띄어쓰기 엄격 채점 ───────────────────────────────────────────── */
test("⑤-1 앞뒤 공백·연속 공백만 정리 + 문장부호 무시 — 단어 사이 띄어쓰기는 원문과 정확히 일치해야 정답", () => {
  const target = "저는 한국어를 공부하고 있어요.";
  assert.equal(normalizeTypingText("  저는   한국어를  공부하고 있어요.  "), "저는 한국어를 공부하고 있어요");
  assert.equal(isStrictTypingAnswer("저는 한국어를 공부하고 있어요.", target), true);
  assert.equal(isStrictTypingAnswer("  저는  한국어를  공부하고 있어요. ", target), true, "앞뒤·연속 공백은 정리");
  // 2026-12-25 23:18 성헌님 결정("마침표없이 가자"): 문장부호(. ? ! ,)는 없어도 정답
  assert.equal(isStrictTypingAnswer("저는 한국어를 공부하고 있어요", target), true, "마침표 누락 → 정답");
  assert.equal(isStrictTypingAnswer("저는 한국어를 공부하고 있어요!", target), true, "느낌표 → 정답");
  assert.equal(normalizeTypingText("안녕하세요? 반가워요!"), "안녕하세요 반가워요");
  assert.equal(normalizeTypingText("사과, 배, 감."), "사과 배 감");
  assert.equal(isStrictTypingAnswer("저는한국어를공부하고있어요.", target), false, "띄어쓰기 무시한 정답 금지");
  assert.equal(isStrictTypingAnswer("저는 한국어를공부하고 있어요.", target), false, "한 군데라도 띄어쓰기가 다르면 오답");
  assert.equal(isStrictTypingAnswer("저는 한국어를 공부 하고 있어요", target), false, "띄어쓰기 위치가 다르면 오답");
  assert.equal(isSpacingOnlyMismatch("저는 한국어를공부하고 있어요.", [target]), true);
  assert.equal(isSpacingOnlyMismatch("저는 중국어를 공부하고 있어요.", [target]), false);
});

test("⑤-2 동사 활용(띄어쓰기 있는 정답 · accepts 허용답)도 같은 규칙", () => {
  const answers = ["할 거예요", "하겠어요", "할게요"];
  assert.equal(isStrictTypingAnswerAny("할 거예요", answers), true);
  assert.equal(isStrictTypingAnswerAny("할거예요", answers), false);
  assert.equal(isSpacingOnlyMismatch("할거예요", answers), true);
  assert.equal(isStrictTypingAnswerAny("하겠어요", answers), true);
  // 오답 안내 문구(7개국어)
  for (const lang of ["en", "id", "ar", "ja", "zh", "my", "vi"]) {
    const text = roomText(lang, "띄어쓰기도 확인해 보세요!");
    assert.notEqual(text, "띄어쓰기도 확인해 보세요!", `7개국어 ${lang}`);
  }
  const typing = src("components/games/TypingBattle.jsx");
  assert.match(typing, /isStrictTypingAnswer\(value, target\)/);
  assert.match(typing, /isSpacingOnlyMismatch/);
  assert.match(typing, /typing-spacing-hint/);
  assert.doesNotMatch(typing, /isCorrectAnswer/);
  const verb = src("components/games/VerbTyping.jsx");
  assert.match(verb, /isStrictTypingAnswerAny/);
  assert.doesNotMatch(verb, /isCorrectAnswer/);
});

/* ── ⑥ IME 허용 + 음성 버스트/붙여넣기 차단 ─────────────────────────── */
function makeGuard(start = 1000) {
  let t = start;
  const guard = createTypingGuard({ now: () => t });
  return { guard, advance: (ms) => (t += ms), now: () => t };
}

test("⑥-1 일반 빠른 타자·한글 자모 IME 조합은 절대 막지 않는다", () => {
  const { guard, advance } = makeGuard();
  // 빠른 타이핑: keydown 직후 1글자씩 (영어·숫자·문장부호 — 한글은 IME 조합으로 들어온다)
  let text = "";
  for (const ch of "I go to school at 8.") {
    guard.keyDown();
    advance(15);
    const next = text + ch;
    assert.equal(guard.checkInput(text, next, { inputType: "insertText" }).ok, true);
    text = next;
  }
  guard.reset("");
  // 한글 빠른 타이핑: 실제 한글 IME 조합(자모 중간 단계 포함) 1글자씩 — 빠른 속도(30ms)에도 통과
  guard.compositionStart("");
  let ktext = "";
  for (const next of ["ㅇ", "오", "온", "오느", "오늘", "오늘 ", "오늘 ㄴ", "오늘 나", "오늘 날", "오늘 날씨", "오늘 날씨가",
    "오늘 날씨가 ㅈ", "오늘 날씨가 정", "오늘 날씨가 정말", "오늘 날씨가 정말 ㅈ", "오늘 날씨가 정말 조", "오늘 날씨가 정말 좋",
    "오늘 날씨가 정말 좋ㄴ", "오늘 날씨가 정말 좋네", "오늘 날씨가 정말 좋네요"]) {
    guard.keyDown();
    advance(30);
    assert.equal(guard.checkInput(ktext, next, { inputType: "insertCompositionText", isComposing: true }).ok, true, `빠른 한글 조합 "${next}"`);
    ktext = next;
  }
  assert.equal(guard.compositionEnd(ktext, "오늘 날씨가 정말 좋네요").ok, true);
  guard.reset("");
  // 한글 IME 조합: compositionstart → 자모 중간 단계를 거치는 실제 한글 조합 → compositionend(사람 속도)
  // (2026-12-30 R16-1 P0②: 자모 단계 없이 완성형 음절 덩어리가 한 번에 꽂히면 받아쓰기로 차단한다)
  guard.keyDown();
  advance(10);
  guard.compositionStart("");
  advance(50);
  let composed = "";
  for (const next of ["ㅇ", "아", "안", "안ㄴ", "안녀", "안녕", "안녕ㅎ", "안녕하", "안녕하ㅅ", "안녕하세", "안녕하세요"]) {
    advance(140);
    assert.equal(guard.checkInput(composed, next, { inputType: "insertCompositionText", isComposing: true }).ok, true, `한글 조합 "${next}"`);
    composed = next;
  }
  advance(1500);
  assert.equal(guard.compositionEnd(composed, "안녕하세요").ok, true, "사람 속도 조합(1.5초)은 통과");
  // keydown + 일반 입력이면 5글자여도 막지 않는다(붙여넣기·받아쓰기와 구분)
  guard.keyDown();
  advance(5);
  assert.equal(guard.checkInput("", "안녕하세요", { inputType: "insertText" }).ok, true);
});

test("⑥-2 받아쓰기(dictation) 버스트 — 2026-12-25 IME 핫픽스: 한 이벤트 8글자+ 만 차단, 2~7글자 정상 단어 확정은 통과", () => {
  const { guard } = makeGuard();
  let res = guard.checkInput("", "오늘 날씨가 정말 좋네요", { inputType: "insertText" });
  assert.equal(res.ok, false);
  assert.equal(res.reason, "dictation");
  assert.equal(res.added, 10);
  // 2026-12-25 IME 핫픽스: 키 입력 없는 2~7글자 비조합 청크는 모바일 한글 자판의 정상 단어 확정 — 막지 않는다
  // (예전 규칙 noRecentKey && added >= 2 가 GTPXPC 참가자 "좋네" 뒤 "요." 확정을 막아 rollback 시켰다)
  assert.equal(DICTATION_BURST_CHARS, 8);
  // 2026-12-31 (뮤즈 재검수 #3): 방금 받아쓰기 차단이 난 가드에는 4초 '받아쓰기 스트림' 표시가 남는다 —
  // 정상 단어 확정 보호는 새 입력(새 가드) 기준으로 확인한다.
  res = makeGuard().guard.checkInput("", "안녕하세요", { inputType: "insertText" });
  assert.equal(res.ok, true, "5글자 정상 단어 확정 통과");
  res = makeGuard().guard.checkInput("", "안녕하세", { inputType: "insertText" });
  assert.equal(res.ok, true, "4글자 정상 단어 확정 통과");
  // 조합이 0.1초 안에 8글자 이상 통째로 커밋돼도 받아쓰기로 차단
  const fast = makeGuard(5000);
  fast.guard.compositionStart();
  fast.advance(60);
  const verdict = fast.guard.compositionEnd("", "오늘 날씨가 정말 좋네요");
  assert.equal(verdict.ok, false);
  assert.equal(verdict.reason, "dictation");
  // 추가된 글자 수 계산
  assert.equal(addedTextLength("저는 ", "저는 한국어를 "), 4);
});

test("⑥-3 붙여넣기·끌어놓기는 inputType·paste 이벤트 모두에서 차단", () => {
  const { guard } = makeGuard();
  assert.equal(guard.checkInput("", "abc", { inputType: "insertFromPaste" }).reason, "paste");
  assert.equal(guard.checkInput("", "abc", { inputType: "insertFromDrop" }).reason, "drop");
  assert.equal(guard.blockedEvent("paste").ok, false);
  assert.equal(guard.blockedEvent("drop").ok, false);
  assert.equal(guard.blockedEvent("").ok, true);
  const typing = src("components/games/TypingBattle.jsx");
  assert.match(typing, /onPaste=\{handlePaste\}/);
  assert.match(typing, /onDrop=\{handleDrop\}/);
  assert.match(typing, /onCompositionStart=/);
  assert.match(typing, /onCompositionEnd=/);
  assert.match(typing, /typing-guard-warning/);
  const verb = src("components/games/VerbTyping.jsx");
  assert.match(verb, /onPaste=/);
  assert.match(verb, /onDrop=/);
  assert.match(verb, /onCompositionStart=/);
  const warnText = roomText("ko", "음성 입력·복사 붙여넣기는 대회에서 금지됩니다. 직접 타이핑해 주세요!");
  assert.match(warnText, /금지/);
  for (const lang of ["en", "id", "ar", "ja", "zh", "my", "vi"]) {
    const text = roomText(lang, "음성 입력·복사 붙여넣기는 대회에서 금지됩니다. 직접 타이핑해 주세요!");
    assert.notEqual(text, "음성 입력·복사 붙여넣기는 대회에서 금지됩니다. 직접 타이핑해 주세요!", `7개국어 ${lang}`);
  }
});

/* ── ⑦ 소소한 정합성 3종 ────────────────────────────────────────────── */
test("⑦ 자동 확정 result NORMAL · 방 이름 실닉네임 · room_open 감사로그 중복 방지", () => {
  const tour = src("lib/tournament.server.js");
  assert.match(tour, /result: resultCode/);
  assert.match(tour, /const resultCode = String\(payload\.result \|\| "NORMAL"\)/);
  assert.match(tour, /rosterNamesFor\(tournament, row\.team_a, row\.players_a\)/);
  // 이미 열린 방(reused)은 세지 않고, 한 라운드 감사로그는 CAS 로 한 번만
  assert.match(tour, /opened\.filter\(\(room\) => room && !room\.reused\)/);
  assert.match(tour, /room_open_audit/);
  const merge = src("lib/roomMerge.js");
  assert.match(merge, /isPlaceholderName/);
  assert.match(merge, /PLACEHOLDER_NAME = \/\^\\d\+\\s\*팀\\s\*선수\\s\*\\d\+\$\//);
  const merged = mergeLiveRoom(
    { red_emails: ["a@b.c"], red_names: ["1팀 선수1"], blue_emails: ["x@y.z"], blue_names: ["2팀 선수1"], red_score: 0, blue_score: 0, status: "live" },
    { status: "live", players: { u1: { email: "a@b.c", team: "red", name: "jjuni6178" } } },
  );
  assert.deepEqual(merged.red_names, ["jjuni6178"]);
  assert.deepEqual(merged.blue_names, ["x"]);
});
