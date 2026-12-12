// 설치 버튼이 부르는 단일 진입점.
// 브라우저 설치창(beforeinstallprompt)이 있으면 그 창을 띄우고, 사용자가 '설치'를
// 수락하면 "📲 앱을 설치 중입니다..." → "✅ 설치 완료!" 로 이어지는 공용 안내를 보여 준다.
// 설치창이 없는 환경(카톡·네이버·인스타 인앱, 삼성인터넷, iOS Safari, 이미 설치됨)에서도
// 그 브라우저에 맞는 안내가 반드시 뜬다 — 버튼이 무반응이 되지 않는다.
export function startInstall(lang) {
  if (typeof window === "undefined") return false;
  const ux = window.InstallUX;
  if (!ux) return false;
  try {
    ux.setLang(lang || document.documentElement.lang || navigator.language || "ko");
    ux.start();
    return true;
  } catch {
    return false;
  }
}
