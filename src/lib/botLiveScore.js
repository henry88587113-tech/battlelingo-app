// botLiveScore.js — 사람 vs 봇 대회 경기의 "실시간 봇 풀이" 결정론적 투영(순수 함수).
//
// 2026-12-29 23:00 대회(RYTD63 등)에서 봇 팀은 방에 들어와 점수를 쓰지 않으므로
// 경기 내내 봇 점수가 0으로 멈춰 있다가(270:0 · 130:0) 종료 정산 때 한꺼번에
// 390 · 310 으로 붙었다. 성헌님: "실시간으로 점수가 움직여야 한다고!"
//
// 2026-12-30 (성헌님 #81564·#81569·#81586): 점수 숫자만 오르는 게 아니라, 중계화면의
// 봇 선수 카드가 "사람이 푸는 화면"처럼 실시간으로 움직여야 한다 —
//   현재 문제 번호(Q1/5→Q5/5) · 문제 텍스트 · 타자(글자 하나씩)/보기 선택 ·
//   ✓정답/✗오답 배지 · COMBO ×n · 누적 점수 · 팀 스코어 · 승률(MOMENTUM).
//
// 원칙:
//   · 종료 정산(settleBotMatch · settleBotScoresForRoom)과 "같은 시드 · 같은 입력"으로
//     simulateBotMatch 를 돌린 결과(라운드 점수 + 문항별 정답 outcomes)만 그린다.
//     → 문제 1개 = 10점 · 문항별 정답/오답 배지 · 콤보가 모두 정산과 같은 모양.
//   · 진행은 "방 시작 시각(started_at) 이후 경과 시간"과 "사람 진영 진행도"의 혼합:
//       f(라운드) = max(시간 진행, 사람 진행)
//     → 사람이 멈춰도 봇은 계속 풀고, 사람이 빠르면 봇이 뒤처지지 않는다.
//     → 사람 진영이 5게임을 모두 마치면(사람 진행 = 1) 봇도 모든 라운드가 끝나
//       봇 합계 = 정산 최종 점수와 정확히 일치한다.
//     → 시작 시각이 없는 방(대기·테스트 픽스처)은 시간 진행 0 = 사람 진행도만 사용.
//   · 봇의 가상 상태는 Firestore 쓰기 0건(₩0). 제출 카운트·alreadyStarted 판정에서 제외.
//   · 봇 진영의 진짜 GameScore 행이 이미 있으면(정산 완료) 그 (선수, 라운드)는 건드리지 않는다.
//   · 방이 finished 면 투영하지 않는다(공식 기록은 GameScore 만).
import { hashString } from "@/lib/botMatch";
import { isBotEmail } from "@/lib/bots";
import { botSeedOf, isBotSide, simulateBotMatch, teamMembersForSide } from "@/lib/botMatch";
import { roomSideForSlot } from "@/lib/bracketPromotion";
import {
  normalizeQuestionsPerGame,
  pickRoomQuestions,
  relayGamesOf,
  splitQuestionSet,
  TOURNAMENT_QUESTIONS_PER_GAME,
} from "@/lib/relay";
import { POINTS_PER_QUESTION } from "@/lib/scoreMath";

const lower = (value) => String(value || "").trim().toLowerCase();
const clamp01 = (value) => Math.max(0, Math.min(1, Number(value) || 0));

// 봇 라이브 행·가상 선수 표시(다른 계산이 "사람이 제출한 행/선수"로 오인하지 않게 구분).
export const BOT_LIVE_FLAG = "live_bot";

// 문항 풀이 단계: 진행률 0~1 안에서 0.72까지 "푸는 중(타자/선택)", 그 뒤는 "결과 배지".
const RESULT_AT = 0.72;
// 사람이 시간보다 빠를 때도 보여 주는 "풀이 중" 미세 진행 상한(결과 배지 기준보다 작게).
const SOLVE_ANIM_MAX = 0.55;

