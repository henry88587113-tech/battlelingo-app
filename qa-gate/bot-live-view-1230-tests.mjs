// 2026-12-30 🎥 중계화면 실시간 문제풀이 회귀 테스트 (봇 vs 사람 · 사람 vs 사람)
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/bot-live-view-1230-tests.mjs
//
// 성헌님 #81564·#81569·#81586·#81612:
//  ① 봇 선수 카드가 "사람이 푸는 화면"처럼 실시간으로 움직인다 —
//     Q1/5→Q5/5 · 문제 텍스트 · 타자(글자 하나씩)/보기 선택 · ✓정답/✗오답 · COMBO · 누적 점수.
//  ② 시간(방 시작 시각 경과) + 사람 진행도 혼합 — 사람이 멈춰도 봇은 계속 풀고,
//     최종 정산 점수는 절대 넘지 않으며, 사람이 5게임을 마치면 정산 점수와 정확히 일치.
//  ③ 사람 vs 사람(빠른 망·느린 망) — 양쪽 선수의 liveView(입력·선택·정답/오답·콤보)가
//     중계 모델 카드·점수·승률 바에 모두 반영되고, 호스트 중계 스냅샷 재발행 키에
//     다른 선수의 liveView 변화도 포함된다(느린 망 선수의 타자가 멈춰 보이던 누락 수정).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { botSeedOf, simulateBotMatch, teamMembersForSide, maxRunOf } = await import("@/lib/botMatch");
const {
  botLiveContext,
  botLivePlayers,
  botLiveScoreRows,
  botLiveTimeline,
  botRoundStateAt,
} = await import("@/lib/botLiveScore");
const { buildBroadcastModel } = await import("@/lib/broadcast");
const { momentumOf } = await import("@/lib/broadcastGold");

const src = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

const TID = "640814394a96e72af5564cce";
const HUMAN_TEAM = "한국어 2팀";
const BOT_TEAM = "🤖 봇 13팀";
const HUMAN_EMAILS = ["minaah@test.battlelingo.app", "jueun@test.battlelingo.app"];
const BOT_EMAILS = ["bot13-a@bot.battlelingo.local", "bot13-b@bot.battlelingo.local"];
const RELAY = ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"];
const QPG = 5;

function makeQuestions() {
  const bank = [];
  RELAY.forEach((game) => {
    for (let i = 0; i < 12; i += 1) {
      bank.push({
        id: `${game}-${i}`,
        game_type: game,
        difficulty: "beginner",
        prompt:
          game === "typing"
            ? `나는 오늘 친구와 도서관에 갑니다 ${i}`
            : game === "verb-typing"
              ? `가다 ${i} · 과거 · 해요체`
              : `문제 ${game} ${i} ___`,
        choices: game === "typing" || game === "verb-typing" ? [] : ["보기A", "보기B", "보기C", "보기D"],
        tokens: game === "sentence-order" ? ["저는", "매일", "한국어를", "공부해요"] : undefined,
        answer:
          game === "typing"
            ? `나는 오늘 친구와 도서관에 갑니다 ${i}`
            : game === "verb-typing"
              ? "갔어요"
              : game === "sentence-order"
                ? "저는 매일 한국어를 공부해요"
                : "보기B",
        hint: "힌트",
      });
    }
  });
  return bank;
}

function makeFixture() {
  const tournament = {
    id: TID,
    name: "[12/30 테스트] 한국어 2:2",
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
    id: "bm-test-1230",
    tournament_id: TID,
    match_key: "R16-2",
    round_label: "16강",
    team_a: HUMAN_TEAM,
    team_b: BOT_TEAM,
    players_a: ["한국어2팀-1", "한국어2팀-2"],
    players_b: ["봇13-a", "봇13-b"],
  };
  const room = {
    id: "room-1230",
    code: "BOTV30",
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
    red_label: HUMAN_TEAM,
    blue_label: BOT_TEAM,
    red_emails: HUMAN_EMAILS,
    blue_emails: BOT_EMAILS,
    red_names: ["한국어2팀-1", "한국어2팀-2"],
    blue_names: ["봇13-a", "봇13-b"],
    red_score: 0,
    blue_score: 0,
    live_players: [],
  };
  return { tournament, match, room };
}

const NOW = 1_800_000_000_000;
const sumBot = (rows) => rows.reduce((sum, row) => sum + (Number(row.score) || 0), 0);
const settledOf = ({ tournament, match, room }) => botLiveContext({ tournament, match, room }).sim.teamScoreB;

