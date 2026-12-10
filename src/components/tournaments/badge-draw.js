// 참가 등록증(출입증) 캔버스 드로잉 — 대표님 레퍼런스 이미지(보라·오렌지 출입증) 그대로.
// 외부 이미지를 fetch 하지 않고 모두 벡터로 그린다(캔버스 toDataURL 오염 방지).
// QR 데이터 URL 은 호출하는 쪽(ParticipantBadge)에서 만들어 넘긴다.

export const BADGE_W = 1000;
export const BADGE_H = 1400;

// 실제 기기(Android/iOS)와 검증 환경 모두에서 굵은 산세리프가 나오도록 하는 스택.
const DISPLAY = "'Chakra Petch', 'Arial Black', Roboto, 'Helvetica Neue', 'Liberation Sans', Arial, sans-serif";
const DISPLAY_ITALIC = "'Chakra Petch', 'Arial Black', Roboto, 'Helvetica Neue', 'Liberation Sans', Arial, sans-serif";
// 한글은 기기 기본 글꼴(윈도우 맑은 고딕·안드로이드 Noto·iOS Apple SD)을 먼저 쓴다.
// 웹폰트만 쓰면 굵기(700/900)가 준비되지 않은 환경에서 가늘게(라이트) 나오는 일이 있다.
const BODY = "'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', 'Noto Sans CJK KR', Roboto, sans-serif";

const C = {
  navy: "#1e1b4b",
  orange: "#f97316",
  yellow: "#fbbf24",
  yellowLight: "#fde047",
  white: "#ffffff",
};

function roundRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

// 기울임 글자: 기기에 이탤릭 폰트가 없어도 레퍼런스처럼 보이게 skew 를 준다.
function skewText(ctx, text, x, y, { size, weight = 900, color, skew = -0.2, letter = 0 }) {
  ctx.save();
  ctx.translate(x, y);
  ctx.transform(1, 0, skew, 1, 0, 0);
  ctx.font = `${weight} ${size}px ${DISPLAY}`;
  ctx.fillStyle = color;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const bold = 0.02;
  ctx.lineJoin = "round";
  ctx.lineWidth = size * bold;
  ctx.strokeStyle = color;
  if (letter) {
    let cx = 0;
    for (const ch of String(text)) {
      ctx.strokeText(ch, cx, 0);
      ctx.fillText(ch, cx, 0);
      cx += ctx.measureText(ch).width + letter;
    }
  } else {
    ctx.strokeText(text, 0, 0);
    ctx.fillText(text, 0, 0);
  }
  ctx.restore();
}

function fitText(ctx, text, maxWidth, startSize, weight = 900, family = DISPLAY) {
  let size = startSize;
  while (size > 12) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  }
  return size;
}

// 기기마다 굵은 글꼴(웹폰트 700/900)이 없을 수 있어, 살짝 테두리를 채워 굵게 보정한다.
function pxOf(ctx) {
  const match = /(\d+(?:\.\d+)?)px/.exec(ctx.font);
  return match ? Number(match[1]) : 32;
}

function fillBold(ctx, text, x, y, ratio = 0.032) {
  const size = pxOf(ctx);
  ctx.save();
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  ctx.lineWidth = size * ratio;
  ctx.strokeStyle = ctx.fillStyle;
  ctx.strokeText(text, x, y);
  ctx.restore();
  ctx.fillText(text, x, y);
}

function wrapLines(ctx, text, maxWidth, maxLines) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  words.forEach((word) => {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  });
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const cut = lines.slice(0, maxLines);
    let last = cut[maxLines - 1];
    while (ctx.measureText(`${last}…`).width > maxWidth && last.length > 1) last = last.slice(0, -1);
    cut[maxLines - 1] = `${last}…`;
    return cut;
  }
  // 한 단어가 너무 길면 글자 단위로 자른다.
  if (lines.length === 1 && ctx.measureText(lines[0]).width > maxWidth) {
    const chars = Array.from(lines[0]);
    let out = "";
    for (const ch of chars) {
      if (ctx.measureText(`${out}${ch}…`).width > maxWidth) break;
      out += ch;
    }
    return [`${out}…`];
  }
  return lines;
}

// ── 상단: 보라 웨이브 헤더 ────────────────────────────────────────────────
function headerPath(ctx, offset = 0) {
  ctx.beginPath();
  ctx.moveTo(0, 404 + offset);
  ctx.bezierCurveTo(200, 474 + offset, 420, 356 + offset, 620, 372 + offset);
  ctx.bezierCurveTo(800, 386 + offset, 900, 330 + offset, BADGE_W, 296 + offset);
  ctx.lineTo(BADGE_W, -20);
  ctx.lineTo(0, -20);
  ctx.closePath();
}

