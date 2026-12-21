/**
 * push.js — 공지·대회 시작 알림(웹 푸시) 엔진.
 *
 * 정적 배포(GitHub Pages)에는 보내는 서버가 없다. 그래서 알림은 세 겹으로 둔다.
 *   1) 브라우저 알림 권한 + 서비스워커 `showNotification` — 앱/탭을 열어 둔 기기에 즉시 뜬다.
 *   2) Firestore 실시간 구독(Announcement / PushBroadcast / Tournament) — 관리자가 공지를 올리거나
 *      `푸시 발송`을 누르면 구독 중인 클라이언트가 스스로 알림을 띄운다(useNotifyEngine).
 *   3) FCM 토큰 등록 — VAPID 키가 있으면 토큰을 받아 Firestore `PushToken` 에 남긴다.
 *      실제로 앱이 완전히 꺼진 기기에 보내려면 별도 발송 서버(Cloud Functions)가 필요하다.
 *      무료 Spark 플랜에는 그 서버가 없으므로 화면에도 그 한계를 적어 둔다.
 */
import { base44 } from "@/api/base44Client";
import { FIREBASE_CONFIG, FIREBASE_ENABLED, FCM_VAPID_KEY } from "@/config/firebase";
import { BASE_PATH, appUrl } from "@/lib/basePath";

const PREFS_KEY = "bl.notify.v1";
const FIRED_KEY = "bl.notify.fired.v1";
const VAPID_KEY = FCM_VAPID_KEY || "";
const ICON = `${BASE_PATH}/icons/icon-192.png`;

export const LEAD_OPTIONS = [
  { value: 30, label: "30분 전" },
  { value: 10, label: "10분 전" },
  { value: 0, label: "시작 정각" },
];

export const LEAD_LABEL = (lead) =>
  LEAD_OPTIONS.find((option) => option.value === Number(lead))?.label || `${lead}분 전`;

const DEFAULTS = {
  notice: false, // 새 공지사항 알림(사용자가 켜야 켜진다)
  tournament: false, // 대회 시작 시간 알림
  leads: [10], // 대회 알림 시점(분 전). 0 = 시작 정각
  knownNotices: [], // 이미 본 공지 id(중복 알림 방지)
  lastBroadcastId: "", // 마지막으로 본 관리자 푸시 id
  broadcastBaselineAt: 0, // 이 기기에서 푸시 감시를 시작한 시각(그 이전 발송은 알리지 않음)
  denied: false, // 브라우저에서 권한을 거부한 상태를 기억해 안내 문구를 바꾼다
};

/* ------------------------------------------------------------------ *
 * 알림 설정 저장소 (창 사이 공유 + 구독)
 * ------------------------------------------------------------------ */

let cache = null;
const listeners = new Set();

function readPrefs() {
  if (typeof window === "undefined") return { ...DEFAULTS };
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) || "null");
    if (!raw || typeof raw !== "object") return { ...DEFAULTS };
    const leads = Array.isArray(raw.leads) && raw.leads.length ? raw.leads.map(Number) : [...DEFAULTS.leads];
    return { ...DEFAULTS, ...raw, leads: [...new Set(leads)].sort((a, b) => b - a) };
  } catch {
    return { ...DEFAULTS };
  }
}

export function getNotifyPrefs() {
  if (!cache) cache = readPrefs();
  return cache;
}

function notifyListeners() {
  for (const listener of [...listeners]) {
    try {
      listener(cache);
    } catch {
      /* 구독자 오류는 설정 저장과 무관하다 */
    }
  }
}

export function updateNotifyPrefs(patch) {
  const next = readPrefs();
  const merged = { ...next, ...patch };
  if (Array.isArray(merged.leads) && merged.leads.length) {
    merged.leads = [...new Set(merged.leads.map(Number))].sort((a, b) => b - a);
  }
  cache = merged;
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(merged));
  } catch {
    /* 저장 실패(프라이빗 모드)여도 이번 세션 동안은 메모리 값으로 동작한다 */
  }
  notifyListeners();
  return merged;
}

