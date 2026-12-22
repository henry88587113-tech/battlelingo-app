// 배틀링고 서비스워커 — 설치(PWA)와 알림을 한 워커가 맡는다.
//  · fetch: 캐시하지 않고 항상 최신 배포본을 그대로 통과시킨다(경기 중 옛 번들이 물리지 않게).
//  · notificationclick: 열려 있는 앱 탭이 있으면 그 탭을 알림의 주소로 옮겨 준다.
//  · FCM: 발송 서버가 생기면 백그라운드 메시지도 표시한다(무료 Spark 에는 발송 서버가 없음).
// 2026-12-22 야간 전면수리 배포 — 워커 내용이 바뀌어 기존 설치 기기도 새 워커로 갱신된다.
const SW_VERSION = "2026-12-22-night-fix.1";
self.SW_VERSION = SW_VERSION;
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// Firebase Cloud Messaging 백그라운드 수신(선택). 스크립트를 못 불러와도 워커 설치는 계속된다.
try {
  importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
  importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js");
  firebase.initializeApp({
    apiKey: "AIzaSyC8pjfIjxip0xc-PY9Dl-HSU4YHv-raXGM",
    authDomain: "battlelingo-app-gh.firebaseapp.com",
    projectId: "battlelingo-app-gh",
    storageBucket: "battlelingo-app-gh.firebasestorage.app",
    messagingSenderId: "721168753529",
    appId: "1:721168753529:web:8f6dd957d3361f78b645a8",
  });
  const messaging = firebase.messaging();
  messaging.onBackgroundMessage((payload) => {
    const title = payload?.notification?.title || payload?.data?.title || "배틀링고";
    const body = payload?.notification?.body || payload?.data?.body || "새 소식이 도착했습니다.";
    self.registration.showNotification(title, {
      body,
      icon: new URL("./icons/icon-192.png", self.location.href).href,
      badge: new URL("./icons/icon-192.png", self.location.href).href,
      data: payload?.data || {},
    });
  });
} catch (error) {
  // FCM 스크립트를 불러오지 못한 환경(오프라인 설치 등)에서도 설치·알림은 동작한다.
}

const appBase = new URL("./", self.location.href).href;

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification?.data?.url || appBase;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (list) => {
      const existing = list.find((client) => client.url.includes(new URL(appBase).pathname));
      if (!existing) return self.clients.openWindow(target);
      try {
        await existing.navigate(target);
      } catch {
        /* 이동이 막힌 탭이면 포커스만 한다 */
      }
      return existing.focus();
    }),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  event.respondWith(fetch(req, { cache: "no-store" }));
});
