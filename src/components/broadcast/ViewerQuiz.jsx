import { useMemo, useState } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { shuffle } from "@/lib/gameUtils";
import { recordSpectatorAnswer } from "@/lib/rtdbBroadcast";
import { submitViewerAnswer } from "@/lib/server-fns";

export default function ViewerQuiz({ config, roomCode }) {
  const { user } = useAuth();
  const [team, setTeam] = useState("red");
  const [picked, setPicked] = useState("");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const choices = useMemo(
    () => shuffle(config?.quiz_choices || []),
    [config?.quiz_prompt, config?.updated_date],
  );
  const open = config?.quiz_open !== false;

  const answer = async (choice) => {
    if (busy || result || !open) return;
    setBusy(true);
    setError("");
    try {
      const response = await submitViewerAnswer({ data: { choice, team } });
      setPicked(choice);
      setResult(response);
      // Counted once per viewer in the RTDB so the board's rate updates live.
      if (roomCode && user?.id) {
        const source = config?.quiz_choices || [];
        recordSpectatorAnswer(roomCode, {
          uid: user.id,
          team,
          choice,
          prompt: config?.quiz_prompt || "",
          choices: source,
          correctIndex: source.indexOf(config?.quiz_answer || ""),
          answer: config?.quiz_answer || "",
        });
      }
    } catch (err) {
      setError(err?.message || "제출하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  if (!config?.quiz_prompt) {
    return <p className="text-sm text-slate-400">아직 열린 관전자 퀴즈가 없습니다.</p>;
  }

  return (
    <div className="space-y-4">
      <div className="panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="eyebrow">Viewer Challenge</p>
          <div className="flex gap-1">
            {["red", "blue"].map((side) => (
              <button
                key={side}
                type="button"
                onClick={() => setTeam(side)}
                disabled={Boolean(result)}
                className={`rounded-full border px-3 py-1 font-display text-[11px] font-bold tracking-[0.14em] transition disabled:opacity-60 ${
                  team === side
                    ? side === "red"
                      ? "border-rose-400/60 bg-rose-500/15 text-rose-200"
                      : "border-cyan-400/60 bg-cyan-400/15 text-cyan-200"
                    : "border-white/10 bg-white/[0.03] text-slate-500"
                }`}
              >
                {side === "red" ? "RED 응원" : "BLUE 응원"}
              </button>
            ))}
          </div>
        </div>

        <p className="mt-3 text-base font-semibold leading-relaxed text-white">{config.quiz_prompt}</p>

        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {choices.map((choice) => {
            const isAnswer = result && choice === result.answer;
            const isPicked = choice === picked;
            let tone = "border-white/10 bg-white/[0.03] text-slate-200 hover:border-cyan-400/40";
            if (result && isAnswer) tone = "border-emerald-400/50 bg-emerald-400/10 text-emerald-100";
            if (result && isPicked && !isAnswer) tone = "border-rose-400/50 bg-rose-500/10 text-rose-100";
            return (
              <button
                key={choice}
                type="button"
                onClick={() => answer(choice)}
                disabled={busy || Boolean(result) || !open}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-sm transition disabled:opacity-80 ${tone}`}
              >
                <span>{choice}</span>
                {result && isAnswer && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />}
                {result && isPicked && !isAnswer && <XCircle className="h-4 w-4 shrink-0 text-rose-400" />}
              </button>
            );
          })}
        </div>

        {!open && !result && <p className="mt-3 text-xs text-amber-300">응답이 마감되었습니다.</p>}
        {busy && (
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-slate-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> 제출 중…
          </p>
        )}
        {error && <p className="mt-3 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{error}</p>}
        {result && (
          <p
            className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
              result.correct
                ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
                : "border-rose-400/30 bg-rose-500/10 text-rose-200"
            }`}
          >
            {result.correct ? "정답입니다!" : `아쉽습니다. 정답은 "${result.answer}"입니다.`} 지금까지 {result.responses}명이 참여했습니다.
          </p>
        )}
      </div>
    </div>
  );
}