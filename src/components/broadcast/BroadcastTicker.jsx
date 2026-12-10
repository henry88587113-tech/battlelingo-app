import { Mic } from "lucide-react";

export default function BroadcastTicker({ model }) {
  const text = model.ticker.join("   ·   ");
  return (
    <div className="flex h-[52px] shrink-0 items-center gap-3 rounded-2xl border border-white/10 bg-black/50 px-3">
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-violet-600 px-4 py-1.5 font-display text-[15px] font-bold text-white shadow-[0_0_26px_-10px_rgba(139,92,246,0.95)]">
        <Mic className="h-4 w-4" /> 실시간 해설
      </span>
      <div className="relative flex-1 overflow-hidden">
        <div className="flex w-max animate-[ticker_35s_linear_infinite] gap-16 whitespace-nowrap text-[16px] text-slate-300">
          <span>{text}</span>
          <span aria-hidden="true">{text}</span>
        </div>
      </div>
    </div>
  );
}