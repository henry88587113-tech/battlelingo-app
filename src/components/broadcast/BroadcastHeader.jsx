import { Eye, MessageSquare } from "lucide-react";

export default function BroadcastHeader({ model }) {
  return (
    <header className="grid h-[72px] shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-4 rounded-2xl border border-cyan-400/20 bg-[rgba(10,18,40,0.85)] px-5 shadow-[0_0_50px_-26px_rgba(34,211,238,0.9)]">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-violet-400 via-violet-600 to-indigo-700 text-white shadow-[0_0_26px_-6px_rgba(139,92,246,0.95)]">
          <MessageSquare className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="font-display text-[23px] font-bold leading-none tracking-[0.02em] text-white">BattleLingo</p>
          <p className="mt-1 truncate text-[15px] leading-none text-slate-400">배틀링고 E스포츠 한국어 대회</p>
        </div>
      </div>

      <div className="flex items-center gap-3 rounded-full border border-white/15 bg-white/[0.05] px-6 py-2 shadow-[inset_0_0_20px_-12px_rgba(34,211,238,0.9)]">
        <span className="font-display text-[16px] font-semibold text-slate-300">
          팀전 {model.mode.replace("v", ":")}
        </span>
        <span className="h-4 w-px bg-white/15" />
        <span className="font-display text-[16px] font-semibold text-slate-300">{model.stage}</span>
        <span className="h-4 w-px bg-white/15" />
        <span className="font-display text-[16px] font-bold text-white">
          GAME {model.round} / {model.total}
        </span>
      </div>

      <div className="flex items-center justify-end gap-3">
        {model.finished ? (
          <span className="inline-flex items-center gap-2 rounded-full border border-amber-300/45 bg-amber-400/15 px-3.5 py-1.5 font-display text-[15px] font-bold tracking-[0.12em] text-amber-200">
            <span className="h-2 w-2 rounded-full bg-amber-300" /> 종료 · FINISHED
          </span>
        ) : (
          <span className="inline-flex items-center gap-2 rounded-full bg-rose-600 px-3.5 py-1.5 font-display text-[15px] font-bold tracking-[0.12em] text-white shadow-[0_0_26px_-8px_rgba(244,63,94,0.95)]">
            <span className="h-2 w-2 animate-pulse rounded-full bg-white" /> LIVE
          </span>
        )}
        <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/40 px-3.5 py-1.5 font-display text-[15px] tabular-nums text-slate-200">
          <Eye className="h-4 w-4 text-slate-400" /> {model.viewers.toLocaleString("en-US")}
        </span>
      </div>
    </header>
  );
}