function drawHeader(ctx) {
  // 웨이브 아래 어두운 띠(입체감)
  headerPath(ctx, 24);
  ctx.fillStyle = "#1b0747";
  ctx.fill();

  const grad = ctx.createLinearGradient(0, 0, BADGE_W, 400);
  grad.addColorStop(0, "#430fa4");
  grad.addColorStop(0.42, "#350d86");
  grad.addColorStop(0.75, "#2c0a6f");
  grad.addColorStop(1, "#3a1094");
  headerPath(ctx, 0);
  ctx.fillStyle = grad;
  ctx.fill();

  // 왼쪽 위 은은한 광 — 헤더 안쪽에만 (흰 본문으로 번지지 않게)
  ctx.save();
  headerPath(ctx, 0);
  ctx.clip();
  const glow = ctx.createRadialGradient(230, 100, 20, 230, 100, 480);
  glow.addColorStop(0, "rgba(139,92,246,0.55)");
  glow.addColorStop(1, "rgba(139,92,246,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, BADGE_W, 500);
  ctx.restore();
}

// ── 농구 골대 ───────────────────────────────────────────────────────────
function drawHoop(ctx) {
  ctx.save();
  ctx.lineWidth = 12;
  ctx.strokeStyle = "rgba(255,255,255,0.92)";
  ctx.lineJoin = "round";
  roundRect(ctx, 846, 26, 168, 196, 8);
  ctx.stroke();
  ctx.lineWidth = 9;
  roundRect(ctx, 888, 116, 88, 86, 4);
  ctx.stroke();
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(932, 220);
  ctx.lineTo(932, 240);
  ctx.stroke();

  // 림
  ctx.lineWidth = 13;
  ctx.strokeStyle = C.orange;
  ctx.beginPath();
  ctx.ellipse(916, 238, 58, 15, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.32)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(916, 235, 58, 15, 0, Math.PI * 1.05, Math.PI * 1.95);
  ctx.stroke();

  // 그물
  ctx.strokeStyle = "rgba(255,255,255,0.95)";
  ctx.lineWidth = 5;
  const top = 244;
  const bottom = 330;
  const halfTop = 54;
  const halfBottom = 30;
  for (let i = -2; i <= 2; i += 1) {
    const t = i / 2;
    ctx.beginPath();
    ctx.moveTo(916 + halfTop * t, top);
    ctx.quadraticCurveTo(916 + halfTop * t * 0.55, (top + bottom) / 2, 916 + halfBottom * t, bottom);
    ctx.stroke();
  }
  for (let row = 0; row < 3; row += 1) {
    const py = top + ((bottom - top) / 3) * (row + 0.5);
    const shrink = 1 - (row + 0.5) / 3.4;
    ctx.beginPath();
    ctx.ellipse(916, py, halfTop * shrink, 9, 0, 0, Math.PI);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBall(ctx) {
  const cx = 700;
  const cy = 190;
  const r = 94;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.32);
  const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.15, 0, 0, r);
  grad.addColorStop(0, "#fdba74");
  grad.addColorStop(0.35, "#fb923c");
  grad.addColorStop(0.75, "#f97316");
  grad.addColorStop(1, "#c2410c");
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = "rgba(88,28,10,0.85)";
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(0, r);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-r, 0);
  ctx.lineTo(r, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.52, r, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 0.52, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawCrown(ctx) {
  ctx.save();
  ctx.translate(268, 150);
  ctx.fillStyle = C.yellow;
  ctx.beginPath();
  ctx.moveTo(-42, 6);
  ctx.lineTo(-46, -34);
  ctx.lineTo(-16, -14);
  ctx.lineTo(0, -46);
  ctx.lineTo(16, -14);
  ctx.lineTo(46, -34);
  ctx.lineTo(42, 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#f59e0b";
  roundRect(ctx, -42, 4, 84, 12, 4);
  ctx.fill();
  [-46, 0, 46].forEach((x, i) => {
    ctx.beginPath();
    ctx.arc(x, i === 1 ? -48 : -36, 6, 0, Math.PI * 2);
    ctx.fillStyle = C.yellowLight;
    ctx.fill();
  });
  ctx.restore();

  // 왕관 왼쪽 반짝임
  ctx.strokeStyle = C.yellow;
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  [[-70, -8], [-78, 16], [-56, -32]].forEach(([dx, dy]) => {
    ctx.beginPath();
    ctx.moveTo(268 + dx - 14, 150 + dy);
    ctx.lineTo(268 + dx + 8, 150 + dy + 10);
    ctx.stroke();
  });
}

function drawLogo(ctx) {
  // 노란 스우시 (LINGO 뒤)
  ctx.save();
  ctx.strokeStyle = C.yellow;
  ctx.lineWidth = 12;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(236, 320);
  ctx.bezierCurveTo(320, 250, 430, 206, 612, 252);
  ctx.stroke();
  ctx.restore();

  // BATTLE (흰색)
  skewText(ctx, "BATTLE", 300, 224, { size: 84, weight: 900, color: "rgba(10,4,40,0.35)" });
  skewText(ctx, "BATTLE", 296, 220, { size: 84, weight: 900, color: C.white });

  // LINGO (주황 그라데이션)
  const grad = ctx.createLinearGradient(300, 260, 640, 350);
  grad.addColorStop(0, "#fde68a");
  grad.addColorStop(0.28, "#fbbf24");
  grad.addColorStop(0.62, "#f97316");
  grad.addColorStop(1, "#ea580c");
  skewText(ctx, "LINGO", 300, 344, { size: 114, weight: 900, color: "rgba(10,4,40,0.3)" });
  skewText(ctx, "LINGO", 296, 339, { size: 114, weight: 900, color: grad });

  // ENGLISH GAME EVENT (기울어진 부제)
  ctx.save();
  ctx.translate(312, 396);
  ctx.rotate(-0.045);
  ctx.font = `900 30px ${DISPLAY}`;
  ctx.fillStyle = C.white;
  ctx.textAlign = "left";
  let cx = 0;
  for (const ch of "ENGLISH GAME EVENT") {
    ctx.save();
    ctx.transform(1, 0, -0.16, 1, 0, 0);
    ctx.fillText(ch, cx, 0);
    ctx.restore();
    cx += ctx.measureText(ch).width + 2;
  }
  ctx.restore();
}

// ── 농구공 워터마크 ─────────────────────────────────────────────────────
function ballOutline(ctx, cx, cy, r, color, lineWidth) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx, cy + r);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - r, cy);
  ctx.lineTo(cx + r, cy);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx, cy, r * 0.55, r, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx, cy, r, r * 0.55, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawWatermarks(ctx) {
  ballOutline(ctx, 20, 1268, 300, "rgba(45,16,117,0.05)", 15);
  ballOutline(ctx, 1024, 700, 248, "rgba(45,16,117,0.045)", 14);
  ballOutline(ctx, 905, 1078, 118, "rgba(249,115,22,0.06)", 10);
}

// ── 사진 영역 ───────────────────────────────────────────────────────────
async function drawPhoto(ctx, badge, x, y, width, height) {
  ctx.save();
  roundRect(ctx, x, y, width, height, 26);
  ctx.fillStyle = "#d6d8dc";
  ctx.fill();
  ctx.clip();
  const photo = await loadImage(badge?.photo);
  if (photo) {
    const scale = Math.max(width / photo.width, height / photo.height);
    const dw = photo.width * scale;
    const dh = photo.height * scale;
    ctx.drawImage(photo, x + (width - dw) / 2, y + (height - dh) / 2, dw, dh);
  } else {
    // 회색 실루엣(머리 + 어깨)
    ctx.fillStyle = "#b9bcc4";
    ctx.beginPath();
    ctx.arc(x + width / 2, y + height * 0.35, width * 0.175, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + width * 0.16, y + height);
    ctx.lineTo(x + width * 0.16, y + height * 0.82);
    ctx.quadraticCurveTo(x + width * 0.5, y + height * 0.62, x + width * 0.84, y + height * 0.82);
    ctx.lineTo(x + width * 0.84, y + height);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  roundRect(ctx, x, y, width, height, 26);
  ctx.strokeStyle = "rgba(30,27,75,0.10)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

// ── 보라 알약 라벨 ──────────────────────────────────────────────────────
function drawLabelPill(ctx, text, x, y, bold = 0.03) {
  ctx.font = `800 23px ${BODY}`;
  const width = ctx.measureText(text).width + 44;
  const height = 44;
  const grad = ctx.createLinearGradient(x, y, x + width, y + height);
  grad.addColorStop(0, "#7c3aed");
  grad.addColorStop(1, "#6d28d9");
  roundRect(ctx, x, y, width, height, height / 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.fillStyle = C.white;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  fillBold(ctx, text, x + 22, y + height / 2 + 1, bold * 1.1);
  ctx.textBaseline = "alphabetic";
}

function drawInfo(ctx, badge, x, y, maxWidth, bold = 0.03) {
  const team = String(badge?.team || "").trim() || "INDIVIDUAL";
  const name = String(badge?.name || "").trim() || "NO NAME";

  ctx.font = `900 42px ${BODY}`;
  const teamLines = wrapLines(ctx, team, maxWidth, 2);
  const teamSize = fitText(ctx, teamLines[0] || "", maxWidth, 42, 900, BODY);
  const nameSize = fitText(ctx, name, maxWidth, 64, 900, BODY);
  const teamLineHeight = teamSize * 1.16;
  const blockHeight = 44 + 14 + teamLines.length * teamLineHeight + 24 + 44 + nameSize * 1.16;
  const top = y + Math.max(0, (380 - blockHeight) / 2) + 10;

  drawLabelPill(ctx, "AFFILIATION", x, top, bold);
  let cy = top + 44 + 14;
  ctx.fillStyle = C.navy;
  ctx.font = `900 ${teamSize}px ${BODY}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  teamLines.forEach((line, index) => {
    fillBold(ctx, line, x, cy + teamSize * 0.92 + index * teamLineHeight, bold);
  });
  cy += (teamLines.length - 1) * teamLineHeight + teamSize * 0.92 + 24;

  drawLabelPill(ctx, "NAME", x, cy, bold);
  cy += 44 + nameSize * 1.02;
  ctx.fillStyle = "#241a5e";
  ctx.font = `900 ${nameSize}px ${BODY}`;
  ctx.textAlign = "left";
  fillBold(ctx, name, x, cy, bold);
}

// ── PARTICIPANT 배지 ────────────────────────────────────────────────────
function drawParticipantBadge(ctx) {
  const width = 600;
  const height = 112;
  const x = (BADGE_W - width) / 2;
  const y = 894;

  const grad = ctx.createLinearGradient(x, y, x + width, y + height);
  grad.addColorStop(0, "#4c1d95");
  grad.addColorStop(0.55, "#6d28d9");
  grad.addColorStop(1, "#5b21b6");
  roundRect(ctx, x, y, width, height, 26);
  ctx.fillStyle = grad;
  ctx.fill();
  roundRect(ctx, x + 4, y + 4, width - 8, height - 8, 22);
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = 2;
  ctx.stroke();

  const text = "PARTICIPANT";
  ctx.font = `900 58px ${DISPLAY}`;
  const skew = -0.16;
  const textWidth = ctx.measureText(text).width + skew * 44;
  skewText(ctx, text, (BADGE_W - textWidth) / 2, y + 76, { size: 58, weight: 900, color: C.white, skew, letter: 2 });

  // 양옆 노란 반짝임
  const drawSpark = (sx, dir) => {
    ctx.save();
    ctx.strokeStyle = C.yellow;
    ctx.lineWidth = 9;
    ctx.lineCap = "round";
    [[-12, 26], [10, 58]].forEach(([dy, len]) => {
      ctx.beginPath();
      ctx.moveTo(sx, y + dy + 22);
      ctx.lineTo(sx + dir * len, y + dy + 16);
      ctx.stroke();
    });
    ctx.restore();
  };
  drawSpark(x - 26, -1);
  drawSpark(x + width + 26, 1);
}

// ── 하단 웨이브 장식(보라 리본 + 오렌지 웨이브) ────────────────────────
function drawFooterWaves(ctx) {
  ctx.save();

  // 오렌지 웨이브(바깥/아래)
  const orange = ctx.createLinearGradient(700, 1400, 1000, 1180);
  orange.addColorStop(0, "#fbbf24");
  orange.addColorStop(0.45, "#f97316");
  orange.addColorStop(1, "#fb923c");
  ctx.beginPath();
  ctx.moveTo(590, BADGE_H + 6);
  ctx.bezierCurveTo(780, 1342, 900, 1272, BADGE_W + 6, 1150);
  ctx.lineTo(BADGE_W + 6, BADGE_H + 6);
  ctx.closePath();
  ctx.fillStyle = orange;
  ctx.fill();

  // 보라 리본(안쪽/위) — 오렌지가 아래로 비쳐 보이게
  const purple = ctx.createLinearGradient(760, 1400, 1000, 1180);
  purple.addColorStop(0, "#3b1191");
  purple.addColorStop(0.55, "#4c1d95");
  purple.addColorStop(1, "#2d1075");
  ctx.strokeStyle = purple;
  ctx.lineWidth = 56;
  ctx.lineCap = "butt";
  ctx.beginPath();
  ctx.moveTo(640, BADGE_H + 20);
  ctx.bezierCurveTo(812, 1330, 922, 1264, BADGE_W + 20, 1156);
  ctx.stroke();

  ctx.restore();
}

// ── 참가번호 + QR ───────────────────────────────────────────────────────
async function drawVerify(ctx, badge, qrUrl, bold = 0.03) {
  const number = String(badge?.number || "").trim() || "BL-0000-0000";

  const size = 206;
  const qx = (BADGE_W - size) / 2;
  const qy = 1070;
  ctx.save();
  roundRect(ctx, qx - 16, qy - 16, size + 32, size + 32, 20);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "rgba(45,16,117,0.10)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  const qrImage = await loadImage(qrUrl);
  if (qrImage) ctx.drawImage(qrImage, qx, qy, size, size);

  // 참가번호
  ctx.textAlign = "center";
  ctx.fillStyle = C.navy;
  ctx.font = `900 40px ${DISPLAY}`;
  fillBold(ctx, number, BADGE_W / 2, 1332, Math.min(bold, 0.025));

  // 안내
  ctx.font = `600 19px ${BODY}`;
  ctx.fillStyle = "rgba(30,27,75,0.55)";
  ctx.fillText("스캔하면 참가자 확인 페이지가 열립니다", BADGE_W / 2, 1368);
  ctx.textAlign = "left";
}

// 이 기기의 글꼴이 굵은 자체(bold)를 실제로 그리는지 확인한다.
// 굵은 자체가 없으면 얇게 나오므로 테두리(stroke)로 두께를 보정한다.
export function boldRatioFor() {
  try {
    const sample = "해오름김지우";
    const canvas = document.createElement("canvas");
    canvas.width = 260;
    canvas.height = 80;
    const ctx = canvas.getContext("2d");
    const ink = (weight) => {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, 260, 80);
      ctx.fillStyle = "#000000";
      ctx.font = `${weight} 40px ${BODY}`;
      ctx.textBaseline = "alphabetic";
      ctx.fillText(sample, 2, 56);
      const data = ctx.getImageData(0, 0, 260, 80).data;
      let count = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] < 128) count += 1;
      return count;
    };
    const thin = ink(400);
    const heavy = ink(900);
    const ratio = heavy / Math.max(thin, 1);
    return ratio >= 1.25 ? { hasBold: true, ratio } : { hasBold: false, ratio };
  } catch {
    return { hasBold: false, ratio: 0 };
  }
}

export async function drawBadge(canvas, badge, qrUrl, options = {}) {
  const ctx = canvas.getContext("2d");
  const bold = options.boldRatio ?? 0.03;
  const ko = badge?.tournament?.language !== "en";
  ctx.clearRect(0, 0, BADGE_W, BADGE_H);

  // 카드 바탕
  roundRect(ctx, 0, 0, BADGE_W, BADGE_H, 56);
  ctx.fillStyle = "#ffffff";
  ctx.fill();

  ctx.save();
  roundRect(ctx, 0, 0, BADGE_W, BADGE_H, 56);
  ctx.clip();

  drawHeader(ctx);
  drawWatermarks(ctx);

  drawHoop(ctx);
  drawBall(ctx);
  drawCrown(ctx);
  drawLogo(ctx);

  // 목걸이 펀치 홀 (투명하게 뚫는다)
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  roundRect(ctx, BADGE_W / 2 - 104, 50, 208, 50, 25);
  ctx.fillStyle = "#000";
  ctx.fill();
  ctx.restore();

  // 사진 + 정보
  await drawPhoto(ctx, badge, 62, 506, 330, 380);
  drawInfo(ctx, badge, 430, 506, 512, bold);

  drawParticipantBadge(ctx);

  // 대회명
  const title = String(badge?.tournament?.name || (ko ? "배틀링고 대회" : "BATTLE LINGO"));
  ctx.font = `700 22px ${BODY}`;
  ctx.fillStyle = "#6d28d9";
  ctx.textAlign = "center";
  let short = title;
  while (ctx.measureText(short).width > 760 && short.length > 2) short = short.slice(0, -1);
  if (short !== title) short = `${short}…`;
  fillBold(ctx, short, BADGE_W / 2, 1048, bold * 0.8);
  ctx.textAlign = "left";

  drawFooterWaves(ctx);
  await drawVerify(ctx, badge, qrUrl, bold);

  ctx.restore();

  // 카드 테두리
  roundRect(ctx, 1, 1, BADGE_W - 2, BADGE_H - 2, 55);
  ctx.strokeStyle = "rgba(30,27,75,0.10)";
  ctx.lineWidth = 2;
  ctx.stroke();
}
