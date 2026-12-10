import { Check } from "lucide-react";
import { STAGES, tournamentStage } from "@/lib/categories";

export default function StageStepper({ tournament, compact = false }) {
  const current = tournamentStage(tournament);
  const activeIndex = Math.max(0, STAGES.indexOf(current));

  return (
    <div className="panel no-scrollbar overflow-x-auto p-3">
      <div className="flex min-w-max items-center gap-1">
        {STAGES.map((stage, index) => {
          const done = index < activeIndex;
          const active = index === activeIndex;
          return (
            <div key={stage} className="flex items-center gap-1">
              {index > 0 && (
                <span className={`h-px w-4 ${done || active ? "bg-cyan-400/50" : "bg-white/10"}`} />
              )}
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 ${compact ? "py-0.5 text-[10px]" : "py-1 text-[11px]"} ${
                  active
                    ? "border-cyan-400/60 bg-cyan-400/15 font-semibold text-cyan-100 shadow-[0_0_20px_-6px_rgba(34,211,238,0.9)]"
                    : done
                      ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200/90"
                      : "border-white/10 bg-white/[0.03] text-slate-500"
                }`}
              >
                {done && <Check className="h-3 w-3" />}
                {stage}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}