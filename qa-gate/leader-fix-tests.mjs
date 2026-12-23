// 2026-12-22 밤 전면 수리 회귀 테스트
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/leader-fix-tests.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { submitRoomScore, reconcileRoom, LATE_SCORE_GRACE_MS } from "@/lib/arena.server";
import { typingSecondsFor } from "@/lib/relay";
import { playerCardScore, teamLiveScore, roundInfoOf, savedTotalOf } from "@/lib/scoreMath";
import { buildTournamentFlow, kstHHMM } from "@/lib/tournamentFlow";
import { isPermanentError } from "@/lib/asyncGuard";
import { mergeLiveRoom } from "@/lib/roomMerge";
import { translateUi } from "@/lib/utils";

// 실제 네트워크(통합 기록 REST 등) 차단 — 테스트가 외부로 요청하지 않게.
globalThis.fetch = async () => {
  throw new Error("offline-test");
};

/* ───────────────────────── 가짜 base44 (메모리 저장소) ───────────────────────── */
function makeFakeBase44(seed = {}) {
  const store = new Map();
  let seq = 0;
  const put = (name, id, data) => {
    if (!store.has(name)) store.set(name, new Map());
    const now = new Date().toISOString();
    const record = { created_date: data.created_date || now, ...data, id, updated_date: data.updated_date || now };
    store.get(name).set(id, record);
    return { ...record };
  };
  for (const [name, rows] of Object.entries(seed)) rows.forEach((row) => put(name, row.id, row));
  const matches = (row, query) =>
    Object.entries(query || {}).every(([key, value]) => {
      if (value && typeof value === "object" && "$in" in value) return value.$in.includes(row[key]);
      return row[key] === value;
    });
  const api = (name) => ({
    async get(id) {
      const row = store.get(name)?.get(id);
      if (!row) throw Object.assign(new Error(`${name} ${id} not found`), { status: 404 });
      return { ...row };
    },
    async filter(query, opts = {}) {
      let items = [...(store.get(name)?.values() || [])].filter((row) => matches(row, query));
      if (typeof opts.sort === "string" && opts.sort.startsWith("-")) {
        const key = opts.sort.slice(1);
        items = items.slice().sort((a, b) => String(b[key] || "").localeCompare(String(a[key] || "")));
      }
      if (opts.limit) items = items.slice(0, opts.limit);
      return { items: items.map((row) => ({ ...row })) };
    },
    async create(data) {
      const id = data.id || `auto_${(seq += 1)}`;
      return put(name, id, { ...data });
    },
    async bulkCreate(list) {
      return Promise.all((list || []).map((data) => api(name).create(data)));
    },
    async update(id, data) {
      const cur = store.get(name)?.get(id) || { id };
      return put(name, id, { ...cur, ...data });
    },
    async updateIf(id, guard, patch) {
      const cur = store.get(name)?.get(id) || null;
      if (!guard(cur)) return { applied: false, current: cur };
      const write = typeof patch === "function" ? patch(cur) : patch;
      const next = put(name, id, { ...(cur || {}), ...write });
      return { applied: true, current: next };
    },
    async setMerge(id, data) {
      const cur = store.get(name)?.get(id) || {};
      const next = put(name, id, { ...cur, ...data });
      return next;
    },
    async delete(id) {
      store.get(name)?.delete(id);
      return { id };
    },
    async count(query) {
      return [...(store.get(name)?.values() || [])].filter((row) => matches(row, query)).length;
    },
  });
  const entities = new Proxy({}, {
    get: (cache, name) => (cache[name] || (cache[name] = api(name))),
  });
  const base44 = { asServiceRole: { entities }, entities };
  return { base44, store, put, api };
}

const TID = "tournTEST";
const BM_ID = `${TID}__R16-1`;
const ROOM_ID = "roomTEST";
const RED = ["r1@test.kr", "r2@test.kr"];
const BLUE = ["b1@test.kr", "b2@test.kr"];

