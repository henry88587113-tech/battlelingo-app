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
// 2026-12-23 ₩0 절감: 예전에는 매 페이지 로드마다 VISITS_PATH 전체(약 5,500문서)를 읽어
// 45일 지난 날짜를 찾았다 → 로드 1번에 읽기 ~5,500회. 이제는 브라우저·날짜당 1번만,
// 45일이 지난 15일치 날짜 경로만 골라 지워 본다(지울 날짜가 없으면 빈 결과로 끝남).
const PRUNE_DAYS = 15;
const PRUNE_MARK_KEY = "bl.visits.pruned.day";
async function pruneOldDays() {
  const today = kstDay();
  if (prunedDays.has(today)) return;
  prunedDays.add(today);
  try {
    if (typeof localStorage !== "undefined" && localStorage.getItem(PRUNE_MARK_KEY) === today) return;
    localStorage.setItem(PRUNE_MARK_KEY, today);
  } catch {
    /* 저장소를 막은 브라우저는 메모리 가드(prunedDays)만 쓴다 */
  }
  const cutoffMs = Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const staleDays = [];
  for (let i = 1; i <= PRUNE_DAYS; i += 1) staleDays.push(kstDay(cutoffMs - i * 24 * 60 * 60 * 1000));
  await Promise.all(staleDays.map((day) => rtdbRequest(`${VISITS_PATH}/${day}`, { method: "DELETE" }).catch(() => null)));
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
