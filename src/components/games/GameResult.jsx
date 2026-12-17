import { useEffect, useState } from "react";
import { RotateCcw, ArrowLeft, Loader2, Check, Timer, LogIn } from "lucide-react";
import { useSaveStatus } from "@/components/games/SaveStatus";
import { useAuth } from "@/lib/AuthContext";
import { fireComboConfetti, recordLocalBest } from "@/lib/confetti";

function formatElapsed(ms, en = false) {
  const total = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  if (en) return minutes > 0 ? `${minutes}m ${String(seconds).padStart(2, "0")}s` : `${seconds}s`;
  return minutes > 0 ? `${minutes}분 ${String(seconds).padStart(2, "0")}초` : `${seconds}초`;
}

export default function GameResult({
  label = "라운드 종료",
  score = 0,
  accuracy = 0,
  combo = 0,
  showCombo = true,
  elapsedMs = null,
  total = 0,
  recordKey = "",
  onRestart,
  onExit,
  en = false,
}) {
  const { saving } = useSaveStatus();
  const { user, navigateToLogin } = useAuth();
  // 🎉 고득점·신기록 순간에만 가볍게 한 번 터뜨린다(라운드가 끝나 이 카드가 처음 뜰 때).
  //    · 5문항 이상 · 정답률 90% 이상 = 고득점
  //    · 그 게임에서 이 기기의 최고 점수를 넘겼다 = 신기록
  const answered = Math.max(0, Number(total) || 0);
  const highScore = answered >= 5 && Number(score) > 0 && Number(accuracy) >= 90;
  const celebrateKey = `${recordKey}|${answered}|${score}`;
  const [praise, setPraise] = useState(highScore ? "high" : "");
  useEffect(() => {
    if (answered < 5 || Number(score) <= 0) return;
    const record = recordKey ? recordLocalBest(recordKey, score) : false;
    if (record) {
      setPraise("record");
      fireComboConfetti({ record: true });
    } else if (highScore) {
      setPraise("high");
      fireComboConfetti();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [celebrateKey]);
  const hasElapsed = typeof elapsedMs === "number" && elapsedMs > 0;
  const tileCount = 1 + (showCombo ? 1 : 0) + (hasElapsed ? 1 : 0);
  const tileCols = tileCount >= 3 ? "grid-cols-3" : tileCount === 2 ? "grid-cols-2" : "grid-cols-1";

  return (
    <div className="panel relative overflow-hidden p-6 text-center sm:p-9">
      <div className="pointer-events-none absolute -top-16 left-1/2 h-40 w-40 -translate-x-1/2 rounded-full bg-cyan-400/20 blur-3xl" />
      <p className="eyebrow">{label}</p>
      <p className="gold-text mt-3 font-display text-5xl font-bold tabular-nums">{Number(score).toLocaleString("en-US")}</p>
      <p className="mt-1 font-display text-[10px] uppercase tracking-[0.28em] text-slate-500">Final Score</p>
      {praise && (
        <p className="mt-2 inline-flex items-center gap-1 rounded-full border border-amber-300/40 bg-amber-300/10 px-2.5 py-1 font-display text-[10px] uppercase tracking-[0.16em] text-amber-100">
          {praise === "record"
            ? en
              ? "New personal best 🎉"
              : "신기록 🎉 이 기기 최고 점수"
            : en
              ? "High score · 90%+ accuracy"
              : "고득점 · 정답률 90%+"}
        </p>
      )}

      <div className={`mx-auto mt-6 grid max-w-sm gap-2 ${tileCols}`}>
        <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-3">
          <p className="font-display text-[9px] uppercase tracking-[0.2em] text-slate-500">Accuracy</p>
          <p className="mt-1 font-display text-lg font-semibold text-cyan-300">{accuracy}%</p>
        </div>
        {showCombo && (
          <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-3">
            <p className="font-display text-[9px] uppercase tracking-[0.2em] text-slate-500">Max Combo</p>
            <p className="mt-1 font-display text-lg font-semibold text-amber-300">x{combo}</p>
          </div>
        )}
        {hasElapsed && (
          <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-3">
            <p className="flex items-center justify-center gap-1 font-display text-[9px] uppercase tracking-[0.2em] text-slate-500">
              <Timer className="h-2.5 w-2.5" /> Time
            </p>
            <p className="mt-1 font-display text-lg font-semibold text-violet-300">{formatElapsed(elapsedMs, en)}</p>
          </div>
        )}
      </div>

      {user ? (
        <p className="mt-4 inline-flex items-center gap-1.5 text-[11px] text-slate-500">
          {saving ? (
            <>
              <Loader2 className="h-3 w-3 animate-spin" /> {en ? "Saving…" : "기록 저장 중…"}
            </>
          ) : (
            <>
              <Check className="h-3 w-3 text-emerald-400" /> {en ? "Score saved to the arena" : "전적이 아레나에 기록되었습니다"}
            </>
          )}
        </p>
      ) : (
        // 비로그인 체험: 결과는 그대로 보여 주고, 서버 저장·랭킹 등록은 로그인 뒤에 한다.
        <button
          type="button"
          onClick={() => navigateToLogin()}
          className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-cyan-400/40 bg-cyan-400/10 px-3 py-1.5 text-[11px] font-medium text-cyan-100 transition hover:bg-cyan-400/20"
        >
          <LogIn className="h-3 w-3" /> {en ? "Sign in to save your score and join the ranking" : "기록을 저장하고 랭킹에 등록하려면 로그인하세요"}
        </button>
      )}

      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={onRestart}
          className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-xs font-semibold tracking-[0.1em] text-[#04101a] transition hover:bg-cyan-300"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {en ? "Play again" : "다시 하기"}
        </button>
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 font-display text-xs font-semibold tracking-[0.1em] text-slate-200 transition hover:border-white/30 hover:bg-white/5"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {en ? "Exit" : "나가기"}
        </button>
      </div>
    </div>
  );
}