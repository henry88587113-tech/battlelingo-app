import { Lock, Unlock, X, AlertTriangle, CheckCircle2 } from "lucide-react";
import { ESCAPE_TIERS, ESCAPE_DOORS } from "@/lib/escapeRoom";

// 문 앞에서 뜨는 퀴즈 팝업. 제한 시간은 두지 않는다(천천히 풀어도 된다).
// 정답이면 문이 열리고, 오답이면 5초 잠금 뒤 다시 도전한다.
export default function EscapeQuiz({
  door,
  question,
  openedCount = 0,
  penaltyLeft = 0,
  lastPick = null,
  onPick,
  onClose,
  language = "ko",
}) {
  const tier = ESCAPE_TIERS[door?.tier] || ESCAPE_TIERS.normal;
  const ko = language !== "en";
  const locked = penaltyLeft > 0;
  const hint = ko ? question?.prompt_en : question?.prompt_en;

  return (
    <div
      data-escape-quiz={door?.id || ""}
      data-door-tier={door?.tier || ""}
      data-prompt={question?.prompt || ""}
      className="fixed inset-0 z-[160] flex items-end justify-center bg-[#03060f]/80 p-3 backdrop-blur-sm sm:items-center"
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border bg-[#070d1f] shadow-2xl"
        style={{ borderColor: tier.line, boxShadow: `0 0 40px ${tier.soft}` }}
      >
        <div className="flex items-center justify-between gap-2 px-4 py-3" style={{ background: tier.soft }}>
          <div className="flex items-center gap-2">
            <span
              className="grid h-8 w-8 place-items-center rounded-lg font-display text-[11px] font-bold"
              style={{ background: tier.color, color: "#04101a" }}
            >
              {door?.tier === "boss" ? "B" : door?.id?.slice(1) || "?"}
            </span>
            <div className="leading-tight">
              <p className="font-display text-[11px] uppercase tracking-[0.18em]" style={{ color: tier.color }}>
                {door?.tier === "boss" ? (ko ? "보스 문 · 지름길" : "Boss Door · Shortcut") : ko ? `${tier.ko} 문` : `${tier.en} Door`}
              </p>
              <p className="text-[10px] text-slate-400">
                {door?.id} · {ko ? "문" : "Door"} {openedCount}/{ESCAPE_DOORS} {ko ? "통과" : "cleared"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={ko ? "닫기" : "Close"}
            className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-slate-400 transition hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 px-4 py-4">
          <p className="text-[15px] font-semibold leading-relaxed text-white">{question?.prompt}</p>
          {hint ? <p className="text-[11px] leading-relaxed text-slate-500">{hint}</p> : null}

          <div className="grid gap-2">
            {(question?.choices || []).map((choice, index) => {
              const picked = lastPick?.choice === choice;
              const isAnswer = lastPick && choice === lastPick.answer;
              return (
                <button
                  key={`${choice}-${index}`}
                  type="button"
                  data-choice={choice}
                  disabled={locked}
                  onClick={() => onPick?.(choice)}
                  className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-[13px] transition ${
                    isAnswer
                      ? "border-emerald-400/70 bg-emerald-400/15 text-emerald-100"
                      : picked
                        ? "border-rose-400/70 bg-rose-400/15 text-rose-100"
                        : "border-white/12 bg-white/[0.04] text-slate-200 hover:border-white/30"
                  } ${locked ? "opacity-60" : ""}`}
                >
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-white/10 font-display text-[10px] text-slate-300">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">{choice}</span>
                </button>
              );
            })}
          </div>

          {locked ? (
            <div className="flex items-center gap-2 rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-2.5 text-[12px] text-rose-200">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span className="font-display tabular-nums">
                {ko ? "오답! 문이 잠겼습니다" : "Wrong! Door locked"} · {(penaltyLeft / 1000).toFixed(1)}s
              </span>
            </div>
          ) : lastPick?.correct ? (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-400/10 px-3 py-2.5 text-[12px] text-emerald-200">
              <Unlock className="h-4 w-4 shrink-0" />
              {ko ? "정답 — 문이 열렸습니다!" : "Correct — the door opened!"}
            </div>
          ) : lastPick ? (
            <div className="flex items-center gap-2 rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-2.5 text-[12px] text-rose-200">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {ko ? "오답입니다. 잠금이 풀린 뒤 다시 도전하세요." : "Wrong answer. Try again after the lock clears."}
            </div>
          ) : (
            <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <Lock className="h-3.5 w-3.5" />
              {ko ? "시간 제한은 없습니다 · 정답이면 문이 열리고, 오답이면 5초 잠금" : "No time limit · pick the answer to open · wrong answer = 5s lock"}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
