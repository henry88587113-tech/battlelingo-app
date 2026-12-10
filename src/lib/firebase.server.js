// Firebase Web SDK 공개 설정. 정적 배포판은 서버가 없으므로 브라우저가 이 값을 그대로 쓴다.
// 새 Firebase 프로젝트(배틀링고 GitHub 배포 전용)의 웹 앱 설정이며, 모두 공개 값이다.
import { FIREBASE_CONFIG } from "@/config/firebase";

export function firebaseWebConfig() {
  return {
    apiKey: FIREBASE_CONFIG.apiKey,
    authDomain: FIREBASE_CONFIG.authDomain,
    databaseURL: FIREBASE_CONFIG.databaseURL,
    projectId: FIREBASE_CONFIG.projectId,
    storageBucket: FIREBASE_CONFIG.storageBucket,
    messagingSenderId: FIREBASE_CONFIG.messagingSenderId,
    appId: FIREBASE_CONFIG.appId,
  };
}
