import { Fragment } from "react";
import { Check, Lock } from "lucide-react";
import { STAGE_META, STAGE_STATUS, stageDayLabels } from "@/lib/tournament";
import { cn } from "@/lib/utils";

export default function PipelineTimeline({ stages = [], dense = false, thirdPlace = false }) {
  if (!stages.length) return null;
  const dayOf = stageDayLabels(stages);
  // 3·4위전 카드는 4강 라운드와 함께 만들어진다. 대진표에 있으면 단계 표시에도 보여 준다.
  const showThird = Boolean(thirdPlace) || stages.some((stage) => stage.third_place);
  const lastIndex = stages.length - 1;
  return (
    // 모바일에서는 2열로 접어 마지막 단계가 화면 밖으로 잘리지 않게 하고,
    // 넓은 화면에서만 한 줄 가로 스크롤을 쓴다(2026-12-14).
    <div className="no-scrollbar flex flex-wrap gap-1.5 pb-1 sm:flex-nowrap sm:overflow-x-auto">
      {stages.map((stage, index) => {
        const meta = STAGE_META[stage.key] || { ko: stage.key, en: stage.key };
        const status = STAGE_STATUS[stage.status] || STAGE_STATUS.LOCKED;
        const locked = stage.locked;
        const day = dayOf(stage);
        const thirdChip = showThird && stage.key === "SF";
        return (
          <Fragment key={stage.key}>
          <div
            key={stage.key}
            title={locked ? stage.lockReason : `${meta.ko} · ${status.label}${day ? ` · ${day}` : ""}`}
            className={cn(
              "relative flex-1 basis-[calc(50%-0.375rem)] rounded-xl border px-2 py-1.5 transition sm:basis-auto",
              dense ? "sm:min-w-[78px]" : "sm:min-w-[96px]",
              status.tone,
              locked && "border-white/10 bg-white/[0.02] text-slate-500",
            )}
          >
            <div className="flex items-center justify-between">
              <span className="font-display text-[9px] tabular-nums opacity-60">{index + 1}</span>
              {locked ? (
                <Lock className="h-2.5 w-2.5" />
              ) : stage.status === "CONFIRMED" ? (
                <Check className="h-3 w-3 text-emerald-300" />
              ) : (
                <span className={cn("h-1.5 w-1.5 rounded-full", stage.status === "IN_PROGRESS" ? "animate-pulse bg-amber-300" : "bg-cyan-300/70")} />
              )}
            </div>
            <p className={cn("mt-0.5 truncate font-semibold", dense ? "text-[10px]" : "text-[11px]")}>{meta.ko}</p>
            <p className="truncate text-[9px] opacity-70">{locked ? "잠김" : status.label}{day ? ` · ${day}` : ""}</p>
          </div>
          {thirdChip && (
            <div
              title="4강 패자끼리 치르는 3·4위전 (4강 라운드에 함께 생성됩니다)"
              className={cn(
                "relative flex flex-1 basis-[calc(50%-0.375rem)] flex-col justify-center rounded-xl border px-2 py-1.5 sm:basis-auto",
                dense ? "sm:min-w-[78px]" : "sm:min-w-[96px]",
                "border-amber-400/30 bg-amber-400/[0.07] text-amber-100",
              )}
            >
              <p className={cn("truncate font-semibold", dense ? "text-[10px]" : "text-[11px]")}>3·4위전</p>
              <p className="truncate text-[9px] opacity-70">4강 라운드 동시</p>
            </div>
          )}
          </Fragment>
        );
      })}
    </div>
  );
}