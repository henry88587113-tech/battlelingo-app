// Full-screen card shared by the auth pages; it sets its own color tokens so it stays readable under any theme.
import { ArrowLeft } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { LanguageSwitcher } from "@/components/layout/AppShell";
import { useLang } from "@/lib/utils";

export function AuthLayout({ icon: Icon, title, subtitle, footer, topSlot, children }) {
  const [lang] = useLang();
  const ko = lang === "ko";
  return (
    <div
      className={`relative flex min-h-screen items-center justify-center bg-background px-4 text-foreground ${
        topSlot ? "pb-8 pt-16" : "py-8"
      }`}
    >
      {/* 로그인·가입 화면에서도 사이트로 돌아갈 길을 항상 보여 준다(2026-12-18 재검수). */}
      <Link
        to="/"
        className="absolute left-4 top-4 z-20 inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-sm font-semibold text-card-foreground shadow-sm transition hover:border-primary hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {ko ? "홈으로" : "Home"}
      </Link>
      <div className="absolute right-4 top-4 z-20">
        <LanguageSwitcher theme="light" />
      </div>
      <div className="w-full max-w-md">
        {/* topSlot — 로그인 화면 맨 위에 놓는 추가 카드(2027-01-01 오늘의 10초 문제). 없으면 아무것도 그리지 않는다. */}
        {topSlot ? <div className="mb-6" data-testid="auth-top-slot">{topSlot}</div> : null}
        <div className="mb-8 text-center">
          <div className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-primary">
            <Icon className="h-7 w-7 text-primary-foreground" aria-hidden="true" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-2 text-muted-foreground">{subtitle}</p>}
        </div>
        <div className="rounded-2xl border border-border bg-card p-8 text-card-foreground shadow-sm">{children}</div>
        {footer && <p className="mt-6 text-center text-sm text-muted-foreground">{footer}</p>}
      </div>
    </div>
  );
}
