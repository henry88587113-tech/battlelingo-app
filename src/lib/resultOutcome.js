// 결과 화면 승패/다음 라운드 상태 계산 — RoomResultPanel 과 단위 테스트가 함께 쓰는 순수 함수.
import { buildScoreSheet } from "@/lib/broadcast";

/**
 * @returns {{draw:boolean, won:boolean, champion:boolean, redScore:number, blueScore:number, hasNext:boolean, nextRoomCode:string, isFinal:boolean, roundSums:{red:number, blue:number}}}
 */
export function buildResultOutcome({
  room,
  mySide,
  scores = [],
  relay,
  redPlayers = [],
  bluePlayers = [],
  lineup = [],
  tournament = null,
  bracketMatch = null,
  nextMatch = null,
} = {}) {
  const sheet = buildScoreSheet({
    rows: scores,
    lineup,
    redPlayers,
    bluePlayers,
    relay: Boolean(relay),
    language: room?.language === "en" ? "en" : "ko",
  });
  // 최종 합계 = 화면에 보이는 라운드 행 합계 (stale room.red_score 를 쓰지 않는다)
  const redScore = sheet.totals.red.score;
  const blueScore = sheet.totals.blue.score;
  let winner = room?.winner || "";
  if (!["red", "blue", "draw"].includes(winner)) {
    winner = redScore === blueScore ? "draw" : redScore > blueScore ? "red" : "blue";
  }
  const draw = winner === "draw";
  const won = !draw && winner === mySide;
  // 2026-12-25 (N7): 결승 여부는 대진 행이 아직 로딩 전이어도 방 라벨(결승/FINAL)로도 판단한다 —
  // 결승 결과 화면에 '다음 라운드 가기' 버튼이 뜨던 문제.
  const roundLabelFinal = /결승|final/i.test(String(room?.round_label || ""));
  const matchKeyFinal = /^FINAL(-|$)/i.test(String(bracketMatch?.match_key || room?.bracket_match_key || ""));
  const isFinal = Boolean(
    roundLabelFinal ||
      matchKeyFinal ||
      (bracketMatch && (bracketMatch.round_label === "결승" || bracketMatch.stage_key === "FINAL" || !bracketMatch.next_match_key)),
  );
  // 2026-12-21 KHUN92 라이브 검증: tournament.champion 과 bracketMatch.winner 가 둘 다 ''
  // 인 순간에 '' === '' 가 참이 돼 4강 승자가 "우승!"으로 보이던 경쟁 상태.
  // 우승 판정은 결승(FINAL) 경기에서만, 챔피언/승자 값이 실제로 있을 때만 true.
  const isFinalStage = Boolean(
    roundLabelFinal ||
      matchKeyFinal ||
      (bracketMatch && (bracketMatch.stage_key === "FINAL" || String(bracketMatch.match_key || "").startsWith("FINAL"))),
  );
  const finalWinner = String(bracketMatch?.winner || "");
  const champName = String(tournament?.champion || "");
  const champion = Boolean(
    won &&
      tournament &&
      isFinal &&
      isFinalStage &&
      !nextMatch &&
      (champName ? champName === finalWinner : Boolean(finalWinner)),
  );
  return {
    draw,
    won,
    champion,
    redScore,
    blueScore,
    hasNext: Boolean(nextMatch) && !isFinal,
    nextRoomCode: nextMatch?.room_code || "",
    isFinal,
    roundSums: {
      red: sheet.rounds.reduce((sum, item) => sum + (Number(item.red.score) || 0), 0),
      blue: sheet.rounds.reduce((sum, item) => sum + (Number(item.blue.score) || 0), 0),
    },
  };
}
