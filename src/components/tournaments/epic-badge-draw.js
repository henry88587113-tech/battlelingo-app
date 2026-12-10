// 에픽 세종대왕 등록증 캔버스 드로잉.
// 디자인(로고·세종대왕·훈민정음 워터마크·메달·1ST/2ND/3RD PLACE)은 미리 만든
// 블랭크 템플릿 이미지를 그대로 깔고, 그 위에 ① 사진 ② 소속 ③ 이름 ④ 고유 바코드만
// 실제 사용자 값으로 그린다. PNG 로 바로 내려받을 수 있다.
import { appPath } from "@/lib/basePath";

export const EPIC_BADGE_W = 1086;
export const EPIC_BADGE_H = 1448;

// 템플릿(public/badges) — 원본 1086×1448 PNG 에서 예시 문구·회색 실루엣·바코드만 지운 판.
export const EPIC_TEMPLATES = {
  participant: appPath("/badges/badge-sejong-epic-participant.webp"),
  rank1: appPath("/badges/badge-sejong-epic-rank1.webp"),
  rank2: appPath("/badges/badge-sejong-epic-rank2.webp"),
  rank3: appPath("/badges/badge-sejong-epic-rank3.webp"),
};

// 템플릿에서 비워 둔 바코드 자리(왼쪽, 위, 오른쪽, 아래). 메달 등록증은 메달 리본이
// 왼쪽을 차지해 바코드 자리가 조금 좁다.
const BARCODE = {
  participant: [272, 1263, 774, 1357],
  rank1: [392, 1264, 774, 1356],
  rank2: [364, 1266, 774, 1356],
  rank3: [374, 1268, 772, 1358],
};

const PHOTO = { x: 140, y: 538, w: 316, h: 404, r: 26 };
// 템플릿의 글자 자리(예시 문구를 지운 자리)에 맞춘 좌표.
const AFF = { x: 505, single: 700, line1: 673, line2: 733, max: 1030 };
const NAME = { x: 505, baseline: 918, max: 1030 };

const KOREAN_FONT = "'Noto Sans KR', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans CJK KR', sans-serif";
const INK = "#141418";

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

const imageCache = new Map();

function loadImage(src, { anonymous = true } = {}) {
  if (!src) return Promise.resolve(null);
  const key = `${anonymous ? "cors" : "plain"}:${src}`;
  if (imageCache.has(key)) return imageCache.get(key);
  const promise = new Promise((resolve) => {
    const image = new Image();
    if (anonymous) image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
  imageCache.set(key, promise);
  return promise;
}

// 기기의 한글 폰트가 굵게 그려지도록 미리 로드한다(실패해도 기본 글꼴로 진행).
export async function waitForEpicFonts(sample = "") {
  if (typeof document === "undefined" || !document.fonts) return;
  const timeout = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const hangul = `가나다라마바사아자차카타파하 성헌 1위 ${sample || ""}`;
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load(`800 54px 'Noto Sans KR'`, hangul),
        document.fonts.load(`900 74px 'Noto Sans KR'`, hangul),
        document.fonts.load(`700 54px 'Noto Sans KR'`, hangul),
      ]).catch(() => {}),
      timeout(5000),
    ]);
    await Promise.race([document.fonts.ready, timeout(1500)]);
  } catch {
    /* 기본 글꼴로 그린다 */
  }
}

// 캔버스에 글자를 그리기 직전에 그 글자에 쓰일 폰트를 확실히 올린다.
// (글꼴이 늦게 로드되면 이미 그려진 글자는 그대로인데 measureText 값만 바뀌어
//  크기 계산이 어긋나는 일이 있다. 그래서 측정 전에 먼저 기다린다.)
async function ensureFontsFor(name, affiliation) {
  if (typeof document === "undefined" || !document.fonts) return;
  const timeout = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const text = `${name || ""} ${affiliation || ""} 가나다 1위`;
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load(`800 54px 'Noto Sans KR'`, text),
        document.fonts.load(`900 74px 'Noto Sans KR'`, text),
      ]).catch(() => {}),
      timeout(4000),
    ]);
    await Promise.race([document.fonts.ready, timeout(1200)]);
  } catch {
    /* 그대로 진행 */
  }
}

