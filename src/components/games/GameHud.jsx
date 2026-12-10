export default function GameHud({ label, score, combo, showCombo = true, timeLeft, progress, accent = "text-cyan-300" }) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
      <div className="min-w-[92px] flex-1">
        <p className="font-display text-[9px] uppercase tracking-[0.24em] text-slate-500">{label}</p>
        <p className={`font-display text-xl font-bold tabular-nums ${accent}`}>{score.toLocaleString("en-US")}</p>
      </div>
      {showCombo && (
        <div className="text-center">
          <p className="font-display text-[9px] uppercase tracking-[0.2em] text-slate-500">Combo</p>
          <p className="font-display text-lg font-semibold tabular-nums text-amber-300">x{combo}</p>
        </div>
      )}
      <div className="text-center">
        <p className="font-display text-[9px] uppercase tracking-[0.2em] text-slate-500">Time</p>
        <p
          className={`font-display text-lg font-semibold tabular-nums ${
            timeLeft <= 5 ? "text-rose-400" : "text-white"
          }`}
        >
          {Math.max(0, Math.ceil(timeLeft))}s
        </p>
      </div>
      <div className="w-full">
        <div className="h-1 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-500 transition-all duration-300"
            style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
          />
        </div>
      </div>
    </div>
  );
}