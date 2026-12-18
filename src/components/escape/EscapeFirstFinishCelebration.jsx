import { useEffect, useRef } from "react";
import { ESCAPE_TEAMS, formatEscapeTime } from "@/lib/escapeRoom";

// ================================================================
// 🎉 1등 완주 축하 — 가장 먼저 탈출한 선수가 나온 순간
//  방 안(참가자·관전자 화면)과 중계 화면 위에 크게 띄우는 팡파레 배너.
// ----------------------------------------------------------------
//  · 한 경기(방)당 딱 한 번만 — 방의 firstFinish 기록을 보고 띄우는 쪽이 한 번만 연다.
//  · 3.8초 뒤 스스로 닫히고, [확인]을 누르면 바로 닫힌다(뒷순위 선수들이 계속 완주할 수 있게).
//  · 폭죽(confetti) · 효과음(fanfare)은 이 배너를 띄우는 화면에서 함께 터뜨린다.
//  · variant="broadcast" 는 1920×1080 중계 보드 안에 absolute 로 깔리고 글자가 더 크다.
// ================================================================
export default function EscapeFirstFinishCelebration({
  finish,
  ko = true,
  onClose,
  autoCloseMs = 3800,
  variant = "room",
}) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!finish) return undefined;
    const timer = setTimeout(() => closeRef.current?.(), autoCloseMs);
    return () => clearTimeout(timer);
    // 배너가 새로 뜰 때만(같은 1등 기록으로 다시 타이머를 걸지 않는다)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finish?.uid, finish?.at, autoCloseMs]);

  if (!finish) return null;
  const broadcast = variant === "broadcast";
  const team = ESCAPE_TEAMS[finish.team] || null;
  const time = finish.escapedMs != null ? formatEscapeTime(finish.escapedMs) : "";
  const name = finish.name || (ko ? "선수" : "Player");

  return (
    <div
      data-testid="escape-first-finish"
      data-first-uid={finish.uid || ""}
      data-first-name={finish.name || ""}
      data-first-team={finish.team || ""}
      data-variant={variant}
      role="dialog"
      aria-label={ko ? "1등 완주 축하" : "First finisher celebration"}
      className={
        broadcast
          ? "absolute inset-0 z-[80] flex items-center justify-center"
          : "fixed inset-0 z-[170] flex items-center justify-center p-3"
      }
    >
      <div className="absolute inset-0 bg-[rgba(3,7,18,0.74)] backdrop-blur-[2px]" onClick={() => closeRef.current?.()} />
      <div
        onClick={(event) => event.stopPropagation()}
        className={`relative overflow-hidden border-2 border-amber-300/80 bg-[radial-gradient(ellipse_at_50%_0%,rgba(251,191,36,0.38),transparent_62%),linear-gradient(160deg,#171038,#070b1c)] text-center shadow-[0_0_150px_-14px_rgba(251,191,36,0.95)] ${
          broadcast ? "w-[1320px] rounded-[40px] px-14 py-12" : "w-full max-w-[540px] rounded-3xl px-6 py-7"
        }`}
      >
        <div className="pointer-events-none absolute inset-x-12 top-0 h-px bg-gradient-to-r from-transparent via-amber-100/80 to-transparent" />

        <div className={`animate-in zoom-in-95 fade-in duration-300 leading-none ${broadcast ? "text-[104px]" : "text-[56px]"}`}>
          🏆
        </div>

        <p
          data-first-headline
          className={`mt-2 font-display font-black leading-tight gold-text ${broadcast ? "text-[56px]" : "text-[25px]"}`}
        >
          {ko ? `🎉 ${name} 님이 1등으로 탈출했습니다!` : `🎉 ${name} escaped first!`}
        </p>

        <div className={`mt-3 flex flex-wrap items-center justify-center gap-2 ${broadcast ? "text-[24px]" : "text-[13px]"}`}>
          {team ? (
            <span
              data-first-team-badge
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-display font-bold"
              style={{ background: team.soft, color: team.color, borderColor: team.line }}
            >
              {team.icon} {ko ? team.ko : team.en}
            </span>
          ) : null}
          {time ? (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border border-amber-200/40 bg-black/35 px-3 py-1 font-display font-bold tabular-nums text-amber-100 ${
                broadcast ? "text-[24px]" : "text-[13px]"
              }`}
            >
              ⏱ {time}
            </span>
          ) : null}
        </div>

        <p className={`mt-3 leading-snug text-amber-100/80 ${broadcast ? "text-[22px]" : "text-[12px]"}`}>
          {ko
            ? "25개의 문을 가장 먼저 모두 열었습니다! 잠시 뒤 자동으로 닫히고, 뒷순위 선수들은 계속 완주할 수 있어요."
            : "First to open all 25 doors! This closes on its own shortly — the rest of the players keep going."}
        </p>

        <button
          type="button"
          data-testid="escape-first-finish-close"
          onClick={() => closeRef.current?.()}
          className={`mt-4 rounded-xl bg-amber-300 font-display font-bold text-[#1a1204] transition hover:bg-amber-200 ${
            broadcast ? "px-10 py-3 text-[26px]" : "px-6 py-2 text-[14px]"
          }`}
        >
          {ko ? "확인" : "OK"}
        </button>
      </div>
    </div>
  );
}
