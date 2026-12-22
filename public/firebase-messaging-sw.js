// [참고] 앱이 실제로 등록하는 서비스워커는 public/sw.js 하나다(설치·캐시·원격 웹 푸시 push 이벤트 모두 처리).
// 이 파일은 나중에 FCM HTTP v1(service account) 발송 서버를 붙일 때를 위한 예비 사본이며 현재 등록되지 않는다.
// Firebase Cloud Messaging 백그라운드 서비스워커.
// 배틀링고 GitHub 배포판 전용 Firebase 프로젝트(battlelingo-app-gh)의 공개 웹 설정을 쓴다.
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
  const title = payload?.notification?.title || "배틀링고";
  const body = payload?.notification?.body || "새 소식이 도착했습니다.";
  self.registration.showNotification(title, {
    body,
    icon: new URL("./icons/icon-192.png", self.location.href).href,
    badge: new URL("./icons/icon-192.png", self.location.href).href,
    data: payload?.data || {},
  });
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification?.data?.url || new URL("./", self.location.href).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const existing = list.find((client) => client.url.includes(new URL("./", self.location.href).pathname));
      if (existing) return existing.focus();
      return self.clients.openWindow(target);
    }),
  );
});
