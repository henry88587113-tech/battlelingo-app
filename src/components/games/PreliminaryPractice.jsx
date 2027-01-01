import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ListChecks, RotateCcw, Trophy } from "lucide-react";
import GamePlayer from "@/components/games/GamePlayer";
import DifficultyPicker from "@/components/games/DifficultyPicker";
import { GAME_MAP } from "@/lib/games";
import { DIFFICULTY_MAP } from "@/lib/categories";

const LINEUP = ["typing", "sentence-order", "fill-blank", "image-click", "listening"];
const MIN_POOL = 3;

export default function PreliminaryPractice({ questions, onExit, lineup = LINEUP, backTo = "/korean-battle", onFinish, count, language = "ko", tutorialAuto = true, showNextGame = false }) {
  const en = language === "en";
  const [difficulty, setDifficulty] = useState("beginner");
  const [step, setStep] = useState(0);
  const [results, setResults] = useState([]);
  const [runKey, setRunKey] = useState(0);
  const reported = useRef(false);

  const gameId = lineup[Math.min(step, lineup.length - 1)];
  const game = GAME_MAP[gameId];
  const finished = results.length >= lineup.length;

  const counts = useMemo(() => {
    const map = {};
    lineup.forEach((id) => {
      (questions || [])
        .filter((question) => question.game_type === id && question.difficulty === difficulty)
        .forEach(() => {
          map[id] = (map[id] || 0) + 1;
        });
    });
    return map;
  }, [questions, difficulty, lineup]);

  const pool = useMemo(() => {
    const all = (questions || []).filter((question) => question.game_type === gameId);
    const picked = all.filter((question) => question.difficulty === difficulty);
    return picked.length >= MIN_POOL ? picked : all;
  }, [questions, gameId, difficulty]);

  // 화면에 적는 문항 수는 실제 출제 목록(pool)과 같아야 한다(난이도 문항이 모자라
  // 다른 난이도로 채운 경우에도 표기와 실제가 어긋나지 않게, 2026-12-14 수정).
  const questionCount = pool.length;
  // 한 라운드에서 실제로 푸는 문항 수(카드의 roundSize). 타자는 60초 동안 계속 나온다.
  const roundSize = game?.roundSize || 0;
  const timedRound = roundSize === 0;
  const playedCount = Math.min(questionCount, roundSize || questionCount);

  const totalScore = results.reduce((sum, row) => sum + (row.score || 0), 0);
  const totalAccuracy = results.length
    ? Math.round(results.reduce((sum, row) => sum + (row.accuracy || 0), 0) / results.length)
    : 0;

  useEffect(() => {
    if (!finished || reported.current || !onFinish) return;
    reported.current = true;
    onFinish(results, { totalScore, totalAccuracy });
  }, [finished, onFinish, results, totalScore, totalAccuracy]);

  const handleComplete = (result) => {
    setResults((prev) => [...prev, { gameId, score: result.score, accuracy: result.accuracy, combo: result.combo }]);
    setStep((value) => value + 1);
  };

  const restart = () => {
    reported.current = false;
    setResults([]);
    setStep(0);
    setRunKey((value) => value + 1);
  };

  const changeDifficulty = (next) => {
    setDifficulty(next);
    restart();
  };

  return (
    <div className="space-y-4">
      <div className="panel flex flex-wrap items-center justify-between gap-3 p-3.5">
        <div>
          <p className="font-display text-[9px] uppercase tracking-[0.18em] text-slate-500">
            {en ? "Preliminary 5 rounds · Difficulty" : "예선 5종 · 난이도"}
          </p>
          <div className="mt-1.5">
            <DifficultyPicker value={difficulty} onChange={changeDifficulty} language={language} />
          </div>
        </div>
        <div className="flex items-center gap-1">
          {lineup.map((id, index) => {
            const done = index < results.length;
            const active = index === step && !finished;
            return (
              <span
                key={`${id}-${index}`}
                className={`grid h-7 w-7 place-items-center rounded-full border font-display text-[10px] ${
                  done
                    ? "border-emerald-400/50 bg-emerald-400/15 text-emerald-200"
                    : active
                      ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-100"
                      : "border-white/10 bg-white/[0.03] text-slate-500"
                }`}
              >
                {index + 1}
              </span>
            );
          })}
        </div>
      </div>

      {finished ? (
        <div className="space-y-3">
          <div className="panel relative overflow-hidden p-5">
            <div className="pointer-events-none absolute -right-10 -top-14 h-36 w-36 rounded-full bg-amber-400/15 blur-3xl" />
            <p className="eyebrow">Preliminary Result</p>
            <h2 className="mt-1.5 text-xl font-bold text-white">{en ? "5 rounds complete" : "예선 5종 완료"}</h2>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500">{en ? "Total" : "총점"}</p>
                <p className="font-display text-2xl font-bold tabular-nums text-amber-300">{totalScore.toLocaleString("en-US")}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500">{en ? "Accuracy" : "총 정답률"}</p>
                <p className="font-display text-2xl font-bold tabular-nums text-cyan-300">{totalAccuracy}%</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500">{en ? "Level" : "난이도"}</p>
                <p className="font-display text-2xl font-bold text-white">
                  {en ? DIFFICULTY_MAP[difficulty]?.en : DIFFICULTY_MAP[difficulty]?.ko}
                </p>
              </div>
            </div>
          </div>

          <div className="panel divide-y divide-white/5">
            {results.map((row, index) => {
              const info = GAME_MAP[row.gameId];
              return (
                <div key={`${row.gameId}-${index}`} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.04] font-display text-[10px] text-slate-400">
                      {index + 1}
                    </span>
                    <p className="truncate text-sm text-slate-200">
                      {(en ? info?.enTitle || info?.en : info?.ko) || row.gameId}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-[11px]">
                    <span className="text-slate-400">{en ? "Accuracy" : "정확도"} {row.accuracy}%</span>
                    <span className="font-display font-semibold tabular-nums text-cyan-300">
                      {(row.score || 0).toLocaleString("en-US")}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-2">
            {showNextGame && (
              <Link
                to={en ? "/english-battle/$gameId" : "/korean-battle/$gameId"}
                params={{ gameId: "typing" }}
                search={{ level: difficulty }}
                data-testid="next-game-btn"
                className="inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-400 via-green-400 to-lime-300 px-4 text-center text-base font-black text-[#04210f] shadow-[0_0_30px_-8px_rgba(52,211,153,0.9)] ring-2 ring-emerald-200/50 transition hover:brightness-105 active:scale-[0.99] sm:w-auto"
              >
                <span className="break-keep">{en ? "▶ Next round · Typing Battle" : "▶ 다음 1판 바로 하기 · 타자 배틀"}</span>
              </Link>
            )}
            <button
              type="button"
              onClick={restart}
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-xs font-semibold text-[#04101a] transition hover:bg-cyan-300"
            >
              <RotateCcw className="h-4 w-4" /> {en ? "Try again" : "다시 도전"}
            </button>
            <Link
              to={backTo}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 font-display text-xs font-semibold text-slate-200 transition hover:border-white/30"
            >
              <ArrowLeft className="h-4 w-4" /> {en ? "Back" : "돌아가기"}
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-lg border border-cyan-400/30 bg-cyan-400/10 text-cyan-300">
                <ListChecks className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-white">
                  ROUND {step + 1} / {lineup.length} · {en ? game?.enTitle || game?.en : game?.ko}
                </p>
                <p className="text-[11px] text-slate-500">
                  {lineup.map((id) => (en ? GAME_MAP[id]?.enTitle || GAME_MAP[id]?.en : GAME_MAP[id]?.short)).join(" → ")}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
              <Trophy className="h-3.5 w-3.5" />{" "}
              {count
                ? `${count}${en ? " questions" : "문제"}`
                : timedRound
                  ? en
                    ? `60-second round · ${questionCount}-question pool`
                    : `60초 라운드 · ${questionCount}문항 풀`
                  : `${playedCount}${en ? " questions" : "문항"}`}
            </span>
          </div>

          <GamePlayer
            key={`${step}-${difficulty}-${runKey}`}
            gameId={gameId}
            questions={pool}
            count={count || roundSize || undefined}
            language={language}
            tutorialAuto={tutorialAuto}
            onComplete={handleComplete}
            onRestart={() => setRunKey((value) => value + 1)}
            onExit={onExit}
          />
        </>
      )}
    </div>
  );
}