// inAppBrowser.js — 앱 안 브라우저(WhatsApp·카카오톡·인스타·라인·텔레그램 등) 감지와
// "Chrome으로 열기 / 링크 복사" 주소 만들기. (index.html 부팅 화면에도 같은 정규식이 들어 있다)
export const IN_APP_UA = /WhatsApp|KAKAOTALK|Instagram|FBAN|FBAV|Line\/|NAVER\(|DaumApps|Telegram|MicroMessenger|TikTok|musical_ly|Snapchat|Twitter/i;

export function isInAppBrowser(ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "") {
  return IN_APP_UA.test(String(ua || ""));
}

export function inAppBrowserName(ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "") {
  const text = String(ua || "");
  if (/WhatsApp/i.test(text)) return "WhatsApp";
  if (/KAKAOTALK/i.test(text)) return "카카오톡";
  if (/Instagram/i.test(text)) return "Instagram";
  if (/Line\//i.test(text)) return "LINE";
  if (/Telegram/i.test(text)) return "Telegram";
  if (/MicroMessenger/i.test(text)) return "WeChat";
  if (/NAVER\(|DaumApps/i.test(text)) return "네이버/다음";
  if (/TikTok|musical_ly/i.test(text)) return "TikTok";
  return isInAppBrowser(text) ? "앱" : "";
}

// Android: intent://...;package=com.android.chrome;S.browser_fallback_url=...;end
// iOS: googlechromes://... (Chrome 앱이 있으면 열고, 없으면 Safari 가 처리)
export function chromeOpenUrl(url = typeof location !== "undefined" ? location.href : "", ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "") {
  try {
    if (/Android/i.test(ua)) {
      const u = new URL(url);
      return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(":", "")};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`;
    }
    if (/iPhone|iPad|iPod/i.test(ua)) {
      const u = new URL(url);
      return `googlechromes://${u.host}${u.pathname}${u.search}`;
    }
  } catch {
    /* URL 파싱 실패 → 원래 주소 */
  }
  return url;
}
