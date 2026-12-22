// Firebase 웹 앱 설정 (공개 값). GitHub Pages 정적 배포판은 서버가 없으므로
// 비밀 키가 아니라 Firebase 콘솔이 공개해도 되는 웹 앱 설정만 담는다.
//
// 새 Firebase 프로젝트(배틀링고 GitHub 배포 전용, 운영 battlelingo-7f5e1 / battle-lingo-v5와 분리)를
// 연결하면 아래 값이 채워지고, 연결 전에는 자동으로 localStorage 모드로 동작한다.
//
// 우선순위: 빌드 환경변수(VITE_FB_*) > 아래 상수.

const FALLBACK = {
  apiKey: "AIzaSyC8pjfIjxip0xc-PY9Dl-HSU4YHv-raXGM",
  authDomain: "battlelingo-app-gh.firebaseapp.com",
  databaseURL: "",
  projectId: "battlelingo-app-gh",
  storageBucket: "battlelingo-app-gh.firebasestorage.app",
  messagingSenderId: "721168753529",
  appId: "1:721168753529:web:8f6dd957d3361f78b645a8",
  measurementId: "",
};

const env = typeof import.meta !== "undefined" && import.meta.env ? import.meta.env : {};

export const FIREBASE_CONFIG = {
  apiKey: env.VITE_FB_API_KEY || FALLBACK.apiKey,
  authDomain: env.VITE_FB_AUTH_DOMAIN || (FALLBACK.projectId ? `${FALLBACK.projectId}.firebaseapp.com` : ""),
  databaseURL: env.VITE_FB_DATABASE_URL || FALLBACK.databaseURL,
  projectId: env.VITE_FB_PROJECT_ID || FALLBACK.projectId,
  storageBucket: env.VITE_FB_STORAGE_BUCKET || FALLBACK.storageBucket,
  messagingSenderId: env.VITE_FB_SENDER_ID || FALLBACK.messagingSenderId,
  appId: env.VITE_FB_APP_ID || FALLBACK.appId,
  measurementId: env.VITE_FB_MEASUREMENT_ID || FALLBACK.measurementId,
};

// (예비) Firebase 콘솔의 FCM Web Push 인증서 키 — FCM getToken 발급은 되지만 HTTP v1 발송에는
// service account(비공개 키)가 필요하다. 현재 원격 푸시는 0원 VAPID 발송 서버(push.js)를 쓴다.
export const FCM_VAPID_KEY =
  env.VITE_FB_VAPID_KEY || "BIKjNYmNCtVTueoGYYsb-qR11YSj_3UjSjt8bYiEejgcL300_71E9WV7OUSSM5QLjDvxv6-Hh47Y0LtsEFUlrXM";

export const FIREBASE_ENABLED = Boolean(FIREBASE_CONFIG.projectId && FIREBASE_CONFIG.apiKey);

// 운영진(관리자) 계정 이메일. 소유자 계정은 항상 관리자 권한을 받는다.
export const OWNER_EMAILS = ["henry88587113@gmail.com", "henry7113@gmail.com"];

// 앱 표시 정보
export const APP_NAME = "배틀링고";
export const APP_ID = "battlelingo-app";
