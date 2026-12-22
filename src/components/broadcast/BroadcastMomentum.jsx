import { momentumOf } from "@/lib/broadcastGold";

// 상단 스코어보드 아래 — 양 팀 점수·정답률·콤보로 계산한 실시간 승률(모멘텀) 게이지.
export default function BroadcastMomentum({ model }) {
  const momentum = momentumOf(model);
  const clean = (label) => {
    const value = String(label || "").trim();
    return ["RED TEAM", "BLUE TEAM", "RED", "BLUE"].includes(value) ? "" : value;
  };
  const redLabel = clean(model?.red?.label);
  const blueLabel = clean(model?.blue?.label);

  return (
    <div className="bt-gold flex h-[56px] shrink-0 flex-col justify-center gap-1.5 px-4">
      <div className="flex items-center justify-between gap-3 text-[13px] leading-none">
        <span className="min-w-0 truncate font-display font-bold tracking-[0.06em] text-rose-300">
          RED {redLabel && <span data-no-i18n className="text-white/90">{redLabel}</span>}{" "}
          <span className="text-[16px] font-black tabular-nums text-rose-200">{momentum.red}%</span>
        </span>
        <span className="shrink-0 font-display text-[10px] font-semibold uppercase tracking-[0.3em] text-amber-200/70">
          {model.language === "en" ? "LIVE WIN PROBABILITY · MOMENTUM" : "실시간 승률 · MOMENTUM"}
        </span>
        <span className="min-w-0 truncate text-right font-display font-bold tracking-[0.06em] text-sky-300">
          <span className="text-[16px] font-black tabular-nums text-sky-200">{momentum.blue}%</span>{" "}
          {blueLabel && <span data-no-i18n className="text-white/90">{blueLabel}</span>} BLUE
        </span>
      </div>

      <div className="relative h-[15px] w-full overflow-hidden rounded-full border border-amber-200/25 bg-black/70">
        <div
          className="absolute inset-y-0 left-0 bg-gradient-to-r from-rose-700 via-rose-500 to-rose-400 transition-[width] duration-700 ease-out"
          style={{ width: `${momentum.red}%` }}
        />
        <div
          className="absolute inset-y-0 right-0 bg-gradient-to-l from-blue-600 via-blue-500 to-sky-400 transition-[width] duration-700 ease-out"
          style={{ width: `${momentum.blue}%` }}
        />
        <div
          className="absolute inset-y-0 w-[3px] -translate-x-1/2 bg-amber-100 shadow-[0_0_16px_rgba(253,230,138,1)] transition-[left] duration-700 ease-out"
          style={{ left: `${momentum.red}%` }}
        />
        <span className="pointer-events-none absolute inset-x-0 top-0 h-1/2 rounded-t-full bg-white/10" />
      </div>
    </div>
  );
}
