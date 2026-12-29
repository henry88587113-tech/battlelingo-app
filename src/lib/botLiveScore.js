// botLiveScore.js — 사람 vs 봇 대회 경기의 "실시간 봇 점수" 결정론적 투영(순수 함수).
//
// 2026-12-29 23:00 대회(RYTD63 등)에서 봇 팀은 방에 들어와 점수를 쓰지 않으므로
// 경기 내내 봇 점수가 0으로 멈춰 있다가(270:0 · 130:0) 종료 정산 때 한꺼번에
// 390 · 310 으로 붙었다. 성헌님: "실시간으로 점수가 움직여야 한다고!"
//
// 해결: 종료 정산(settleBotMatch · settleBotScoresForRoom)과 "같은 시드 · 같은 입력"으로
// simulateBotMatch 를 돌려 봇 진영의 라운드별 최종 점수를 얻고, 그 점수를 사람 진영의
// 진행도(그 라운드 완료 = 점수 행 저장 · 진행 중이면 현재 문항 index/total)에 맞춰
// 10점씩 쌓아 GameScore 모양의 "라이브 행"으로 돌려준다.
//   · 사람이 라운드를 마치면(점수 행 저장) 봇의 그 라운드 점수 = 정산값 그대로.
//   · 사람 진영이 5게임을 모두 마치면 봇 합계 = settleBotMatch 최종 합계와 정확히 일치.
//   · 같은 (대회, 경기) 시드 → 새로고침·중계·참가자 화면 어디서 봐도 같은 숫자.
//   · 봇 진영의 진짜 GameScore 행이 이미 있으면(정산 완료) 그 행은 건드리지 않는다.
//   · 방이 finished 면 투영하지 않는다(공식 기록은 GameScore 만).
import { isBotEmail } from "@/lib/bots";
import { botSeedOf, isBotSide, simulateBotMatch, teamMembersForSide } from "@/lib/botMatch";
import { roomSideForSlot } from "@/lib/bracketPromotion";
import { normalizeQuestionsPerGame, relayGamesOf, TOURNAMENT_QUESTIONS_PER_GAME } from "@/lib/relay";
import { POINTS_PER_QUESTION } from "@/lib/scoreMath";

const lower = (value) => String(value || "").trim().toLowerCase();
const clamp01 = (value) => Math.max(0, Math.min(1, Number(value) || 0));

// 봇 라이브 행 표시(다른 계산이 "사람이 제출한 행"으로 오인하지 않게 구분).
export const BOT_LIVE_FLAG = "live_bot";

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

/**
 * 경기 중인 사람 vs 봇 대회 방에 보여 줄 봇 진영 라이브 점수 행(GameScore 모양)을 만든다.
 * - 봇 진영의 진짜 행이 이미 있는 (선수, 라운드)는 건드리지 않는다.
 * - 진행도 0 → 0점 행은 만들지 않는다(대기 중 봇 0점 = 기존과 동일).
 * - 각 행 score 는 10점 단위이며 정산 최종 점수를 넘지 않는다.
 */
export function botLiveScoreRows({ tournament = null, match = null, room = null, rows = [], finished = false } = {}) {
  if (finished || !room || !match || !tournament) return [];
  const status = String(room?.status || "").trim();
  if (status === "finished") return [];
  const ctx = botLiveContext({ tournament, match, room });
  if (!ctx) return [];
  const { sim, botSide, botTeam, humanEmails, botEmails, roundCount } = ctx;
  const realKeys = new Set(
    (rows || [])
      .filter((row) => row && row[BOT_LIVE_FLAG] !== true)
      .map((row) => `${lower(row.player_email)}|${Number(row.round_index) || 1}`),
  );
  const progress = humanRoundProgress({
    humanEmails,
    rows,
    players: room.live_players || [],
    roundCount,
  });
  if (!progress.some((value) => value > 0)) return [];

  const language = room.language === "en" ? "en" : "ko";
  const difficulty = ["beginner", "intermediate", "advanced"].includes(room.difficulty) ? room.difficulty : "intermediate";
  const answeredAt = new Date().toISOString();
  const totalQuestions = sim.count;
  const out = [];
  (sim.rows || []).forEach((row) => {
    if (row.side !== botSide) return;
    const email = lower(row.player_email);
    if (!email) return;
    const round = Number(row.round_index) || 1;
    if (realKeys.has(`${email}|${round}`)) return; // 정산 행이 이미 있다
    const fraction = progress[round - 1] ?? 0;
    if (fraction <= 0) return;
    const fullCorrect = Math.max(0, Math.round((Number(row.score) || 0) / POINTS_PER_QUESTION));
    if (fullCorrect <= 0) return;
    const liveCorrect = Math.max(0, Math.min(fullCorrect, Math.round(fullCorrect * fraction)));
    const liveScore = liveCorrect * POINTS_PER_QUESTION;
    if (liveScore <= 0) return;
    out.push({
      id: `bl_${room.id || room.code}_${email.replace(/[^a-z0-9]/g, "_")}_r${round}`,
      room_id: room.id || "",
      room_code: room.code || "",
      tournament_id: room.tournament_id || match.tournament_id || "",
      player_email: email,
      player_name: row.player_name,
      team: botTeam,
      game_type: row.game_type,
      accuracy: totalQuestions > 0 ? Math.round((liveCorrect / totalQuestions) * 100) : 0,
      combo_max: Math.min(Number(row.combo_max) || 0, liveCorrect),
      elapsed_ms: Number(row.elapsed_ms) || 0,
      answered_at: answeredAt,
      language,
      difficulty,
      mode: "tournament",
      round_index: round,
      score: liveScore,
      [BOT_LIVE_FLAG]: true,
    });
  });
  return out;
}

/** 봇 라이브 행을 뺀 진짜 점수 행만(진행도 계산·정산 판정에 사용). */
export function withoutBotLiveRows(rows = []) {
  return (rows || []).filter((row) => row && row[BOT_LIVE_FLAG] !== true);
}