const QUESTION_FAMILY = {
  typing: "type",
  "verb-typing": "type",
  "listening-dictation": "type",
  "sentence-order": "order",
};

export function botQuestionFamily(gameId) {
  return QUESTION_FAMILY[gameId] || "choice";
}

/**
 * 사람 vs 봇 대회 방인지 판별하고, 종료 정산과 똑같은 시드·입력으로 봇 점수를 시뮬레이션한다.
 * @returns {null | {
 *   sim: object, botSide: "a"|"b", botTeam: "red"|"blue", humanTeam: "red"|"blue",
 *   botEmails: string[], humanEmails: string[], roundCount: number
 * }}
 */
export function botLiveContext({ tournament = null, match = null, room = null } = {}) {
  if (!room || !match || !tournament) return null;
  const botA = isBotSide({ tournament, match, room, side: "a" });
  const botB = isBotSide({ tournament, match, room, side: "b" });
  if (botA === botB) return null; // 봇 없음(사람끼리) 또는 봇끼리(양쪽 다 봇)
  const botSide = botA ? "a" : "b";
  const humanSide = botSide === "a" ? "b" : "a";
  const sideKeyA = roomSideForSlot(room, match, "a");
  const sideKeyB = sideKeyA === "red" ? "blue" : "red";
  const sideKeyOf = (side) => (side === "a" ? sideKeyA : sideKeyB);
  const membersA = teamMembersForSide({ tournament, match, room, side: "a" });
  const membersB = teamMembersForSide({ tournament, match, room, side: "b" });
  const relayGames = relayGamesOf(room || tournament || {});
  const questionsPerGame = normalizeQuestionsPerGame(
    room?.questions_per_game ?? tournament?.questions_per_game,
    TOURNAMENT_QUESTIONS_PER_GAME,
  );
  const sim = simulateBotMatch({
    seed: botSeedOf({ tournamentId: match.tournament_id || room.tournament_id, matchKey: match.match_key }),
    questionsPerGame,
    relayGames,
    teamA: membersA,
    teamB: membersB,
  });
  const botTeam = sideKeyOf(botSide);
  const humanTeam = sideKeyOf(humanSide);
  const seatsOf = (team) => ((team === "red" ? room.red_emails : room.blue_emails) || []).map(lower).filter(Boolean);
  const humanEmails = seatsOf(humanTeam).filter((email) => !isBotEmail(email));
  const botEmails = seatsOf(botTeam).filter(Boolean);
  return {
    sim,
    botSide,
    botTeam,
    humanTeam,
    humanEmails,
    botEmails,
    roundCount: Math.max(1, (sim.games || []).length || 5),
  };
}

/**
 * 사람 진영의 각 라운드 진행도(0~1).
 *  · 그 선수가 라운드 점수 행을 저장했거나 이미 다음 라운드로 넘어갔으면 1
 *  · 지금 그 라운드를 푸는 중이면 questionIndex/totalQuestions
 *  · 사람 진영 선수들 중 가장 앞선 진행도를 쓴다(봇이 팀 진행보다 뒤처지지 않게).
 *  · 점수 행도 라이브 진행도 없는(입장 전) 선수는 "참여 중"이 아니다.
 */
