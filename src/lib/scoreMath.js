/**
 * scoreMath.js — 경기 점수의 단일 계산 기준.
 *
 * 2026-12-21 KHUN92 실전 버그의 근원이 "표시용 RTDB 점수"와 "저장된 GameScore"가
 * 따로 놀았던 것이다. 여기서는 한 가지 규칙만 쓴다:
 *
 *     표시 점수 = 저장된 GameScore 합계(그 라운드 제외)
 *                 + 이번 라운드 진행 점수(진행 중일 때만 · 문항 수 × 10점으로 상한)
 *
 *  · RTDB에 내가 방금 쓴 누적 점수를 다시 읽어 더하지 않는다(피드백 루프 금지).
 *  · 진행 점수는 아무리 많이 보고돼도 그 라운드 만점(문항 수 × 10점)을 넘을 수 없다.
 *  · 선수 카드 합계 = 팀 스코어보드 = 결과 기록지 합계 = 브래킷 최종 점수.
 */

export const POINTS_PER_QUESTION = 10;

const emailKey = (email) => String(email || "").trim().toLowerCase();

export function roundMaxPoints(questionCount) {
  const count = Math.max(0, Math.round(Number(questionCount) || 0));
  return count * POINTS_PER_QUESTION;
}

/** 한 라운드 진행 점수를 0 ~ 만점 사이로 자른다. */
export function clampRoundScore(score, questionCount) {
  const max = roundMaxPoints(questionCount);
  const value = Math.max(0, Math.round(Number(score) || 0));
  return max > 0 ? Math.min(value, max) : value;
}

export function rowsOfPlayer(rows, email) {
  const key = emailKey(email);
  if (!key) return [];
  return (rows || []).filter((row) => row && emailKey(row.player_email) === key);
}

export function savedTotalOf(rows, email) {
  return rowsOfPlayer(rows, email).reduce((sum, row) => sum + (Number(row.score) || 0), 0);
}

/** 이 라운드를 뺀 저장 합계 — 이번 라운드 진행 중에 절대 변하지 않는 '고정 base'. */
export function savedTotalExceptRound(rows, email, roundIndex) {
  const round = Number(roundIndex || 1);
  return rowsOfPlayer(rows, email)
    .filter((row) => Number(row.round_index || 1) !== round)
    .reduce((sum, row) => sum + (Number(row.score) || 0), 0);
}

/**
 * 이번 라운드 누적 점수(저장 합계 + 진행 점수, 진행 점수는 만점 상한).
 * @param {object} p
 * @param {Array} p.rows GameScore 행
 * @param {string} p.email 선수 이메일
 * @param {number} p.roundIndex 지금 플레이 중인 라운드 번호
 * @param {number} p.roundScore 지금 라운드 진행 점수(원본)
 * @param {number} p.questionCount 이번 라운드 문항 수
 * @param {number} [p.existingRoundScore] 이미 저장된 이번 라운드 행 점수(재도전 시)
 */
export function playerCumulativeScore({
  rows = [],
  email = "",
  roundIndex = 1,
  roundScore = 0,
  questionCount = 0,
  existingRoundScore = 0,
} = {}) {
  const base = savedTotalExceptRound(rows, email, roundIndex);
  const max = roundMaxPoints(questionCount);
  const live = clampRoundScore(roundScore, questionCount);
  const savedThisRound = Math.max(0, Math.round(Number(existingRoundScore) || 0));
  const thisRound = max > 0 ? Math.max(live, Math.min(savedThisRound, max)) : Math.max(live, savedThisRound);
  return Math.round(base + thisRound);
}

// 2026-12-22: 라운드 세대 정보는 liveView 안에 묶여 온다(단일 스냅샷).
// liveView 에 roundIndex/roundScore/roundMax 가 있으면 그것을 우선하고,
// 없으면 옛 노드 필드(player.roundIndex …)를 쓴다.
export function roundInfoOf(player) {
  const view = player?.liveView && typeof player.liveView === "object" ? player.liveView : null;
  const roundIndex = Number(view?.roundIndex ?? player?.roundIndex) || 0;
  const rawScore = view?.roundScore ?? player?.roundScore;
  const roundScore = rawScore == null || rawScore === "" ? null : Number(rawScore) || 0;
  const roundMax = Number(view?.roundMax ?? player?.roundMax) || 0;
  const totalQuestions = Number(view?.totalQuestions ?? player?.totalQuestions) || 0;
  return { roundIndex, roundScore, roundMax, totalQuestions };
}

/**
 * 중계 카드·스코어보드에 쓰는 선수 1명의 점수.
 * player.roundIndex · player.roundScore · player.roundMax 가 있으면 단일 공식으로 계산하고,
 * 그 정보가 없는 옛 노드는 GameScore 합계를 우선한다.
 */
export function playerCardScore(rows, player) {
  const email = player?.email || "";
  const saved = rowsOfPlayer(rows, email);
  const savedTotal = saved.reduce((sum, row) => sum + (Number(row.score) || 0), 0);
  const { roundIndex, roundScore, roundMax, totalQuestions } = roundInfoOf(player);
  const hasRoundInfo = roundIndex > 0 && roundScore != null;
  if (!hasRoundInfo) return savedTotal || Math.max(0, Number(player?.score) || 0);
  const rowForRound = saved.find((row) => Number(row.round_index || 1) === roundIndex);
  if (rowForRound) {
    // 이미 GameScore 로 저장된 라운드 — 저장값이 정답이다(재도전은 서버가 max 로 유지).
    return savedTotal;
  }
  const maxCount = roundMax > 0 ? Math.round(roundMax / POINTS_PER_QUESTION) : totalQuestions;
  return Math.round(savedTotal + clampRoundScore(roundScore, maxCount));
}

/** 한 팀의 라이브 합계 = 저장된 GameScore 합 + 아직 저장 안 된 선수들의 상한 걸린 진행 점수. */
export function teamLiveScore(rows, players, side) {
  const saved = (rows || [])
    .filter((row) => row && row.team === side)
    .reduce((sum, row) => sum + (Number(row.score) || 0), 0);
  let progress = 0;
  (players || [])
    .filter((player) => player && player.team === side)
    .forEach((player) => {
      const { roundIndex, roundScore, roundMax, totalQuestions } = roundInfoOf(player);
      if (!roundIndex || roundScore == null) return;
      const email = emailKey(player.email);
      const already = (rows || []).some(
        (row) =>
          emailKey(row.player_email) === email &&
          Number(row.round_index || 1) === roundIndex &&
          row.team === side,
      );
      if (already) return;
      const maxCount = roundMax > 0 ? Math.round(roundMax / POINTS_PER_QUESTION) : totalQuestions;
      progress += clampRoundScore(roundScore, maxCount);
    });
  return Math.round(saved + progress);
}

/** 선수 목록(명단)의 카드 점수 합계 — 스코어보드는 항상 이 합과 같다. */
export function cardSumScore(rows, players) {
  return (players || []).reduce((sum, player) => sum + playerCardScore(rows, player), 0);
}
