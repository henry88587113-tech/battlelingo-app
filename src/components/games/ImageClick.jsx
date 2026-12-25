import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import GameHud from "./GameHud";
import GameResult from "./GameResult";
import ScorePop from "./ScorePop";
import { accuracyOf, hintFor, shuffle } from "@/lib/gameUtils";
import { liveViewOf } from "@/lib/liveView";
import { clearSoloSession, orderPoolByIds, questionKeyOf, readSoloSession, restoreIndex, writeSoloSession } from "@/lib/soloSession";

const ROUND_TIME = 15;

export default function ImageClick({ questions, count, language, sessionKey = "", recordKey = "", onComplete, onProgress, onRestart, onExit, paused = false }) {
  // paused: 2026-12-26 인터랙티브 튜토리얼이 열려 있는 동안 타이머·입력을 멈춘다(첫 문제 시간 보호).
  // 방장이 고른 문제 수(없으면 8문제).
  const limit = Number(count) > 0 ? Math.max(1, Math.round(Number(count))) : 8;
  // 새로고침 이어하기 — 저장된 문제 순서·문항 번호·점수를 되살린다.
  const resume = useMemo(() => readSoloSession(sessionKey), [sessionKey]);
  // Shuffle once per question set, not on every new array reference.
  const questionSignature = useMemo(() => (questions || []).map((q) => q.id).join("|"), [questions]);
  const pool = useMemo(
    () => orderPoolByIds((questions || []).filter((q) => q.game_type === "image-click"), resume?.ids, limit, shuffle),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [questionSignature, limit],
  );
  const [index, setIndex] = useState(() => restoreIndex(resume, pool.length));
  const [picked, setPicked] = useState(null);
  const [score, setScore] = useState(() => Number(resume?.score) || 0);
  const [combo, setCombo] = useState(() => Number(resume?.combo) || 0);
  const [timeLeft, setTimeLeft] = useState(ROUND_TIME);
  const [done, setDone] = useState(false);
  const stats = useRef({
    score: Number(resume?.stats?.score) || Number(resume?.score) || 0,
    correct: Number(resume?.stats?.correct) || 0,
    total: Number(resume?.stats?.total) || 0,
    maxCombo: Number(resume?.stats?.maxCombo) || 0,
  });
  const locked = useRef(false);
  const timers = useRef([]);

  const current = pool[index];
  const en = language === "en" || current?.language === "en";
  const cards = useMemo(() => shuffle(current?.cards || []), [current]);
  const choices = useMemo(() => shuffle(current?.choices || []), [current]);

  useEffect(() => {
    onProgress?.({
      score,
      combo,
      accuracy: accuracyOf(stats.current.correct, stats.current.total),
      prompt: current?.prompt || current?.answer || "",
      liveView: liveViewOf({
        gameId: "image-click",
        // H-2: 중계 힌트는 선수 화면에 보이는 힌트와 같은 것(영어 대회면 영어 힌트)을 내보낸다.
        hint: hintFor(current, en) || "",
        answer: current?.answer || "",
        questionIndex: index,
        totalQuestions: pool.length,
        prompt: current?.prompt || current?.answer || "",
        options: cards.length ? cards.map((card) => card.label) : choices,
        currentInput: "",
        selectedOption: picked && picked !== "__timeout__" ? picked : "",
        lastResult: picked ? (picked === current?.answer ? "correct" : "wrong") : null,
        score,
        combo,
        accuracy: accuracyOf(stats.current.correct, stats.current.total),
        elapsedMs: (ROUND_TIME - timeLeft) * 1000,
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, score, combo, picked]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // 진행을 브라우저에 남긴다 — 새로고침해도 같은 판으로 돌아온다(끝나면 지운다).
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
      stats: stats.current,
    });
  }, [sessionKey, done, index, score, combo, pool]);

  function finish() {
    setDone(true);
    onComplete({
      score: stats.current.score,
      accuracy: accuracyOf(stats.current.correct, stats.current.total),
      combo: stats.current.maxCombo,
    });
  }

  function answer(value) {
    if (paused || locked.current || !current) return;
    locked.current = true;
    setPicked(value || "__timeout__");
    stats.current.total += 1;
    if (value && value === current.answer) {
      const gained = 10;
      stats.current.score += gained;
      stats.current.correct += 1;
      stats.current.maxCombo = Math.max(stats.current.maxCombo, combo + 1);
      setScore(stats.current.score);
      setCombo((c) => c + 1);
    } else {
      setCombo(0);
    }
    const isLast = index + 1 >= pool.length;
    timers.current.push(
      setTimeout(() => {
        locked.current = false;
        setPicked(null);
        if (isLast) finish();
        else setIndex((i) => i + 1);
      }, 1000),
    );
  }

  useEffect(() => {
    if (done || !current || paused) return undefined;
    setTimeLeft(ROUND_TIME);
    const startedAt = Date.now();
    const tick = setInterval(() => {
      const left = ROUND_TIME - Math.floor((Date.now() - startedAt) / 1000);
      setTimeLeft(Math.max(0, left));
      if (left <= 0) {
        clearInterval(tick);
        answer(null);
      }
    }, 200);
    return () => clearInterval(tick);
  }, [index, done, paused]);

  if (!current) {
    return <div className="panel p-8 text-center text-sm text-slate-400">{en ? "Could not load image questions." : "이미지 문제를 불러오지 못했습니다."}</div>;
  }

  if (done) {
    return (
      <GameResult
        en={en}
        label={en ? "Image click finished" : "이미지 클릭 종료"}
        score={stats.current.score}
        accuracy={accuracyOf(stats.current.correct, stats.current.total)}
        combo={stats.current.maxCombo}
        total={stats.current.total}
        recordKey={recordKey}
        onRestart={onRestart}
        onExit={onExit}
      />
    );
  }

  const revealed = picked !== null;
  const cardMode = cards.length > 0;
  const hintText = hintFor(current, en);

  return (
    <div className="space-y-3">
      <GameHud
        label={`IMAGE ${index + 1}/${pool.length}`}
        score={score}
        combo={combo}
        timeLeft={timeLeft}
        progress={((index + (ROUND_TIME - timeLeft) / ROUND_TIME) / pool.length) * 100}
        accent="text-amber-300"
      />

      <div className="panel relative p-5 sm:p-7">
        {/* 🃏 정답 순간 탁 붙는 점수 팝업(+10 · 연속 콤보) */}
        <ScorePop show={picked === current.answer} combo={combo} />
        <p className="eyebrow text-[9px]">
          {cardMode
            ? en ? "Pick the picture that matches the word" : "단어에 맞는 그림을 고르세요"
            : en ? "Pick the word that matches the picture" : "그림에 맞는 단어를 고르세요"}
        </p>

        {cardMode ? (
          <h3 className="mt-3 text-center font-heading text-3xl font-bold text-white sm:text-4xl" data-tutorial="image-prompt">{current.prompt}</h3>
        ) : (
          <div className="mt-3 flex flex-col items-center gap-1" data-tutorial="image-prompt">
            <span className="text-6xl leading-none sm:text-7xl">{current.image}</span>
            {/* 🃏 TOP5 #4 — 그림의 뜻(번역)은 답을 고른 뒤에 공개. 영어 문제의 구조 힌트만 답 전에 보여 준다. */}
            {hintText && (en || revealed) && <p className="text-xs text-slate-500">{hintText}</p>}
          </div>
        )}

        {cardMode ? (
          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3" data-tutorial="image-choices">
            {cards.map((card) => {
              const isAnswer = card.label === current.answer;
              const isPicked = card.label === picked;
              let tone = "border-white/10 bg-white/[0.04] hover:border-amber-400/45 hover:bg-white/[0.08]";
              if (revealed && isAnswer) tone = "border-emerald-400/60 bg-emerald-400/10";
              if (revealed && isPicked && !isAnswer) tone = "border-rose-400/60 bg-rose-500/10";
              return (
                <button
                  key={card.label}
                  type="button"
                  onClick={() => answer(card.label)}
                  disabled={revealed}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-4 transition-all duration-200 ${tone} ${revealed && isAnswer && picked === current.answer ? "bl-hit" : ""}`}
                >
                  <span className="text-4xl leading-none sm:text-5xl">{card.emoji}</span>
                  <span className="text-[11px] text-slate-300">{card.label}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="mt-5 grid gap-2 sm:grid-cols-2" data-tutorial="image-choices">
            {choices.map((choice) => {
              const isAnswer = choice === current.answer;
              const isPicked = choice === picked;
              let tone = "border-white/10 bg-white/[0.03] hover:border-amber-400/45 hover:bg-white/[0.07] text-slate-200";
              if (revealed && isAnswer) tone = "border-emerald-400/50 bg-emerald-400/10 text-emerald-200";
              if (revealed && isPicked && !isAnswer) tone = "border-rose-400/50 bg-rose-500/10 text-rose-200";
              return (
                <button
                  key={choice}
                  type="button"
                  onClick={() => answer(choice)}
                  disabled={revealed}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3.5 text-left text-base transition ${tone} ${revealed && isAnswer && picked === current.answer ? "bl-hit" : ""}`}
                >
                  <span>{choice}</span>
                  {revealed && isAnswer && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />}
                  {revealed && isPicked && !isAnswer && <XCircle className="h-4 w-4 shrink-0 text-rose-400" />}
                </button>
              );
            })}
          </div>
        )}

        {revealed && (
          <div
            className={`mt-4 rounded-xl border px-4 py-3 text-xs ${
              picked === current.answer
                ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
                : "border-amber-400/30 bg-amber-400/10 text-amber-200"
            }`}
          >
            {picked === current.answer ? (en ? "Correct! +10" : "정답입니다! +10") : `${en ? "Answer:" : "정답:"} ${current.answer}`}
            {!cardMode && !en && hintText && revealed && <span className="ml-1 text-slate-300">· {hintText}</span>}
          </div>
        )}
      </div>
    </div>
  );
}