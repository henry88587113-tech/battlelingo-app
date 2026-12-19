import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Volume2, XCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import GameHud from "./GameHud";
import GameResult from "./GameResult";
import { useKoreanSpeech } from "@/hooks/useKoreanSpeech";
import { accuracyOf, hintFor, isCorrectAnswer, shuffle } from "@/lib/gameUtils";
import { liveViewOf } from "@/lib/liveView";
import { clearSoloSession, orderPoolByIds, questionKeyOf, readSoloSession, restoreIndex, writeSoloSession } from "@/lib/soloSession";

const ROUND_TIME = 20;

export default function ListeningDictation({ questions, count, language, sessionKey = "", recordKey = "", onComplete, onProgress, onRestart, onExit }) {
  // 방장이 고른 문제 수(없으면 6문제).
  const limit = Number(count) > 0 ? Math.max(1, Math.round(Number(count))) : 6;
  // 새로고침 이어하기 — 저장된 문제 순서·문항 번호·점수를 되살린다.
  const resume = useMemo(() => readSoloSession(sessionKey), [sessionKey]);
  // Shuffle once per question set, not on every new array reference.
  const questionSignature = useMemo(() => (questions || []).map((q) => q.id).join("|"), [questions]);
  const pool = useMemo(
    () => orderPoolByIds((questions || []).filter((q) => q.game_type === "listening-dictation"), resume?.ids, limit, shuffle),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [questionSignature, limit],
  );
  const [index, setIndex] = useState(() => restoreIndex(resume, pool.length));
  const [value, setValue] = useState("");
  const [result, setResult] = useState(null);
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
  const inputRef = useRef(null);
  const current = pool[index];
  const en = language === "en" || current?.language === "en";
  const { supported, speaking, speak } = useKoreanSpeech(current?.language === "en" ? "en-US" : "ko-KR");

  useEffect(() => {
    onProgress?.({
      score,
      combo,
      accuracy: accuracyOf(stats.current.correct, stats.current.total),
      prompt: current?.prompt || current?.answer || "",
      liveView: liveViewOf({
        gameId: "listening-dictation",
        // H-2: 중계 힌트는 선수 화면에 보이는 힌트와 같은 것(영어 대회면 영어 힌트)을 내보낸다.
        hint: hintFor(current, en) || "",
        answer: current?.answer || "",
        questionIndex: index,
        totalQuestions: pool.length,
        prompt: current?.prompt || current?.answer || "",
        options: [],
        currentInput: value,
        selectedOption: "",
        lastResult: result,
        score,
        combo,
        accuracy: accuracyOf(stats.current.correct, stats.current.total),
        elapsedMs: (ROUND_TIME - timeLeft) * 1000,
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, score, combo, value, result]);

  useEffect(() => {
    setValue("");
    setResult(null);
    setTimeLeft(ROUND_TIME);
    locked.current = false;
    if (current) speak(current.prompt);
    inputRef.current?.focus();
  }, [index, current?.id]);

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

  function submit(force) {
    if (locked.current || !current) return;
    locked.current = true;
    const correct = !force && isCorrectAnswer(value, current.answer);
    stats.current.total += 1;
    if (correct) {
      const gained = 10;
      stats.current.score += gained;
      stats.current.correct += 1;
      stats.current.maxCombo = Math.max(stats.current.maxCombo, combo + 1);
      setScore(stats.current.score);
      setCombo((c) => c + 1);
      setResult("correct");
    } else {
      setCombo(0);
      setResult("wrong");
    }
    setTimeout(() => {
      if (index + 1 >= pool.length) finish();
      else setIndex((i) => i + 1);
    }, 1400);
  }

  useEffect(() => {
    if (done || !current) return undefined;
    const startedAt = Date.now();
    const tick = setInterval(() => {
      const left = ROUND_TIME - Math.floor((Date.now() - startedAt) / 1000);
      setTimeLeft(Math.max(0, left));
      if (left <= 0) {
        clearInterval(tick);
        submit(true);
      }
    }, 200);
    return () => clearInterval(tick);
  }, [index, done]);

  if (!current) {
    return (
      <div className="panel p-8 text-center text-sm text-slate-400">
        {en ? "Could not load dictation questions." : "받아쓰기 문제를 불러오지 못했습니다."}
      </div>
    );
  }

  if (done) {
    return (
      <GameResult
        en={en}
        label={en ? "Dictation finished" : "받아쓰기 종료"}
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

  return (
    <div className="space-y-3">
      <GameHud
        label={`DICTATION ${index + 1}/${pool.length}`}
        score={score}
        combo={combo}
        timeLeft={timeLeft}
        progress={((index + (ROUND_TIME - timeLeft) / ROUND_TIME) / pool.length) * 100}
      />

      <div className="panel p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="eyebrow text-[9px]">듣고 그대로 입력하세요</p>
          <button
            type="button"
            onClick={() => speak(current.prompt)}
            disabled={supported === false}
            className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-3 py-2 font-display text-[11px] font-semibold tracking-[0.12em] text-cyan-200 transition hover:bg-cyan-400/20 disabled:opacity-50"
          >
            <Volume2 className={`h-4 w-4 ${speaking ? "animate-pulse" : ""}`} /> {en ? "Replay" : "다시 듣기"}
          </button>
        </div>

        {supported === false && (
          <p className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-[11px] text-amber-200">
            이 브라우저에서는 음성 재생을 지원하지 않습니다. 아래 문장을 보고 입력해 보세요.
          </p>
        )}
        {/* 정답 입력 전에는 들려준 문장을 노출하지 않는다(2026-12-14 수정). */}
        {result !== null && <p className="mt-2 text-lg font-semibold text-white">{current.prompt}</p>}

        <Input
          ref={inputRef}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") submit(false);
          }}
          disabled={result !== null}
          placeholder="들린 문장을 입력하세요…"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          className="mt-4 h-12 border-white/15 bg-white/[0.04] text-base text-white placeholder:text-slate-600 focus-visible:border-cyan-400/60 focus-visible:ring-cyan-400/20"
        />

        <div className="mt-3 flex items-center justify-between">
          <button
            type="button"
            onClick={() => submit(false)}
            disabled={!value.trim() || result !== null}
            className="rounded-xl bg-cyan-400 px-4 py-2 font-display text-xs font-semibold tracking-[0.1em] text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-50"
          >
            {en ? "Submit · ENTER" : "제출 · ENTER"}
          </button>
          {result && (
            <span
              className={`inline-flex items-center gap-1.5 text-xs ${
                result === "correct" ? "text-emerald-300" : "text-rose-300"
              }`}
            >
              {result === "correct" ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
              {result === "correct" ? "완벽합니다!" : `정답: ${current.answer}`}
            </span>
          )}
        </div>

        <p className="mt-3 text-[11px] text-slate-500">
          띄어쓰기와 문장부호는 채점에서 제외됩니다. 정답은 하나만 인정됩니다.
          {hintFor(current, en) && <span className="ml-1 text-slate-600">({hintFor(current, en)})</span>}
        </p>
      </div>
    </div>
  );
}