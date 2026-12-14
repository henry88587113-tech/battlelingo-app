// 미로 캔버스에서 아바타 머리 위에 따라다니는 닉네임 배지.
// 플레이 화면(EscapeArena)과 중계 화면(EscapeSpectatorMap)이 같은 모양을 쓴다.

export const PLAYER_PALETTE = [
  "#22d3ee",
  "#f472b6",
  "#a78bfa",
  "#facc15",
  "#34d399",
  "#fb923c",
  "#60a5fa",
  "#f87171",
  "#4ade80",
  "#e879f9",
  "#2dd4bf",
  "#fbbf24",
];

// 닉네임이 길어도 미로를 가리지 않게 줄인다.
export function shortName(name, max = 10) {
  const text = String(name ?? "").trim();
  if (!text) return "";
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

export function paletteColor(uid, fallback = PLAYER_PALETTE[0]) {
  const seed = String(uid ?? "");
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) % 100000;
  return seed ? PLAYER_PALETTE[hash % PLAYER_PALETTE.length] : fallback;
}

/**
 * 말풍선 모양 닉네임 배지를 (cx, bottomY) 바로 위에 그린다.
 * bottomY = 아바타 머리 꼭대기 y.
 */
export function drawNameTag(ctx, cx, bottomY, { text, color = PLAYER_PALETTE[0], fontPx = 12, maxWidth = 220, tone = "dark" } = {}) {
  const label = shortName(text, 16);
  if (!label) return;
  const size = Math.max(9, Math.round(fontPx));
  ctx.save();
  ctx.font = `700 ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  const paddingX = size * 0.62;
  const width = Math.min(maxWidth, ctx.measureText(label).width + paddingX * 2);
  const height = size + size * 0.62;
  const x = cx - width / 2;
  const y = bottomY - height;
  const radius = height * 0.42;

  // 그림자 + 반투명 배지
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = tone === "gold" ? "rgba(24,16,2,0.86)" : "rgba(4,12,26,0.82)";
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
  ctx.fill();
  ctx.shadowColor = "transparent";

  // 테두리 + 아래 꼬리
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, size * 0.13);
  ctx.stroke();
  ctx.fillStyle = tone === "gold" ? "rgba(24,16,2,0.86)" : "rgba(4,12,26,0.82)";
  ctx.beginPath();
  ctx.moveTo(cx - size * 0.34, y + height - 0.5);
  ctx.lineTo(cx + size * 0.34, y + height - 0.5);
  ctx.lineTo(cx, y + height + size * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, size * 0.1);
  ctx.beginPath();
  ctx.moveTo(cx - size * 0.34, y + height);
  ctx.lineTo(cx, y + height + size * 0.42);
  ctx.lineTo(cx + size * 0.34, y + height);
  ctx.stroke();

  // 글자 — 배지 폭을 넘으면 줄여 그린다.
  ctx.fillStyle = tone === "gold" ? "#ffe9a8" : "#eafcff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let shown = label;
  if (ctx.measureText(shown).width > width - paddingX * 1.6) {
    while (shown.length > 1 && ctx.measureText(`${shown}…`).width > width - paddingX * 1.6) {
      shown = shown.slice(0, -1);
    }
    shown = `${shown}…`;
  }
  ctx.fillText(shown, cx, y + height / 2 + size * 0.04);
  ctx.restore();
}
