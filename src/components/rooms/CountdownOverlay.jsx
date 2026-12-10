import { countdownSeconds } from "@/lib/roomFlow";

// Full-screen 3 → 2 → 1 for every player and spectator, driven by the shared
// absolute countdownEndsAt so a reload continues from the same second.
const sideNames = (room, side) => {
  const names = (side === "red" ? room.red_names : room.blue_names) || [];
  const list = names.filter(Boolean);
  return list.length ? list.join(" · ") : side === "red" ? "RED" : "BLUE";
};

export default function CountdownOverlay({ room, now }) {
  const seconds = countdownSeconds(room, now);
  const started = seconds <= 0;
  const red = sideNames(room, "red");
  const blue = sideNames(room, "blue");

  return (
    <div
      translate="no"
      className="notranslate fixed inset-0 z-[150] flex flex-col items-center justify-center overflow-hidden bg-[#05070f]/95"
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(34,211,238,0.28),transparent_62%)]" />
      <p className="relative font-display text-[11px] uppercase tracking-[0.42em] text-cyan-300/80">
        {red} <span className="text-slate-500">vs</span> {blue}
      </p>
      <p
        key={started ? "start" : seconds}
        className={`relative mt-4 animate-countdown font-display font-bold tabular-nums ${
          started ? "text-6xl text-cyan-300 sm:text-7xl" : "text-[132px] leading-none text-white sm:text-[168px]"
        }`}
      >
        {started ? "START!" : seconds}
      </p>
      <p className="relative mt-4 text-xs text-slate-400">
        {started ? "경기가 시작되었습니다" : "곧 경기가 시작됩니다 · 잠시만 기다려 주세요"}
      </p>
    </div>
  );
}