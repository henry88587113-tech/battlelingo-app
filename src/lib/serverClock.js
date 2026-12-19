// 서버 시각 보정 — 기기 시계가 틀려도(예: 2분 40초 느린 폰) 방 입장 시각·유예 판정이
// 흔들리지 않게 한다. 정적 배포(GitHub Pages)라도 HTTP 응답의 Date 헤더는 서버 시각이므로
// 페이지 HEAD 요청 한 번으로 오프셋을 구해 둔다. 실패하면 기기 시각을 그대로 쓴다.
//
//   serverNow()  → 보정된 현재 시각(ms)
//   serverOffset() → 서버 - 기기 오프셋(ms)
//   ensureServerClock() → 앱 부팅 때 한 번 호출(비동기, 실패해도 무해)

const STORAGE_KEY = "bl.serverClock.v1";
const MAX_AGE_MS = 10 * 60 * 1000;

let offset = 0;
let measuredAt = 0;
let inFlight = null;

function readCached() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (saved && Number.isFinite(saved.offset) && Date.now() - saved.at < MAX_AGE_MS) {
      offset = saved.offset;
      measuredAt = saved.at;
      return true;
    }
  } catch {
    /* ignore */
  }
  return false;
}

async function measure() {
  if (typeof fetch !== "function" || typeof window === "undefined") return;
  const started = Date.now();
  try {
    const response = await fetch(window.location.href, { method: "HEAD", cache: "no-store" });
    const header = response?.headers?.get?.("date");
    if (!header) return;
    const server = Date.parse(header);
    if (!Number.isFinite(server)) return;
    // 요청 왕복의 절반을 더해 응답 시점의 서버 시각으로 맞춘다.
    const rtt = Math.max(0, Date.now() - started);
    const next = server + Math.round(rtt / 2) - Date.now();
    // 1분 이상 차이나는 경우만 보정한다(정상 오차는 무시).
    offset = Math.abs(next) > 30000 ? next : 0;
    measuredAt = Date.now();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ offset, at: measuredAt }));
    } catch {
      /* ignore */
    }
  } catch {
    /* 네트워크 실패 — 기기 시각 사용 */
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
  return offset;
}

export function serverNow() {
  return Date.now() + offset;
}

export function serverNowIso() {
  return new Date(serverNow()).toISOString();
}