export function subscribeNotifyPrefs(listener) {
  if (!cache) cache = readPrefs();
  listeners.add(listener);
  const onStorage = (event) => {
    if (event.key !== PREFS_KEY) return;
    cache = readPrefs();
    notifyListeners();
  };
  if (typeof window !== "undefined" && listeners.size === 1) {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

/* ------------------------------------------------------------------ *
 * 최근 알림 기록 — 이 기기에서 실제로 울린 알림(설정 화면에서 확인)
 * ------------------------------------------------------------------ */

const LOG_KEY = "bl.notify.log.v1";
let logCache = null;
const logListeners = new Set();

function readLog() {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(localStorage.getItem(LOG_KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function getNotificationLog() {
  if (!logCache) logCache = readLog();
  return logCache;
}

/** 알림을 울린 사실을 이 기기에 남긴다(최근 8건). */
export function logNotification(entry) {
  const next = [{ at: Date.now(), ...entry }, ...readLog()].slice(0, 8);
  logCache = next;
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(next));
  } catch {
    /* noop */
  }
  for (const listener of [...logListeners]) {
    try {
      listener(next);
    } catch {
      /* noop */
    }
  }
  return next;
}

export function subscribeNotificationLog(listener) {
  logListeners.add(listener);
  return () => logListeners.delete(listener);
}

/* ------------------------------------------------------------------ *
 * 권한 · 서비스워커
 * ------------------------------------------------------------------ */

export function notificationsSupported() {
  return typeof window !== "undefined" && "Notification" in window && "serviceWorker" in navigator;
}

export function permissionState() {
  if (!notificationsSupported()) return "unsupported";
  return Notification.permission; // "default" | "granted" | "denied"
}

export function notificationsOn() {
  const prefs = getNotifyPrefs();
  return Boolean(prefs.notice || prefs.tournament);
}

/** OS 알림을 띄울 수 있는 상태인가(권한 허용 + 하나 이상 켜짐). */
export function osNotificationsActive() {
  return permissionState() === "granted" && notificationsOn();
}

let swPromise = null;

// 설치(앱)와 알림이 같은 서비스워커(`/sw.js`) 하나를 쓴다.
// FCM 토큰도 이 등록을 그대로 넘겨받으므로 워커가 두 개로 갈라지지 않는다.
export function ensureServiceWorker() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return Promise.resolve(null);
  if (!swPromise) {
    const scope = `${BASE_PATH}/`;
    swPromise = navigator.serviceWorker
      .register(`${BASE_PATH}/sw.js`, { scope })
      .catch(async () => {
        try {
          return (await navigator.serviceWorker.getRegistration(scope)) || null;
        } catch {
          return null;
        }
      })
      .catch(() => null);
  }
  return swPromise;
}

async function readyRegistration() {
  const registration = await ensureServiceWorker();
  if (!registration) return null;
  if (registration.active) return registration;
  // 방금 등록한 워커가 아직 활성화 전이면 잠깐 기다린다(최대 2.5초).
  return Promise.race([
    navigator.serviceWorker.ready.catch(() => registration),
    new Promise((resolve) => setTimeout(() => resolve(registration), 2500)),
  ]);
}

/** 이 기기에 OS 알림을 띄운다. 권한이 없으면 false. */
export async function showOsNotification({ title, body, url = "/", tag = "", data = {} }) {
  if (permissionState() !== "granted") return false;
  const options = {
    body: body || "",
    icon: ICON,
    badge: ICON,
    tag: tag || `bl-${Date.now()}`,
    renotify: Boolean(tag),
    data: { ...data, url: url.startsWith("http") ? url : appUrl(url) },
  };
  try {
    const registration = await readyRegistration();
    if (registration?.showNotification) {
      await registration.showNotification(title, options);
      return true;
    }
  } catch {
    /* 워커가 없으면 아래 Notification 생성으로 넘어간다 */
  }
  try {
    // 서비스워커가 없는 환경(구형 브라우저/iframe)에서도 알림은 뜨게 한다.
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ *
 * 알림 문구
 * ------------------------------------------------------------------ */

const cut = (text, limit = 110) => {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  return clean.length > limit ? `${clean.slice(0, limit - 1)}…` : clean;
};

export function announcementNotification(item) {
  return {
    title: `📢 새 공지: ${cut(item?.title || "공지사항", 40)}`,
    body: cut(item?.body || "새 공지사항이 올라왔습니다.", 110),
    url: `/announcements/${item?.id}`,
    tag: `bl-notice-${item?.id}`,
    data: { kind: "announcement", id: item?.id },
  };
}

export function tournamentNotification(tournament, lead) {
  const name = tournament?.name || "배틀링고 대회";
  const when = lead === 0 ? "지금 시작합니다" : `${LEAD_LABEL(lead)}입니다`;
  return {
    title: "🏆 곧 대회가 시작됩니다!",
    body: `${name} · ${when}. 준비를 확인하고 입장해 주세요.`,
    url: `/tournaments/${tournament?.id}`,
    tag: `bl-tournament-${tournament?.id}-${lead}`,
    data: { kind: "tournament", id: tournament?.id, lead },
  };
}

export function broadcastNotification(record) {
  return {
    title: record?.title || "🔔 배틀링고 알림",
    body: cut(record?.body || "새 소식이 도착했습니다.", 140),
    url: record?.url || "/",
    tag: `bl-broadcast-${record?.id}`,
    data: { kind: "broadcast", id: record?.id },
  };
}

/* ------------------------------------------------------------------ *
 * 중복 알림 방지 (기기 단위)
 * ------------------------------------------------------------------ */

function readFired() {
  try {
    return JSON.parse(localStorage.getItem(FIRED_KEY) || "{}") || {};
  } catch {
    return {};
  }
}

export function wasFired(key) {
  return Boolean(readFired()[key]);
}

export function markFired(key) {
  const fired = readFired();
  const now = Date.now();
  fired[key] = now;
  // 7일이 지난 기록은 버려 저장 용량을 유지한다.
  for (const [k, at] of Object.entries(fired)) {
    if (now - Number(at) > 7 * 24 * 60 * 60 * 1000) delete fired[k];
  }
  try {
    localStorage.setItem(FIRED_KEY, JSON.stringify(fired));
  } catch {
    /* noop */
  }
}

/* ------------------------------------------------------------------ *
 * 기기 구독(PushToken)
 * ------------------------------------------------------------------ */

function currentSession() {
  try {
    return JSON.parse(localStorage.getItem("bl.session.v1") || "null");
  } catch {
    return null;
  }
}

async function savePushToken(token) {
  const session = currentSession();
  if (!session?.userId) return null;
  const prefs = getNotifyPrefs();
  const topics = [prefs.notice ? "notice" : null, prefs.tournament ? "game-start" : null].filter(Boolean);
  const value = token || `local-${session.userId}`;
  try {
    const existing = await base44.entities.PushToken.filter({ token: value });
    if (existing?.length) {
      return await base44.entities.PushToken.update(existing[0].id, { topics });
    }
    return await base44.entities.PushToken.create({
      token: value,
      uid: session.userId,
      email: session.email || null,
      topics,
      platform: "web",
      project: FIREBASE_CONFIG.projectId || "local",
      os_permission: permissionState(),
      user_agent: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 180) : "",
      updated_at: new Date().toISOString(),
    });
  } catch (error) {
    console.warn("[push] 구독 저장 실패:", error?.message || error);
    return null;
  }
}

async function removePushTokens() {
  const session = currentSession();
  if (!session?.userId) return;
  try {
    await base44.entities.PushToken.deleteMany({ uid: session.userId });
  } catch {
    /* noop */
  }
}

/**
 * 이 기기를 구독 기기로 남긴다(알림을 켠 기기 수의 근거).
 * OS 권한이 막혀 있어도 앱을 열어 둔 동안 화면 안 알림을 받으므로 함께 센다.
 */
export async function registerThisDevice({ token = "" } = {}) {
  return savePushToken(token);
}

async function fcmToken() {
  if (!FIREBASE_ENABLED || !VAPID_KEY) return "";
  try {
    const { getMessaging, getToken, isSupported } = await import("firebase/messaging");
    if (isSupported && !(await isSupported())) return "";
    const { initializeApp, getApps } = await import("firebase/app");
    const app = getApps().find((item) => item.name === "battlelingo-app") || initializeApp(FIREBASE_CONFIG, "battlelingo-app");
    const messaging = getMessaging(app);
    const registration = await ensureServiceWorker();
    return await getToken(messaging, { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration || undefined });
  } catch (error) {
    console.warn("[push] FCM 토큰 발급 실패:", error?.message || error);
    return "";
  }
}

/* ------------------------------------------------------------------ *
 * 켜기 / 끄기 / 테스트
 * ------------------------------------------------------------------ */

/** 브라우저 권한을 요청하고 서비스워커·구독 토큰까지 준비한다. */
export async function enableNotifications() {
  if (!notificationsSupported()) {
    throw new Error("이 브라우저는 알림을 지원하지 않습니다. 크롬·엣지·삼성 인터넷에서 켜 주세요.");
  }
  let permission = Notification.permission;
  if (permission === "default") permission = await Notification.requestPermission();
  if (permission !== "granted") {
    updateNotifyPrefs({ denied: permission === "denied" });
    throw new Error(
      permission === "denied"
        ? "브라우저가 알림을 차단하고 있습니다. 주소창 왼쪽 자물쇠(⋮) → 알림 → 허용으로 바꾼 뒤 다시 켜 주세요."
        : "알림 권한이 허용되지 않았습니다.",
    );
  }
  updateNotifyPrefs({ denied: false });
  await ensureServiceWorker();
  const token = await fcmToken();
  await savePushToken(token);
  return { token, fcm: Boolean(token) };
}

/** 두 알림을 모두 끄면 구독 기기 목록에서도 이 기기를 뺀다(권한은 브라우저가 관리). */
export async function disableNotifications() {
  await removePushTokens();
}

/** 지금 이 기기에서 테스트 알림을 띄운다(대회 알림 미리보기). */
export async function showTestNotification(kind = "tournament", tournament = null) {
  if (permissionState() !== "granted") throw new Error("먼저 알림을 켜 주세요.");
  const lead = getNotifyPrefs().leads?.[0] ?? 10;
  const sample =
    kind === "notice"
      ? announcementNotification({ id: "test", title: "테스트 공지", body: "새 공지가 올라오면 이렇게 알려 드립니다." })
      : tournamentNotification(tournament || { id: "test", name: "배틀링고 대회" }, lead);
  const shown = await showOsNotification({ ...sample, tag: `bl-test-${kind}` });
  if (!shown) throw new Error("알림을 표시하지 못했습니다. 브라우저 알림 권한을 확인해 주세요.");
  return sample;
}
