import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import GameHud from "./GameHud";
import GameResult from "./GameResult";
import ScorePop from "./ScorePop";
import { accuracyOf, hintFor, isCorrectChoice, shuffle, usableSentenceOrderQuestions } from "@/lib/gameUtils";
import { liveViewOf } from "@/lib/liveView";
import { clearSoloSession, orderPoolByIds, questionKeyOf, readSoloSession, restoreIndex, writeSoloSession } from "@/lib/soloSession";

const ROUND_TIME = 25;

export default function SentenceOrder({ questions, count, language, sessionKey = "", recordKey = "", onComplete, onProgress, onRestart, onExit, paused = false }) {
  // paused: 2026-12-26 인터랙티브 튜토리얼이 열려 있는 동안 타이머·입력을 멈춘다(첫 문제 시간 보호).
  // 방장이 고른 문제 수(없으면 6문제).
  const limit = Number(count) > 0 ? Math.max(1, Math.round(Number(count))) : 6;
  // 새로고침 이어하기 — 저장된 문제 순서·문항 번호·점수를 되살린다.
  const resume = useMemo(() => readSoloSession(sessionKey), [sessionKey]);
  // Shuffle once per question set, not on every new array reference.
  const questionSignature = useMemo(() => (questions || []).map((q) => q.id).join("|"), [questions]);
  const pool = useMemo(() => {
    // 2026-12-25 (N6): 문장 배열 데이터 검증 — 프롬프트(prompt)나 단어(tokens)가 비어 있는 문항은
    // 출제 전에 보완(단어를 이어 붙임)하거나 제외한다. 프롬프트 없는 문항이 나와 "단어 칩만" 보이던 문제 방지.
    const usable = usableSentenceOrderQuestions(questions);
    return orderPoolByIds(usable, resume?.ids, limit, shuffle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questionSignature, limit]);
  const [index, setIndex] = useState(() => restoreIndex(resume, pool.length));
  const [placed, setPlaced] = useState([]);
  const [bank, setBank] = useState([]);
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

  const current = pool[index];
  const en = language === "en" || current?.language === "en";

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
    onProgress?.({
      score,
      combo,
      accuracy: accuracyOf(stats.current.correct, stats.current.total),
      prompt: current?.prompt || current?.answer || "",
      liveView: liveViewOf({
        gameId: "sentence-order",
        // H-2: 중계 힌트는 선수 화면에 보이는 힌트와 같은 것(영어 대회면 영어 힌트)을 내보낸다.
        hint: hintFor(current, en) || "",
        answer: current?.answer || "",
        questionIndex: index,
        totalQuestions: pool.length,
        prompt: current?.prompt || current?.answer || "",
        options: current?.tokens || [],
        currentInput: placed.join(" "),
        selectedOption: "",
        lastResult: result,
        score,
        combo,
        accuracy: accuracyOf(stats.current.correct, stats.current.total),
        elapsedMs: (ROUND_TIME - timeLeft) * 1000,
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, score, combo, placed, result]);

  useEffect(() => {
    if (!current) return;
    setBank(shuffle(current.tokens || []).map((token, i) => ({ token, id: `${i}-${token}` })));
    setPlaced([]);
    setResult(null);
    setTimeLeft(ROUND_TIME);
    locked.current = false;
  }, [index, current?.id]);

  function finish() {
    setDone(true);
    onComplete({
      score: stats.current.score,
      accuracy: accuracyOf(stats.current.correct, stats.current.total),
      combo: stats.current.maxCombo,
    });
  }

  function settle(correct) {
    if (locked.current) return;
    locked.current = true;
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
    }, 1100);
  }

  function place(item) {
    if (paused || locked.current || !current) return;
    const nextPlaced = [...placed, item.token];
    setPlaced(nextPlaced);
    setBank(bank.filter((entry) => entry.id !== item.id));
    if (nextPlaced.length === (current.tokens || []).length) {
      settle(isCorrectChoice(nextPlaced.join(" "), current));
    }
  }

  function undo() {
    if (paused || locked.current || !placed.length) return;
    const last = placed[placed.length - 1];
    setPlaced(placed.slice(0, -1));
    setBank([...bank, { token: last, id: `${Date.now()}-${last}` }]);
  }

  useEffect(() => {
    if (done || !current || paused) return undefined;
    const startedAt = Date.now();
    const tick = setInterval(() => {
      const left = ROUND_TIME - Math.floor((Date.now() - startedAt) / 1000);
      setTimeLeft(Math.max(0, left));
      if (left <= 0) {
        clearInterval(tick);
        if (!locked.current) {
          locked.current = true;
          stats.current.total += 1;
          setCombo(0);
          setResult("wrong");
          setTimeout(() => {
            if (index + 1 >= pool.length) finish();
            else setIndex((i) => i + 1);
          }, 1100);
        }
      }
    }, 200);
    return () => clearInterval(tick);
  }, [index, done, paused]);

  if (!current) {
    return (
      <div className="panel p-8 text-center text-sm text-slate-400">
        {en ? "Could not load sentence-order questions." : "문장 배열 문제를 불러오지 못했습니다."}
      </div>
    );
  }

  if (done) {
    return (
      <GameResult
        en={en}
        label={en ? "Sentence order finished" : "문장 배열 종료"}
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
        label={`ORDER ${index + 1}/${pool.length}`}
        score={score}
        combo={combo}
        timeLeft={timeLeft}
        progress={((index + (ROUND_TIME - timeLeft) / ROUND_TIME) / pool.length) * 100}
        accent="text-emerald-300"
      />

      <div className="panel relative p-5 sm:p-7" data-testid="sentence-order-card">
        {/* 🃏 정답 순간 탁 붙는 점수 팝업(+10 · 연속 콤보) */}
        <ScorePop show={result === "correct"} combo={combo} />
        <div className="flex items-center justify-between gap-2">
          <p className="eyebrow shrink-0 text-[9px]" data-testid="sentence-order-guide">{en ? "Tap the words in order" : "단어를 순서대로 탭하세요"}</p>
          <p
            className="min-w-0 flex-1 break-words text-right text-[11px] leading-snug text-slate-500"
            data-testid="sentence-order-prompt"
          >
            {hintFor(current, en)}
          </p>
        </div>

        <div className={`mt-4 min-h-[74px] rounded-xl border border-white/10 bg-black/30 p-3 ${result === "correct" ? "bl-hit" : ""}`} data-tutorial="placed-area">
          {placed.length === 0 ? (
            <p className="py-3 text-center text-xs text-slate-600">
              {en ? "Tap the word chips below to build the sentence." : "아래 단어 칩을 눌러 문장을 만드세요."}
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {placed.map((token, i) => (
                <span
                  key={`${token}-${i}`}
                  className="rounded-lg border border-emerald-400/40 bg-emerald-400/10 px-2.5 py-1.5 text-sm text-emerald-100"
                >
                  {token}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5" data-tutorial="word-bank">
          {bank.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => place(item)}
              disabled={result !== null}
              className="rounded-lg border border-white/15 bg-white/[0.05] px-3 py-2 text-sm text-slate-200 transition hover:border-cyan-400/45 hover:bg-white/[0.09] disabled:opacity-50"
            >
              {item.token}
            </button>
          ))}
        </div>

        <div className="mt-4 flex items-center justify-between">
          <button
            type="button"
            onClick={undo}
            disabled={!placed.length || result !== null}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-400 transition hover:border-white/25 hover:text-slate-200 disabled:opacity-40"
          >
            <RotateCcw className="h-3 w-3" /> {en ? "Undo last word" : "마지막 단어 되돌리기"}
          </button>
          {result && (
            <span className={`inline-flex items-center gap-1.5 text-xs ${result === "correct" ? "text-emerald-300" : "text-amber-300"}`}>
              {result === "correct" ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
              {result === "correct" ? (en ? "Perfect sentence! +10" : "완벽한 문장입니다! +10") : `${en ? "Answer:" : "정답:"} ${current.answer}`}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}