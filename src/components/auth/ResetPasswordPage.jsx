import { Link } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, Lock } from "lucide-react";
import { useEffect, useState } from "react";
import { appPath } from "@/lib/basePath";
import { base44 } from "@/api/base44Client";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthError, SubmitButton } from "@/components/auth/parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// The /reset-password page. Firebase's reset email links here with ?mode=resetPassword&oobCode=…
// (handleCodeInApp). The older local flow linked with ?token=, which is still accepted.
export function ResetPasswordPage() {
  // Read raw: the router's search parser would turn an all-digit token into a number.
  const params = new URLSearchParams(window.location.search);
  const oobCode = params.get("oobCode");
  const token = params.get("token");
  const code = oobCode || token;
  const mode = params.get("mode");
  const wrongMode = Boolean(mode && mode !== "resetPassword");

  const [email, setEmail] = useState(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  // Firebase 링크는 코드가 살아 있는지 먼저 확인해 준다(만료·사용됨이면 바로 알려 준다).
  useEffect(() => {
    if (!oobCode || wrongMode) return;
    let cancelled = false;
    base44.auth
      .verifyResetCode(oobCode)
      .then((result) => {
        if (!cancelled) setEmail(result?.email || null);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || "This password reset link is invalid or has expired.");
      });
    return () => {
      cancelled = true;
    };
  }, [oobCode, wrongMode]);

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    setBusy(true);
    try {
      await base44.auth.resetPassword({ resetToken: token, oobCode, newPassword: password });
      setDone(true);
      setBusy(false);
    } catch (err) {
      setError(err.message || "Failed to reset password");
      setBusy(false);
    }
  }

  if (!code || wrongMode) {
    return (
      <AuthLayout
        icon={AlertTriangle}
        title="Invalid reset link"
        subtitle="This password reset link is missing or invalid"
        footer={
          <Link to="/forgot-password" className="font-medium text-primary hover:underline">
            Request a new link
          </Link>
        }
      >
        <p className="text-center text-sm text-foreground">The link you used appears to be incomplete. Please request a new password reset email.</p>
      </AuthLayout>
    );
  }

  if (done) {
    return (
      <AuthLayout icon={CheckCircle2} title="Password changed" subtitle="You can sign in with your new password">
        <Link
          to="/login"
          className="inline-flex h-12 w-full items-center justify-center rounded-md bg-primary text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Back to log in
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout icon={Lock} title="New password" subtitle={email ? `Set a new password for ${email}` : "Enter your new password below"}>
      <AuthError>{error}</AuthError>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="reset-password">New password</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="reset-password" type="password" autoComplete="new-password" autoFocus placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} className="h-12 pl-10" minLength={6} required />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="reset-confirm">Confirm password</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="reset-confirm" type="password" autoComplete="new-password" placeholder="••••••••" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="h-12 pl-10" minLength={6} required />
          </div>
        </div>
        <SubmitButton busy={busy} busyLabel="Resetting...">
          Reset password
        </SubmitButton>
      </form>
    </AuthLayout>
  );
}