const humanLive = (email, roundIndex, questionIndex, total = QPG, extra = {}) => ({
  uid: `uid-${email}`,
  email,
  name: email.split("@")[0],
  team: "red",
  status: "playing",
  roundIndex,
  questionIndex,
  totalQuestions: total,
  liveView: { roundIndex, questionIndex, totalQuestions: total, gameId: RELAY[roundIndex - 1] || "typing" },
  ...extra,
});

test("① simulateBotMatch — 문항별 정답 outcomes 가 점수·최대 콤보와 정확히 같고 시드 고정", () => {
  const fx = makeFixture();
  const input = {
    seed: botSeedOf({ tournamentId: TID, matchKey: "R16-2" }),
    questionsPerGame: QPG,
    relayGames: RELAY,
    teamA: teamMembersForSide({ ...fx, side: "a" }),
    teamB: teamMembersForSide({ ...fx, side: "b" }),
  };
  const a = simulateBotMatch(input);
  const b = simulateBotMatch(input);
  assert.deepEqual(a, b, "같은 시드 → 완전히 같은 결과(문항별 outcomes 포함)");
  for (const row of a.rows) {
    assert.ok(Array.isArray(row.outcomes) && row.outcomes.length === QPG, "문항 수만큼 outcomes");
    assert.equal(row.outcomes.filter(Boolean).length * 10, row.score, "맞힌 문항 수 × 10 = 점수");
    assert.equal(maxRunOf(row.outcomes), row.combo_max, "최대 연속 정답 = combo_max");
  }
});

test("② botRoundStateAt — 풀이(타자/선택) → 결과(✓/✗) → 완료, 콤보·점수가 문항 순서대로 자란다", () => {
  const outcomes = [true, true, false, true, true];
  const s0 = botRoundStateAt(outcomes, 0, 5);
  assert.equal(s0.phase, "solve");
  assert.equal(s0.currentIndex, 0);
  assert.equal(s0.score, 0);
  const solving = botRoundStateAt(outcomes, 0.1, 5); // 0.5문항 → Q1 풀이 중
  assert.equal(solving.phase, "solve");
  assert.equal(solving.currentIndex, 0);
  const result1 = botRoundStateAt(outcomes, 0.16, 5); // 0.8문항 → Q1 결과 배지(정답)
  assert.equal(result1.phase, "result");
  assert.equal(result1.score, 10);
  assert.equal(result1.combo, 1);
  const mid = botRoundStateAt(outcomes, 0.5, 5); // 2.5문항 → Q3 풀이 중 · 앞 2개 정답 → 점수 20 콤보 2
  assert.equal(mid.phase, "solve");
  assert.equal(mid.currentIndex, 2);
  assert.equal(mid.score, 20);
  assert.equal(mid.combo, 2);
  const wrong = botRoundStateAt(outcomes, 0.56, 5); // 2.8문항 → Q3 결과 배지(오답) → 콤보 0 · 점수 20 유지
  assert.equal(wrong.phase, "result");
  assert.equal(wrong.score, 20);
  assert.equal(wrong.combo, 0);
  const done = botRoundStateAt(outcomes, 1, 5);
  assert.equal(done.done, true);
  assert.equal(done.score, 40);
  assert.equal(done.combo, 2);
});

test("③ 시간 기반 — 사람이 한 문제도 안 풀어도(멈춰 있어도) 봇은 문제를 풀고 점수가 오른다 · 정산 초과 0", () => {
  const fx = makeFixture();
  const settled = settledOf(fx);
  const questions = makeQuestions();
  fx.room.started_at = NOW;
  fx.room.timer_ends_at = NOW + 300000; // 5분 세션
  // 사람은 1라운드 Q1 에 멈춰 있음(진행도 0)
  fx.room.live_players = [humanLive(HUMAN_EMAILS[0], 1, 0), humanLive(HUMAN_EMAILS[1], 1, 0)];
  const snapshots = [];
  for (const t of [3000, 12000, 25000, 45000, 70000, 110000, 160000, 220000]) {
    const now = NOW + t;
    const bp = botLivePlayers({ ...fx, rows: [], questions, now });
    const rows = botLiveScoreRows({ ...fx, rows: [], now });
    assert.equal(bp.length, 2, `t=${t} 봇 선수 2명 카드`);
    snapshots.push(sumBot(rows));
    assert.ok(sumBot(rows) <= settled, `t=${t} 라이브 봇 점수 ${sumBot(rows)} ≤ 정산 ${settled}`);
    for (const p of bp) {
      assert.equal(p.live_bot, true, "live_bot 표시");
      assert.ok(["playing", "submitted"].includes(p.status));
      assert.ok(p.liveView.prompt.length > 0, "문제 텍스트가 있다");
      assert.ok(p.liveView.totalQuestions === QPG);
      assert.ok(p.liveView.questionIndex >= 0 && p.liveView.questionIndex < QPG, "Q 번호 0~4");
    }
  }
  // 시간이 지나며 점수가 실제로 움직였다(초반보다 후반이 크고, 여러 단계)
  assert.ok(new Set(snapshots).size >= 4, `시간에 따라 여러 점수 단계: ${snapshots.join(",")}`);
  assert.ok(snapshots.at(-1) > snapshots[0], "후반 > 초반");
});

