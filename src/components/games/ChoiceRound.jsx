import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Volume2, XCircle } from "lucide-react";
import GameHud from "./GameHud";
import GameResult from "./GameResult";
import ScorePop from "./ScorePop";
import { useKoreanSpeech } from "@/hooks/useKoreanSpeech";
import { accuracyOf, hintFor, shuffle } from "@/lib/gameUtils";
import { liveViewOf } from "@/lib/liveView";
import { roomText } from "@/lib/roomText";
import { getLang } from "@/lib/utils";
import { clearSoloSession, orderPoolByIds, questionKeyOf, readSoloSession, restoreIndex, writeSoloSession } from "@/lib/soloSession";

export default function ChoiceRound({
  questions,
  gameType,
  language,
  count = 6,
  roundTime = 15,
  basePoints = 100,
  speedFactor = 6,
  badge = "ROUND",
  promptLabel = "상황",
  promptLabelEn = "",
  speakMode = false,
  sessionKey = "",
  recordKey = "", onComplete,
  onProgress,
  onRestart,
  onExit,
  paused = false,
}) {
  // 새로고침 이어하기 — 저장된 판이 있으면 같은 문제 순서·문항 번호·점수로 돌아간다.
  const resume = useMemo(() => readSoloSession(sessionKey), [sessionKey]);
  // Shuffle once per question set, not on every new array reference.
  const questionSignature = useMemo(() => (questions || []).map((q) => q.id).join("|"), [questions]);
  const pool = useMemo(
    () => orderPoolByIds((questions || []).filter((q) => q.game_type === gameType), resume?.ids, count, shuffle),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [questionSignature, gameType, count],
  );
  const [index, setIndex] = useState(() => restoreIndex(resume, pool.length));
  const [score, setScore] = useState(() => Number(resume?.score) || 0);
  const [combo, setCombo] = useState(() => Number(resume?.combo) || 0);
  const [timeLeft, setTimeLeft] = useState(roundTime);
  const [picked, setPicked] = useState(null);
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
  const { supported, speaking, failed, speak } = useKoreanSpeech(current?.language === "en" ? "en-US" : "ko-KR");
  // 2026-12-26 🎧 듣기 음성 실패 대비 — 미지원·재생 오류·무음이면 문장 텍스트 폴백을 띄운다(막다른 길 금지).
  const speechFallback = speakMode && (supported === false || failed);
  const uiLang = getLang();
  const choices = useMemo(() => shuffle(current?.choices || []), [current]);

  useEffect(() => {
    onProgress?.({
      score,
      combo,
      accuracy: accuracyOf(stats.current.correct, stats.current.total),
      prompt: current?.prompt || current?.answer || "",
      liveView: liveViewOf({
        gameId: gameType,
        // H-2: 중계 힌트는 선수 화면에 보이는 힌트와 같은 것(영어 대회면 영어 힌트)을 내보낸다.
        hint: hintFor(current, en) || "",
        answer: current?.answer || "",
        questionIndex: index,
        totalQuestions: pool.length,
        prompt: current?.prompt || current?.answer || "",
        options: choices,
        currentInput: "",
        selectedOption: picked && picked !== "__timeout__" ? picked : "",
        lastResult: picked ? (picked === current?.answer ? "correct" : "wrong") : null,
        score,
        combo,
        accuracy: accuracyOf(stats.current.correct, stats.current.total),
        elapsedMs: (roundTime - timeLeft) * 1000,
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

  useEffect(() => {
    if (!speakMode || !current || done || paused) return;
    speak(current.prompt);
  }, [current, speakMode, done, paused]);

  function finish() {
    setDone(true);
    onComplete({
      score: stats.current.score,
      accuracy: accuracyOf(stats.current.correct, stats.current.total),
      combo: stats.current.maxCombo,
    });
  }

  function answer(choice) {
    if (paused || locked.current || !current) return;
    locked.current = true;
    setPicked(choice || "__timeout__");
    stats.current.total += 1;
    if (choice && choice === current.answer) {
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
    setTimeLeft(roundTime);
    const startedAt = Date.now();
    const tick = setInterval(() => {
      const left = roundTime - Math.floor((Date.now() - startedAt) / 1000);
      setTimeLeft(Math.max(0, left));
      if (left <= 0) {
        clearInterval(tick);
        answer(null);
      }
    }, 200);
    return () => clearInterval(tick);
  }, [index, done, paused]);

  if (!current) {
    return (
      <div className="panel p-8 text-center text-sm text-slate-400">
        {en ? "Could not load questions." : "문제를 불러오지 못했습니다."}
      </div>
    );
  }

  if (done) {
    return (
      <GameResult
        en={en}
        label={en ? "Round finished" : "라운드 종료"}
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
  const isCorrectPick = picked === current.answer;
  const hintText = hintFor(current, en);

  return (
    <div className="space-y-3">
      <GameHud
        label={`${badge} ${index + 1}/${pool.length}`}
        score={score}
        combo={combo}
        timeLeft={timeLeft}
        progress={((index + (roundTime - timeLeft) / roundTime) / pool.length) * 100}
      />

      <div className="panel relative overflow-hidden p-5 sm:p-7" data-tutorial="question-card">
        <div className="pointer-events-none absolute -right-10 -top-14 h-36 w-36 rounded-full bg-violet-500/20 blur-3xl" />
        {/* 🃏 정답 순간 탁 붙는 점수 팝업(+10 · 연속 콤보) */}
        <ScorePop show={revealed && isCorrectPick} combo={combo} />
        <p className="eyebrow text-[9px]">{en && promptLabelEn ? promptLabelEn : promptLabel}</p>

        {speakMode ? (
          <div className="mt-3 space-y-2">
            <button
              type="button"
              onClick={() => speak(current.prompt)}
              disabled={supported === false}
              data-tutorial="listening-replay"
              data-testid="listening-replay-btn"
              data-speaking={speaking ? "1" : "0"}
              className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-4 py-3 font-display text-xs font-semibold tracking-[0.12em] text-cyan-200 transition hover:bg-cyan-400/20 disabled:opacity-50"
            >
              <Volume2 className={`h-4 w-4 ${speaking ? "animate-pulse" : ""}`} /> {en ? "Replay" : "다시 듣기 · REPLAY"}
            </button>
            {/* 2026-12-26 🎧 음성을 못 불러왔을 때 — 안내 + 들려줄 문장을 글로 보여 준다(답을 고르기 전에도). */}
            {speechFallback && (
              <div
                data-testid="listening-fallback"
                role="status"
                className="rounded-xl border border-amber-400/45 bg-amber-400/10 px-3 py-2.5"
              >
                <p className="text-[12px] font-semibold text-amber-200">
                  {roomText(uiLang, "음성을 불러오지 못했어요 — 문장을 보고 풀어 주세요")}
                </p>
                <p className="mt-1 font-display text-[9px] uppercase tracking-[0.16em] text-amber-200/70">
                  {roomText(uiLang, "듣기 문장")}
                </p>
                <p className="mt-0.5 break-keep break-words text-sm font-semibold text-white">{current.prompt}</p>
              </div>
            )}
            {/* 정답을 고르기 전에는 대본(정답 문장)을 노출하지 않는다(2026-12-14 수정). */}
            {revealed && <p className="text-sm text-slate-300">{current.prompt}</p>}
          </div>
        ) : (
          <h3 className="mt-3 text-xl font-semibold leading-snug text-white sm:text-2xl">{current.prompt}</h3>
        )}
        {/* 🃏 TOP5 #4 — 뜻(번역)은 답을 고른 뒤에 공개. 영어 문제의 구조 힌트(글자 수)만 답 전에 보여 준다. */}
        {!speakMode && hintText && en && <p className="mt-2 text-xs text-slate-500">{hintText}</p>}

        <div className="mt-6 grid gap-2" data-tutorial="choices">
          {choices.map((choice) => {
            const isAnswer = choice === current.answer;
            const isPicked = choice === picked;
            let tone = "border-white/10 bg-white/[0.03] hover:border-cyan-400/40 hover:bg-white/[0.07] text-slate-200";
            if (revealed && isAnswer) tone = "border-emerald-400/50 bg-emerald-400/10 text-emerald-200";
            if (revealed && isPicked && !isAnswer) tone = "border-rose-400/50 bg-rose-500/10 text-rose-200";
            return (
              <button
                key={choice}
                type="button"
                onClick={() => answer(choice)}
                disabled={revealed}
                className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-left text-sm transition-all duration-200 ${tone} ${revealed && isAnswer && isCorrectPick ? "bl-hit" : ""}`}
              >
                <span>{choice}</span>
                {revealed && isAnswer && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />}
                {revealed && isPicked && !isAnswer && <XCircle className="h-4 w-4 shrink-0 text-rose-400" />}
              </button>
            );
          })}
        </div>

        {revealed && (
          <div
            className={`mt-4 rounded-xl border px-4 py-3 text-xs leading-relaxed ${
              isCorrectPick
                ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
                : "border-amber-400/30 bg-amber-400/10 text-amber-200"
            }`}
          >
            {isCorrectPick ? (en ? "Correct! +10" : "정답입니다! +10") : `${en ? "Answer:" : "정답:"} ${current.answer}`}
            {!speakMode && !en && hintText && <span className="ml-1 text-slate-300">· {hintText}</span>}
            {current.explanation && <span className="ml-1 text-slate-300">{current.explanation}</span>}
          </div>
        )}
      </div>
    </div>
  );
}