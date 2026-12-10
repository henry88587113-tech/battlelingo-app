import { base44 } from "@/api/base44Client";

// 정적 배포판 로그인: 이메일·비밀번호 또는 Google( Firebase 연결 시 ) 만 지원한다.
// 운영 Base44 의 MFA·소셜 라우트(/api/apps/...)는 서버가 없어 쓸 수 없다.

export async function loginWithMfa(email, password) {
  return base44.auth.loginViaEmailPassword(email, password);
}

export async function continueMfa() {
  throw new Error("정적 배포판에서는 2단계 인증을 사용할 수 없습니다.");
}

// provider: "google" | "microsoft" | "facebook" | "apple"
export async function loginWithSocial(provider, returnTo) {
  return base44.auth.loginWithProvider(provider, returnTo);
}

export function loginWithGoogle(returnTo) {
  return loginWithSocial("google", returnTo);
}
