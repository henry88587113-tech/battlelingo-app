const SIZE = 152;
const RADIUS = 64;
const CIRC = 2 * Math.PI * RADIUS;

// 골드 카운트다운 링 타이머 — 원형 금테 + 남은 시간 + 전체 진행률.
export default function BroadcastTimer({ clock, ratio, progress, round, total, en = false, overtime = false }) {
  const safeRatio = Math.max(0, Math.min(1, Number(ratio) || 0));
  return (
    <div className="bt-gold relative flex w-[214px] shrink-0 flex-col items-center justify-center gap-2 overflow-hidden px-3 py-3">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_34%,rgba(246,222,148,0.14),transparent_62%)]" />

      <div className="relative shrink-0" style={{ width: SIZE, height: SIZE }}>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-full w-full -rotate-90">
          <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" stroke="rgba(246,222,148,0.12)" strokeWidth="3" />
          <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS - 7} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="8" />
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            stroke="url(#bt-gold-ring)"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={CIRC}
            strokeDashoffset={CIRC * (1 - safeRatio)}
            style={{ transition: "stroke-dashoffset 1s linear", filter: "drop-shadow(0 0 8px rgba(246,222,148,0.8))" }}
          />
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS - 7}
            fill="none"
            stroke="rgba(34,211,238,0.85)"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={2 * Math.PI * (RADIUS - 7)}
            strokeDashoffset={2 * Math.PI * (RADIUS - 7) * (1 - safeRatio)}
            style={{ transition: "stroke-dashoffset 1s linear", filter: "drop-shadow(0 0 10px rgba(34,211,238,0.7))" }}
          />
          <defs>
            <linearGradient id="bt-gold-ring" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fdf3c8" />
              <stop offset="45%" stopColor="#e6c46a" />
              <stop offset="100%" stopColor="#9a7420" />
            </linearGradient>
          </defs>
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-[40px] font-black leading-none tabular-nums text-white [text-shadow:0_0_22px_rgba(246,222,148,0.65)]">
            {clock}
          </span>
          <span className="mt-1 font-display text-[9px] font-semibold uppercase tracking-[0.24em] text-amber-200/80">
            {overtime ? (en ? "FINALIZING…" : "정산 유예 중") : "TIME LEFT"}
          </span>
        </div>

        <span className="absolute left-1/2 top-1 h-1.5 w-10 -translate-x-1/2 rounded-full bg-amber-200/40" />
        <span className="absolute bottom-1 left-1/2 h-1.5 w-10 -translate-x-1/2 rounded-full bg-amber-200/25" />
      </div>

      <div className="relative w-full">
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>{en ? "Progress" : "문제 진행"}</span>
          <span className="font-display text-[13px] font-bold tabular-nums text-amber-100">
            {round} / {total}
          </span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-300 via-amber-200 to-amber-100 shadow-[0_0_14px_rgba(246,222,148,0.9)]"
            style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
          />
        </div>
      </div>
    </div>
  );
}
