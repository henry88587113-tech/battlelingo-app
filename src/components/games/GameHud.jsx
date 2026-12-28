import { useTutorial } from "@/components/tutorial/TutorialContext";

export default function GameHud({ label, score, combo, showCombo = true, timeLeft, progress, accent = "text-cyan-300" }) {
  // 2026-12-26: 튜토리얼이 있는 5게임 — HUD 오른쪽 끝의 작은 [?] 로 게임 방법을 다시 볼 수 있다.
  const tutorial = useTutorial();
  // 2026-12-22: 휴대폰에서는 문제 카드를 첫 화면 맨 위에 두기 위해 HUD 를 1줄(~35px)로 압축한다.
  // 점수·콤보·시간·진행 막대는 그대로 보이고, 데스크톱(sm+) 레이아웃은 기존과 같다.
  return (
    <div data-tutorial="game-hud" className="relative flex flex-nowrap items-center gap-x-5 gap-y-3 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 max-sm:gap-x-3 max-sm:rounded-xl max-sm:px-3 max-sm:py-1.5 max-sm:pb-2 sm:flex-wrap">
      <div className="min-w-[92px] flex-1 max-sm:flex max-sm:min-w-0 max-sm:items-baseline max-sm:gap-1.5">
        <p className="font-display text-[9px] uppercase tracking-[0.24em] text-slate-500 max-sm:min-w-0 max-sm:truncate max-sm:text-[8px] max-sm:tracking-[0.1em]">
          {label}
        </p>
        <p className={`font-display text-xl font-bold tabular-nums max-sm:text-[15px] max-sm:leading-none ${accent}`}>
          {score.toLocaleString("en-US")}
        </p>
      </div>
      {showCombo && (
        <div className="text-center max-sm:shrink-0">
          <p className="font-display text-[9px] uppercase tracking-[0.2em] text-slate-500 max-sm:hidden">Combo</p>
          <p className="font-display text-lg font-semibold tabular-nums text-amber-300 max-sm:text-[13px] max-sm:leading-none">
            x{combo}
          </p>
        </div>
      )}
      <div className="text-center max-sm:shrink-0">
        <p className="font-display text-[9px] uppercase tracking-[0.2em] text-slate-500 max-sm:hidden">Time</p>
        <p
          className={`font-display text-lg font-semibold tabular-nums max-sm:text-[13px] max-sm:leading-none ${
            timeLeft <= 5 ? "text-rose-400" : "text-white"
          }`}
        >
          {Math.max(0, Math.ceil(timeLeft))}s
        </p>
      </div>
      {tutorial?.hasTutorial && (
        <button
          type="button"
          onClick={() => tutorial.openTutorial()}
          data-testid="tutorial-help-btn"
          aria-label={tutorial.helpLabel}
          title={tutorial.helpLabel}
          className="ml-auto grid h-7 w-7 shrink-0 place-items-center rounded-full border border-amber-300/70 bg-amber-400/15 font-display text-[13px] font-bold text-amber-200 transition hover:bg-amber-400/30 max-sm:h-6 max-sm:w-6 max-sm:text-[11px]"
        >
          ?
        </button>
      )}
      <div className="w-full max-sm:absolute max-sm:inset-x-0 max-sm:bottom-0 max-sm:w-full">
        <div className="h-1 overflow-hidden rounded-full bg-white/10 max-sm:h-[3px] max-sm:rounded-none">
          <div
            className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-500 transition-all duration-300"
            style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
          />
        </div>
      </div>
    </div>
  );
}
