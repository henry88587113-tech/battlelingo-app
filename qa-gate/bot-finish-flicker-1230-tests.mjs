// 2026-12-30 🛠️ 중계 종료 직전 1초 봇 점수 깜빡임(420→370→420) 회귀 테스트
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/bot-finish-flicker-1230-tests.mjs
//
// 2026-12-30 새벽 16강 중계 녹화(raw 190.4초)에서: 방이 finished 로 바뀐 순간(≈1초 동안)
// 봇 13팀 점수가 420 → 370(봇13-a 180 + 봇13-b 190) → 420 으로 뒤로 떨어졌다 돌아왔다.
// 원인: 종료 확정(finalizeRoom)이 봇 정산 GameScore 10행을 쓴 직후 방을 finished 로 닫으면,
//   중계 화면은 즉시(방 finished) 실시간 투영을 끄고 아직 다 도착하지 않은 GameScore 행 합을
//   그린다 — 마지막 정산 행(50점)이 클라이언트에 도착하기 전(≈1초) 부분 합 370 이 보였다.
// 수리: botSettlementBridgeRows — 방의 공식 최종 점수(방 문서)가 같은 시드 시뮬레이션의 봇 최종
//   점수와 정확히 같을 때만, 아직 오지 않은 (봇 선수, 라운드) 칸을 같은 시드 점수로 메운다.
//   공식 점수와 다르면(기권·수동 확정·몰수 등) 아무것도 만들지 않는다(공식 기록만).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { botSeedOf, simulateBotMatch, teamMembersForSide } = await import("@/lib/botMatch");
const { botLiveScoreRows, botSettlementBridgeRows, BOT_LIVE_FLAG } = await import("@/lib/botLiveScore");
const { buildBroadcastModel } = await import("@/lib/broadcast");
const { mergeLiveRoom } = await import("@/lib/roomMerge");

const src = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

const TID = "640814394a96e72af5564cce";
const HUMAN_TEAM = "한국어 2팀";
const BOT_TEAM = "🤖 봇 13팀";
const HUMAN_EMAILS = ["minaah@test.battlelingo.app", "jueun@test.battlelingo.app"];
const BOT_EMAILS = ["bot13-a@bot.battlelingo.local", "bot13-b@bot.battlelingo.local"];
const RELAY = ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"];
const QPG = 5;
const NOW = 1_800_000_000_000;

function makeFixture() {
  const tournament = {
    id: TID,
    name: "[12/30 R16 녹화] 한국어 2:2",
    pipeline: "team_bracket",
    language: "ko",
    format: "relay5",
    difficulty: "beginner",
    questions_per_game: QPG,
    relay_games: RELAY,
    team_rosters: [
      { label: HUMAN_TEAM, members: HUMAN_EMAILS.map((email, i) => ({ name: `한국어2팀-${i + 1}`, email })) },
      { label: BOT_TEAM, members: BOT_EMAILS.map((email, i) => ({ name: `봇13-${i ? "b" : "a"}`, email })) },
    ],
  };
  const match = {
    id: "bm-r16-1",
    tournament_id: TID,
    match_key: "R16-1",
    round_label: "16강",
    team_a: HUMAN_TEAM,
    team_b: BOT_TEAM,
    players_a: ["한국어2팀-1", "한국어2팀-2"],
    players_b: ["봇13-a", "봇13-b"],
  };
  const room = {
    id: "room-r16-1",
    code: "R16Q6U",
    tournament_id: TID,
    bracket_match_id: match.id,
    title: "16강 · R16-1",
    status: "live",
    format: "relay5",
    team_size: 2,
    mode: "2v2",
    language: "ko",
    difficulty: "beginner",
    questions_per_game: QPG,
    relay_games: RELAY,
    red_label: HUMAN_TEAM,
    blue_label: BOT_TEAM,
    red_emails: HUMAN_EMAILS,
    blue_emails: BOT_EMAILS,
    red_names: ["한국어2팀-1", "한국어2팀-2"],
    blue_names: ["봇13-a", "봇13-b"],
    red_score: 500,
    blue_score: 0,
    live_players: [],
    started_at: NOW,
  };
  return { tournament, match, room };
}