export function humanRoundProgress({ humanEmails = [], rows = [], players = [], roundCount = 5 } = {}) {
  const byEmail = new Map();
  (players || []).forEach((player) => {
    const key = lower(player?.email);
    if (key && !byEmail.has(key)) byEmail.set(key, player);
  });
  const rowsByEmail = new Map();
  (rows || []).forEach((row) => {
    if (!row || row[BOT_LIVE_FLAG] === true) return;
    const key = lower(row.player_email);
    if (!key) return;
    if (!rowsByEmail.has(key)) rowsByEmail.set(key, new Set());
    rowsByEmail.get(key).add(Number(row.round_index) || 1);
  });
  const present = (humanEmails || [])
    .map(lower)
    .filter((email) => email && (rowsByEmail.has(email) || byEmail.has(email)));
  const progress = [];
  for (let round = 1; round <= roundCount; round += 1) {
    let best = 0;
    present.forEach((email) => {
      const done = rowsByEmail.get(email);
      if (done && done.has(round)) {
        best = Math.max(best, 1);
        return;
      }
      const player = byEmail.get(email);
      if (!player) return;
      const viewRound = Number(player?.liveView?.roundIndex ?? player?.roundIndex ?? 0);
      if (viewRound > round) {
        best = Math.max(best, 1); // 이미 이 라운드를 지나 다음 게임으로 넘어갔다
        return;
      }
      if (viewRound !== round) return;
      const total = Number(player?.liveView?.totalQuestions ?? player?.totalQuestions ?? 0);
      const index = Number(player?.liveView?.questionIndex ?? player?.questionIndex ?? 0);
      if (total > 0) best = Math.max(best, clamp01(index / total));
    });
    progress.push(best);
  }
  return progress;
}

// 한 라운드의 문항별 정답 배열 — 시뮬레이션 행에 있으면 그것을, 없으면(옛 데이터) 점수에서 복원.
function outcomesOfRow(row, count) {
  const total = Math.max(1, Number(count) || 1);
  if (row && Array.isArray(row.outcomes) && row.outcomes.length === total) {
    return row.outcomes.map(Boolean);
  }
  const correct = Math.max(0, Math.min(total, Math.round((Number(row?.score) || 0) / POINTS_PER_QUESTION)));
  const out = Array.from({ length: total }, (_, index) => index < correct);
  return out;
}

/**
 * 한 라운드의 진행률 f(0~1) → 봇이 지금 무엇을 하고 있는지.
 *   · f >= 1            → 라운드 완료(모든 문항 채점)
 *   · 풀이 단계(solve)   → questionIndex 번째 문항을 타자/선택 중 (lastResult 없음)
 *   · 결과 단계(result)  → questionIndex 번째 문항의 ✓정답/✗오답 배지
 */
export function botRoundStateAt(outcomes = [], fraction = 0, count = null, withinHint = null) {
  const total = Math.max(1, Number(count) || outcomes.length || 1);
  const list = outcomes.slice(0, total);
  const f = clamp01(fraction);
  if (f >= 1) {
    let correct = 0;
    let combo = 0;
    let comboMax = 0;
    for (let i = 0; i < list.length; i += 1) {
      if (list[i]) {
        correct += 1;
        combo += 1;
        comboMax = Math.max(comboMax, combo);
      } else {
        combo = 0;
      }
    }
    return {
      done: true,
      attempted: total,
      decided: total,
      currentIndex: total - 1,
      phase: "result",
      within: 1,
      correct,
      combo,
      comboMax,
      score: correct * POINTS_PER_QUESTION,
    };
  }
  const scaled = f * total;
  let attempted = Math.floor(scaled + 1e-9);
  if (attempted > total - 1) attempted = total - 1;
  let within = Math.max(0, Math.min(1, scaled - attempted));
  const phase = within >= RESULT_AT ? "result" : "solve";
  // 사람 진행도가 시간보다 앞설 때(빠른 선수)도 문항 안의 타자/선택 움직임은 보이도록
  // 시간 기반 "풀이 중" 미세 진행(0~SOLVE_ANIM_MAX)을 더한다 — 결과 배지 기준(0.72)보다
  // 작게 묶어 점수·정답 수를 바꾸지 않는다(단조 유지).
  if (phase === "solve" && withinHint != null) {
    within = Math.max(within, Math.max(0, Math.min(SOLVE_ANIM_MAX, Number(withinHint) || 0)));
  }
  const decided = Math.min(total, attempted + (within >= RESULT_AT ? 1 : 0));
  let correct = 0;
  let combo = 0;
  let comboMax = 0;
  for (let i = 0; i < decided; i += 1) {
    if (list[i]) {
      correct += 1;
      combo += 1;
      comboMax = Math.max(comboMax, combo);
    } else {
      combo = 0;
    }
  }
  return {
    done: false,
    attempted,
    decided,
    currentIndex: attempted,
    phase,
    within,
    correct,
    combo,
    comboMax,
    score: correct * POINTS_PER_QUESTION,
  };
}