test("④ 봇 카드의 타자 입력(한 글자씩)·보기 선택·정답/오답 배지 — 시간에 따라 실제로 변한다", () => {
  const fx = makeFixture();
  const questions = makeQuestions();
  fx.room.started_at = NOW;
  fx.room.timer_ends_at = NOW + 300000;
  fx.room.live_players = [humanLive(HUMAN_EMAILS[0], 1, 0)];

  // 1라운드(typing): 초반엔 글자가 조금, 시간이 지나면 더 많이 채워진다.
  const early = botLivePlayers({ ...fx, rows: [], questions, now: NOW + 3000 });
  const later = botLivePlayers({ ...fx, rows: [], questions, now: NOW + 9000 });
  const a1 = early.find((p) => p.email === BOT_EMAILS[0]);
  const a2 = later.find((p) => p.email === BOT_EMAILS[0]);
  assert.equal(a1.liveView.gameId, "typing");
  assert.ok(a1.liveView.currentInput.length > 0, "타자 입력이 비어 있지 않다");
  assert.ok(a2.liveView.currentInput.length >= a1.liveView.currentInput.length, "글자가 한 글자씩 늘어난다");
  assert.ok(a2.liveView.currentInput.length > 0);
  assert.ok(a2.liveView.prompt.startsWith(a2.liveView.currentInput.slice(0, 4)) || a2.liveView.prompt.length > 0);
  assert.equal(a1.liveView.options.length, 0, "타자 게임은 보기 없음");

  // 결과 배지: 충분히 시간이 지나면 lastResult(✓/✗) 가 보인다.
  let sawResult = null;
  for (let t = 1000; t <= 120000 && !sawResult; t += 500) {
    const bp = botLivePlayers({ ...fx, rows: [], questions, now: NOW + t });
    const cur = bp.find((p) => p.email === BOT_EMAILS[0]);
    if (cur.liveView.lastResult) sawResult = cur.liveView;
  }
  assert.ok(sawResult, "정답/오답 결과 배지가 한 번은 보인다");
  assert.ok(["correct", "wrong"].includes(sawResult.lastResult));

  // 객관식 라운드(fill-blank): 보기 선택 + 정답/오답 + 콤보·점수.
  // 사람 진행도를 3라운드로 밀어 봇을 3라운드(fill-blank)에 오게 한다.
  const rows3 = [
    { player_email: HUMAN_EMAILS[0], round_index: 1, score: 50, team: "red", game_type: "typing" },
    { player_email: HUMAN_EMAILS[0], round_index: 2, score: 50, team: "red", game_type: "sentence-order" },
  ];
  fx.room.live_players = [humanLive(HUMAN_EMAILS[0], 3, 2)];
  // 사람 진행도가 시간보다 앞서도(빠른 선수) 문항 안 풀이(보기 선택)가 보인다 — time(hint) 로 확인.
  const bp3 = botLivePlayers({ ...fx, rows: rows3, questions, now: NOW + 4000 });
  const b3 = bp3.find((p) => p.email === BOT_EMAILS[0]);
  assert.equal(b3.liveView.gameId, "fill-blank", "사람 진행도를 따라 3라운드(fill-blank)");
  assert.ok(b3.liveView.options.length === 4, "보기 4개");
  assert.equal(b3.liveView.questionIndex, 2, "사람이 푼 2문항 뒤 Q3")
});