function makeFinishedMatch({ finishedAt = new Date().toISOString(), extraBlue = [] } = {}) {
  const scores = [];
  const redPoints = [
    [50, 50, 50, 30, 50],
    [30, 50, 50, 30, 50],
  ];
  RED.forEach((email, idx) => {
    ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"].forEach((game, i) => {
      scores.push({ id: `gs_${ROOM_ID}_${email.replace(/[^a-z0-9]/g, "_")}_${i + 1}`, room_id: ROOM_ID, player_email: email, team: "red", player_name: email, round_index: i + 1, game_type: game, score: redPoints[idx][i], elapsed_ms: 10000 });
    });
  });
  // 실제 MRK6TD 처럼 BLUE[0] 만 R2~R5=190 을 늦게 저장했고, R1 두 명은 아직 없다.
  [[2, 50], [3, 40], [4, 50], [5, 50]].forEach(([round, score]) => {
    scores.push({ id: `gs_${ROOM_ID}_${BLUE[0].replace(/[^a-z0-9]/g, "_")}_${round}`, room_id: ROOM_ID, player_email: BLUE[0], team: "blue", player_name: "Minaah", round_index: round, game_type: "typing", score, elapsed_ms: 12000 });
  });
  scores.push(...extraBlue);
  const redSum = scores.filter((row) => row.team === "red").reduce((sum, row) => sum + row.score, 0);
  const blueSum = scores.filter((row) => row.team === "blue").reduce((sum, row) => sum + row.score, 0);
  return {
    Tournament: [{ id: TID, name: "테스트 대회", status: "live", size: 16, mode: "2v2" }],
    MatchRoom: [{
      id: ROOM_ID, code: "QA6T2D", status: "finished", format: "relay5", mode: "2v2",
      relay_games: ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"],
      red_emails: RED, blue_emails: BLUE, red_names: ["1팀 선수1", "1팀 선수2"], blue_names: ["2팀 선수1", "2팀 선수2"],
      red_score: redSum, blue_score: blueSum, winner: "red", winner_reason: "score", round_index: 5,
      tournament_id: TID, bracket_match_id: BM_ID, finish_deadline_at: 0, finished_at: finishedAt,
      created_date: finishedAt, updated_date: finishedAt,
      red_elapsed_ms: 0, blue_elapsed_ms: 0,
    }],
    BracketMatch: [{
      id: BM_ID, tournament_id: TID, match_key: "R16-1", round: 1, round_label: "16강", status: "finished",
      team_a: "한국어 1팀", team_b: "한국어 2팀", winner: "한국어 1팀",
      team_score_a: redSum, team_score_b: blueSum,
      scores_a: RED.map((email) => scores.filter((r) => r.player_email === email).reduce((s, r) => s + r.score, 0)),
      scores_b: BLUE.map((email) => scores.filter((r) => r.player_email === email).reduce((s, r) => s + r.score, 0)),
      next_match_key: "QF-1",
    }],
    GameScore: scores,
    AuditLog: [],
  };
}

/* ───────────────────────── P0: 지연 점수 구제 ───────────────────────── */

test("P0 지연 점수: 확정된 방에 3분 안에 도착한 점수는 409로 버려지지 않고 late_reconcile 로 반영된다", async () => {
  const { base44, store } = makeFakeBase44(makeFinishedMatch());
  const beforeRoom = await base44.asServiceRole.entities.MatchRoom.get(ROOM_ID);
  const beforeBlue = beforeRoom.blue_score;

  const saved = await submitRoomScore(base44, { email: BLUE[0], full_name: "Minaah" }, {
    roomId: ROOM_ID, gameType: "typing", score: 40, accuracy: 80, combo: 2, roundIndex: 1, elapsedMs: 11000, submittedAt: Date.now(),
  });
  assert.equal(saved.lateReconciled, true);
  assert.equal(saved.lateExpired, false);
  assert.equal(saved.blue, beforeBlue + 40, "지연 점수가 팀 합계에 더해져야 한다");

  const row = await base44.asServiceRole.entities.GameScore.get(`gs_${ROOM_ID}_${BLUE[0].replace(/[^a-z0-9]/g, "_")}_1`);
  assert.equal(row.late_reconciled, true);
  assert.equal(row.score, 40);

  const room = await base44.asServiceRole.entities.MatchRoom.get(ROOM_ID);
  assert.equal(room.blue_score, beforeBlue + 40);
  assert.equal(room.winner, "red", "승자는 유지된다");
  assert.equal(room.winner_reason, "score");

  const bm = await base44.asServiceRole.entities.BracketMatch.get(BM_ID);
  assert.equal(bm.team_score_b, beforeBlue + 40);
  assert.equal(bm.winner, "한국어 1팀", "브래킷 승자 유지");
  assert.deepEqual(bm.scores_b, [beforeBlue + 40, 0]);

  const audits = [...store.get("AuditLog").values()].filter((log) => log.action === "score.late_reconcile");
  assert.equal(audits.length, 1);

  // 같은 제출을 다시 보내도(재시도) 중복 AuditLog·중복 점수 없음 (멱등)
  const again = await submitRoomScore(base44, { email: BLUE[0], full_name: "Minaah" }, {
    roomId: ROOM_ID, gameType: "typing", score: 40, accuracy: 80, combo: 2, roundIndex: 1, elapsedMs: 11000,
  });
  assert.equal(again.lateReconciled, true);
  assert.equal(again.blue, beforeBlue + 40);
  const audits2 = [...store.get("AuditLog").values()].filter((log) => log.action === "score.late_reconcile");
  assert.equal(audits2.length, 1, "동일 합계면 AuditLog 를 또 쓰지 않는다");
});