// 종료 정산(settleBotScoresForRoom)이 쓰는 그대로의 봇 GameScore 행 — live_bot 플래그 없음.
function settledBotRows(fx) {
  const sim = simulateBotMatch({
    seed: botSeedOf({ tournamentId: TID, matchKey: fx.match.match_key }),
    questionsPerGame: QPG,
    relayGames: RELAY,
    teamA: teamMembersForSide({ ...fx, side: "a" }),
    teamB: teamMembersForSide({ ...fx, side: "b" }),
  });
  const rows = sim.rows
    .filter((row) => row.side === "b")
    .map((row) => ({
      id: `gs_${fx.room.id}_${row.player_email.replace(/[^a-z0-9]/g, "_")}_${row.round_index}`,
      room_id: fx.room.id,
      room_code: fx.room.code,
      tournament_id: TID,
      player_email: row.player_email,
      player_name: row.player_name,
      team: "blue",
      game_type: row.game_type,
      accuracy: row.accuracy,
      combo_max: row.combo_max,
      elapsed_ms: row.elapsed_ms,
      mode: "tournament",
      round_index: row.round_index,
      score: row.score,
    }));
  return { sim, rows, total: sim.teamScoreB };
}

// 사람 5게임 완주 행(각 50점 × 5게임 = 250, 두 명 = 500)
const humanRows = RELAY.flatMap((game, i) =>
  HUMAN_EMAILS.map((email, j) => ({
    id: `h-${j}-${i}`,
    room_id: "room-r16-1",
    player_email: email,
    player_name: email.split("@")[0],
    round_index: i + 1,
    game_type: game,
    team: "red",
    score: 50,
    accuracy: 100,
    elapsed_ms: 30000,
  })),
);

const modelOf = ({ fx, room, scores, livePlayers = [] }) =>
  buildBroadcastModel({
    room,
    scores,
    config: null,
    questions: [],
    tournaments: [fx.tournament],
    live: { status: room.status, players: livePlayers },
    profiles: {},
    lang: "ko",
    scoresLoading: false,
    match: fx.match,
    nowMs: NOW + 60000,
  });

const botCards = (model) => model.blue.players.filter((p) => BOT_EMAILS.includes(String(p.email).toLowerCase()));
const cardsSum = (model) => botCards(model).reduce((sum, p) => sum + (Number(p.score) || 0), 0);

