/**
 * push.js — 공지·대회 시작 알림(웹 푸시) 엔진.
 *
 * 알림은 세 겹으로 둔다.
 *   1) 브라우저 알림 권한 + 서비스워커 `showNotification` — 앱/탭을 열어 둔 기기에 즉시 뜬다.
 *   2) Firestore 실시간 구독(Announcement / PushBroadcast / Tournament) — 관리자가 공지를 올리거나
 *      `푸시 발송`을 누르면 구독 중인 클라이언트가 스스로 알림을 띄운다(useNotifyEngine).
 *   3) 원격 웹 푸시(VAPID · 표준 Web Push) — 앱이 완전히 꺼진 기기에도 도착한다.
 *      브라우저 pushManager 구독을 Firestore `fcm_tokens` 에 남기고, 0원 발송 서버
 *      younggo-voice-api /api/push (Vercel 무료 Hobby)로 보낸다. 유료 Blaze/Cloud Functions 불필요.
 */
import { base44 } from "@/api/base44Client";
import { FIREBASE_CONFIG } from "@/config/firebase";
import { BASE_PATH, appUrl } from "@/lib/basePath";

const PREFS_KEY = "bl.notify.v1";
const FIRED_KEY = "bl.notify.fired.v1";
const ICON = `${BASE_PATH}/icons/icon-192.png`;

/* ------------------------------------------------------------------ *
 * 0원 원격 웹 푸시(VAPID · 표준 Web Push) — 앱을 완전히 꺼도 도착
 * ------------------------------------------------------------------ *
 * 발송 서버: younggo-voice-api (Vercel 무료 Hobby) 의 /api/push — 4개 사이트 공용.
 *  · 브라우저는 pushManager.subscribe(applicationServerKey) 로 구독하고,
 *    구독 JSON(endpoint·p256dh·auth)을 Firestore `fcm_tokens` 에 기기별로 남긴다.
 *  · 관리자 화면이 그 구독들로 /api/push 에 POST 하면 Chrome·Edge 는 FCM 푸시 서비스
 *    (fcm/send 엔드포인트)를 거쳐, iOS 는 APNs 를 거쳐 앱이 꺼진 기기에도 표시된다.
 *  · VAPID 공개키는 누구나 보는 applicationServerKey 라 공개여도 안전하다.
 *  · 발송 비밀키(PUSH_ADMIN_SECRET)는 코드에 넣지 않는다 — 운영진이 관리자 화면에서
 *    한 번 입력하면 그 기기의 localStorage 에만 저장된다.
 *  · FCM HTTP v1(service account) 발송은 비공개 키가 필요해 클라이언트에서 못 보낸다.
 *    그래서 표준 Web Push(VAPID) 로 ₩0 에 보낸다 — Chrome 에서는 같은 FCM 전송망을 쓴다.
 */
export const REMOTE_PUSH_API = "https://younggo-voice-api.vercel.app";
export const WEB_PUSH_VAPID_PUBLIC_KEY =
  "BFlrcFECg09UnmnESRl7IbozPoNHcCOu1TcJYuWB3z83dMiMUbhKk4AJdmmX5d9auIz9kF649Q7dwMkZykm2OWA";
export const PUSH_ADMIN_SECRET_STORAGE = "bl.push.adminsecret.v1";
export const FCM_TOKENS_COLLECTION = "fcm_tokens";
const DEVICE_KEY = "bl.push.devid.v1";
const SUBSCRIBE_CHUNK = 100;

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
 * 기기 구독 — Firestore `fcm_tokens` (원격 웹 푸시 구독 JSON 포함)
 * ------------------------------------------------------------------ */

function currentSession() {
  try {
    return JSON.parse(localStorage.getItem("bl.session.v1") || "null");
  } catch {
    return null;
  }
}