/**
 * 봇 진영 선수별·라운드별 실시간 상태 타임라인(중계 카드·라이브 점수 행 공용 단일 계산).
 * @returns {null | {
 *   ctx: object, count: number, games: string[], progress: number[],
 *   players: Array<{ email, name, rounds: Array<object>, currentRound: number, done: boolean,
 *                    score: number, combo: number, accuracy: number, elapsedMs: number }>
 * }}
 */
export function botLiveTimeline({ tournament = null, match = null, room = null, rows = [], players = null, now = Date.now() } = {}) {
  if (!room || !match || !tournament) return null;
  const status = String(room?.status || "").trim();
  if (status === "finished") return null;
  const ctx = botLiveContext({ tournament, match, room });
  if (!ctx) return null;
  const { sim, botSide, botEmails, roundCount } = ctx;
  const count = Math.max(1, sim.count);
  const games = sim.games || [];
  const livePlayers = players || room.live_players || [];
  const progress = humanRoundProgress({ humanEmails: ctx.humanEmails, rows, players: livePlayers, roundCount });

  // 시간 축 — 방이 실제로 시작(live)된 뒤 흐른 시간. 시작 시각이 없으면 시간 진행 0.
  const startedAt = Number(room.started_at) || 0;
  const phase = String(room.live_phase || "").trim().toLowerCase();
  const running = status === "live" || status === "playing" || phase === "playing";
  const elapsed = running && startedAt > 0 ? Math.max(0, now - startedAt) : 0;

  const botRowsByEmail = new Map();
  (sim.rows || []).forEach((row) => {
    if (row.side !== botSide) return;
    const key = lower(row.player_email);
    if (!key) return;
    if (!botRowsByEmail.has(key)) botRowsByEmail.set(key, []);
    botRowsByEmail.get(key).push(row);
  });

  const out = [];
  botEmails.forEach((email, index) => {
    const list = (botRowsByEmail.get(email) || []).slice().sort((a, b) => (Number(a.round_index) || 1) - (Number(b.round_index) || 1));
    if (!list.length) return;
    const name = String(list[0].player_name || email.split("@")[0] || `BOT${index + 1}`);
    // 이 선수의 라운드 기간 — 정산 시뮬레이션의 elapsed_ms(제한 시간의 35~85%)를 그대로 쓴다.
    // (문항당 수 초 — 사람이 느끼는 실제 풀이 속도와 비슷하고, 사람이 멈춰도 스스로 진행한다.)
    const scale = 1;
    let cursor = 0;
    const rounds = list.map((row, roundIdx) => {
      const round = Number(row.round_index) || roundIdx + 1;
      const durationMs = Math.max(1000, Math.round((Number(row.elapsed_ms) || 4000) * scale));
      const from = cursor;
      cursor += durationMs;
      let timeFraction = 0;
      if (elapsed > 0) timeFraction = clamp01((elapsed - from) / durationMs);
      const humanFraction = clamp01(progress[round - 1] ?? 0);
      const fraction = clamp01(Math.max(timeFraction, humanFraction));
      const outcomes = outcomesOfRow(row, count);
      // 사람이 시간보다 앞설 때(빠른 응답): 문항 안 타자/선택이 멈춰 보이지 않게 시간 기반 미세 진행.
      const qMs = Math.max(1000, durationMs / count);
      const withinHint = humanFraction > 0 && humanFraction >= timeFraction && elapsed > 0 && fraction < 1
        ? ((elapsed % qMs) / qMs) * SOLVE_ANIM_MAX
        : null;
      const state = botRoundStateAt(outcomes, fraction, count, withinHint);
      return {
        round,
        gameId: row.game_type || games[round - 1] || "typing",
        row,
        outcomes,
        fraction,
        withinHint,
        durationMs,
        from,
        ...state,
      };
    });
    // 라운드는 순서대로만 진행한다(앞 라운드가 1이 되기 전에 뒤 라운드가 앞서지 않게).
    for (let i = 1; i < rounds.length; i += 1) {
      if (rounds[i - 1].fraction < 1) rounds[i].fraction = 0;
    }
    if (!rounds.some((entry) => entry.fraction > 0)) return; // 아직 아무도 시작 전 — 봇 카드는 기존처럼 빈 상태
    // 상태를 확정된 fraction 으로 다시 계산(순서 보정 반영).
    const settledRounds = rounds.map((entry) => ({
      ...entry,
      ...botRoundStateAt(entry.outcomes, entry.fraction, count, entry.fraction < 1 ? entry.withinHint : null),
    }));
    const firstOpen = settledRounds.findIndex((entry) => entry.fraction < 1);
    const done = firstOpen < 0;
    const currentRound = done ? settledRounds.length - 1 : firstOpen;
    const score = settledRounds.reduce((sum, entry) => sum + entry.score, 0);
    const decidedTotal = settledRounds.reduce((sum, entry) => sum + entry.decided, 0);
    const correctTotal = settledRounds.reduce((sum, entry) => sum + entry.correct, 0);
    const current = settledRounds[currentRound];
    out.push({
      email,
      name,
      rounds: settledRounds,
      currentRound,
      done,
      score,
      combo: current ? current.combo : 0,
      accuracy: decidedTotal > 0 ? Math.round((correctTotal / decidedTotal) * 100) : 0,
      elapsedMs: settledRounds.reduce((sum, entry) => sum + (elapsed > entry.from ? Math.min(entry.durationMs, elapsed - entry.from) : 0), 0),
    });
  });
  return { ctx, count, games, progress, players: out };
}

