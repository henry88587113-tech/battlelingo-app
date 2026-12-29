// 2026-12-29 🚨 중계화면 봇 실시간 점수 회귀 테스트
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/bot-live-score-tests.mjs
//
// 12/29 23:00 2:2 테스트 대회(RYTD63 등)에서 봇 팀 점수가 경기 내내 0(270:0 · 130:0)이었다가
// 종료 정산 때만(390 · 310) 붙었다. 이제 경기 중에도 사람 진영 진행도에 맞춰 봇 점수가
// 10점씩 실시간으로 올라가고, 사람이 끝까지 마치면 종료 정산 점수(settleBotMatch)와 정확히 같아야 한다.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { botSeedOf, simulateBotMatch, teamMembersForSide, isBotSide } = await import("@/lib/botMatch");
const { botLiveContext, botLiveScoreRows, humanRoundProgress, BOT_LIVE_FLAG } = await import("@/lib/botLiveScore");
const { liveScoreBoard, savedTotalOf } = await import("@/lib/scoreMath");
const { buildBroadcastModel } = await import("@/lib/broadcast");

const src = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

const TID = "640814394a96e72af5564cce";
const HUMAN_TEAM = "한국어 2팀";
const BOT_TEAM = "🤖 봇 13팀";
const HUMAN_EMAILS = ["minaah@test.battlelingo.app", "jueun@test.battlelingo.app"];
const BOT_EMAILS = ["bot13-a@bot.battlelingo.local", "bot13-b@bot.battlelingo.local"];
const RELAY = ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"];
const QPG = 5;

function makeFixture({ botTeamIsA = false } = {}) {
  const teamA = botTeamIsA ? BOT_TEAM : HUMAN_TEAM;
  const teamB = botTeamIsA ? HUMAN_TEAM : BOT_TEAM;
  const redEmails = HUMAN_EMAILS;
  const blueEmails = BOT_EMAILS;
  const redLabel = HUMAN_TEAM;
  const blueLabel = BOT_TEAM;
  const tournament = {
    id: TID,
    name: "[12/29 23:00 2:2 테스트] 한국어 16강",
    pipeline: "team_bracket",
    language: "ko",
    format: "relay5",
    difficulty: "beginner",
    questions_per_game: QPG,
    relay_games: RELAY,
    team_rosters: [
      {
        label: HUMAN_TEAM,
        members: HUMAN_EMAILS.map((email, i) => ({ name: `한국어2팀-${i + 1}`, email, joined: true })),
      },
      {
        label: BOT_TEAM,
        members: BOT_EMAILS.map((email, i) => ({ name: `봇13-${i ? "b" : "a"}`, email, joined: true })),
      },
    ],
  };
  const match = {
    id: "bm-rytd63",
    tournament_id: TID,
    match_key: "R16-2",
    team_a: teamA,
    team_b: teamB,
    players_a: teamA === HUMAN_TEAM ? ["한국어2팀-1", "한국어2팀-2"] : ["봇13-a", "봇13-b"],
    players_b: teamB === HUMAN_TEAM ? ["한국어2팀-1", "한국어2팀-2"] : ["봇13-a", "봇13-b"],
  };
  const room = {
    id: "room-rytd63",
    code: "RYTD63",
    tournament_id: TID,
    bracket_match_id: match.id,
    title: "한국어 16강 · R16-2",
    status: "live",
    format: "relay5",
    team_size: 2,
    mode: "2v2",
    language: "ko",
    difficulty: "beginner",
    questions_per_game: QPG,
    relay_games: RELAY,
    red_label: redLabel,
    blue_label: blueLabel,
    red_emails: redEmails,
    blue_emails: blueEmails,
    red_names: ["한국어2팀-1", "한국어2팀-2"],
    blue_names: ["봇13-a", "봇13-b"],
    red_score: 0,
    blue_score: 0,
    live_players: [],
  };
  return { tournament, match, room };
}