test("① 재현→수리: 종료 직후 정산 행 1개가 늦게 도착해도 봇 점수는 420 그대로 (420→370→420 깜빡임 0)", () => {
  const fx = makeFixture();
  const { rows: settled, total: settledTotal } = settledBotRows(fx);
  assert.equal(settled.length, 10, "봇 2명 × 5게임 = 정산 10행");
  assert.equal(settledTotal, 420, "이 픽스처의 정산 봇 최종 = 420 (12/30 녹화와 같은 값)");

  // 종료 직전(live): 사람이 5게임 완주 → 실시간 투영 = 정산 최종 420
  const liveBotRows = botLiveScoreRows({ tournament: fx.tournament, match: fx.match, room: fx.room, rows: [...humanRows], now: NOW + 60000 });
  const before = modelOf({ fx, room: fx.room, scores: [...humanRows, ...liveBotRows] });
  assert.equal(before.blue.score, 420, "종료 직전 실시간 봇 점수 420");
  assert.equal(before.red.score, 500, "사람 팀 500");

  // 종료 직후: 방은 finished, 정산 행은 9/10 만 클라이언트에 도착(마지막 1행 = 50점 누락)
  const finishedRoom = { ...fx.room, status: "finished", red_score: 500, blue_score: settledTotal, winner: "red", winner_reason: "score" };
  const partial = settled.slice(0, -1);
  assert.equal(partial.reduce((s, r) => s + r.score, 0), 370, "부분 합 = 370 (녹화의 370 과 같은 상태)");

  // 수리 전이라면 370 이 보였을 자리 — 다리 행이 그 칸을 정확히 메운다
  const bridge = botSettlementBridgeRows({ tournament: fx.tournament, match: fx.match, room: finishedRoom, rows: [...humanRows, ...partial] });
  assert.equal(bridge.length, 1, "빠진 1칸만 메운다");
  assert.equal(bridge[0][BOT_LIVE_FLAG], true, "다리 행은 live_bot (제출·입장 판정에서 빠짐)");
  assert.equal(bridge[0].score, settled.at(-1).score, "값 = 같은 시드 정산 행의 그 값");
  assert.equal(bridge[0].player_email, settled.at(-1).player_email);
  assert.equal(bridge[0].round_index, settled.at(-1).round_index);

  const during = modelOf({ fx, room: finishedRoom, scores: [...humanRows, ...partial, ...bridge] });
  assert.equal(during.blue.score, 420, "종료 직후에도 봇 점수 420 (370 으로 뒤로 안 떨어짐)");
  assert.equal(during.red.score, 500);
  assert.equal(cardsSum(during), 420, "봇 카드 합 = 팀 합계");
  assert.equal(during.sheet.totals.blue.score, 420, "공식 기록지 합계도 420");

  // 정산 10행 전부 도착 → 다리 행은 사라지고 점수는 그대로 420 (단조 비감소 · 매끄러운 연결)
  const bridgeAfter = botSettlementBridgeRows({ tournament: fx.tournament, match: fx.match, room: finishedRoom, rows: [...humanRows, ...settled] });
  assert.deepEqual(bridgeAfter, [], "정산 행이 다 오면 다리 행 0");
  const after = modelOf({ fx, room: finishedRoom, scores: [...humanRows, ...settled] });
  assert.equal(after.blue.score, 420);
  assert.equal(after.red.score, 500);
  assert.ok(before.blue.score <= during.blue.score && during.blue.score <= after.blue.score, "420 → 420 → 420 (뒤로 가는 순간 없음)");
});

test("② 진짜 정산 행이 이미 있는 칸은 건드리지 않는다 — 어느 행이 빠져도 합계는 정산 최종", () => {
  const fx = makeFixture();
  const { rows: settled, total } = settledBotRows(fx);
  const finishedRoom = { ...fx.room, status: "finished", red_score: 500, blue_score: total };
  // 정산 행을 앞에서부터 하나씩 빼 가며(0..10개 도착) 다리 행을 붙여 본다
  for (let arrived = 0; arrived <= settled.length; arrived += 1) {
    const partial = settled.slice(0, arrived);
    const bridge = botSettlementBridgeRows({ tournament: fx.tournament, match: fx.match, room: finishedRoom, rows: [...humanRows, ...partial] });
    const keys = [...partial, ...bridge].map((r) => `${r.player_email}|${r.round_index}`);
    assert.equal(new Set(keys).size, keys.length, `도착 ${arrived}행: 같은 (선수, 라운드) 중복 0`);
    const sum = [...partial, ...bridge].reduce((s, r) => s + (Number(r.score) || 0), 0);
    assert.equal(sum, total, `도착 ${arrived}행: 부분 합 + 다리 합 = 정산 최종 ${total}`);
    assert.ok(bridge.every((r) => r[BOT_LIVE_FLAG] === true));
  }
});

