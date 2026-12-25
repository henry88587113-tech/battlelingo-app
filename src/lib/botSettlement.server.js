// botSettlement.server.js — 사람 vs 봇 대회 경기: 사람 진영이 5게임을 모두 마치면
// 유예(finish_deadline)를 기다리지 않고 봇 진영의 5게임 점수를 시드 고정 시뮬레이션으로
// GameScore 에 기록한다.
//
// 2026-12-24 QF-1 (PM5LEP) 사고: 한국어 1팀이 23:16 에 5게임을 모두 마쳤는데
//  · 스케줄러의 봇 정산(settleBotMatch)은 유예(graceDeadline=23:35) 게이트 아래에 있어 아직 돌지 않았고,
//  · 방 마감(finishRoom, 60초)은 그보다 먼저 finalizeRoom 으로 방을 390:0 으로 닫았다.
// → 봇 7팀 점수가 0점으로 굳었다.
// 이제 방 확정(finalizeRoom)과 스케줄러(조기 완주 검사)가 같은 규칙으로 봇 점수를 남긴다.
// 같은 (대회, 경기) 시드 → 같은 봇 점수 · 결정적 문서 ID + setMerge 라 여러 번 불러도 같은 값이다.
import {
  botSeedOf,
  humanSideFinished,
  isBotSide,
  simulateBotMatch,
  teamMembersForSide,
} from "@/lib/botMatch";
import { roomSideForSlot } from "@/lib/bracketPromotion";
import { normalizeQuestionsPerGame, relayGamesOf, TOURNAMENT_QUESTIONS_PER_GAME } from "@/lib/relay";
import { serverNow } from "@/lib/serverClock";

export function botFlagsOfRoom(room, match, tournament) {
  const a = isBotSide({ tournament, match, room, side: "a" });
  const b = isBotSide({ tournament, match, room, side: "b" });
  return { a, b, any: a || b, both: a && b };
}

/**
 * 사람 vs 봇 경기의 봇 진영 점수를 시뮬레이션해 GameScore 에 기록한다(멱등).
 * @param {object} opts
 * @param {object[]} [opts.rows] 사람 진영 완주 판정에 쓸 GameScore 행(없으면 Firestore 에서 읽는다)
 * @param {boolean} [opts.force] 사람 완주 여부와 무관하게 시뮬레이션 기록
 * @returns {Promise<{botSide:"a"|"b"|"", finished:boolean, written:number}>}
 */
export async function settleBotScoresForRoom(
  base44,
  room,
  { tournament = null, match = null, rows = null, now = serverNow(), force = false } = {},
) {
  const admin = base44.asServiceRole;
  if (!room?.id || !room?.code || !room?.tournament_id) return { botSide: "", finished: false, written: 0 };
  let m = match;
  let t = tournament;
  if (!m && room.bracket_match_id) m = await admin.entities.BracketMatch.get(room.bracket_match_id).catch(() => null);
  if (!m) return { botSide: "", finished: false, written: 0 };
  if (!t) t = await admin.entities.Tournament.get(room.tournament_id).catch(() => null);
  const flags = botFlagsOfRoom(room, m, t);
  if (!flags.any || flags.both) return { botSide: "", finished: false, written: 0 };
  const botSide = flags.a ? "a" : "b";
  const humanSide = botSide === "a" ? "b" : "a";
  const totalRounds = Math.max(1, relayGamesOf(room || t || {}).length || 5);
  if (!force) {
    const knownRows =
      rows ||
      (await admin.entities.GameScore.filter({ room_id: room.id }, { limit: 500, force: true }).catch(() => ({ items: [] })))
        .items ||
      [];
    if (!humanSideFinished(knownRows, room, humanSide, totalRounds, m)) {
      return { botSide, finished: false, written: 0 };
    }
  }

  const membersA = teamMembersForSide({ tournament: t, match: m, room, side: "a" });
  const membersB = teamMembersForSide({ tournament: t, match: m, room, side: "b" });
  const relayGames = relayGamesOf(room || t || {});
  const questionsPerGame = normalizeQuestionsPerGame(
    room?.questions_per_game ?? t?.questions_per_game,
    TOURNAMENT_QUESTIONS_PER_GAME,
  );
  const sim = simulateBotMatch({
    seed: botSeedOf({ tournamentId: m.tournament_id || room.tournament_id, matchKey: m.match_key }),
    questionsPerGame,
    relayGames,
    teamA: membersA,
    teamB: membersB,
  });
  const language = room.language === "en" ? "en" : "ko";
  const difficulty = ["beginner", "intermediate", "advanced"].includes(room.difficulty)
    ? room.difficulty
    : "intermediate";
  const answeredAt = new Date(now).toISOString();

  let written = 0;
  // 2026-12-25: 시뮬레이션 행의 team(red/blue)은 슬롯 a/b 기준 — 방 라벨이 뒤집혀 있으면
  // 방의 실제 진영으로 바꿔 써야 합산이 맞는다.
  const sideKeyA = roomSideForSlot(room, m, "a");
  const sideKeyB = sideKeyA === "red" ? "blue" : "red";
  for (const row of sim.rows) {
    const isBotRow = row.side === "a" ? flags.a : flags.b;
    if (!isBotRow) continue;
    const email = String(row.player_email || "").trim().toLowerCase();
    if (!email) continue;
    const scoreId = `gs_${room.id}_${email.replace(/[^a-z0-9]/g, "_")}_${row.round_index}`;
    await admin.entities.GameScore.setMerge(scoreId, {
      room_id: room.id,
      room_code: room.code,
      tournament_id: room.tournament_id || "",
      player_email: email,
      player_name: row.player_name,
      team: row.side === "a" ? sideKeyA : sideKeyB,
      game_type: row.game_type,
      accuracy: row.accuracy,
      combo_max: row.combo_max,
      elapsed_ms: row.elapsed_ms,
      answered_at: answeredAt,
      language,
      difficulty,
      mode: "tournament",
      round_index: row.round_index,
      score: row.score,
    }).catch(() => null);
    written += 1;
  }
  return { botSide, finished: true, written };
}