// 봇 라이브 투영 행(live_bot) — GameScore 행과 같은 모양으로 중계 카드·스코어보드가 그대로 읽는다.
function botLiveRowOf({ room, match, botTeam, email, round, gameId, playerName, correct, comboMax, elapsedMs, count, language, difficulty, answeredAt }) {
  const totalQuestions = Math.max(1, Number(count) || 1);
  const right = Math.max(0, Math.round(Number(correct) || 0));
  return {
    id: `bl_${room.id || room.code}_${email.replace(/[^a-z0-9]/g, "_")}_r${round}`,
    room_id: room.id || "",
    room_code: room.code || "",
    tournament_id: room.tournament_id || match.tournament_id || "",
    player_email: email,
    player_name: playerName,
    team: botTeam,
    game_type: gameId,
    accuracy: Math.round((right / totalQuestions) * 100),
    combo_max: Number(comboMax) || 0,
    elapsed_ms: Number(elapsedMs) || 0,
    answered_at: answeredAt,
    language,
    difficulty,
    mode: "tournament",
    round_index: round,
    score: right * POINTS_PER_QUESTION,
    [BOT_LIVE_FLAG]: true,
  };
}

/**
 * 경기 중인 사람 vs 봇 대회 방에 보여 줄 봇 진영 라이브 점수 행(GameScore 모양)을 만든다.
 * - 봇 진영의 진짜 행이 이미 있는 (선수, 라운드)는 건드리지 않는다.
 * - 진행도 0 → 0점 행은 만들지 않는다(대기 중 봇 0점 = 기존과 동일).
 * - 각 행 score 는 10점 단위이며 정산 최종 점수를 넘지 않는다.
 */
