/**
 * push.js — 공지사항·게임 시작 전 웹 푸시 알림 기반.
 *
 * 정적 배포판에는 보내는 서버가 없으므로 두 가지를 함께 둔다.
 *   1) 브라우저 알림(Notification + 서비스워커): 권한을 받고, 지금 바로 테스트 알림을 띄운다.
 *   2) FCM 구독 등록: VAPID 키가 설정되어 있으면 FCM 토큰을 받아 Firestore `PushToken` 에 저장한다.
 *      이후 Firebase 콘솔/서버(Cloud Functions·관리자 도구)에서 토큰으로 실제 발송할 수 있다.
 */
import { base44 } from "@/api/base44Client";
import { FIREBASE_CONFIG, FIREBASE_ENABLED, FCM_VAPID_KEY } from "@/config/firebase";

const FLAG_KEY = "bl.push.enabled.v1";
const VAPID_KEY = FCM_VAPID_KEY || "";

export const PUSH_TOPICS = [
  { id: "notice", label: "공지사항", desc: "새 공지가 올라오면 알려 줍니다." },
  { id: "game-start", label: "게임 시작", desc: "참가한 매치룸·대회 경기가 시작되기 전에 알려 줍니다." },
];

export function pushSupported() {
  return typeof window !== "undefined" && "Notification" in window && "serviceWorker" in navigator;
}

export function notificationPermission() {
  if (!pushSupported()) return "unsupported";
  return Notification.permission;
}

export function pushEnabled() {
  try {
    return localStorage.getItem(FLAG_KEY) === "1" && notificationPermission() === "granted";
  } catch {
    return false;
  }
}

async function registerWorker() {
  const base = (import.meta.env?.BASE_URL || "/").replace(/\/$/, "");
  // VAPID 키가 있으면 FCM 전용 서비스워커를, 없으면 설치 안내용 최소 워커를 쓴다.
  const file = VAPID_KEY ? "/firebase-messaging-sw.js" : "/sw.js";
  try {
    return await navigator.serviceWorker.register(`${base}${file}`);
  } catch {
    try {
      return await navigator.serviceWorker.register(`${base}/sw.js`);
    } catch {
      return null;
    }
  }
}

async function saveToken(token) {
  const session = JSON.parse(localStorage.getItem("bl.session.v1") || "null");
  if (!session?.userId) return null;
  try {
    const existing = await base44.entities.PushToken.filter({ token });
    if (existing?.length) return existing[0];
    return await base44.entities.PushToken.create({
      token: token || `local-${session.userId}`,
      uid: session.userId,
      email: session.email || null,
      topics: ["notice", "game-start"],
      platform: "web",
      project: FIREBASE_CONFIG.projectId || "local",
    });
  } catch (error) {
    console.warn("[push] 구독 저장 실패:", error?.message || error);
    return null;
  }
}

async function removeToken() {
  const session = JSON.parse(localStorage.getItem("bl.session.v1") || "null");
  if (!session?.userId) return;
  try {
    await base44.entities.PushToken.deleteMany({ uid: session.userId });
  } catch {
    /* noop */
  }
}

async function fcmToken() {
  if (!FIREBASE_ENABLED || !VAPID_KEY) return "";
  try {
    const { getMessaging, getToken, isSupported } = await import("firebase/messaging");
    if (isSupported && !(await isSupported())) return "";
    const { initializeApp, getApps } = await import("firebase/app");
    const app = getApps().find((a) => a.name === "battlelingo-app") || initializeApp(FIREBASE_CONFIG, "battlelingo-app");
    const messaging = getMessaging(app);
    const registration = await registerWorker();
    return await getToken(messaging, { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration || undefined });
  } catch (error) {
    console.warn("[push] FCM 토큰 발급 실패:", error?.message || error);
    return "";
  }
}

export async function enablePush() {
  if (!pushSupported()) throw new Error("이 브라우저는 알림을 지원하지 않습니다.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("알림 권한이 허용되지 않았습니다. 브라우저 설정에서 허용해 주세요.");
  await registerWorker();
  const token = await fcmToken();
  await saveToken(token);
  try {
    localStorage.setItem(FLAG_KEY, "1");
  } catch {
    /* noop */
  }
  return { token, fcm: Boolean(token) };
}

export async function disablePush() {
  try {
    localStorage.setItem(FLAG_KEY, "0");
  } catch {
    /* noop */
  }
  await removeToken();
}

/** 지금 이 기기에서 테스트 알림을 띄운다(게임 시작 알림 미리보기). */
export async function showTestNotification() {
  if (!pushSupported()) throw new Error("이 브라우저는 알림을 지원하지 않습니다.");
  if (Notification.permission !== "granted") throw new Error("먼저 알림을 켜 주세요.");
  const registration = (await navigator.serviceWorker.getRegistration()) || (await registerWorker());
  if (!registration) throw new Error("알림 서비스워커를 준비하지 못했습니다.");
  await registration.showNotification("배틀링고 · 게임 시작 1분 전", {
    body: "곧 경기가 시작됩니다. 준비 버튼을 눌러 입장해 주세요.",
    icon: `${(import.meta.env?.BASE_URL || "/").replace(/\/$/, "")}/icons/icon-192.png`,
    badge: `${(import.meta.env?.BASE_URL || "/").replace(/\/$/, "")}/icons/icon-192.png`,
    tag: "battlelingo-test",
    data: { url: (import.meta.env?.BASE_URL || "/") },
  });
  return true;
}