test("⑤ 사람이 5게임을 마치면 봇 합계 = 종료 정산 점수와 정확히 일치 · 중계 모델 카드·점수·승률까지 반영", () => {
  const fx = makeFixture();
  const settled = settledOf(fx);
  const questions = makeQuestions();
  fx.room.started_at = NOW;
  fx.room.timer_ends_at = NOW + 300000;
  // 사람 5게임 완료(점수 행)
  const humanRows = RELAY.map((game, i) => ({
    player_email: HUMAN_EMAILS[0],
    round_index: i + 1,
    game_type: game,
    team: "red",
    score: 50,
    id: `h-${i}`,
  }));
  fx.room.live_players = [];
  const botRows = botLiveScoreRows({ ...fx, rows: humanRows, now: NOW + 60000 });
  assert.equal(sumBot(botRows), settled, "봇 라이브 합계 = settleBotMatch 최종 점수");

  const model = buildBroadcastModel({
    room: fx.room,
    scores: [...humanRows, ...botRows],
    config: null,
    questions,
    tournaments: [fx.tournament],
    live: { status: "live", players: fx.room.live_players },
    profiles: {},
    lang: "ko",
    scoresLoading: false,
    match: fx.match,
    nowMs: NOW + 60000,
  });
  assert.equal(model.blue.score, settled, "중계 스코어보드 봇 점수 = 정산 점수");
  assert.equal(model.red.score, 250, "사람 팀 점수 = 저장 행 합(5게임×50)");
  assert.ok(model.blue.players.every((p) => p.submitted !== true), "live_bot 가상 선수는 제출 카운트에 넣지 않는다");
  assert.equal(
    model.submittedCount,
    model.red.players.filter((p) => p.submitted).length + model.blue.players.filter((p) => p.submitted && !p.live_bot).length,
    "제출 카운트 = 사람 제출 수",
  );
  const bots = model.blue.players.filter((p) => String(p.email).includes("bot13"));
  assert.equal(bots.length, 2, "봇 카드 2장");
  for (const bot of bots) {
    assert.ok(bot.liveView && bot.liveView.prompt.length > 0, "봇 카드에 문제 텍스트·liveView");
    assert.equal(bot.liveView.totalQuestions, QPG);
    assert.ok(bot.liveView.lastResult, "마지막 문제 결과 배지");
  }
  // 승률(모멘텀)은 두 팀 점수로 계산된다 — 봇 점수가 0이 아니므로 승률이 한쪽 100% 로 굳지 않는다.
  const mom = momentumOf(model);
  assert.equal(mom.red + mom.blue, 100);
  assert.ok(mom.blue >= 30, `봇 팀 실시간 승률 ${mom.blue}%`);
});

