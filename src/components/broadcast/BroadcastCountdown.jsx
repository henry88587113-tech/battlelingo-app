import { useEffect, useState } from "react";

// 방장이 게임 시작을 누르면 중계 화면에도 같은 카운트다운이 흐른다.
export default function BroadcastCountdown({ status, endsAt, en = false }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(timer);
  }, []);

  const target = Number(endsAt) || 0;
  const running = status === "countdown" || (target > 0 && target > now);
  if (!running) return null;

  const remaining = target > now ? Math.max(1, Math.ceil((target - now) / 1000)) : 0;
  const label = remaining > 0 ? String(Math.min(3, remaining)) : "START!";

  return (
    <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-[#060b1e]/70 backdrop-blur-[2px]">
      <div className="flex flex-col items-center gap-4">
        <p className="font-display text-[22px] font-semibold uppercase tracking-[0.4em] text-cyan-200">GAME START</p>
        <p
          key={label}
          className="animate-countdown font-display text-[220px] font-bold leading-none text-white drop-shadow-[0_0_60px_rgba(34,211,238,0.75)]"
        >
          {label}
        </p>
        <p className="font-display text-[18px] tracking-[0.2em] text-slate-300">{en ? "The match is about to start" : "잠시 후 경기가 시작됩니다"}</p>
      </div>
    </div>
  );
}