// 종료 정산(settleBotMatch)과 같은 식으로 최종 봇 점수(방 진영 기준)를 계산한다.
function settledBotTotal({ tournament, match, room }) {
  const sim = simulateBotMatch({
    seed: botSeedOf({ tournamentId: match.tournament_id, matchKey: match.match_key }),
    questionsPerGame: QPG,
    relayGames: RELAY,
    teamA: teamMembersForSide({ tournament, match, room, side: "a" }),
    teamB: teamMembersForSide({ tournament, match, room, side: "b" }),
  });
  const botA = isBotSide({ tournament, match, room, side: "a" });
  return {
    sim,
    total: botA ? sim.teamScoreA : sim.teamScoreB,
    perRound: (round) =>
      sim.rows
        .filter((row) => row.side === (botA ? "a" : "b") && row.round_index === round)
        .reduce((sum, row) => sum + row.score, 0),
  };
}

const humanRow = (email, round, score, team = "red") => ({
  id: `gs_${email}_${round}`,
  room_id: "room-rytd63",
  room_code: "RYTD63",
  player_email: email,
  team,
  round_index: round,
  game_type: RELAY[round - 1],
  score,
});

const livePlayer = (email, roundIndex, questionIndex, totalQuestions = QPG, team = "red") => ({
  uid: `uid-${email}`,
  email,
  name: email.split("@")[0],
  team,
  status: "playing",
  roundIndex,
  questionIndex,
  totalQuestions,
  liveView: { roundIndex, questionIndex, totalQuestions, gameId: RELAY[roundIndex - 1] || "typing" },
});

const sumBot = (rows) => rows.reduce((sum, row) => sum + (Number(row.score) || 0), 0);

test("① 대기 중(아무도 시작 전) — 봇 라이브 행 0 (0:0 유지)", () => {
  const fx = makeFixture();
  assert.deepEqual(botLiveScoreRows({ ...fx, rows: [] }), []);
  // 사람이 방에 들어와 liveView 만 있을 때(첫 문제 index 0) → 진행도 0 → 여전히 0
  fx.room.live_players = [livePlayer(HUMAN_EMAILS[0], 1, 0), livePlayer(HUMAN_EMAILS[1], 1, 0)];
  assert.deepEqual(botLiveScoreRows({ ...fx, rows: [] }), []);
});

test("② 경기 중 — 사람이 문제를 풀 때마다 봇 점수가 10점 단위로 실시간 상승한다", () => {
  const fx = makeFixture();
  const settled = settledBotTotal(fx);
  const scores = [];
  for (let q = 1; q <= QPG; q += 1) {
    fx.room.live_players = [
      livePlayer(HUMAN_EMAILS[0], 1, q),
      livePlayer(HUMAN_EMAILS[1], 1, q),
    ];
    const rows = botLiveScoreRows({ ...fx, rows: [] });
    const total = sumBot(rows);
    scores.push(total);
    assert.ok(total <= settled.perRound(1), `Q${q}: 봇 1라운드 ${total} ≤ 정산 ${settled.perRound(1)}`);
    assert.equal(total % 10, 0, `Q${q}: 10점 단위`);
    assert.ok(rows.every((row) => row[BOT_LIVE_FLAG] === true && row.team === "blue"), "봇 진영(blue) · live_bot 표시");
    assert.ok(rows.every((row) => BOT_EMAILS.includes(row.player_email)), "봇 선수 이메일만");
  }
  assert.ok(scores.some((value) => value > 0), "경기 중 봇 점수가 0에서 올라간다");
  assert.ok(scores.at(-1) >= scores[0], "진행할수록 줄지 않는다(단조)");
  assert.ok(new Set(scores).size >= 2, "여러 번 바뀐다(한 번에 몰아 붙지 않음)");
});