export function botLiveScoreRows({ tournament = null, match = null, room = null, rows = [], finished = false, now = Date.now(), players = null } = {}) {
  if (finished || !room || !match || !tournament) return [];
  const status = String(room?.status || "").trim();
  if (status === "finished") return [];
  const timeline = botLiveTimeline({ tournament, match, room, rows, players, now });
  if (!timeline) return [];
  const { ctx, count } = timeline;
  const { botTeam } = ctx;
  const realKeys = new Set(
    (rows || [])
      .filter((row) => row && row[BOT_LIVE_FLAG] !== true)
      .map((row) => `${lower(row.player_email)}|${Number(row.round_index) || 1}`),
  );
  const language = room.language === "en" ? "en" : "ko";
  const difficulty = ["beginner", "intermediate", "advanced"].includes(room.difficulty) ? room.difficulty : "intermediate";
  const answeredAt = new Date().toISOString();
  const out = [];
  timeline.players.forEach((player) => {
    const email = lower(player.email);
    if (!email) return;
    player.rounds.forEach((roundState) => {
      const round = roundState.round;
      if (realKeys.has(`${email}|${round}`)) return; // 정산 행이 이미 있다
      if (roundState.score <= 0) return;
      out.push(
        botLiveRowOf({
          room,
          match,
          botTeam,
          email,
          round,
          gameId: roundState.gameId,
          playerName: roundState.row.player_name || player.name,
          correct: roundState.correct,
          comboMax: roundState.comboMax,
          elapsedMs: roundState.row.elapsed_ms,
          count,
          language,
          difficulty,
          answeredAt,
        }),
      );
    });
  });
  return out;
}

/**
 * 2026-12-30 (R16-1 종료 직전 1초 깜빡임 420→370→420 수리): 방이 finished 로 바뀐 순간
 * 봇 진영의 정산 GameScore 행이 아직 이 화면의 scores 에 다 도착하지 않으면 중계가
 * "실시간 투영(420)" 에서 "부분 정산 합(370)" 으로 뒤로 떨어졌다가 다시 420 으로 돌아왔다.
 * 그 짧은 틈(≈1초)만 "정산 다리" 행으로 메워 봇 점수가 절대 뒤로 가지 않게 한다.
 *  · 방이 finished 이고 사람 vs 봇 대회 경기이며,
 *  · 방의 공식 최종 점수(room.red_score/blue_score — finalizeRoom 이 GameScore 전부를 읽어 확정한 값)가
 *    같은 시드 시뮬레이션의 봇 최종 점수와 "정확히 같을 때"만(→ 정산 결과도 그 점수),
 *  · 아직 GameScore 행이 없는 (봇 선수, 라운드) 칸만 시뮬레이션의 그 라운드 점수로 채운다.
 *  · 이미 진짜 행이 있는 칸은 건드리지 않는다(공식 기록 우선 · 진짜 행이 오면 다리 행은 사라지고 값은 같다).
 *  · 공식 점수가 0 이거나 시뮬레이션과 다르면(기권·수동 확정·몰수 등) 아무것도 만들지 않는다 — 공식 기록만.
 *  · 반환 행은 botLiveScoreRows 와 같은 모양(live_bot: true) — 제출·입장 판정에서 빠지고 Firestore 쓰기 0.
 */