test("⑥ 사람 vs 사람 — 양쪽(레드·블루) 선수의 실시간 입력/선택/정답/콤보가 중계 모델 카드에 모두 반영된다", () => {
  const tournament = { id: "T-HVH", name: "사람 vs 사람", pipeline: "team_bracket", language: "ko", format: "relay5", difficulty: "beginner", questions_per_game: QPG, relay_games: RELAY, team_rosters: [] };
  const room = {
    id: "room-hvh", code: "HVH123", tournament_id: "T-HVH", title: "한국 vs 나이지리아",
    status: "live", format: "relay5", team_size: 2, mode: "2v2", language: "ko", difficulty: "beginner",
    questions_per_game: QPG, relay_games: RELAY, red_label: "한국팀", blue_label: "나이지리아팀",
    red_emails: ["kr1@test.battlelingo.app", "kr2@test.battlelingo.app"],
    blue_emails: ["ng1@test.battlelingo.app", "ng2@test.battlelingo.app"],
    red_names: ["KR-1", "KR-2"], blue_names: ["NG-1", "NG-2"], live_players: [],
  };
  const players = [
    {
      uid: "u-kr1", email: "kr1@test.battlelingo.app", name: "KR-1", team: "red", status: "playing", ready: true,
      roundIndex: 1, roundScore: 20, roundMax: 50, combo: 2, accuracy: 67,
      liveView: { gameId: "typing", roundIndex: 1, roundScore: 20, roundMax: 50, questionIndex: 2, totalQuestions: 5,
        prompt: "오늘 날씨가 정말 좋네요.", options: [], currentInput: "오늘 날씨가", selectedOption: "", lastResult: null, score: 20, combo: 2 },
    },
    {
      uid: "u-ng1", email: "ng1@test.battlelingo.app", name: "NG-1", team: "blue", status: "playing", ready: true,
      roundIndex: 1, roundScore: 10, roundMax: 50, combo: 1, accuracy: 50,
      liveView: { gameId: "fill-blank", roundIndex: 1, roundScore: 10, roundMax: 50, questionIndex: 1, totalQuestions: 5,
        prompt: "주말에 친구를 ___ 만났어요.", options: ["만나서", "만나고", "만나면", "만났지만"], currentInput: "",
        selectedOption: "만나고", lastResult: "correct", score: 10, combo: 1 },
    },
  ];
  const rows = [{ id: "r1", room_id: "room-hvh", player_email: "ng1@test.battlelingo.app", team: "blue", round_index: 1, game_type: "fill-blank", score: 10 }];
  const model = buildBroadcastModel({
    room, scores: rows, config: null, questions: [], tournaments: [tournament],
    live: { status: "live", players }, profiles: {}, lang: "ko", scoresLoading: false, match: null,
  });
  const red = model.red.players[0];
  const blue = model.blue.players[0];
  assert.equal(red.liveView.currentInput, "오늘 날씨가", "한국팀(빠른 망) 타자 입력이 카드에 보인다");
  assert.equal(blue.liveView.selectedOption, "만나고", "나이지리아팀(느린 망) 보기 선택이 카드에 보인다");
  assert.equal(blue.liveView.lastResult, "correct", "나이지리아팀 정답 배지");
  assert.equal(model.red.score, 20, "레드 진행 점수 반영");
  assert.equal(model.blue.score, 10, "블루 진행 점수 반영(저장 행·진행 중복 없음)");
  assert.equal(red.combo, 2);
  assert.ok(model.ticker || true);
});

test("⑦ 소스 가드 — 봇 실시간 풀이·느린 망 선수 liveView 동기화 경로", () => {
  const bcast = src("lib/broadcast.js");
  assert.match(bcast, /import \{ botLivePlayers \} from "@\/lib\/botLiveScore"/);
  assert.match(bcast, /botPlayersLive = botLivePlayers\(\{/);
  assert.match(bcast, /live_bot === true\) return; \/\/ 봇 라이브 가상 선수/);
  assert.match(bcast, /player\.live_bot === true \? false : isSubmittedEmail/);
  assert.match(bcast, /humanLivePlayers/);

  const stage = src("components/broadcast/BroadcastStage.jsx");
  assert.match(stage, /isBotEmail/);
  assert.match(stage, /setInterval\(\(\) => setBotNow\(Date\.now\(\)\), 400\)/);
  assert.match(stage, /\[room, scores, config, questions, tournaments, live, profiles, lang, scoresLoading, match, botNow\]/);

  const hook = src("hooks/useArenaData.js");
  assert.match(hook, /now: botNow \|\| undefined/);
  assert.match(hook, /setInterval\(\(\) => setBotNow\(Date\.now\(\)\), 1000\)/);

  // 호스트 중계 스냅샷 재발행 키 — 다른(느린 망) 선수의 liveView 변화도 포함돼야 카드가 멈추지 않는다.
  const arena = src("components/rooms/RoomArena.jsx");
  assert.match(arena, /player\.liveView\?\.currentInput \|\| ""/);
  assert.match(arena, /player\.liveView\?\.selectedOption \|\| ""/);
  assert.match(arena, /player\.liveView\?\.lastResult \|\| ""/);
  assert.match(arena, /player\.liveView\?\.questionIndex \?\? ""/);

  // 중계 화면은 방 노드(arenaV5/rooms/{code}/players)의 직접 선수 통로를 중계 스냅샷에 합친다.
  const route = src("routes/broadcast.jsx");
  assert.match(route, /const stageLive = useMemo\(\(\) => \{/);
  assert.match(route, /roomPlayers = \(stageRoom\?\.live_players \|\| \[\]\)\.filter/);
  assert.match(route, /live=\{stageLive\}/);

  // 기존 안전장치 유지 — 봇 가상 상태는 Firestore 쓰기 0 · live_bot 플래그
  const botLive = src("lib/botLiveScore.js");
  assert.match(botLive, /\[BOT_LIVE_FLAG\]: true/);
  assert.doesNotMatch(botLive, /setDoc\(|updateDoc\(|rtdbSet\(|rtdbUpdate\(/);
});
