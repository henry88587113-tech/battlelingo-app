import { countdownSeconds } from "@/lib/roomFlow";
import { roomText } from "@/lib/roomText";

// Full-screen 3 → 2 → 1 for every player and spectator, driven by the shared
// absolute countdownEndsAt so a reload continues from the same second.
//
// 2026-12-21 KHUN92 — 4단계 초록불 동선의 1단계:
//   카운트다운 동안 선수 폰에는 큰 초록 발광 [입장하세요!] 버튼을 띄운다.
//   (한 번 누르면 players/<uid>/joined = true → [입장 완료 ✓] 로 바뀐다)
const sideNames = (room, side, override) => {
  const list = (Array.isArray(override) ? override : side === "red" ? room.red_names : room.blue_names) || [];
  const clean = list.filter(Boolean);
  return clean.length ? clean.join(" · ") : side === "red" ? "RED" : "BLUE";
};

export default function CountdownOverlay({ room, now, language = "ko", isPlayer = false, joined = false, onJoin, joining = false, redNames = null, blueNames = null }) {
  const seconds = countdownSeconds(room, now);
  const started = seconds <= 0;
  // 2026-12-22: 등록 명단의 플레이스홀더("1팀 선수1") 대신 실제 선수 닉네임을 보여 준다.
  const red = sideNames(room, "red", redNames);
  const blue = sideNames(room, "blue", blueNames);
  const t = (key) => roomText(language, key);
  const showJoinCue = isPlayer && !joined && !started;

  return (
    <div
      translate="no"
      className="notranslate fixed inset-0 z-[150] flex flex-col items-center justify-center overflow-hidden bg-[#05070f]/95 px-4"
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
      <p className="relative mt-4 text-center text-xs text-slate-400">
        {started ? t("경기가 시작되었습니다") : t("곧 경기가 시작됩니다 · 잠시만 기다려 주세요")}
      </p>

      {showJoinCue && (
        <div className="relative mt-7 flex flex-col items-center gap-3" data-testid="countdown-join-cue">
          <p className="text-center text-sm font-bold text-emerald-200">{t("곧 시작! 화면의 초록 버튼을 누르세요")}</p>
          <button
            type="button"
            onClick={() => onJoin?.()}
            disabled={joining}
            data-testid="btn-join-now"
            className="animate-pulse rounded-2xl bg-emerald-400 px-10 py-5 font-display text-2xl font-black tracking-[0.04em] text-[#04120c] shadow-[0_0_45px_-4px_rgba(52,211,153,0.95)] ring-4 ring-emerald-300/60 transition hover:bg-emerald-300 active:scale-95 disabled:opacity-70"
          >
            🟢 {t("입장하세요!")}
          </button>
        </div>
      )}
      {isPlayer && joined && !started && (
        <p
          data-testid="countdown-joined"
          className="relative mt-6 inline-flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-400/15 px-4 py-2 font-display text-sm font-bold text-emerald-200"
        >
          ✓ {t("입장 완료 ✓")}
        </p>
      )}
    </div>
  );
}
