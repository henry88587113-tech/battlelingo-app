import { useEffect, useState } from "react";
import { ArrowRight, Check, Clock } from "lucide-react";
import { countdownText } from "@/lib/tournament";

export default function GuideStepper({ guide, onAction }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!guide) return null;
  const { steps, currentIndex, deadline } = guide;
  const current = currentIndex >= 0 ? steps[currentIndex] : null;

  return (
    <section className="panel p-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="eyebrow">My Tournament Guide</p>
          <h2 className="mt-1 text-sm font-semibold text-white">내 대회 가이드</h2>
        </div>
        <p className="text-[10px] text-slate-500">
          {steps.filter((step) => step.done).length}/{steps.length} 단계 완료
        </p>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4">
        {steps.map((step, index) => {
          const active = index === currentIndex;
          return (
            <div
              key={step.key}
              className={`rounded-lg border px-2 py-1.5 transition ${
                step.done
                  ? "border-emerald-400/30 bg-emerald-400/[0.07]"
                  : active
                    ? "border-cyan-400/50 bg-cyan-400/10"
                    : "border-white/10 bg-white/[0.02]"
              }`}
            >
              <div className="flex items-center gap-1.5">
                <span
                  className={`grid h-4 w-4 shrink-0 place-items-center rounded-full font-display text-[8px] font-bold ${
                    step.done
                      ? "bg-emerald-400/25 text-emerald-200"
                      : active
                        ? "bg-cyan-400 text-[#04101a]"
                        : "bg-white/5 text-slate-500"
                  }`}
                >
                  {step.done ? <Check className="h-2.5 w-2.5" /> : index + 1}
                </span>
                <span className={`truncate text-[11px] ${step.done ? "text-emerald-100" : active ? "text-cyan-100" : "text-slate-400"}`}>
                  {step.label}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {current ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-400/30 bg-cyan-400/[0.06] px-3.5 py-3">
          <div className="min-w-0">
            <p className="font-display text-[9px] uppercase tracking-[0.18em] text-cyan-300">지금 해야 할 일</p>
            <p className="mt-0.5 text-sm font-semibold text-white">{current.label}</p>
            <p className="mt-0.5 text-[11px] text-slate-400">{current.hint}</p>
          </div>
          <div className="flex items-center gap-2">
            {deadline && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-black/20 px-2.5 py-1.5 text-[10px] text-amber-200">
                <Clock className="h-3 w-3" /> {countdownText(deadline, now)}
              </span>
            )}
            {onAction && ["reserve_qualifier", "qualifier", "reserve_top100", "top100_match"].includes(current.key) && (
              <button
                type="button"
                onClick={onAction}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1.5 font-display text-[11px] font-semibold text-[#04101a] transition hover:bg-cyan-300"
              >
                이동 <ArrowRight className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      ) : (
        <p className="mt-3 rounded-xl border border-emerald-400/30 bg-emerald-400/[0.07] px-3.5 py-3 text-[11px] text-emerald-100">
          모든 단계가 완료되었습니다. 최종 순위와 상금은 관리자 확정 후 공개됩니다.
        </p>
      )}
    </section>
  );
}