export function botSettlementBridgeRows({ tournament = null, match = null, room = null, rows = [] } = {}) {
  if (!room || !match || !tournament) return [];
  const status = String(room?.status || "").trim();
  if (status !== "finished") return [];
  const ctx = botLiveContext({ tournament, match, room });
  if (!ctx) return [];
  const { sim, botSide, botTeam, botEmails, roundCount } = ctx;
  const officialBotTotal = Math.round(Number(botTeam === "red" ? room.red_score : room.blue_score) || 0);
  const simBotTotal = Math.round(Number(botSide === "a" ? sim.teamScoreA : sim.teamScoreB) || 0);
  if (officialBotTotal <= 0 || simBotTotal <= 0 || officialBotTotal !== simBotTotal) return [];
  const count = Math.max(1, sim.count);
  const realKeys = new Set(
    (rows || [])
      .filter((row) => row && row[BOT_LIVE_FLAG] !== true)
      .map((row) => `${lower(row.player_email)}|${Number(row.round_index) || 1}`),
  );
  const language = room.language === "en" ? "en" : "ko";
  const difficulty = ["beginner", "intermediate", "advanced"].includes(room.difficulty) ? room.difficulty : "intermediate";
  const answeredAt = new Date().toISOString();
  const simBotRows = (sim.rows || []).filter((row) => row.side === botSide);
  const out = [];
  botEmails.forEach((email) => {
    const key = lower(email);
    if (!key) return;
    simBotRows
      .filter((row) => lower(row.player_email) === key)
      .forEach((row) => {
        const round = Number(row.round_index) || 1;
        if (round > roundCount) return;
        if (realKeys.has(`${key}|${round}`)) return; // 진짜 정산 행이 이미 왔다
        const outcomes = outcomesOfRow(row, count);
        const correct = outcomes.filter(Boolean).length;
        if (correct <= 0) return;
        out.push(
          botLiveRowOf({
            room,
            match,
            botTeam,
            email: key,
            round,
            gameId: row.game_type || (sim.games || [])[round - 1] || "typing",
            playerName: row.player_name || key,
            correct,
            comboMax: row.combo_max ?? correct,
            elapsedMs: row.elapsed_ms,
            count,
            language,
            difficulty,
            answeredAt,
          }),
        );
      });
  });
  return out;
}

// 게임 문제에서 보기 목록(문장배열은 tokens, 카드형은 cards.label, 나머지는 choices).
function optionsOf(question, gameId) {
  if (!question) return [];
  const family = botQuestionFamily(gameId);
  if (family === "order") {
    const tokens = Array.isArray(question.tokens) ? question.tokens : [];
    return tokens.slice(0, 8).map((token) => String(token || "")).filter(Boolean);
  }
  if (Array.isArray(question.cards) && question.cards.length) {
    return question.cards.map((card) => card?.label || "").filter(Boolean).slice(0, 8);
  }
  const choices = Array.isArray(question.choices) ? question.choices : Array.isArray(question.options) ? question.options : [];
  return choices.slice(0, 8).map((choice) => String(choice || "")).filter(Boolean);
}

function answerTextOf(question, gameId) {
  const family = botQuestionFamily(gameId);
  if (family === "type") return String(question?.answer || question?.prompt || "");
  return String(question?.answer || "").trim();
}

function questionPoolFor(questions, room, gameId, perGameCount) {
  const bank = Array.isArray(questions) ? questions : [];
  if (!bank.length) return [];
  const scoped = room?.tournament_id ? splitQuestionSet(bank, room.tournament_id, 1) : bank;
  try {
    return pickRoomQuestions(scoped, gameId, room?.difficulty || "all", perGameCount) || [];
  } catch {
    return [];
  }
}

/**
 * 중계화면(16:9) 봇 선수 카드에 그대로 꽂을 "사람 선수 모양"의 실시간 가상 선수 배열.
 *  · liveView: gameId · questionIndex/totalQuestions · prompt · options ·
 *              currentInput(한 글자씩) · selectedOption · lastResult(✓/✗) · combo · score
 *  · player : score(누적) · roundScore · roundIndex · combo · accuracy · status
 *  · live_bot: true — 제출 카운트·입장 판정에서 사람으로 세지 않는다.
 * 사람 플레이어(live.players)와 합쳐 buildBroadcastModel 에 넣으면 카드·스코어보드·승률 바가
 * 모두 같은 숫자로 움직인다.
 */