test("③ 공식 최종 점수가 시뮬레이션과 다르면(기권·수동 확정·몰수·0점) 다리 행 0 — 공식 기록만 보여 준다", () => {
  const fx = makeFixture();
  const { rows: settled, total } = settledBotRows(fx);
  const partial = settled.slice(0, 3);
  for (const blue_score of [0, 10, total - 50, total + 50]) {
    const room = { ...fx.room, status: "finished", red_score: 500, blue_score };
    const bridge = botSettlementBridgeRows({ tournament: fx.tournament, match: fx.match, room, rows: [...humanRows, ...partial] });
    assert.deepEqual(bridge, [], `공식 봇 점수 ${blue_score} ≠ 시뮬 ${total} → 다리 없음`);
  }
});

test("④ finished 가 아니면(경기 중) 다리 행 0 · 사람끼리·봇끼리 방도 0 — 기존 투영 규칙 유지", () => {
  const fx = makeFixture();
  const { rows: settled, total } = settledBotRows(fx);
  // live 방: 기존 botLiveScoreRows 가 투영(방 finished 면 [] 규칙은 그대로)
  assert.deepEqual(botSettlementBridgeRows({ tournament: fx.tournament, match: fx.match, room: { ...fx.room, status: "live", blue_score: total }, rows: [...humanRows] }), []);
  assert.deepEqual(botLiveScoreRows({ tournament: fx.tournament, match: fx.match, room: { ...fx.room, status: "finished", blue_score: total }, rows: [] }), []);
  const finishedRoom = { ...fx.room, status: "finished", red_score: 500, blue_score: total };
  // 사람끼리(봇 없음)
  const humansOnly = { ...fx, room: { ...finishedRoom, blue_emails: ["other1@test.battlelingo.app", "other2@test.battlelingo.app"], blue_label: "한국어 1팀" }, match: { ...fx.match, team_b: "한국어 1팀" } };
  assert.deepEqual(botSettlementBridgeRows({ ...humansOnly, rows: [...humanRows] }), []);
  // 봇끼리
  const botsOnly = { ...fx, room: { ...finishedRoom, red_emails: ["bot14-a@bot.battlelingo.local", "bot14-b@bot.battlelingo.local"], red_label: "🤖 봇 14팀" }, match: { ...fx.match, team_a: "🤖 봇 14팀" } };
  assert.deepEqual(botSettlementBridgeRows({ ...botsOnly, rows: settled }), []);
  // match/tournament 없음
  assert.deepEqual(botSettlementBridgeRows({ tournament: null, match: fx.match, room: finishedRoom, rows: [] }), []);
});

test("⑤ roomMerge: RTDB 만 finished 로 먼저 온 순간에도 공식 최종 점수(pushRoomFinished redScore/blueScore)를 쓴다", () => {
  // finalizeRoom: GameScore 확정 → MatchRoom finished 저장 → pushRoomFinished(RTDB, redScore/blueScore)
  // RTDB 가 Firestore 방 문서보다 먼저 클라이언트에 닿는 순간, 방 점수가 직전 라이브 값(봇 0)으로 남지 않아야 한다.
  const early = mergeLiveRoom(
    { code: "R16Q6U", status: "live", red_score: 500, blue_score: 0, round_index: 5 },
    { status: "finished", redScore: 500, blueScore: 420, players: {} },
  );
  assert.equal(early.status, "finished");
  assert.equal(early.red_score, 500);
  assert.equal(early.blue_score, 420, "RTDB 가 실어 온 공식 최종 봇 점수 420");
  // Firestore 방 문서가 이미 finished 면 DB 공식 점수가 우선 (기존 규칙 유지)
  const dbFirst = mergeLiveRoom(
    { code: "R16Q6U", status: "finished", red_score: 50, blue_score: 420, round_index: 5 },
    { status: "live", redScore: 190, blueScore: 420, players: {} },
  );
  assert.equal(dbFirst.red_score, 50);
  assert.equal(dbFirst.blue_score, 420);
  // RTDB 에 점수가 없으면 기존처럼 DB 값을 그대로 둔다
  const noLiveScore = mergeLiveRoom({ code: "R16Q6U", status: "live", red_score: 500, blue_score: 370 }, { status: "finished", players: {} });
  assert.equal(noLiveScore.status, "finished");
  assert.equal(noLiveScore.blue_score, 370);
});