test("③ 사람이 라운드를 마치면 봇 그 라운드 = 정산값, 5게임 완주 시 봇 합계 = settleBotMatch 최종 점수와 정확히 일치", () => {
  const fx = makeFixture();
  const settled = settledBotTotal(fx);
  const rows = [];
  // 1게임 완료: 사람 두 명 모두 라운드 1 저장(+60/+40)
  rows.push(humanRow(HUMAN_EMAILS[0], 1, 60), humanRow(HUMAN_EMAILS[1], 1, 40));
  fx.room.live_players = [livePlayer(HUMAN_EMAILS[0], 2, 0), livePlayer(HUMAN_EMAILS[1], 2, 0)];
  const afterRound1 = botLiveScoreRows({ ...fx, rows });
  assert.equal(sumBot(afterRound1), settled.perRound(1), "라운드1 완료 → 봇 1라운드 정산값 그대로");

  // 5게임 완주
  for (let round = 2; round <= RELAY.length; round += 1) {
    rows.push(humanRow(HUMAN_EMAILS[0], round, 50), humanRow(HUMAN_EMAILS[1], round, 30));
  }
  fx.room.live_players = [];
  const all = botLiveScoreRows({ ...fx, rows });
  assert.equal(sumBot(all), settled.total, "5게임 완주 → 봇 합계 = 종료 정산 최종 점수");
  // 라운드별로도 정산값과 같다
  for (let round = 1; round <= RELAY.length; round += 1) {
    const liveRound = all.filter((row) => row.round_index === round).reduce((sum, row) => sum + row.score, 0);
    assert.equal(liveRound, settled.perRound(round), `라운드 ${round} 정산 일치`);
  }
});

test("④ 같은 시드·같은 입력이면 누가 언제 봐도 같은 봇 점수(새로고침·중계·참가자 동일) + 점수판 합계 = 카드 합", () => {
  const fx = makeFixture();
  fx.room.live_players = [livePlayer(HUMAN_EMAILS[0], 2, 3), livePlayer(HUMAN_EMAILS[1], 1, 4)];
  const rows = [humanRow(HUMAN_EMAILS[0], 1, 70), humanRow(HUMAN_EMAILS[1], 1, 40)];
  const a = botLiveScoreRows({ ...fx, rows });
  const b = botLiveScoreRows({ ...fx, rows: [...rows].reverse(), room: { ...fx.room, live_players: [...fx.room.live_players].reverse() } });
  assert.equal(sumBot(a), sumBot(b), "순서가 달라도 같은 값");
  assert.deepEqual(a.map((r) => [r.player_email, r.round_index, r.score]), b.map((r) => [r.player_email, r.round_index, r.score]));

  // 참가자·중계가 함께 쓰는 liveScoreBoard: 팀 합계 = 카드 합
  const allRows = [...rows, ...a];
  const board = liveScoreBoard({ rows: allRows, players: fx.room.live_players, room: fx.room, finished: false });
  assert.equal(board.blue.total, sumBot(a), "봇 팀 합계 = 봇 카드 합");
  const redSaved = savedTotalOf(rows, HUMAN_EMAILS[0]) + savedTotalOf(rows, HUMAN_EMAILS[1]);
  assert.ok(board.red.total >= redSaved, "사람 팀은 저장 점수 이상");
});

test("⑤ 정산 행이 이미 있으면(live_bot 아님) 그 (선수, 라운드)는 다시 만들지 않는다 · finished 면 투영 0", () => {
  const fx = makeFixture();
  const settled = settledBotTotal(fx);
  fx.room.live_players = [livePlayer(HUMAN_EMAILS[0], 1, 5)];
  const live = botLiveScoreRows({ ...fx, rows: [] });
  assert.ok(live.length > 0);
  // 정산이 그대로 다 써졌다면 투영할 것이 없다
  const settledRows = settled.sim.rows
    .filter((row) => (isBotSide({ tournament: fx.tournament, match: fx.match, room: fx.room, side: "a" }) ? row.side === "a" : row.side === "b"))
    .map((row) => ({ player_email: row.player_email, round_index: row.round_index, score: row.score, team: "blue" }));
  assert.deepEqual(botLiveScoreRows({ ...fx, rows: settledRows }), []);
  assert.equal(sumBot(settledRows), settled.total);
  // finished 방은 투영하지 않는다
  assert.deepEqual(botLiveScoreRows({ ...fx, rows: [], finished: true, room: { ...fx.room, status: "finished" } }), []);
});

test("⑥ 대진표 슬롯이 뒤집혀도(봇이 team_a) 봇 진영·사람 진영을 방 라벨로 맞춘다", () => {
  const fx = makeFixture({ botTeamIsA: true });
  const settled = settledBotTotal(fx);
  const rows = RELAY.map((_, index) => humanRow(HUMAN_EMAILS[0], index + 1, 50));
  const live = botLiveScoreRows({ ...fx, rows });
  assert.equal(sumBot(live), settled.total, "슬롯 a/b 가 바뀌어도 최종 정산 일치");
  assert.ok(live.every((row) => row.team === "blue"), "봇은 방의 blue 진영");
  assert.equal(botLiveContext(fx).botTeam, "blue");
  assert.equal(botLiveContext(fx).humanTeam, "red");
});

