import { Crown, Trophy } from "lucide-react";

export default function ChampionBanner({ champion, prize, runnerUp }) {
  if (!champion) return null;
  return (
    <div className="relative overflow-hidden rounded-2xl border border-amber-400/40 bg-gradient-to-r from-amber-400/20 via-amber-300/5 to-transparent px-5 py-4">
      <div className="pointer-events-none absolute -right-10 -top-14 h-36 w-36 rounded-full bg-amber-400/20 blur-3xl" />
      <div className="relative flex flex-wrap items-center gap-4">
        <span className="grid h-11 w-11 place-items-center rounded-2xl border border-amber-400/40 bg-amber-400/15">
          <Trophy className="h-5 w-5 text-amber-300" />
        </span>
        <div className="min-w-0">
          <p className="font-display text-[10px] uppercase tracking-[0.24em] text-amber-300">Champion</p>
          <p className="truncate text-lg font-bold text-white">{champion}</p>
        </div>
        {prize && (
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-1.5 text-[11px] text-amber-100">
            <Crown className="h-3.5 w-3.5" /> {prize}
          </span>
        )}
        {runnerUp && <span className="text-[11px] text-slate-400">준우승 {runnerUp}</span>}
      </div>
    </div>
  );
}