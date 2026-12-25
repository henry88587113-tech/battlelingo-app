import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import PreliminaryPractice from "@/components/games/PreliminaryPractice";
import { relayGamesOf, questionsPerGameOf, splitQuestionSet, TOURNAMENT_QUESTIONS_PER_GAME } from "@/lib/relay";
import { getEnglishQuestions, getQuestions } from "@/lib/server-fns";
import { submitQualifier } from "@/lib/tournament-fns";

export default function QualifierRunner({ tournament, tournamentId, onDone }) {
  const [questions, setQuestions] = useState(null);
  const [error, setError] = useState("");
  const startedAt = useRef(Date.now());
  const submitted = useRef(false);

  useEffect(() => {
    // 영어 대회는 영어 문항으로 예선을 친다(한국어 대회만 한국어 문항).
    const load = tournament?.language === "en" ? getEnglishQuestions : getQuestions;
    load()
      // 예선은 본선과 다른 문항 세트(phase 0)를 쓴다.
      .then((rows) => setQuestions(splitQuestionSet(rows || [], tournament?.id || "", 0)))
      .catch(() => setQuestions([]));
  }, [tournament?.language, tournament?.id]);

  if (!questions) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-10 text-[11px] text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" /> 예선 문제를 불러오는 중…
      </div>
    );
  }

  const finish = async (results) => {
    if (submitted.current) return;
    submitted.current = true;
    const total = results.reduce((sum, row) => sum + (row.score || 0), 0);
    const accuracy = Math.round(results.reduce((sum, row) => sum + (row.accuracy || 0), 0) / Math.max(1, results.length));
    try {
      await submitQualifier({
        data: {
          tournamentId,
          totalScore: total,
          accuracy,
          coreScore: results[0]?.score || 0,
          durationMs: Date.now() - startedAt.current,
        },
      });
      onDone?.();
    } catch (err) {
      submitted.current = false;
      setError(err?.message || "예선 기록을 저장하지 못했습니다.");
    }
  };

  return (
    <div className="space-y-2">
      {error && <p className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">{error}</p>}
      <PreliminaryPractice
        questions={questions}
        lineup={relayGamesOf(tournament)}
        count={questionsPerGameOf(tournament) || TOURNAMENT_QUESTIONS_PER_GAME}
        // 2026-12-26: 공식 예선 기록 제출 중에는 튜토리얼을 자동으로 띄우지 않는다(첫 문제 시간 보호).
        tutorialAuto={false}
        onFinish={finish}
        onExit={() => onDone?.()}
        backTo="/tournaments"
      />
    </div>
  );
}