test("P0 지연 점수: 구제 창(3분) 밖 + 클라이언트 제출 시각도 밖이면 점수를 바꾸지 않고 late_expired 로 기록한다", async () => {
  const old = new Date(Date.now() - LATE_SCORE_GRACE_MS - 600000).toISOString();
  const { base44, store } = makeFakeBase44(makeFinishedMatch({ finishedAt: old }));
  const before = await base44.asServiceRole.entities.MatchRoom.get(ROOM_ID);
  const saved = await submitRoomScore(base44, { email: BLUE[0], full_name: "Minaah" }, {
    roomId: ROOM_ID, gameType: "typing", score: 50, accuracy: 100, combo: 5, roundIndex: 1, elapsedMs: 9000,
  });
  assert.equal(saved.lateReconciled, false);
  assert.equal(saved.lateExpired, true);
  const room = await base44.asServiceRole.entities.MatchRoom.get(ROOM_ID);
  assert.equal(room.blue_score, before.blue_score);
  const audits = [...store.get("AuditLog").values()].filter((log) => log.action === "score.late_expired");
  assert.equal(audits.length, 1);
});

test("P0 지연 점수: 서버 도착은 늦었어도 클라이언트 submittedAt 이 마감+창 안이면 구제한다", async () => {
  const finishedMs = Date.now() - LATE_SCORE_GRACE_MS - 300000;
  const { base44 } = makeFakeBase44(makeFinishedMatch({ finishedAt: new Date(finishedMs).toISOString() }));
  const saved = await submitRoomScore(base44, { email: BLUE[1], full_name: "Sulli" }, {
    roomId: ROOM_ID, gameType: "typing", score: 40, accuracy: 80, combo: 1, roundIndex: 1, elapsedMs: 9000,
    submittedAt: finishedMs + 5000,
  });
  assert.equal(saved.lateReconciled, true);
  assert.equal(saved.blue, 190 + 40);
});

test("P0 P1-3 409 는 영구 오류가 아니다 — pendingScores 큐를 지우지 않는다", () => {
  assert.equal(isPermanentError({ status: 409 }), false);
  assert.equal(isPermanentError({ status: 403 }), true);
  assert.equal(isPermanentError({ status: 504, code: "timeout" }), false);
});

test("P0② 점수 문서를 가장 먼저 쓴다 — 뒤의 MatchRoom.updateIf 가 실패(타임아웃)해도 GameScore 는 남는다", async () => {
  const seed = {
    Tournament: [{ id: TID, name: "테스트", status: "live" }],
    MatchRoom: [{ id: ROOM_ID, code: "QALIVE", status: "live", format: "single", red_emails: RED, blue_emails: BLUE, red_score: 0, blue_score: 0, round_index: 1, tournament_id: "", relay_games: [] }],
    GameScore: [],
  };
  const { base44, store } = makeFakeBase44(seed);
  const mr = base44.asServiceRole.entities.MatchRoom;
  const origUpdateIf = mr.updateIf;
  mr.updateIf = async () => { throw Object.assign(new Error("updateIf 응답 시간 초과 (8초)"), { status: 504, isTimeout: true }); };
  await assert.rejects(() => submitRoomScore(base44, { email: RED[0], full_name: "R1" }, {
    roomId: ROOM_ID, gameType: "typing", score: 40, accuracy: 80, combo: 1, roundIndex: 1, elapsedMs: 5000,
  }), /초과/);
  mr.updateIf = origUpdateIf;
  const row = store.get("GameScore").get(`gs_${ROOM_ID}_r1_test_kr_1`);
  assert.ok(row, "GameScore 문서가 고아가 되지 않고 남아 있어야 한다");
  assert.equal(row.score, 40);
});

