// controlBotFilter.js — 컨트롤 타워 자동 경고에서 봇 경기를 제외하기 위한 판별 (순수 함수).
//
// 2026-12-24: 봇 팀(@bot.battlelingo.local · isBot)은 스스로 방에 입장하지 않는다 —
// 스케줄러가 유예 뒤 자동으로 정산한다. 그런데 컨트롤 타워가 사람 경기와 같은 기준으로
// "아직 0명 입장 · 복구 필요" 빨간 경고(문제 7)를 띄웠다.
// 봇이 한 진영이라도 있는 경기는 경고·복구 목록에서 빼되, 카드 자체는 그대로 보여
// 관리자가 눌러서 살펴볼 수 있게 한다(🤖 봇 배지).
export const BOT_EMAIL_DOMAIN = "@bot.battlelingo.local";

export function isBotEmailValue(value) {
  return String(value || "").trim().toLowerCase().endsWith(BOT_EMAIL_DOMAIN);
}

/**
 * @param {{a?:Array<{email?:string}>, b?:Array<{email?:string}>}} sides 항상 선수 줄
 * @param {object} match BracketMatch
 * @param {Map<string, object>} teamByLabel 팀 라벨 → TeamRegistration(멤버 포함)
 */
export function isBotMatchOf(sides, match, teamByLabel) {
  const sideEmails = [...(sides?.a || []), ...(sides?.b || [])].map((player) => player?.email);
  if (sideEmails.some(isBotEmailValue)) return true;
  return [match?.team_a, match?.team_b].some((label) =>
    (teamByLabel?.get?.(label)?.members || []).some((member) => member?.isBot === true || isBotEmailValue(member?.email)),
  );
}