test("⑥ 중계 방 finished 전환 시나리오(roomMerge → 다리 행 → 모델) — 실시간 420 이 종료 순간에도 420", () => {
  const fx = makeFixture();
  const { rows: settled, total } = settledBotRows(fx);
  const liveBotRows = botLiveScoreRows({ tournament: fx.tournament, match: fx.match, room: fx.room, rows: [...humanRows], now: NOW + 60000 });
  const before = modelOf({ fx, room: fx.room, scores: [...humanRows, ...liveBotRows] });
  assert.equal(before.blue.score, 420);

  // RTDB 만 finished 먼저 도착 (Firestore 방 문서는 아직 live, 클라이언트 scores 도 9/10 행)
  const merged = mergeLiveRoom({ ...fx.room, blue_score: 0 }, { status: "finished", redScore: 500, blueScore: total, players: {} });
  assert.equal(merged.status, "finished");
  const rows = [...humanRows, ...settled.slice(0, -1)];
  const bridge = botSettlementBridgeRows({ tournament: fx.tournament, match: fx.match, room: merged, rows });
  const during = modelOf({ fx, room: merged, scores: [...rows, ...bridge] });
  assert.equal(during.finished, true);
  assert.equal(during.blue.score, 420, "finished 전환 순간에도 420 (370 으로 안 떨어짐)");
  assert.equal(cardsSum(during), during.blue.score, "카드 합 = 팀 합계 = 420");

  // 이후 Firestore 방 문서(공식 점수 420) + 정산 10행 도착
  const settledRoom = { ...fx.room, status: "finished", red_score: 500, blue_score: total, winner: "red" };
  const after = modelOf({ fx, room: settledRoom, scores: [...humanRows, ...settled] });
  assert.equal(after.blue.score, 420);
  assert.ok(before.blue.score <= during.blue.score && during.blue.score <= after.blue.score);
});

test("⑦ 소스 가드 — useRoom 이 finished 전환에서 다리 행을 쓰고, 두 경로가 같은 계산을 공유한다", () => {
  const hook = src("hooks/useArenaData.js");
  assert.match(hook, /if \(roomFinished\) \{\s*\n\s*return botSettlementBridgeRows\(\{/);
  assert.match(hook, /rows: mergedScores,\s*\n\s*\}\);\s*\n\s*\}\s*\n\s*return botLiveScoreRows\(\{/);
  assert.match(hook, /botLiveRows\.length \? \[\.\.\.mergedScores, \.\.\.botLiveRows\] : mergedScores/);

  const botLive = src("lib/botLiveScore.js");
  assert.match(botLive, /export function botSettlementBridgeRows\(/);
  assert.match(botLive, /officialBotTotal !== simBotTotal\) return \[\];/);
  // 다리 행도 live_bot 플래그 · Firestore 쓰기 0 · 진행 투영(finished → []) 규칙은 그대로
  assert.match(botLive, /\[BOT_LIVE_FLAG\]: true/);
  assert.doesNotMatch(botLive, /setDoc\(|updateDoc\(|rtdbSet\(|rtdbUpdate\(/);
  assert.match(botLive, /if \(finished \|\| !room \|\| !match \|\| !tournament\) return \[\];/);
  assert.match(botLive, /if \(status === "finished"\) return \[\];/);
  // 봇 라이브 행과 다리 행은 같은 행 모양(botLiveRowOf)을 쓴다
  assert.equal((botLive.match(/botLiveRowOf\(\{/g) || []).length >= 2, true, "botLiveRowOf 공유");

  const merge = src("lib/roomMerge.js");
  assert.match(merge, /mergedScoreOf/);
  assert.match(merge, /red_score: mergedScoreOf\("red_score", "redScore"\)/);
  assert.match(merge, /blue_score: mergedScoreOf\("blue_score", "blueScore"\)/);
});
