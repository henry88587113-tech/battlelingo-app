// GitHub Pages 하위 경로(/battlelingo-app/)를 고려한 앱 경로 도우미.
// 라우터 내부 이동은 basepath 를 쓰지만, 인증처럼 브라우저를 통째로 다시 여는 이동은
// 직접 URL 을 만들어야 하므로 여기서 한 번만 접두사를 붙인다.
export const BASE_PATH = (import.meta.env?.BASE_URL || "/").replace(/\/$/, "");

export function appPath(path = "/") {
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${BASE_PATH}${clean}` || "/";
}

export function appUrl(path = "/") {
  if (typeof window === "undefined") return appPath(path);
  return new URL(appPath(path), window.location.origin).href;
}
