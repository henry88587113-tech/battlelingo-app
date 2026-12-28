import { useEffect, useMemo, useRef, useState } from "react";
import { Languages, Timer } from "lucide-react";
import GameHud from "./GameHud";
import GameResult from "./GameResult";
import ScorePop from "./ScorePop";
import TikitakaThread from "./TikitakaThread";
import TikitakaReview from "./TikitakaReview";
import { accuracyOf, isCorrectAnswer, shuffle } from "@/lib/gameUtils";
import { liveViewOf } from "@/lib/liveView";
import { clearSoloSession, orderPoolByIds, questionKeyOf, readSoloSession, restoreIndex, writeSoloSession } from "@/lib/soloSession";

// 2026-12-28 뮤즈 검수 #4 — 9초는 초1·70대에게 너무 빨랐다 → 15초(중급 13 · 고급 11)로 여유 있게.
const TURN_SECONDS = { beginner: 15, intermediate: 13, advanced: 11 };
const TURNS = 6;

export default function TikitakaGame({ questions, count, language, sessionKey = "", recordKey = "", onComplete, onProgress, onRestart, onExit, paused = false }) {
  // 방장이 고른 문제 수(없으면 6턴).
  const roundSize = Number(count) > 0 ? Math.max(1, Math.round(Number(count))) : TURNS;
  // 새로고침 이어하기 — 문제 순서·턴 번호·점수·지난 대화를 되살린다.
  const resume = useMemo(() => readSoloSession(sessionKey), [sessionKey]);
  // Shuffle once per question set, not on every new array reference.
  const questionSignature = useMemo(() => (questions || []).map((q) => q.id).join("|"), [questions]);
  const pool = useMemo(
    () => orderPoolByIds((questions || []).filter((q) => q.game_type === "tikkitaka"), resume?.ids, roundSize, shuffle),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [questionSignature, roundSize],
  );
  const [index, setIndex] = useState(() => restoreIndex(resume, pool.length));
  const [turns, setTurns] = useState(() => (Array.isArray(resume?.turns) ? resume.turns : []));
  const [score, setScore] = useState(() => Number(resume?.score) || 0);
  const [combo, setCombo] = useState(() => Number(resume?.combo) || 0);
  const [picked, setPicked] = useState(null);
  const [remaining, setRemaining] = useState(() => TURN_SECONDS[pool[0]?.difficulty] || TURN_SECONDS.beginner);
  const [showHint, setShowHint] = useState(false);
  const [done, setDone] = useState(false);
  const stats = useRef({
    score: Number(resume?.stats?.score) || Number(resume?.score) || 0,
    correct: Number(resume?.stats?.correct) || 0,
    total: Number(resume?.stats?.total) || 0,
    maxCombo: Number(resume?.stats?.maxCombo) || 0,
  });
  const locked = useRef(false);
  const timers = useRef([]);
  const answerRef = useRef(() => {});
  const bottomRef = useRef(null);

  const current = pool[index];
  const en = language === "en" || current?.language === "en";
  const limit = TURN_SECONDS[current?.difficulty] || TURN_SECONDS.beginner;
  const choices = useMemo(() => shuffle(current?.choices || []), [current]);
  const revealed = picked !== null;

  useEffect(() => {
    onProgress?.({
      score,
      combo,
      accuracy: accuracyOf(stats.current.correct, stats.current.total),
      prompt: current?.prompt || current?.answer || "",
      liveView: liveViewOf({
        gameId: "tikkitaka",
        hint: current?.hint || "",
        answer: current?.answer || "",
        questionIndex: index,
        totalQuestions: pool.length,
        prompt: current?.prompt || current?.answer || "",
        options: choices,
        currentInput: "",
        selectedOption: picked && picked !== "__timeout__" ? picked : "",
        lastResult: picked ? (isCorrectAnswer(picked, current?.answer) ? "correct" : "wrong") : null,
        score,
        combo,
        accuracy: accuracyOf(stats.current.correct, stats.current.total),
        elapsedMs: Math.round((limit - remaining) * 1000),
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, score, combo, picked]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // 진행을 브라우저에 남긴다 — 새로고침해도 같은 턴·점수·지난 대화로 돌아온다(끝나면 지운다).
  useEffect(() => {
    if (!sessionKey) return;
    if (done) {
      clearSoloSession(sessionKey);
      return;
    }
    writeSoloSession(sessionKey, {
      ids: pool.map(questionKeyOf),
      index,
      score,
      combo,
      turns,
      stats: stats.current,
    });
  }, [sessionKey, done, index, score, combo, turns, pool]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [index, turns.length]);

  function finish() {
    setDone(true);
    onComplete({
      score: stats.current.score,
      accuracy: accuracyOf(stats.current.correct, stats.current.total),
      combo: stats.current.maxCombo,
    });
  }

  // One reply, one answer: 정답 1개당 10점.
  function answer(choice) {
    if (paused || locked.current || !current) return;
    locked.current = true;
    const left = Math.max(0, Math.min(limit, remaining));
    const correct = Boolean(choice) && isCorrectAnswer(choice, current.answer);
    const gained = correct ? 10 : 0;

    stats.current.total += 1;
    if (correct) {
      stats.current.score += gained;
      stats.current.correct += 1;
      stats.current.maxCombo = Math.max(stats.current.maxCombo, combo + 1);
      setScore(stats.current.score);
      setCombo(combo + 1);
    } else {
      setCombo(0);
    }

    setPicked(choice || "__timeout__");
    setTurns((list) => [
      ...list,
      {
        prompt: current.prompt,
        prompt_en: current.prompt_en,
        answer: current.answer,
        picked: choice || "",
        correct,
        gained,
        tip: current.explanation || current.hint || "",
      },
    ]);

    const isLast = index + 1 >= pool.length;
    timers.current.push(
      setTimeout(() => {
        locked.current = false;
        setPicked(null);
        if (isLast) finish();
        else setIndex((i) => i + 1);
      }, 1500),
    );
  }

  useEffect(() => {
    answerRef.current = answer;
  });

  useEffect(() => {
    if (done || !current || paused) return undefined;
    setRemaining(limit);
    const startedAt = Date.now();
    const tick = setInterval(() => {
      if (locked.current) return; // answered: freeze the bar while the reply shows
      const left = Math.max(0, limit - (Date.now() - startedAt) / 1000);
      setRemaining(left);
      if (left <= 0) {
        clearInterval(tick);
        answerRef.current(null);
      }
    }, 100);
    return () => clearInterval(tick);
  }, [index, done, limit, paused]);

  if (!pool.length) {
    return (
      <div className="panel p-8 text-center text-sm text-slate-400">
        {en ? "Could not load tikkitaka situations." : "티키타카 상황을 불러오지 못했습니다."}
      </div>
    );
  }

  if (done) {
    return (
      <div className="space-y-3">
        <GameResult
          en={en}
          label={en ? "Tikkitaka finished" : "티키타카 종료"}
          score={stats.current.score}
          accuracy={accuracyOf(stats.current.correct, stats.current.total)}
          combo={stats.current.maxCombo}
          total={stats.current.total}
          recordKey={recordKey}
          onRestart={onRestart}
          onExit={onExit}
        />
        <TikitakaReview turns={turns} showHint={showHint} en={en} />
      </div>
    );
  }

  const lastTurn = turns[turns.length - 1];
  const barPct = Math.max(0, Math.min(100, (remaining / limit) * 100));

  return (
    <div className="space-y-3">
      <GameHud
        label={`TIKI ${index + 1}/${pool.length}`}
        score={score}
        combo={combo}
        timeLeft={remaining}
        progress={((index + (limit - remaining) / limit) / pool.length) * 100}
        accent="text-violet-300"
      />

      <div className="panel relative overflow-hidden p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-12 -top-16 h-40 w-40 rounded-full bg-violet-500/20 blur-3xl" />
        {/* 🃏 정답 순간 탁 붙는 점수 팝업(+10 · 연속 콤보) */}
        <ScorePop show={revealed && Boolean(lastTurn?.correct)} combo={combo} />

        <div className="relative flex items-center justify-between gap-2">
          <p className="eyebrow text-[9px]">
            {en ? "Conversation relay · choose the natural reply" : "대화 릴레이 · 가장 자연스러운 대답은?"}
          </p>
          <button
            type="button"
            onClick={() => setShowHint((value) => !value)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 font-display text-[10px] tracking-[0.14em] transition ${
              showHint
                ? "border-violet-400/50 bg-violet-500/15 text-violet-200"
                : "border-white/15 bg-white/[0.04] text-slate-400 hover:border-violet-400/40"
            }`}
          >
            <Languages className="h-3 w-3" /> {showHint ? "HINT ON" : "HINT OFF"}
          </button>
        </div>

        <div className="relative mt-4 max-h-[340px] overflow-y-auto pr-1 no-scrollbar" data-tutorial="tikitaka-thread">
          <TikitakaThread turns={turns} current={revealed ? null : current} showHint={showHint} en={en} />
          <div ref={bottomRef} />
        </div>

        <div className="mt-4 flex items-center gap-2" data-tutorial="tikitaka-timer">
          <Timer className={`h-3.5 w-3.5 shrink-0 ${barPct < 30 ? "text-rose-400" : "text-violet-300"}`} />
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
            <div
              className={`h-full rounded-full transition-[width] duration-100 ${
                barPct < 30 ? "bg-rose-400" : "bg-gradient-to-r from-violet-400 to-cyan-400"
              }`}
              style={{ width: `${barPct}%` }}
            />
          </div>
          <span
            className={`w-12 shrink-0 text-right font-display text-xs tabular-nums ${
              barPct < 30 ? "text-rose-400" : "text-slate-300"
            }`}
          >
            {remaining.toFixed(1)}s
          </span>
        </div>

        {revealed ? (
          <div
            className={`mt-4 rounded-xl border px-4 py-3 text-xs leading-relaxed ${
              lastTurn?.correct
                ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200 bl-hit"
                : "border-amber-400/30 bg-amber-400/10 text-amber-200"
            }`}
          >
            {lastTurn?.correct ? (en ? `Correct! +${lastTurn.gained}` : `정답입니다! +${lastTurn.gained}`) : `${en ? "Answer:" : "정답:"} ${current.answer}`}
            {lastTurn?.tip && <span className="ml-1 text-slate-300">{lastTurn.tip}</span>}
          </div>
        ) : (
          <div className="mt-4 grid gap-2" data-tutorial="tikitaka-choices">
            {choices.map((choice) => (
              <button
                key={choice}
                type="button"
                onClick={() => answer(choice)}
                className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-left text-sm text-slate-200 transition hover:border-violet-400/45 hover:bg-white/[0.07]"
              >
                {choice}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}