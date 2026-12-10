const SIZE = 132;
const RADIUS = 56;
const CIRC = 2 * Math.PI * RADIUS;

export default function BroadcastTimer({ clock, ratio, progress, round, total }) {
  return (
    <div className="flex w-[200px] shrink-0 flex-col items-center justify-center gap-3 rounded-2xl border border-cyan-400/20 bg-[rgba(10,18,40,0.85)] p-3 shadow-[0_0_44px_-30px_rgba(34,211,238,0.9)]">
      <div className="relative shrink-0" style={{ width: SIZE, height: SIZE }}>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-full w-full -rotate-90">
          <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="9" />
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            stroke="#22d3ee"
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={CIRC}
            strokeDashoffset={CIRC * (1 - ratio)}
            style={{ filter: "drop-shadow(0 0 8px rgba(34,211,238,0.85))", transition: "stroke-dashoffset 1s linear" }}
          />
        </svg>
        <span className="absolute inset-0 grid place-items-center font-display text-[30px] font-bold tabular-nums text-cyan-200">
          {clock}
        </span>
      </div>

      <p className="text-[12px] text-slate-400">문제 제한 시간</p>

      <div className="w-full">
        <div className="flex items-center justify-between text-[12px] text-slate-400">
          <span>전체 진행률</span>
          <span className="font-display text-[15px] font-bold tabular-nums text-slate-200">
            {round} / {total}
          </span>
        </div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-cyan-200 shadow-[0_0_14px_rgba(34,211,238,0.9)]"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );
}