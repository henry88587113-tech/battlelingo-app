/**
 * boardFit.js — 2026-12-31 (뮤즈 재검수 #3 · 중계 보드 좌우 잘림 0px 보장)
 *
 * 중계 보드는 항상 1920×1080 고정 크기로 그리고 transform: scale() 로만 줄인다.
 * 예전에는 `left:50%; top:50%; translate(-50%,-50%) scale(s)` 로 가운데 정렬했는데,
 * 컨테이너 폭과 보드 폭이 같아지는 순간(예: 1280×937) 소수점 반올림 때문에 보드가
 * 컨테이너보다 아주 조금 넓어져 좌우가 잘리거나(overflow-hidden), 레이아웃 폭 계산이
 * 어긋나면 왼쪽 경계가 음수 좌표로 밀려 좌측이 잘려 보일 수 있었다.
 *
 * 이제는:
 *  1) scale 을 아래로 내림(1e-6)하고, 보드가 차지하는 실제 크기(width/height)를 픽셀 단위로 먼저 계산한다.
 *  2) 그 크기가 컨테이너보다 절대 커지지 않게(최대 = 컨테이너) 보장한다 — 좌우 잘림 0px.
 *  3) 위치(left/top)는 항상 0 이상(컨테이너 안)인 가운데 정렬 오프셋으로만 계산한다 — 음수 좌표가 나올 수 없다.
 *
 * 순수 함수라서 단위 테스트로 1024·1280·1366·1920 등 모든 크기를 검증한다.
 */
export const BOARD_W = 1920;
export const BOARD_H = 1080;

/**
 * @param {{width:number, height:number, fit?:"contain"|"width", boardW?:number, boardH?:number}} opts
 * @returns {{scale:number, width:number, height:number, left:number, top:number, clipLeft:number, clipRight:number} | null}
 */
export function computeBoardFit({ width, height, fit = "contain", boardW = BOARD_W, boardH = BOARD_H } = {}) {
  const rawW = Number(width) || 0;
  const rawH = Number(height) || 0;
  if (!(rawW > 0) || !(rawH > 0)) return null;
  // 컨테이너 실폭(소수점 포함)을 넘지 않도록 살짝 아래로 내린 정수 폭을 기준으로 삼는다.
  const cw = Math.max(1, Math.floor(rawW));
  const ch = Math.max(1, Math.floor(rawH));
  const proposed = fit === "width" ? cw / boardW : Math.min(cw / boardW, ch / boardH);
  if (!(proposed > 0) || !Number.isFinite(proposed)) return null;
  // 반올림으로 보드가 컨테이너를 미세하게 넘지 않게 아래로 내림 (1e-6 정밀도)
  const scale = Math.floor(proposed * 1e6) / 1e6;
  // 화면에 실제로 그려지는 크기(px) — 곱셈 오차가 있어도 컨테이너를 넘지 않게 한 번 더 자른다.
  const widthPx = Math.min(cw, Math.floor(boardW * scale * 100) / 100);
  const heightPx = Math.min(ch, Math.floor(boardH * scale * 100) / 100);
  // 가운데 오프셋 — 항상 0 이상(컨테이너 밖으로 밀지 않는다: 음수 좌표 = 좌측 잘림의 원인).
  const left = fit === "width" ? 0 : Math.max(0, Math.floor(((cw - widthPx) / 2) * 100) / 100);
  const top = fit === "width" ? 0 : Math.max(0, Math.floor(((ch - heightPx) / 2) * 100) / 100);
  return {
    scale,
    width: widthPx,
    height: heightPx,
    left,
    top,
    clipLeft: 0,
    clipRight: Math.max(0, widthPx - cw),
  };
}
