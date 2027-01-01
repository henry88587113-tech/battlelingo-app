import { Lock, LogIn, Mail } from "lucide-react";
import { useState } from "react";
import { AuthLayout } from "@/components/auth/AuthLayout";
import InstantQuiz from "@/components/quiz/InstantQuiz";
import { AuthError, AuthLink, GoogleButton, OrDivider, SubmitButton } from "@/components/auth/parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MfaFlow } from "@/components/auth/MfaFlow";
import { MfaScreen } from "@/components/auth/MfaParts";
import { useLang } from "@/lib/utils";
import { loginWithMfa } from "@/lib/authMfa";
import { safeReturnTo } from "@/lib/authReturnTo";

// The /login page. ?returnTo= (or the platform's ?from_url=) is where the visitor
// goes after signing in — the login gate and the MCP consent page send people here with it.
export function LoginPage() {
  const returnTo = safeReturnTo();
  // 한국어 UI에서는 로그인 폼도 한국어로 보여 준다(2026-12-14 재검수).
  const [lang] = useLang();
  const ko = lang === "ko";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mfaChallenge, setMfaChallenge] = useState(null);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const result = await loginWithMfa(email, password);
      if (result.mfa_required) {
        setMfaChallenge(result);
        return;
      }
      // A hard redirect: the app re-initializes with the new session.
      window.location.href = returnTo;
    } catch (err) {
      setError(err.message || (ko ? "이메일 또는 비밀번호가 올바르지 않습니다." : "Invalid email or password"));
      setBusy(false);
    }
  }

  // The second sign-in step (authenticator app or text message) replaces the whole page.
  if (mfaChallenge) return <MfaScreen><MfaFlow challenge={mfaChallenge} returnTo={returnTo} /></MfaScreen>;

  // 2027-01-01 ⚡ 오늘의 10초 문제 — 로그인 화면 맨 위에서도 로그인 없이 1문제 먼저(topSlot).
  //   [점수 저장·로그인 ↓] 을 누르면 아래 로그인 입력칸으로 부드럽게 내려간다(기존 로그인 그대로).
  return (
    <AuthLayout
      icon={LogIn}
      title={ko ? "다시 오신 것을 환영합니다" : "Welcome back"}
      subtitle={ko ? "계정에 로그인하세요" : "Log in to your account"}
      topSlot={<InstantQuiz variant="login" />}
    >
      <GoogleButton returnTo={returnTo} onError={setError} />
      <OrDivider />
      <AuthError>{error}</AuthError>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="login-email">{ko ? "이메일" : "Email"}</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="login-email" type="email" autoComplete="email" autoFocus placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className="h-12 pl-10" required />
          </div>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="login-password">{ko ? "비밀번호" : "Password"}</Label>
            <AuthLink to="/forgot-password" returnTo={returnTo} className="text-xs text-primary hover:underline">
              {ko ? "비밀번호를 잊으셨나요?" : "Forgot password?"}
            </AuthLink>
          </div>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="login-password" type="password" autoComplete="current-password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} className="h-12 pl-10" required />
          </div>
        </div>
        <SubmitButton busy={busy} busyLabel={ko ? "로그인 중…" : "Logging in..."}>
          {ko ? "로그인" : "Log in"}
        </SubmitButton>
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        {ko ? "계정이 없으신가요?" : "Don't have an account?"}{" "}
        <AuthLink to="/register" returnTo={returnTo}>
          {ko ? "회원가입" : "Create one"}
        </AuthLink>
      </p>
    </AuthLayout>
  );
}