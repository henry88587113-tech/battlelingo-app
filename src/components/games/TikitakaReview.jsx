// End-of-run review: every turn of the relay with my reply, the correct reply
// and the tip, so the whole conversation can be read back.
export default function TikitakaReview({ turns = [], showHint = false, en = false }) {
  if (!turns.length) return null;

  return (
    <div className="panel p-5 sm:p-6">
      <div className="flex items-center justify-between">
        <p className="eyebrow text-[9px]">{en ? "Conversation review" : "대화 복습 · REVIEW"}</p>
        <p className="font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">{turns.length} TURNS</p>
      </div>

      <ol className="mt-3 space-y-3">
        {turns.map((turn, index) => (
          <li key={`${turn.prompt}-${index}`} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[11px] font-medium text-slate-300">
                <span className="font-display text-[9px] tracking-[0.2em] text-slate-500">T{index + 1}</span>{" "}
                {turn.prompt}
              </p>
              <span
                className={`shrink-0 rounded-full border px-2 py-0.5 font-display text-[9px] tracking-[0.1em] ${
                  turn.correct
                    ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
                    : "border-rose-400/40 bg-rose-500/10 text-rose-300"
                }`}
              >
                {turn.correct ? (en ? "CORRECT" : "정답") : en ? "WRONG" : "오답"}
              </span>
            </div>
            {showHint && !en && turn.prompt_en && <p className="mt-1 text-[11px] text-slate-500">{turn.prompt_en}</p>}

            <p className="mt-2 text-xs text-slate-400">
              {en ? "Your reply: " : "내 응답: "}
              <span className={turn.correct ? "text-emerald-300" : "text-rose-300"}>{turn.picked || (en ? "(time out)" : "(시간 초과)")}</span>
            </p>
            {!turn.correct && (
              <p className="mt-1 text-xs text-slate-400">
                {en ? "Answer: " : "정답: "}
                <span className="text-emerald-300">{turn.answer}</span>
              </p>
            )}
            {turn.tip && (
              <p className="mt-1.5 rounded-lg border border-white/10 bg-black/25 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-400">
                TIP · {turn.tip}
              </p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}