test("⑦ 봇끼리 경기·사람끼리 경기에서는 투영하지 않는다", () => {
  const fx = makeFixture();
  // 봇끼리: 양쪽 이메일 모두 봇
  const bothBots = {
    ...fx,
    room: { ...fx.room, red_emails: BOT_EMAILS, blue_emails: ["bot14-a@bot.battlelingo.local", "bot14-b@bot.battlelingo.local"], red_label: BOT_TEAM, blue_label: "🤖 봇 14팀" },
    match: { ...fx.match, team_a: BOT_TEAM, team_b: "🤖 봇 14팀" },
  };
  assert.deepEqual(botLiveScoreRows({ ...bothBots, rows: [] }), []);
  // 사람끼리: 봇 이메일 없음
  const humansOnly = {
    ...fx,
    room: { ...fx.room, blue_emails: ["other1@test.battlelingo.app", "other2@test.battlelingo.app"], blue_label: "한국어 1팀" },
    match: { ...fx.match, team_b: "한국어 1팀" },
  };
  assert.deepEqual(botLiveScoreRows({ ...humansOnly, rows: [] }), []);
});

test("⑧ humanRoundProgress — 진행 중 문항 비율, 완료 라운드·다음 라운드 진입은 1, 입장 전 선수는 세지 않는다", () => {
  const progress = humanRoundProgress({
    humanEmails: HUMAN_EMAILS,
    rows: [humanRow(HUMAN_EMAILS[0], 1, 60)],
    players: [livePlayer(HUMAN_EMAILS[0], 2, 3), livePlayer(HUMAN_EMAILS[1], 1, 2)],
    roundCount: 5,
  });
  assert.equal(progress[0], 1, "라운드1: A 완료(저장) · B 진행 중 → 1");
  assert.equal(progress[1], 0.6, "라운드2: A 문항 3/5 = 0.6");
  assert.equal(progress[2], 0, "라운드3: 아직 0");
  // 아무도 입장 전
  assert.deepEqual(humanRoundProgress({ humanEmails: HUMAN_EMAILS, rows: [], players: [], roundCount: 3 }), [0, 0, 0]);
});

test("⑨ useRoom(참가자·중계 공용)이 봇 라이브 행을 scores 에 합치고, 중계 모델의 팀 점수에 반영된다", () => {
  const hook = src("hooks/useArenaData.js");
  // 2026-12-30: 종료 직후 정산 행 도착 전 깜빡임(420→370) 수리로 botSettlementBridgeRows 도 함께 쓴다.
  assert.match(hook, /import \{ botLiveScoreRows, botSettlementBridgeRows \} from "@\/lib\/botLiveScore"/);
  assert.match(hook, /botLiveScoreRows\(\{/);
  assert.match(hook, /scores: displayScores/);
  assert.match(hook, /base44\.entities\.BracketMatch\.get/);
  const bcast = src("lib/broadcast.js");
  assert.match(bcast, /row\?\.live_bot !== true/);
  const arena = src("components/rooms/RoomArena.jsx");
  assert.match(arena, /entry\?\.live_bot !== true/);

  // 중계 모델: 봇 라이브 행이 들어오면 봇 팀 점수가 0이 아니다
  const fx = makeFixture();
  fx.room.live_players = [livePlayer(HUMAN_EMAILS[0], 1, 4), livePlayer(HUMAN_EMAILS[1], 1, 4)];
  const botRows = botLiveScoreRows({ ...fx, rows: [] });
  assert.ok(sumBot(botRows) > 0);
  const model = buildBroadcastModel({
    room: fx.room,
    scores: botRows,
    config: null,
    questions: [],
    tournaments: [fx.tournament],
    live: { players: fx.room.live_players },
    profiles: {},
    lang: "ko",
    scoresLoading: false,
    match: fx.match,
  });
  assert.equal(model.blue.score, sumBot(botRows), "중계 스코어보드 봇 점수 = 라이브 투영 합");
  assert.ok(model.blue.score > 0, "경기 중 봇 점수가 0이 아니다");
});
