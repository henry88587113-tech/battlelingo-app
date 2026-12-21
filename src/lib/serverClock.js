// 서버 시각 보정 — 기기 시계가 틀려도(예: 2분 40초 느린 폰) 방 입장 시각·유예 판정이
// 흔들리지 않게 한다. 정적 배포(GitHub Pages)라도 HTTP 응답의 Date 헤더는 서버 시각이므로
// 페이지 HEAD 요청 한 번으로 오프셋을 구해 둔다. 실패하면 기기 시각을 그대로 쓴다.
//
// 2026-12-21 KHUN92: 어떤 폰에서 오프셋이 약 +2시간으로 잘못 적용돼
// 유예 표시가 "135:16 남음"처럼 나왔다. 그래서
//   · ±5분을 넘는 오프셋은 서버 시각이 아니라 캐시/CDN/기기 오류로 보고 버린다(sanitizeOffset).
//   · 캐시(localStorage)에 저장된 값도 읽을 때 같은 한도를 적용한다.
//   · 그래도 ±5분을 넘으면 한 번 더 재측정하고, 또 넘으면 보정하지 않는다(offset = 0).
//
//   serverNow()  → 보정된 현재 시각(ms)
//   serverOffset() → 서버 - 기기 오프셋(ms)
//   ensureServerClock() → 앱 부팅 때 한 번 호출(비동기, 실패해도 무해)

const STORAGE_KEY = "bl.serverClock.v1";
const MAX_AGE_MS = 10 * 60 * 1000;
// 정상적인 기기 시계 오차로 볼 수 있는 최대 한도(5분). KHUN92 의 ±2시간 값은 여기서 탈락.
export const MAX_OFFSET_MS = 5 * 60 * 1000;

let offset = 0;
let measuredAt = 0;
let inFlight = null;

/** ±MAX_OFFSET_MS 를 넘는 오프셋(예: -2시간, +135분)은 0으로 버린다. */
export function sanitizeOffset(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 0;
  if (Math.abs(numeric) > MAX_OFFSET_MS) return 0;
  return Math.round(numeric);
}

function readCached() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (saved && Number.isFinite(saved.offset) && Date.now() - saved.at < MAX_AGE_MS) {
      const safe = sanitizeOffset(saved.offset);
      if (safe !== saved.offset) {
        // 예전 버전이 저장한 이상한 오프셋 — 버리고 다시 잰다.
        localStorage.removeItem(STORAGE_KEY);
        return false;
      }
      offset = safe;
      measuredAt = saved.at;
      return true;
    }
  } catch {
    /* ignore */
  }
  return false;
}

async function measureOnce() {
  if (typeof fetch !== "function" || typeof window === "undefined") return null;
  const started = Date.now();
  try {
    const response = await fetch(window.location.href, { method: "HEAD", cache: "no-store" });
    const header = response?.headers?.get?.("date");
    if (!header) return null;
    const server = Date.parse(header);
    if (!Number.isFinite(server)) return null;
    // 요청 왕복의 절반을 더해 응답 시점의 서버 시각으로 맞춘다.
    const rtt = Math.max(0, Date.now() - started);
    return server + Math.round(rtt / 2) - Date.now();
  } catch {
    return null;
  }
}

async function measure() {
  const first = await measureOnce();
  if (first === null) return;
  let candidate = first;
  if (Math.abs(candidate) > MAX_OFFSET_MS) {
    // 이상하게 큰 값 — 한 번 더 재 측정한다. 그래도 크면 보정하지 않는다.
    const second = await measureOnce();
    if (second === null || Math.abs(second) > MAX_OFFSET_MS) {
      offset = 0;
      measuredAt = Date.now();
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        /* ignore */
      }
      return;
    }
    candidate = second;
  }
  // 30초 이상 차이나는 경우만 보정한다(정상 오차는 무시).
  offset = Math.abs(candidate) > 30000 ? sanitizeOffset(candidate) : 0;
  measuredAt = Date.now();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ offset, at: measuredAt }));
  } catch {
    /* ignore */
  }
}

export function ensureServerClock() {
  if (inFlight) return inFlight;
  if (measuredAt && Date.now() - measuredAt < MAX_AGE_MS) return Promise.resolve(offset);
  if (!measuredAt) readCached();
  if (measuredAt && Date.now() - measuredAt < MAX_AGE_MS) return Promise.resolve(offset);
  inFlight = measure().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

export function serverOffset() {
  return sanitizeOffset(offset);
}

export function serverNow() {
  return Date.now() + sanitizeOffset(offset);
}

export function serverNowIso() {
  return new Date(serverNow()).toISOString();
}