export function botLivePlayers({ tournament = null, match = null, room = null, rows = [], players = null, questions = [], now = Date.now() } = {}) {
  if (!room || !match || !tournament) return [];
  const status = String(room?.status || "").trim();
  if (status === "finished") return [];
  const timeline = botLiveTimeline({ tournament, match, room, rows, players, now });
  if (!timeline) return [];
  const { ctx, count } = timeline;
  const { botTeam } = ctx;
  const language = room.language === "en" ? "en" : "ko";
  const perGameCount = Number(room?.questions_per_game) > 0 ? Number(room.questions_per_game) : 0;
  const seedKey = `${match.tournament_id || room.tournament_id}|${match.match_key || ""}`;
  const pools = {};
  const poolOf = (gameId) => {
    if (!(gameId in pools)) pools[gameId] = questionPoolFor(questions, room, gameId, perGameCount);
    return pools[gameId];
  };

  return timeline.players.map((bp) => {
    const current = bp.rounds[bp.currentRound] || bp.rounds[bp.rounds.length - 1];
    const gameId = current.gameId;
    const family = botQuestionFamily(gameId);
    const pool = poolOf(gameId);
    const offset = pool.length ? hashString(`bot-q|${seedKey}|${bp.email}|${current.round}`) % pool.length : 0;
    const qIndex = Math.max(0, Math.min(count - 1, current.currentIndex));
    const question = pool.length ? pool[(offset + qIndex) % pool.length] : null;
    const prompt = String(question?.prompt || "").trim();
    const options = optionsOf(question, gameId);
    const answerText = answerTextOf(question, gameId);
    const correct = Boolean(current.outcomes[qIndex]);
    const inResult = current.phase === "result";
    const within = Number(current.within) || 0;
    const progressInQuestion = inResult ? 1 : clamp01(within / RESULT_AT);

    let currentInput = "";
    let selectedOption = "";
    if (family === "type") {
      if (answerText) {
        const chars = Math.max(0, Math.min(answerText.length, Math.round(answerText.length * progressInQuestion)));
        currentInput = answerText.slice(0, chars);
      }
    } else if (family === "order") {
      const tokens = options.length ? options : String(question?.prompt || "").split(/\s+/).filter(Boolean);
      const placed = Math.max(0, Math.min(tokens.length, Math.round(tokens.length * progressInQuestion)));
      currentInput = tokens.slice(0, placed).join(" ");
      selectedOption = placed > 0 ? tokens[placed - 1] : "";
    } else {
      // 객관식·듣기·이미지 — 풀이 중반(0.4)부터 고른 보기가 하이라이트, 0.72부터 ✓/✗ 배지.
      const pickCandidate = correct ? answerText : options.find((opt) => opt && opt !== answerText) || answerText || options[0] || "";
      selectedOption = within >= 0.4 ? pickCandidate : "";
    }
    const lastResult = inResult ? (correct ? "correct" : "wrong") : null;
    const roundMax = count * POINTS_PER_QUESTION;
    const liveView = {
      gameId,
      roundIndex: current.round,
      roundScore: current.score,
      roundMax,
      questionIndex: qIndex,
      totalQuestions: count,
      prompt,
      hint: String(question?.hint || ""),
      answer: answerText,
      options,
      currentInput,
      selectedOption,
      lastResult,
      score: current.score,
      combo: current.combo,
      accuracy: bp.accuracy,
      elapsedMs: bp.elapsedMs,
    };
    return {
      uid: `botlive_${lower(bp.email).replace(/[^a-z0-9]/g, "_")}`,
      name: bp.name,
      email: lower(bp.email),
      team: botTeam,
      side: botTeam,
      country: "",
      ready: true,
      score: bp.score,
      roundScore: current.score,
      roundIndex: current.round,
      roundMax,
      combo: current.combo,
      accuracy: bp.accuracy,
      status: bp.done ? "submitted" : "playing",
      elapsedMs: bp.elapsedMs,
      questionIndex: qIndex,
      totalQuestions: count,
      currentPrompt: prompt,
      isBot: true,
      [BOT_LIVE_FLAG]: true,
      liveView,
    };
  });
}

/** 봇 라이브 행을 뺀 진짜 점수 행만(진행도 계산·정산 판정에 사용). */
export function withoutBotLiveRows(rows = []) {
  return (rows || []).filter((row) => row && row[BOT_LIVE_FLAG] !== true);
}
