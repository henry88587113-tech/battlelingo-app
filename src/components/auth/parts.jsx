import { Link } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { GoogleIcon } from "./GoogleIcon";
import { signInWithProvider } from "@/lib/authMfaFlow";
import { returnToSearch } from "@/lib/authReturnTo";
import { useLang } from "@/lib/utils";

// Small pieces the auth pages share.

export function AuthError({ children }) {
  if (!children) return null;
  return (
    <div role="alert" className="mb-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
      {children}
    </div>
  );
}

export function SubmitButton({ busy, busyLabel, children, ...props }) {
  return (
    <Button type="submit" className="h-12 w-full font-medium" disabled={busy} {...props}>
      {busy ? (
        <>
          <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
          {busyLabel}
        </>
      ) : (
        children
      )}
    </Button>
  );
}

export function GoogleButton({ returnTo, onError }) {
  const [busy, setBusy] = useState(false);
  const [lang] = useLang();
  const ko = lang === "ko";

  async function signIn() {
    if (busy) return;
    setBusy(true);
    try {
      // Firebase 팝업 로그인. 팝업이 막히면 리다이렉트로 넘어가고 이 페이지를 떠난다.
      await signInWithProvider("google", returnTo);
      if (!document.hidden) setBusy(false);
    } catch (err) {
      onError(err?.message || "Unable to sign in with Google");
      setBusy(false);
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      className="mb-6 h-12 w-full text-sm font-medium"
      disabled={busy}
      onClick={signIn}
    >
      {busy ? <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden="true" /> : <GoogleIcon className="mr-2 h-5 w-5" />}
      {busy ? (ko ? "Google 여는 중…" : "Opening Google...") : ko ? "Google로 계속하기" : "Continue with Google"}
    </Button>
  );
}

export function OrDivider() {
  const [lang] = useLang();
  const ko = lang === "ko";
  return (
    <div className="relative mb-6">
      <div className="absolute inset-0 flex items-center">
        <div className="w-full border-t border-border" />
      </div>
      <div className="relative flex justify-center text-xs uppercase">
        <span className="bg-card px-3 text-muted-foreground">{ko ? "또는" : "or"}</span>
      </div>
    </div>
  );
}

// A link between auth screens that carries the way back (?returnTo=) along.
export function AuthLink({ to, returnTo, className = "font-medium text-primary hover:underline", children }) {
  return (
    <Link to={to} search={returnToSearch(returnTo)} className={className}>
      {children}
    </Link>
  );
}
