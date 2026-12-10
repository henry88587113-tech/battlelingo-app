// @tanstack/react-start/server 대체 모듈 (정적 SPA). 서버 상태 코드는 화면에 영향이 없도록 무시한다.
export function getRequest() {
  let token = null;
  try {
    token = JSON.parse(localStorage.getItem("bl.session.v1") || "null")?.token || null;
  } catch {
    token = null;
  }
  const headers = new Headers();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return new Request(typeof window === "undefined" ? "http://localhost/" : window.location.href, { headers });
}

export function setResponseStatus(_status) {
  /* noop — 정적 배포판에는 응답 헤더가 없다. */
}

export function getResponseStatus() {
  return 200;
}

export function setResponseHeader() {
  /* noop */
}

export function getResponseHeader() {
  return null;
}

export function getCookie() {
  return undefined;
}

export function setCookie() {
  /* noop */
}

export default { getRequest, setResponseStatus, getResponseStatus, setResponseHeader, getResponseHeader, getCookie, setCookie };
