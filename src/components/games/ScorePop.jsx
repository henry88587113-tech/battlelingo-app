import { roomText } from "@/lib/roomText";
import { getLang } from "@/lib/utils";

// 2026-12-26 🃏 고스톱 손맛 — 정답 순간 탁 붙는 점수 팝업(+10 · 연속 콤보).
//   · 문제 카드(relative) 안에 absolute 로 뜬다. pointer-events: none 이라 보기·입력은 그대로.
//   · 자동 진행 타이머는 건드리지 않는다(기존 흐름 그대로).
export default function ScorePop({ show, combo = 0, points = 10, className = "" }) {
  if (!show) return null;
  const lang = getLang();
  return (
    <div
      aria-live="polite"
      data-testid="score-pop"
      data-combo={combo}
      className={`pointer-events-none absolute inset-x-0 top-2 z-20 flex justify-center ${className}`}
    >
      <div className="bl-score-pop flex flex-col items-center">
        <span className="rounded-full border-2 border-emerald-300 bg-emerald-400 px-3.5 py-1 font-display text-lg font-extrabold tabular-nums text-[#041a10] shadow-[0_0_28px_-2px_rgba(52,211,153,0.95)]">
          +{points}
        </span>
        {combo >= 2 && (
          <span className="mt-1 rounded-full border border-amber-300/70 bg-amber-400/25 px-2.5 py-0.5 font-display text-[11px] font-bold text-amber-200">
            {roomText(lang, "연속 {n}콤보!", { n: combo })}
          </span>
        )}
      </div>
    </div>
  );
}
