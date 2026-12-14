// Bubbles of the tikkitaka conversation relay: the opponent line, then my reply.
// Completed turns keep their own bubble; the live turn shows the opponent line
// the player is answering right now.
export default function TikitakaThread({ turns = [], current = null, showHint = false, en = false }) {
  const bubbles = [];
  turns.forEach((turn) => {
    bubbles.push({ key: `o-${bubbles.length}`, side: "them", text: turn.prompt, hint: en ? "" : turn.prompt_en });
    bubbles.push({
      key: `m-${bubbles.length}`,
      side: "me",
      text: turn.picked || (en ? "(time out)" : "(시간 초과)"),
      correct: turn.correct,
    });
  });
  if (current) {
    bubbles.push({ key: "live", side: "them", text: current.prompt, hint: en ? "" : current.prompt_en, live: true });
  }

  return (
    <div className="space-y-2">
      {bubbles.map((bubble) => {
        const mine = bubble.side === "me";
        const tone = mine
          ? bubble.correct
            ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-50"
            : "border-rose-400/40 bg-rose-500/10 text-rose-50"
          : "border-white/10 bg-white/[0.05] text-slate-100";
        return (
          <div key={bubble.key} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[86%] rounded-2xl border px-3.5 py-2.5 text-sm leading-relaxed ${tone}`}>
              <p className="mb-0.5 font-display text-[9px] uppercase tracking-[0.2em] text-slate-500">
                {mine ? "ME" : "THEM"}
              </p>
              <p>{bubble.text}</p>
              {showHint && bubble.hint && <p className="mt-1 text-[11px] text-slate-400">{bubble.hint}</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}