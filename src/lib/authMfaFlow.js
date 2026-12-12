import { base44 } from "@/api/base44Client";

// 정적 배포판(GitHub Pages) 로그인 경로.
//
// 운영 Base44 앱은 /api/apps/<id>/auth/... 라우트로 소셜 로그인과 MFA 를 처리했지만,
// 이 배포판에는 그 서버가 없다. 그래서 여기서는 Firebase Authentication 만 쓴다.
//   - Continue with Google  → GoogleAuthProvider + signInWithPopup(팝업 차단 시 redirect 폴백)
//   - 이메일·비밀번호        → signInWithEmailAndPassword
//   - 회원가입              → createUserWithEmailAndPassword
//   - 비밀번호 찾기          → sendPasswordResetEmail
// MFA(2단계 인증)는 Firebase 설정에 없으므로 이 배포판에서는 쓰지 않는다.

export class MfaError extends Error {
  constructor(message, status, retryAfter) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
  }

  get mustSignInAgain() {
    return this.status === 401;
  }
}

const MFA_UNAVAILABLE =
  "Two-factor authentication isn't available on this deployment. Please sign in with Google or your email and password.";

// 이 배포판의 로그인 방식. 예전에는 /api/apps/public/login-info/by-id/<id> 를 불러왔다.
export async function loadSignInOptions() {
  return {
    name: "배틀링고",
    auth_config: {
      mfa_policy: "optional",
      sign_in_methods: { email_password: true, google: true },
      enable_google_login: true,
      enable_email_password_login: true,
    },
  };
}

// provider: "google" (그 밖의 제공업체는 Firebase 쪽 설정에 있을 때만 동작한다).
// 성공하면 returnTo 로 페이지를 새로 열어 세션을 다시 읽게 한다.
export async function signInWithProvider(provider, returnTo) {
  return base44.auth.loginWithProvider(provider, returnTo);
}

// 로그인 뒤 이동. 팝업으로 시작한 흐름이면 결과를 연 창에 넘기고 닫는다.
export function finishSignIn(accessToken, returnTo) {
  if (accessToken) base44.auth.setToken(accessToken);
  if (typeof window === "undefined") return;
  if (new URLSearchParams(window.location.search).get("popup") === "1" && window.opener) {
    window.opener.postMessage({ access_token: accessToken }, window.location.origin);
    window.close();
    return;
  }
  window.location.href = returnTo || "/";
}

// Firebase 로그인에는 앱 자체 MFA 단계가 없다. /mfa 로 돌아온 경우는 바로 넘긴다.
export async function resumeMfa() {
  return null;
}

function unavailable() {
  throw new MfaError(MFA_UNAVAILABLE, 404);
}

// /mfa 페이지가 기대하는 표면만 유지한다(모든 호출이 안내 메시지로 끝난다).
export function mfaSession() {
  return {
    verify: unavailable,
    sendSignInCode: unavailable,
    setupAuthenticator: unavailable,
    confirmAuthenticator: unavailable,
    sendPhoneCode: unavailable,
    confirmPhone: unavailable,
    status: unavailable,
    sendProofCode: unavailable,
    removeMethod: unavailable,
    forgetDevices: unavailable,
  };
}

// 비밀번호로 2단계 인증 설정 화면을 여는 경로 — 이 배포판에서는 지원하지 않는다.
export function signInToManageMfa() {
  return unavailable();
}
