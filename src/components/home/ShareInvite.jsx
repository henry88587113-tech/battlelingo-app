import { Link2, Sparkles } from "lucide-react";
import ShareButton from "@/components/share/ShareButton";

// 메인 홈 — 히어로 바로 아래에 두는 공유 유도 띠.
export default function ShareInvite() {
  return (
    <section className="relative overflow-hidden rounded-2xl border border-cyan-400/25 bg-gradient-to-r from-cyan-500/[0.12] via-white/[0.03] to-violet-500/[0.12] p-4 sm:flex sm:items-center sm:gap-4 sm:p-5">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-cyan-400/10 blur-2xl"
      />
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-cyan-400/30 bg-cyan-400/10 text-cyan-200">
          <Link2 className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="font-display text-[10px] font-semibold uppercase tracking-[0.22em] text-cyan-300/80">
            Invite &amp; Share
          </p>
          <h2 className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-sm font-semibold text-white sm:text-base">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
            친구에게 배틀링고를 알려 주세요
          </h2>
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">3명만 모이면 3:3 배틀 · 링크 하나로 바로 입장</p>
        </div>
      </div>
      <div className="mt-3 sm:ml-auto sm:mt-0">
        {/* 모바일에서는 폭을 꽉 채우지 않고 왼쪽에 붙인다 — 오른쪽 아래 플로팅 버튼과 겹치지 않게(2026-12-17 #37758). */}
        <ShareButton label="공유하기" tone="solid" size="md" className="sm:w-auto" />
      </div>
    </section>
  );
}