// 이 브라우저(기기)를 가리키는 고정 문서 ID — 로그인 전(게스트)에도 원격 알림을 받게
// localStorage 에 남긴다. Firestore 문서 ID 에는 '/' 가 못 들어가므로 무작위 ID 를 쓴다.
function pushDeviceId() {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = `dev_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return `dev_${Date.now().toString(36)}`;
  }
}

// applicationServerKey(base64url) → Uint8Array. pushManager.subscribe 가 요구하는 형식.
export function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (String(base64String || "").length % 4)) % 4);
  const base64 = (String(base64String || "") + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

async function fetchVapidPublicKey() {
  try {
    const res = await fetch(`${REMOTE_PUSH_API}/api/push?action=vapid`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (data?.ok && typeof data.publicKey === "string" && data.publicKey.length > 40) return data.publicKey;
    }
  } catch {
    /* 오프라인이어도 아래 상수로 계속한다 */
  }
  return WEB_PUSH_VAPID_PUBLIC_KEY;
}

function sameApplicationServerKey(sub, key) {
  try {
    const current = sub?.options?.applicationServerKey;
    if (!current) return true;
    const have = new Uint8Array(current);
    const want = urlBase64ToUint8Array(key);
    if (have.length !== want.length) return false;
    for (let i = 0; i < have.length; i += 1) if (have[i] !== want[i]) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * 이 기기를 표준 Web Push(VAPID)로 구독한다.
 * · 이미 같은 키로 구독돼 있으면 그대로 재사용
 * · 다른 키(예전 Firebase 콘솔 키 등)로 만든 구독이면 해지하고 0원 발송 서버 키로 다시 만든다.
 * 반환: PushSubscription.toJSON() | null
 */
export async function subscribeRemotePush() {
  if (typeof window === "undefined" || !("PushManager" in window) || !("serviceWorker" in navigator)) return null;
  const registration = await readyRegistration();
  if (!registration?.pushManager) return null;
  const vapidKey = await fetchVapidPublicKey();
  if (!vapidKey) return null;
  let sub = await registration.pushManager.getSubscription().catch(() => null);
  if (sub && !sameApplicationServerKey(sub, vapidKey)) {
    try {
      await sub.unsubscribe();
    } catch {
      /* 해지 실패해도 새 구독 시도는 이어 간다 */
    }
    sub = null;
  }
  if (!sub) {
    sub = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidKey),
    });
  }
  return sub?.toJSON ? sub.toJSON() : sub;
}

/** 브라우저 구독을 해지한다(원격 알림 수신 중단). */
export async function unsubscribeRemotePush() {
  try {
    const registration = await ensureServiceWorker();
    const sub = await registration?.pushManager?.getSubscription?.();
    if (sub) await sub.unsubscribe();
  } catch {
    /* noop */
  }
}

async function savePushToken(subscription = null) {
  const session = currentSession();
  const prefs = getNotifyPrefs();
  const topics = [prefs.notice ? "notice" : null, prefs.tournament ? "game-start" : null].filter(Boolean);
  const endpoint = subscription?.endpoint || "";
  const value = endpoint || `local-${pushDeviceId()}`;
  const record = {
    token: value,
    endpoint,
    subscription: subscription || null,
    keys: subscription?.keys || null,
    subscribed: Boolean(endpoint),
    uid: session?.userId || null,
    email: session?.email || null,
    topics,
    platform: "web",
    transport: "webpush",
    project: FIREBASE_CONFIG.projectId || "local",
    os_permission: permissionState(),
    user_agent: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 180) : "",
    updated_at: new Date().toISOString(),
  };
  const api = base44.entities.fcm_tokens;
  try {
    if (typeof api.setMerge === "function") return await api.setMerge(pushDeviceId(), record);
    const existing = await api.filter({ token: value });
    if (existing?.length) return await api.update(existing[0].id, record);
    return await api.create({ id: pushDeviceId(), ...record });
  } catch (error) {
    console.warn("[push] 구독 저장 실패:", error?.message || error);
    return null;
  }
}

async function removePushTokens() {
  const session = currentSession();
  try {
    await base44.entities.fcm_tokens.delete(pushDeviceId());
  } catch {
    /* noop */
  }
  if (!session?.userId) return;
  try {
    await base44.entities.fcm_tokens.deleteMany({ uid: session.userId });
  } catch {
    /* noop */
  }
}

/**
 * 이 기기를 구독 기기로 남긴다(알림을 켠 기기 수의 근거).
 * OS 권한이 막혀 있어도 앱을 열어 둔 동안 화면 안 알림을 받으므로 함께 센다.
 */
export async function registerThisDevice({ token = "" } = {}) {
  return savePushToken(token ? { endpoint: token } : null);
}

/** 이미 알림을 켠 기기가 앱을 열 때 구독을 최신 상태(키·토픽)로 맞춘다. */
export async function syncRemotePushRegistration() {
  if (permissionState() !== "granted" || !notificationsOn()) return null;
  try {
    const subscription = await subscribeRemotePush();
    await savePushToken(subscription);
    return subscription;
  } catch (error) {
    console.warn("[push] 원격 구독 갱신 실패:", error?.message || error);
    return null;
  }
}

/* ------------------------------------------------------------------ *
 * 원격 푸시 발송 (관리자 화면에서만 호출)
 * ------------------------------------------------------------------ */

/** Firestore `fcm_tokens` 에서 실제 원격 구독(subscription.endpoint·keys)이 있는 기기만 돌려준다. */
export async function listRemotePushSubscriptions() {
  try {
    const page = await base44.entities.fcm_tokens.list({ sort: "-updated_at", limit: 500 });
    const rows = Array.isArray(page) ? page : page?.items || [];
    return rows.filter(
      (row) =>
        row?.subscription?.endpoint &&
        row?.subscription?.keys?.p256dh &&
        row?.subscription?.keys?.auth,
    );
  } catch (error) {
    console.warn("[push] 원격 구독 목록 조회 실패:", error?.message || error);
    return [];
  }
}

/**
 * 0원 발송 서버(younggo-voice-api /api/push)로 앱이 꺼진 기기에도 갈 원격 푸시를 보낸다.
 * - secret: 운영진 기기에만 저장된 발송 비밀키(코드·번들에 없음)
 * - 만료(404/410) 구독은 Firestore 에서 자동 정리한다.
 */
export async function sendRemotePush({ title, body = "", url = "/", tag = "", data = {}, secret = "", ttl } = {}) {
  const key = String(secret || "").trim();
  if (!key) {
    throw new Error("원격 푸시 발송 비밀키가 없습니다. 관리자 화면에서 발송 비밀키를 한 번 입력해 주세요.");
  }
  const rows = await listRemotePushSubscriptions();
  if (!rows.length) {
    return {
      ok: true,
      total: 0,
      sent: 0,
      failed: 0,
      expired: 0,
      cleaned: 0,
      expiredEndpoints: [],
      message: "원격 푸시 구독 기기가 없습니다. (앱에서 알림을 켠 기기가 아직 없음)",
    };
  }
  const icon = appUrl("/icons/icon-192.png");
  const targetUrl = /^https?:\/\//i.test(url) ? url : appUrl(url || "/");
  const summary = { ok: true, total: 0, sent: 0, failed: 0, expired: 0, cleaned: 0, expiredEndpoints: [] };

  for (let offset = 0; offset < rows.length; offset += SUBSCRIBE_CHUNK) {
    const chunk = rows.slice(offset, offset + SUBSCRIBE_CHUNK);
    const subscriptions = chunk.map((row) => row.subscription);
    let payload = null;
    try {
      const res = await fetch(`${REMOTE_PUSH_API}/api/push`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Push-Secret": key },
        body: JSON.stringify({
          title,
          body,
          url: targetUrl,
          icon,
          badge: icon,
          tag: tag || undefined,
          data,
          ttl,
          subscriptions,
        }),
      });
      payload = await res.json().catch(() => null);
      if (!res.ok || !payload?.ok) {
        throw new Error(payload?.error?.message || `원격 푸시 서버 오류 (${res.status})`);
      }
    } catch (error) {
      summary.ok = false;
      summary.failed += subscriptions.length;
      summary.error = error?.message || "원격 푸시 발송 실패";
      continue;
    }
    summary.total += Number(payload.total || subscriptions.length);
    summary.sent += Number(payload.sent || 0);
    summary.failed += Number(payload.failed || 0);
    summary.expired += Number(payload.expired || 0);
    const expiredEndpoints = Array.isArray(payload.expiredEndpoints) ? payload.expiredEndpoints : [];
    summary.expiredEndpoints.push(...expiredEndpoints);
    for (const endpoint of expiredEndpoints) {
      const row = chunk.find((item) => item?.subscription?.endpoint === endpoint);
      if (row?.id) {
        try {
          await base44.entities.fcm_tokens.delete(row.id);
          summary.cleaned += 1;
        } catch {
          /* 정리 실패는 발송 결과와 무관하다 */
        }
      }
    }
  }
  return summary;
}

/* ------------------------------------------------------------------ *
 * 켜기 / 끄기 / 테스트
 * ------------------------------------------------------------------ */

/** 브라우저 권한을 요청하고 서비스워커·원격 푸시 구독(0원 VAPID)까지 준비한다. */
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
  let subscription = null;
  let subError = "";
  try {
    subscription = await subscribeRemotePush();
  } catch (error) {
    subError = error?.message || String(error || "");
    console.warn("[push] 원격 푸시 구독 실패:", subError);
  }
  await savePushToken(subscription);
  const token = subscription?.endpoint || "";
  return { token, remote: Boolean(subscription), fcm: Boolean(subscription), subscription, subError };
}

/** 두 알림을 모두 끄면 브라우저 구독을 해지하고 구독 기기 목록에서도 이 기기를 뺀다. */
export async function disableNotifications() {
  await unsubscribeRemotePush();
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
