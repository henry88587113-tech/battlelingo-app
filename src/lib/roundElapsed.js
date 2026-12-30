/**
 * roundElapsed.js — 2026-12-30 (R16-1 P1④) 라운드 소요시간 기록 계산(순수 함수 · 단위 테스트 대상).
 *
 * 예전: elapsedMs = Math.min(rawElapsed, roundMsOf(game)+2000) — 상한 캡이 "기록용" 값에 그대로 쓰여서
 *       R2·R3·R4 선수 전원이 소수점까지 같은 값(22833·14500·13250)으로 찍혔다(실제 제출 간격은 달랐다).
 * 이제:  · elapsed_ms = 실제 경과(rawElapsed) — 기록지 표기용
 *        · capped_elapsed_ms = 예전 상한 캡(+2000) — 부정 방지·검수용으로만 보존
 *        · timed_out = 라운드 제한시간 만료 자동 제출(예: 타이핑 90초) → 기록지 "(시간 초과)" 배지
 * 싹 정리 스피드(tidy-speed)는 게임이 준 남은 시간 기준 값을 그대로 쓴다(60초 고정 규칙).
 */
export function roundElapsedOf({
  rawElapsed = 0,
  roundLimitMs = 0,
  gameId = "",
  resultElapsedMs = 0,
  timedOut = false,
} = {}) {
  const raw = Math.max(0, Math.round(Number(rawElapsed) || 0));
  if (gameId === "tidy-speed" && Number(resultElapsedMs) > 0) {
    const tidy = Math.min(60000, Math.max(1, Math.round(Number(resultElapsedMs))));
    return { elapsedMs: tidy, cappedElapsedMs: tidy, timedOut: timedOut === true };
  }
  const cap = Math.max(0, Number(roundLimitMs) || 0) + 2000;
  return {
    elapsedMs: raw,
    cappedElapsedMs: Math.min(raw, cap),
    timedOut: timedOut === true,
  };
}