function fitFont(ctx, text, maxWidth, startSize, weight = 800) {
  let size = startSize;
  while (size > 20) {
    ctx.font = `${weight} ${size}px ${KOREAN_FONT}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  }
  return size;
}

function ellipsize(ctx, text, maxWidth, size, weight = 800) {
  const chars = [...String(text)];
  ctx.font = `${weight} ${size}px ${KOREAN_FONT}`;
  if (ctx.measureText(String(text)).width <= maxWidth) return String(text);
  let cut = chars.length;
  while (cut > 1 && ctx.measureText(`${chars.slice(0, cut).join("")}…`).width > maxWidth) cut -= 1;
  return cut < chars.length ? `${chars.slice(0, cut).join("")}…` : String(text);
}

// 소속은 최대 2줄. 한 줄이면 세로 가운데에 놓는다.
function wrapAffiliation(ctx, text) {
  const raw = String(text || "").trim() || "BattleLingo Member";
  const words = raw.split(/\s+/).filter(Boolean);
  ctx.font = `800 54px ${KOREAN_FONT}`;
  const widthFor = () => (AFF.max - AFF.x) * 0.96;
  const fits = (value, size) => {
    ctx.font = `800 ${size}px ${KOREAN_FONT}`;
    return ctx.measureText(value).width <= widthFor();
  };

  if (fits(raw, 54)) return { lines: [raw], size: 54 };
  // 단어 단위 두 줄
  for (let i = 1; i < words.length; i += 1) {
    const a = words.slice(0, i).join(" ");
    const b = words.slice(i).join(" ");
    if (fits(a, 54) && fits(b, 54)) return { lines: [a, b], size: 54 };
  }
  // 한 단어가 길면 글자를 나눈다
  const chars = [...raw];
  let cut = Math.ceil(chars.length / 2);
  while (cut > 1 && !(fits(chars.slice(0, cut).join(""), 54) && fits(chars.slice(cut).join(""), 54))) cut -= 1;
  if (cut > 1) {
    const lines = [chars.slice(0, cut).join(""), chars.slice(cut).join("")];
    const size = Math.min(...lines.map((line) => fitFont(ctx, line, widthFor(), 54, 800)));
    return { lines, size };
  }
  const size = fitFont(ctx, raw, widthFor(), 54, 800);
  return { lines: [ellipsize(ctx, raw, widthFor(), size, 800)], size };
}

function hash32(text) {
  let h = 2166136261;
  const value = String(text || "");
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 유저 ID(또는 참가번호)에서 만드는 고유 바코드. 같은 코드는 항상 같은 무늬가 나온다.
function barcodeBars(code) {
  const rand = mulberry32(hash32(`battlelingo:${code || "guest"}`));
  const bars = [];
  const count = 42;
  for (let i = 0; i < count; i += 1) {
    const width = 2 + Math.floor(rand() * 4); // 2~5 (바 폭)
    const gap = 1 + Math.floor(rand() * 3); // 1~3 (여백)
    bars.push({ width, gap });
  }
  return bars;
}

function drawBarcode(ctx, code, rect) {
  const [x0, y0, x1, y1] = rect;
  const bars = barcodeBars(code);
  const unitTotal = bars.reduce((sum, bar) => sum + bar.width + bar.gap, 0);
  const scale = (x1 - x0) / unitTotal;
  ctx.save();
  ctx.fillStyle = "#101014";
  let x = x0;
  bars.forEach((bar) => {
    ctx.fillRect(x, y0, Math.max(1, bar.width * scale), y1 - y0);
    x += (bar.width + bar.gap) * scale;
  });
  ctx.restore();
}

function drawSilhouette(ctx) {
  ctx.save();
  roundRect(ctx, PHOTO.x, PHOTO.y, PHOTO.w, PHOTO.h, PHOTO.r);
  ctx.clip();
  ctx.fillStyle = "#ECEDF1";
  ctx.fillRect(PHOTO.x, PHOTO.y, PHOTO.w, PHOTO.h);
  ctx.fillStyle = "#CACCD5";
  ctx.beginPath();
  ctx.arc(PHOTO.x + PHOTO.w / 2, PHOTO.y + 132, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(PHOTO.x + PHOTO.w / 2, PHOTO.y + PHOTO.h - 34, 104, 96, 0, Math.PI, 0);
  ctx.fill();
  ctx.restore();
}

function drawPhoto(ctx, image) {
  if (!image) {
    drawSilhouette(ctx);
    return;
  }
  const iw = image.width || 1;
  const ih = image.height || 1;
  const scale = Math.max(PHOTO.w / iw, PHOTO.h / ih);
  const w = iw * scale;
  const h = ih * scale;
  const dx = PHOTO.x + (PHOTO.w - w) / 2;
  const dy = PHOTO.y + (PHOTO.h - h) / 2;
  ctx.save();
  roundRect(ctx, PHOTO.x, PHOTO.y, PHOTO.w, PHOTO.h, PHOTO.r);
  ctx.clip();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(PHOTO.x, PHOTO.y, PHOTO.w, PHOTO.h);
  ctx.drawImage(image, dx, dy, w, h);
  ctx.restore();
}

/**
 * 등록증 한 장을 캔버스에 그린다.
 * @param {HTMLCanvasElement} canvas
 * @param {{kind?:string,name?:string,affiliation?:string,photoUrl?:string,code?:string}} badge
 */
export async function drawEpicBadge(canvas, badge = {}) {
  if (!canvas) return;
  const kind = EPIC_TEMPLATES[badge.kind] ? badge.kind : "participant";
  canvas.width = EPIC_BADGE_W;
  canvas.height = EPIC_BADGE_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, EPIC_BADGE_W, EPIC_BADGE_H);

  const [template, photo] = await Promise.all([
    loadImage(EPIC_TEMPLATES[kind]),
    badge.photoUrl ? loadImage(badge.photoUrl) : Promise.resolve(null),
  ]);

  // 글자에 쓰일 폰트를 먼저 올린 뒤에 측정・그리기(측정과 렌더의 글꼴이 어긋나지 않게).
  await ensureFontsFor(badge.name, badge.affiliation);

  if (template) {
    ctx.drawImage(template, 0, 0, EPIC_BADGE_W, EPIC_BADGE_H);
  } else {
    // 템플릿을 못 받아도 흰 카드 위에 값은 남긴다.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, EPIC_BADGE_W, EPIC_BADGE_H);
  }

  drawPhoto(ctx, photo);

  // 소속(AFFILIATION) — 템플릿의 두 줄 자리에 맞춰 놓는다(한 줄이면 가운데).
  const affiliation = wrapAffiliation(ctx, badge.affiliation);
  ctx.save();
  ctx.beginPath();
  ctx.rect(AFF.x - 6, 612, AFF.max - AFF.x + 12, 150);
  ctx.clip();
  ctx.fillStyle = INK;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const baselines =
    affiliation.lines.length > 1 ? [AFF.line1, AFF.line2] : [AFF.single];
  affiliation.lines.forEach((line, index) => {
    ctx.font = `800 ${affiliation.size}px ${KOREAN_FONT}`;
    ctx.fillText(line, AFF.x, baselines[index] ?? AFF.line2);
  });
  ctx.restore();

  // 이름(NAME) — measureText 로 크기를 줄여 영역 안에 맞춘다.
  const name = String(badge.name || "").trim() || "BattleLingo Player";
  const nameMax = (NAME.max - NAME.x) * 0.99;
  const nameSize = fitFont(ctx, name, nameMax, 74, 900);
  const nameText = ellipsize(ctx, name, nameMax, nameSize, 900);
  ctx.save();
  ctx.beginPath();
  ctx.rect(NAME.x - 6, 838, NAME.max - NAME.x + 12, 118);
  ctx.clip();
  ctx.font = `900 ${nameSize}px ${KOREAN_FONT}`;
  ctx.fillStyle = INK;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(nameText, NAME.x, NAME.baseline);
  ctx.restore();

  // 고유 바코드(유저 ID/참가번호 기반) — 템플릿에서 지운 바코드 자리에 그대로 다시 그린다.
  drawBarcode(ctx, badge.code || "BATTLELINGO", BARCODE[kind]);
}

export function downloadEpicBadge(canvas, filename) {
  return new Promise((resolve) => {
    if (!canvas) return resolve(false);
    try {
      canvas.toBlob((blob) => {
        if (!blob) return resolve(false);
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = filename || "battlelingo-badge.png";
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 4000);
        resolve(true);
      }, "image/png");
    } catch {
      resolve(false);
    }
  });
}
