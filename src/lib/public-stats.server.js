// 비로그인(게스트) 방문 집계 — 브라우저에서 Firebase 로 직접 방문 1건을 남긴다.
// 운영 배포판은 서버가 자기 익명 토큰으로 쓰지만, 정적 배포판은 이미 브라우저에 Firebase 가 있으므로
// rtdb 다리(lib/firebase.js)를 그대로 쓴다.
import { rtdbGet, rtdbSet, rtdbUpdate, rtdbRemove } from "@/lib/firebase";

export const KST_OFFSET = 9 * 60 * 60 * 1000;
const VISITS_PATH = "arenaV5/publicStats/visits";
const RETENTION_DAYS = 45;

const prunedDays = new Set();
const recentWrites = new Map();

const clean = (value, max) =>
  String(value ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, max);

export function kstDay(ms = Date.now()) {
  return new Date(ms + KST_OFFSET).toISOString().slice(0, 10);
}

export async function rtdbRequest(path, { method = "GET", body } = {}) {
  if (method === "GET") return rtdbGet(path);
  if (method === "PUT") return rtdbSet(path, body);
  if (method === "PATCH") return rtdbUpdate(path, body);
  if (method === "DELETE") return rtdbRemove(path);
  return null;
}

// 45일이 지난 방문 기록은 하루 한 번만 정리한다(집계 속도·용량 유지).
async function pruneOldDays() {
  const today = kstDay();
  if (prunedDays.has(today)) return;
  prunedDays.add(today);
  const keys = await rtdbRequest(VISITS_PATH, { method: "GET" });
  if (!keys || typeof keys !== "object") return;
  const cutoff = kstDay(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const stale = Object.keys(keys).filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day) && day < cutoff);
  await Promise.all(stale.map((day) => rtdbRequest(`${VISITS_PATH}/${day}`, { method: "DELETE" }).catch(() => null)));
}

// 같은 방문자가 같은 페이지를 연속으로 두 번 보내는 경우만 걸러낸다(중복 PV 방지).
function throttled(key, windowMs = 2000) {
  const now = Date.now();
  if (recentWrites.size > 5000) recentWrites.clear();
  const last = recentWrites.get(key) || 0;
  recentWrites.set(key, now);
  return now - last < windowMs;
}

export async function recordPublicVisit(input = {}) {
  const now = Date.now();
  const day = kstDay(now);
  const vid = clean(input.vid, 64);
  if (vid.length < 4) return { ok: false, reason: "vid" };

  const path = clean(input.path, 120) || "/";
  if (throttled(`${vid}|${path}`)) return { ok: true, skipped: true };

  const viewId = clean(input.viewId, 64) || `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const record = {
    vid,
    src: clean(input.source, 24) || "other",
    ref: clean(input.referrer, 80),
    p: path,
    lang: input.lang === "en" ? "en" : "ko",
    mem: input.member ? 1 : 0,
    at: now,
  };
  if (input.campaign) record.cmp = clean(input.campaign, 60);

  await rtdbRequest(`${VISITS_PATH}/${day}/${viewId}`, { method: "PUT", body: record });
  pruneOldDays().catch(() => {});
  return { ok: true, day, id: viewId };
}