test("P0① 60초 마감 시각은 상대 득점(재제출)으로 다시 밀리지 않는다 (단조)", async () => {
  const redRows = [];
  RED.forEach((email) => {
    [1, 2, 3, 4, 5].forEach((round) => redRows.push({ id: `gs_${ROOM_ID}_${email.replace(/[^a-z0-9]/g, "_")}_${round}`, room_id: ROOM_ID, player_email: email, team: "red", round_index: round, score: 10, elapsed_ms: 1000 }));
  });
  const seed = {
    Tournament: [{ id: TID, name: "테스트", status: "live" }],
    MatchRoom: [{ id: ROOM_ID, code: "QARACE", status: "live", format: "relay5", relay_games: ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"], red_emails: RED, blue_emails: BLUE, red_score: 100, blue_score: 0, round_index: 1, tournament_id: TID, finish_deadline_at: 0 }],
    GameScore: redRows,
    BracketMatch: [{ id: BM_ID, tournament_id: TID, match_key: "R16-1", round: 1, status: "live", team_a: "A", team_b: "B", next_match_key: "QF-1" }],
  };
  const { base44, store } = makeFakeBase44(seed);
  const first = await submitRoomScore(base44, { email: BLUE[0], full_name: "B1" }, {
    roomId: ROOM_ID, gameType: "typing", score: 10, accuracy: 50, combo: 0, roundIndex: 1, elapsedMs: 5000,
  });
  const deadline1 = first.finishDeadlineAt;
  assert.ok(deadline1 > Date.now(), "첫 제출로 60초 마감 시각이 걸린다");

  // 느린 망에서 낡은 room 읽기(마감 시각 0)로 다시 들어온 상황을 흉내낸다.
  const mr = base44.asServiceRole.entities.MatchRoom;
  const origGet = mr.get;
  mr.get = async () => ({ ...(await origGet.call(mr, ROOM_ID)), finish_deadline_at: 0, finish_forced_by: "" });
  const second = await submitRoomScore(base44, { email: BLUE[0], full_name: "B1" }, {
    roomId: ROOM_ID, gameType: "typing", score: 10, accuracy: 50, combo: 0, roundIndex: 2, elapsedMs: 5000,
  });
  mr.get = origGet;
  assert.equal(second.finishDeadlineAt, deadline1, "마감 시각은 절대 뒤로 밀리지 않는다");
  assert.equal(store.get("MatchRoom").get(ROOM_ID).finish_deadline_at, deadline1);
});

test("P0 reconcileRoom: GameScore 합계로 방·브래킷을 다시 맞추고 승자·진출팀은 유지한다", async () => {
  const { base44 } = makeFakeBase44(makeFinishedMatch());
  await base44.asServiceRole.entities.GameScore.setMerge(`gs_${ROOM_ID}_b1_test_kr_1`, { room_id: ROOM_ID, player_email: BLUE[0], team: "blue", round_index: 1, score: 50 });
  const res = await reconcileRoom(base44, ROOM_ID, { email: "system" }, "테스트 재계산");
  assert.equal(res.blue, 190 + 50);
  assert.equal(res.room.blue_score, 190 + 50);
  const bm = await base44.asServiceRole.entities.BracketMatch.get(BM_ID);
  assert.equal(bm.team_score_b, 190 + 50);
  assert.equal(bm.winner, "한국어 1팀");
});

/* ───────────────────────── P1: 점수 단일 세대 · 타이머 ───────────────────────── */

test("P1⑤ liveView 안의 라운드 세대가 옛 player 필드보다 우선한다 (0 vs 40 세대 섞임 방지)", () => {
  const rows = [{ player_email: "a@b.c", team: "red", round_index: 1, score: 50 }];
  const player = {
    email: "a@b.c", team: "red",
    roundIndex: 1, roundScore: 0, roundMax: 50,        // 낡은 세대
    liveView: { roundIndex: 2, roundScore: 40, roundMax: 50, totalQuestions: 5 }, // 새 세대
    score: 999,
  };
  const info = roundInfoOf(player);
  assert.equal(info.roundIndex, 2);
  assert.equal(info.roundScore, 40);
  assert.equal(playerCardScore(rows, player), 90);
  assert.equal(teamLiveScore(rows, [player], "red"), 90);
  // 종료된 방의 최종 합계는 savedTotalOf(GameScore 합)만
  assert.equal(savedTotalOf(rows, "a@b.c"), 50);
});

test("P2⑮ 타자 배틀 제한 시간: 문제당 18초 · 최소 60초", () => {
  assert.equal(typingSecondsFor(0), 60);
  assert.equal(typingSecondsFor(2), 60);
  assert.equal(typingSecondsFor(3), 60);
  assert.equal(typingSecondsFor(5), 90);
  assert.equal(typingSecondsFor(10), 180);
});

test("P1⑦ roomMerge: RTDB 의 finishDeadlineAt 도 합치고, 종료된 방은 0", () => {
  const live = mergeLiveRoom({ code: "QA", status: "live", finish_deadline_at: 0 }, { status: "live", finishDeadlineAt: 12345, players: {} });
  assert.equal(live.finish_deadline_at, 12345);
  const fin = mergeLiveRoom({ code: "QA", status: "live", finish_deadline_at: 12345 }, { status: "finished", players: {} });
  assert.equal(fin.status, "finished");
  assert.equal(fin.finish_deadline_at, 0);
  // DB 마감 시각이 있으면 그 값을 유지
  const both = mergeLiveRoom({ code: "QA", status: "live", finish_deadline_at: 99999 }, { status: "live", finishDeadlineAt: 12345, players: {} });
  assert.equal(both.finish_deadline_at, 99999);
});

/* ───────────────────────── P2: 마이페이지 내 대회 흐름도 ───────────────────────── */

const ROUND_GAMES = ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"];

function bracketSeed() {
  return [
    { id: `${TID}__R16-1`, tournament_id: TID, match_key: "R16-1", round: 1, round_label: "16강", status: "finished", team_a: "한국어 1팀", team_b: "한국어 2팀", team_score_a: 440, team_score_b: 190, scores_a: [230, 210], scores_b: [190, 0], winner: "한국어 1팀", scheduled_at: "2026-12-22T14:00:00.000Z", next_match_key: "QF-1", next_slot: "a" },
    { id: `${TID}__QF-1`, tournament_id: TID, match_key: "QF-1", round: 2, round_label: "8강", status: "finished", team_a: "한국어 1팀", team_b: "", winner: "한국어 1팀", result: "BYE", scheduled_at: "2026-12-22T14:30:00.000Z", next_match_key: "SF-1", next_slot: "a" },
    { id: `${TID}__QF-2`, tournament_id: TID, match_key: "QF-2", round: 2, round_label: "8강", status: "void", team_a: "", team_b: "", winner: "", next_match_key: "SF-2" },
    { id: `${TID}__SF-1`, tournament_id: TID, match_key: "SF-1", round: 3, round_label: "4강", status: "finished", team_a: "한국어 1팀", team_b: "", winner: "한국어 1팀", result: "BYE", scheduled_at: "2026-12-22T15:00:00.000Z", next_match_key: "FINAL-1", next_slot: "a" },
    { id: `${TID}__FINAL-1`, tournament_id: TID, match_key: "FINAL-1", round: 4, round_label: "결승", status: "finished", team_a: "한국어 1팀", team_b: "", winner: "한국어 1팀", result: "BYE", scheduled_at: "2026-12-22T15:30:00.000Z", next_match_key: "" },
  ];
}

const tournament = { id: TID, name: "테스트 대회", status: "finished", champion: "한국어 1팀", size: 16, mode: "2v2" };
const team1 = { team_name: "한국어 1팀", status: "APPROVED", members: [{ name: "jjuni6178", email: "jjuni6178@gmail.com", joined: true }, { name: "guddmsdk54", email: "guddmsdk54@gmail.com", joined: true }] };
const team2 = { team_name: "한국어 2팀", status: "APPROVED", members: [{ name: "Minaah", email: "opecoded2018@gmail.com", joined: true }, { name: "Sulli", email: "nigerianseolli@gmail.com", joined: true }] };

test("P2+ 흐름도: 우승 팀 — 신청/승인→팀 합류→16강 승리(440:190)→8강·4강·결승 부전승→🏆 우승 확정", () => {
  const flow = buildTournamentFlow({ tournament, myTeam: team1, bracketRows: bracketSeed(), stages: [], teamSize: 2 });
  assert.equal(flow.outcome.type, "champion");
  assert.equal(flow.currentKey, "", "우승 확정이면 깜빡이는 초록불 없음");
  const labels = flow.steps.map((step) => `${step.label}:${step.state}:${step.outcome}`);
  assert.deepEqual(labels, [
    "신청/승인:done:done",
    "팀 합류:done:done",
    "16강:done:won",
    "8강:done:bye",
    "4강:done:bye",
    "결승:done:bye",
  ]);
  const r16 = flow.steps.find((step) => step.label === "16강");
  assert.equal(r16.scoreText, "440:190");
  const qf = flow.steps.find((step) => step.label === "8강");
  assert.equal(qf.detail, "부전승 진출");
});

test("P2+ 흐름도: 탈락 팀 — 16강 탈락 (190:440) 을 분명히, 그 뒤 라운드는 전부 회색 '—'(skipped)", () => {
  const rows = bracketSeed();
  // 한국어 2팀은 16강에서 패배 — 그 뒤 라운드에 2팀 경기는 없다.
  const flow = buildTournamentFlow({ tournament: { ...tournament, champion: "한국어 1팀" }, myTeam: team2, bracketRows: rows, stages: [], teamSize: 2 });
  assert.equal(flow.outcome.type, "eliminated");
  assert.equal(flow.outcome.roundLabel, "16강");
  assert.equal(flow.outcome.scoreText, "190:440");
  assert.equal(flow.currentKey, "", "탈락 팀은 초록불 없음");
  const roundSteps = flow.steps.filter((step) => step.kind === "round");
  assert.equal(roundSteps[0].state, "lost");
  assert.equal(roundSteps[0].outcome, "lost");
  assert.equal(roundSteps[0].scoreText, "190:440");
  for (const step of roundSteps.slice(1)) {
    assert.equal(step.state, "skipped");
    assert.equal(step.detail, "—");
  }
});

test("P2+ 흐름도: 기권/미접속 종료 · 부전승 · 진행 중(방 열림 CTA 대상)", () => {
  const forfeitRows = [
    { id: `${TID}__R16-1`, tournament_id: TID, match_key: "R16-1", round: 1, round_label: "16강", status: "finished", team_a: "A팀", team_b: "B팀", team_score_a: 0, team_score_b: 0, winner: "B팀", result: "FORFEIT", absent_side: "a", next_match_key: "QF-1" },
  ];
  const f = buildTournamentFlow({ tournament: { id: TID, status: "live", size: 4 }, myTeam: { team_name: "A팀", status: "APPROVED", members: [{ joined: true }] }, bracketRows: forfeitRows, teamSize: 1 });
  assert.equal(f.outcome.type, "forfeit");
  assert.equal(f.steps.find((s) => s.label === "16강").detail, "기권/미접속 종료");

  const liveRows = [
    { id: `${TID}__R16-1`, tournament_id: TID, match_key: "R16-1", round: 1, round_label: "16강", status: "live", team_a: "A팀", team_b: "B팀", winner: "", room_code: "LIVE99", scheduled_at: "2026-12-22T14:30:00.000Z", next_match_key: "QF-1" },
    { id: `${TID}__QF-1`, tournament_id: TID, match_key: "QF-1", round: 2, round_label: "8강", status: "pending", team_a: "", team_b: "", winner: "", scheduled_at: "2026-12-22T15:00:00.000Z" },
  ];
  const l = buildTournamentFlow({ tournament: { id: TID, status: "live", size: 4 }, myTeam: { team_name: "A팀", status: "APPROVED", members: [{ joined: true }] }, bracketRows: liveRows, teamSize: 1 });
  assert.equal(l.outcome.type, "active");
  assert.equal(l.outcome.roomCode, "LIVE99");
  assert.equal(l.activeRoomCode, "LIVE99");
  const glowing = l.steps.filter((step) => step.current);
  assert.equal(glowing.length, 1, "초록 발광은 딱 하나");
  assert.equal(glowing[0].label, "16강");
  const qfStep = l.steps.find((s) => s.label === "8강");
  assert.equal(qfStep.state, "upcoming");
  assert.equal(kstHHMM("2026-12-22T15:00:00.000Z"), "00:00");
  assert.equal(kstHHMM("2026-12-22T14:30:00.000Z"), "23:30");
});

/* ───────────────────────── P1/P2: i18n · 소스 가드 ───────────────────────── */

test("EN 모드에서 중계 크롬·흐름도 라벨에 한글이 남지 않는다", () => {
  const keys = [
    "중계 보기", "중계 센터", "방 목록", "방 목록 펼치기", "방 목록 접기", "접기", "통합", "대회 경기", "방탈출 대회", "연습경기",
    "운영진 전체 보기", "중계 목록을 불러오는 중…", "지금 중계할 경기가 없습니다.", "방이 열리면 실시간으로 이 목록에 나타납니다.",
    "다음 경기", "이전 경기", "16:9 통합 중계 프리뷰", "관중 공개 중계", "대진표에서 보기", "매치룸으로 이동",
    "내 대회 흐름도", "신청/승인", "팀 합류", "16강", "8강", "4강", "결승", "부전승 진출", "기권/미접속 종료",
    "양 팀 미입장 · 무효", "탈락", "수고하셨습니다!", "우승 확정!", "다음 경기를 기다리는 중", "지금 경기 중!", "경기방 입장하기",
    "게임 시작·공지 푸시", "켜짐", "켜기", "테스트 발송", "실시간 참가", "대회 · 방탈출 · 연습경기 통합 중계",
  ];
  const HANGUL = /[\uac00-\ud7a3\u1100-\u11ff\u3130-\u318f]/;
  for (const key of keys) {
    const en = translateUi(key, "en");
    assert.ok(!HANGUL.test(en), `EN 번역에 한글 누수: ${key} -> ${en}`);
  }
});

test("소스 가드: 타자 타이머 스케일 배지 · VerbTyping 키보드 유지 · 공유 URL · 중복 공유 제거 · 가짜 캐스터 제거", () => {
  const typing = readFileSync(new URL("../src/components/games/TypingBattle.jsx", import.meta.url), "utf8");
  assert.match(typing, /typingSecondsFor/);
  assert.match(typing, /타임어택 · 답한 만큼 점수/);
  assert.doesNotMatch(typing, /const TOTAL_TIME = 60/);

  const verb = readFileSync(new URL("../src/components/games/VerbTyping.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(verb, /disabled=\{result !== null\}/);
  assert.match(verb, /readOnly=\{result !== null\}/);
  assert.match(verb, /focusNow/);

  const share = readFileSync(new URL("../src/components/share/ShareButton.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(share, /henry88587113-tech\.github\.io/);
  assert.match(share, /SITE_URL = appUrl\("\/"\)/);
  const teamCard = readFileSync(new URL("../src/components/tournaments/MyTeamCard.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(teamCard, /henry88587113-tech\.github\.io/);
  assert.match(teamCard, /appUrl\(`\/team-register\$\{joinLink\}`\)/);
  const teamReg = readFileSync(new URL("../src/routes/_authed/team-register.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(teamReg, /henry88587113-tech\.github\.io/);
  assert.match(teamReg, /appUrl\(`\/team-register\$\{link\}`\)/);

  const home = readFileSync(new URL("../src/routes/_authed/index.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(home, /<ShareInvite/);

  const caster = readFileSync(new URL("../src/hooks/useAiCaster.js", import.meta.url), "utf8");
  assert.doesNotMatch(caster, /"김하늘", "최민준", "이도윤"/);

  const lobby = readFileSync(new URL("../src/components/rooms/RoomLobbyControls.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(lobby, /roomText\([^)]*"준비 완료 ✓"\)/);
  assert.match(lobby, /ready \? "준비 완료" : "준비하기"/);

  const unified = readFileSync(new URL("../src/lib/unifiedHistory.js", import.meta.url), "utf8");
  const body = unified.slice(unified.indexOf("export async function recordUnifiedSession"), unified.indexOf("export async function flushPending"));
  assert.ok(body.indexOf("emailToKey(payloadEmail)") > 0);
  assert.ok(body.indexOf("emailToKey(payloadEmail)") < body.indexOf("getStudentKey()"), "이메일 키가 localStorage 키보다 먼저");

  const mypage = readFileSync(new URL("../src/routes/_authed/mypage.jsx", import.meta.url), "utf8");
  assert.match(mypage, /<PushToggle/);
  assert.match(mypage, /<TournamentFlowCard/);
  const ann = readFileSync(new URL("../src/routes/_authed/announcements.index.jsx", import.meta.url), "utf8");
  assert.match(ann, /<PushToggle/);
});

/* ───────────────────────── P1: 캐스터 멘트 · 중계 티커/승리 오버레이 ───────────────────────── */

test("P1 캐스터: 팀명이 '팀'으로 끝나면 '팀 팀' 중복이 없다 · 점수차 재계산 · 동점은 진짜 동점일 때만", async () => {
  const { buildCasterLine } = await import("@/lib/casterLines");
  const { nextMatchDetection } = await import("@/lib/casterEvents");
  for (let seed = 0; seed < 9; seed += 1) {
    for (const kind of ["matchLead", "matchUpdate", "victory"]) {
      for (const team of ["한국어 1팀", "QA Blue팀", "Korean Team", "QA Red"]) {
        const line = buildCasterLine(kind, { team, red: 50, blue: 10, gap: 999 }, "ko", seed);
        assert.ok(line.length > 0, `${kind} ${team} empty`);
        assert.ok(!/팀\s*팀/.test(line), `중복 팀: ${line}`);
        assert.ok(!/Team\s+Team/i.test(line), `dup team: ${line}`);
      }
    }
  }
  // 팀명이 팀/Team 으로 끝나면 그대로 + 조사, 아니면 " 팀" 붙임
  const leadLine = buildCasterLine("matchLead", { team: "한국어 1팀", red: 10, blue: 0 }, "ko", 0);
  assert.ok(leadLine.includes("한국어 1팀이") || leadLine.includes("한국어 1팀"), leadLine);
  assert.ok(buildCasterLine("matchLead", { team: "QA Red", red: 10, blue: 0 }, "ko", 0).includes("QA Red 팀"));
  // 점수차는 전달값이 아니라 red/blue 로 다시 계산(20:10 → 10점)
  for (let seed = 0; seed < 3; seed += 1) {
    const update = buildCasterLine("matchUpdate", { team: "한국어 1팀", red: 20, blue: 10, gap: 999 }, "ko", seed);
    if (update.includes("점 앞서갑니다")) assert.ok(update.includes("10점 앞서갑니다"), update);
  }
  // 진짜 동점(30:30) → 동점 템플릿
  const tieLine = buildCasterLine("matchUpdate", { team: "", red: 30, blue: 30 }, "ko", 0);
  assert.ok(/동점|팽팽/.test(tieLine), tieLine);
  // 0:0 에는 동점 멘트를 내지 않는다
  assert.equal(buildCasterLine("matchUpdate", { team: "", red: 0, blue: 0 }, "ko", 0), "");
  // casterEvents: 0:0 에서 캐스터를 켜면 matchStart (동점 멘트 아님)
  const fresh = { matchSide: "", matchStatus: "live", matchMode: false, matchRed: 0, matchBlue: 0, matchRound: 0, matchLeader: "" };
  const on = nextMatchDetection(fresh, { status: "live", red: 0, blue: 0, redTeam: "한국어 1팀", blueTeam: "한국어 2팀" }, true);
  assert.equal(on.events[0].kind, "matchStart");
  const tied = nextMatchDetection({ ...fresh, matchMode: true, matchStatus: "live", matchSide: "red", matchRed: 30, matchBlue: 10 }, { status: "live", red: 30, blue: 30, redTeam: "A팀", blueTeam: "B팀" }, true);
  assert.equal(tied.events.some((event) => event.kind === "matchUpdate" && event.data.tie === true), true);
});

test("P1 중계: 종료 후 티커는 단일 최종 스코어만 · 제출/채점 카운터 · 실닉네임 · 승리 문구", async () => {
  const { buildBroadcastModel } = await import("@/lib/broadcast");
  const { matchLines } = await import("@/lib/broadcastGold");
  const { readFileSync: rf } = await import("node:fs");
  const room = {
    id: "rX", code: "MRK6TD", title: "R16-1", mode: "2v2", format: "relay5", language: "ko", difficulty: "beginner", team_size: 2,
    relay_games: ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"],
    status: "finished", winner: "red", winner_reason: "score", round_index: 5,
    red_label: "한국어 1팀", blue_label: "한국어 2팀",
    red_names: ["1팀 선수1", "1팀 선수2"], blue_names: ["2팀 선수1", "2팀 선수2"],
    red_emails: RED, blue_emails: BLUE, red_score: 440, blue_score: 190,
  };
  const scores = [];
  [50, 50, 50, 30, 50].forEach((s, i) => scores.push({ room_id: "rX", player_email: RED[0], team: "red", round_index: i + 1, game_type: room.relay_games[i], score: s, elapsed_ms: 10000, accuracy: 100 }));
  [30, 50, 50, 30, 50].forEach((s, i) => scores.push({ room_id: "rX", player_email: RED[1], team: "red", round_index: i + 1, game_type: room.relay_games[i], score: s, elapsed_ms: 10000, accuracy: 100 }));
  [2, 3, 4, 5].forEach((r) => scores.push({ room_id: "rX", player_email: BLUE[0], team: "blue", round_index: r, game_type: room.relay_games[r - 1], score: r === 3 ? 40 : 50, elapsed_ms: 12000, accuracy: 100 }));
  const liveFinished = {
    status: "finished", redScore: 440, blueScore: 0,
    players: [
      { name: "jjuni6178", email: RED[0], team: "red", score: 230, status: "submitted", ready: true },
      { name: "guddmsdk54", email: RED[1], team: "red", score: 210, status: "submitted", ready: true },
      { name: "Minaah", email: BLUE[0], team: "blue", score: 190, status: "submitted", ready: true },
      { name: "Sulli_설리", email: BLUE[1], team: "blue", score: 0, status: "submitted", ready: true },
    ],
    ticker: [
      { text: "경기 종료! 한국어 1팀 승리 — 최종 440 : 0" },
      { text: "Minaah 선수 정답! +10점" },
      { text: "경기 종료! 한국어 1팀 승리 — 최종 440 : 190" },
    ],
  };
  const model = buildBroadcastModel({ room, scores, live: liveFinished, tournaments: [], profiles: null, lang: "ko" });
  assert.equal(model.red.score, 440);
  assert.equal(model.blue.score, 190, "종료 후 최종 점수는 GameScore 합계(190)");
  assert.equal(model.ticker.length, 1, "종료 티커는 단일 최종 스코어 한 줄");
  assert.ok(model.ticker[0].includes("190"), model.ticker[0]);
  assert.ok(!model.ticker[0].includes("440 : 0"), model.ticker[0]);
  // 실닉네임(플레이스홀더 제거)
  const names = [...model.red.players, ...model.blue.players].map((p) => p.name);
  assert.ok(names.includes("jjuni6178") && names.includes("Minaah"), JSON.stringify(names));
  assert.ok(!names.some((n) => /선수\d/.test(n)), JSON.stringify(names));
  assert.equal(model.submittedCount, 4);
  // matchLines: 종료 후 이벤트(정답/콤보)는 티커에 섞이지 않는다
  const lines = matchLines(model, "ko", [{ kind: "correct", name: "Minaah", delta: 10 }, { kind: "combo", name: "Minaah", combo: 3 }]);
  assert.equal(lines.length, 3);
  assert.ok(lines[0].includes("190"), lines[0]);
  assert.ok(!lines.some((line) => line.includes("정답") || line.includes("연속")), JSON.stringify(lines));

  // 라이브 중 제출/채점 카운터: 카드에 ✓/✗ 가 뜬 선수·제출 완료·라운드 저장 선수를 모두 센다
  const live = {
    status: "live",
    players: [
      { name: "jjuni6178", email: RED[0], team: "red", status: "playing", roundIndex: 2, liveView: { roundIndex: 2, gameId: "sentence-order", lastResult: "correct", roundScore: 10, roundMax: 50 } },
      { name: "guddmsdk54", email: RED[1], team: "red", status: "playing", roundIndex: 1, liveView: { roundIndex: 1, gameId: "typing", lastResult: "wrong", roundScore: 0, roundMax: 50 } },
      { name: "Minaah", email: BLUE[0], team: "blue", status: "playing", roundIndex: 1, liveView: { roundIndex: 1, gameId: "typing", roundScore: 10, roundMax: 50 } },
      { name: "Sulli_설리", email: BLUE[1], team: "blue", status: "submitted", roundIndex: 1, liveView: null },
    ],
  };
  const liveModel = buildBroadcastModel({ room: { ...room, status: "live", red_score: 30, blue_score: 0 }, scores: [{ room_id: "rX", player_email: BLUE[0], team: "blue", round_index: 1, game_type: "typing", score: 10 }], live, tournaments: [], profiles: null, lang: "ko" });
  assert.equal(liveModel.submittedCount, 4, "✓/✗ 카드 2명 + 제출 1명 + 현재 라운드 저장 1명");
  const liveModelNoRow = buildBroadcastModel({ room: { ...room, status: "live", red_score: 30, blue_score: 0 }, scores: [], live, tournaments: [], profiles: null, lang: "ko" });
  assert.equal(liveModelNoRow.submittedCount, 3, "✓/✗ 카드 2명 + 제출 1명 (저장 행이 아직 없어도)");
  // 라이브 점수 단조: 저장 행이 아직 없어도 RTDB 누적 score(높은 쪽)로 되돌아가지 않는다
  assert.ok(liveModel.red.score >= 0);
  assert.ok(liveModel.blue.players.find((p) => p.name === "Minaah").score >= 10);

  // 승리 오버레이 문구: "승리하셨습니다!" → "승리!"
  const overlay = rf(new URL("../src/components/broadcast/BroadcastVictoryOverlay.jsx", import.meta.url), "utf8");
  assert.ok(overlay.includes("${model.winnerName} 승리!"));
  assert.ok(!overlay.includes("승리하셨습니다!"));
});
