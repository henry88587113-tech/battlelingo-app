import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import GameHud from "./GameHud";
import GameResult from "./GameResult";
import ScorePop from "./ScorePop";
import { accuracyOf, hintFor, shuffle } from "@/lib/gameUtils";
import { liveViewOf } from "@/lib/liveView";
import { clearSoloSession, orderPoolByIds, questionKeyOf, readSoloSession, restoreIndex, writeSoloSession } from "@/lib/soloSession";
import { roomText } from "@/lib/roomText";
import { getLang } from "@/lib/utils";
import {
  bindBeforeInputGuard,
  createTypingGuard,
  isSpacingOnlyMismatch,
  isStrictTypingAnswerAny,
} from "@/lib/typingGuard";
import { reportDictationShadow, reportGuardBlockTrace, reportDictationRoundTrace } from "@/lib/dictationShadow";

const ROUND_TIME = 18;

export default function VerbTyping({ questions, count, language, sessionKey = "", recordKey = "", onComplete, onProgress, onRestart, onExit, paused = false }) {
  // paused: 2026-12-26 인터랙티브 튜토리얼이 열려 있는 동안 타이머·입력을 멈춘다(첫 문제 시간 보호).
  // 방장이 고른 문제 수(없으면 8문제).
  const limit = Number(count) > 0 ? Math.max(1, Math.round(Number(count))) : 8;
  // 새로고침 이어하기 — 저장된 문제 순서·문항 번호·점수를 되살린다.
  const resume = useMemo(() => readSoloSession(sessionKey), [sessionKey]);
  // Shuffle once per question set, not on every new array reference.
  const questionSignature = useMemo(() => (questions || []).map((q) => q.id).join("|"), [questions]);
  const pool = useMemo(
    () => orderPoolByIds((questions || []).filter((q) => q.game_type === "verb-typing"), resume?.ids, limit, shuffle),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [questionSignature, limit],
  );
  const [index, setIndex] = useState(() => restoreIndex(resume, pool.length));
  const [value, setValue] = useState("");
  const [result, setResult] = useState(null);
  const [spacingHint, setSpacingHint] = useState(false);
  // 2026-12-23: 음성 입력·붙여넣기 감지 토스트(7개국어).
  const [guardWarn, setGuardWarn] = useState("");
  const guardRef = useRef(null);
  if (!guardRef.current) guardRef.current = createTypingGuard();
  const guardTimerRef = useRef(0);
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

  useEffect(() => {
    onProgress?.({
      score,
      combo,
      accuracy: accuracyOf(stats.current.correct, stats.current.total),
      prompt: current?.prompt || current?.answer || "",
      liveView: liveViewOf({
        gameId: "verb-typing",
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
    guardRef.current?.reset?.("");
    setResult(null);
    setSpacingHint(false);
    setTimeLeft(ROUND_TIME);
    locked.current = false;
  }, [index, current?.id]);

  useEffect(() => () => clearTimeout(guardTimerRef.current), []);

  function warnBlocked() {
    setGuardWarn(roomText(getLang(), "음성 입력·복사 붙여넣기는 대회에서 금지됩니다. 직접 타이핑해 주세요!"));
    if (guardTimerRef.current) clearTimeout(guardTimerRef.current);
    guardTimerRef.current = setTimeout(() => {
      guardTimerRef.current = 0;
      setGuardWarn("");
    }, 3200);
  }

  function handleChange(event) {
    const next = event.target.value;
    const native = event.nativeEvent || {};
    const verdict = guardRef.current.checkInput(value, next, {
      inputType: native.inputType || "",
      isComposing: Boolean(native.isComposing),
    });
    if (verdict.shadow) reportDictationShadow(verdict.shadow);
    if (!verdict.ok) {
      // 섀도우 진단(글자 내용 없음 · inputType/개수/자모 여부만) — 페이지당 코드별 1건.
      reportGuardBlockTrace(guardRef.current, verdict.rule || verdict.reason);
      event.preventDefault?.();
      if (verdict.rollbackTo != null) {
        // React 상태가 이미 rollbackTo 와 같으면 re-render 가 없어 입력창(DOM)이 안 돌아온다 — DOM 도 직접 되돌린다.
        if (event.target) event.target.value = verdict.rollbackTo;
        setValue(verdict.rollbackTo);
      }
      warnBlocked();
      return;
    }
    setValue(next);
  }

  // 2026-12-22: 입력창을 disabled 로 꺼 꾐 모바일 키보드가 문제마다 내려가 버렸다.
  // — 채점 표시 중에도 readOnly 로만 두고, 다음 문제로 넘어가면 곧바로 다시 포커스한다.
  useEffect(() => {
    if (done || result !== null || paused) return undefined;
    const focusNow = () => {
      try {
        inputRef.current?.focus({ preventScroll: true });
      } catch {
        inputRef.current?.focus();
      }
    };
    focusNow();
    const raf = typeof requestAnimationFrame === "function" ? requestAnimationFrame(focusNow) : 0;
    const timer = setTimeout(focusNow, 60);
    return () => {
      if (raf && typeof cancelAnimationFrame === "function") cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [index, result, done, paused]);

  // 2026-12-25: 네이티브 beforeinput(inputType) 차단 — insertFromPaste·insertFromDrop·insertFromYank·insertFromDictation.
  // (insertReplacementText 는 모바일 한글 자판 정상 음절 확정·자동교정이라 beforeinput 에서 막지 않는다 — checkInput 에서 6글자+ 교체만)
  useEffect(() => {
    if (done) return undefined;
    return bindBeforeInputGuard(inputRef.current, guardRef.current, () => warnBlocked());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, done]);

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
    if (paused || locked.current || !current) return;
    locked.current = true;
    // 섀도우 진단: 문항을 마칠 때 이번 문항의 입력 이벤트 흐름 요약(차단·섀도우·자모 0 흔적이 있을 때만 1건).
    reportDictationRoundTrace(guardRef.current);
    const typed = force ? "" : value;
    // 정답 하나만 보지 않고 허용 답(accepts)도 정답으로 인정한다 — 예: ‘마실 거예요’ ↔ ‘마시겠어요·마실게요’.
    // 2026-12-23: 띄어쓰기 엄격 채점 — 앞뒤/연속 공백만 정리, 단어 사이 띄어쓰기는 원문과 정확히.
    // 2026-12-25 23:18 성헌님 결정("마침표없이 가자"): 문장부호(. ? ! ,)는 무시(normalizeTypingText).
    const answers = [current.answer, ...(Array.isArray(current.accepts) ? current.accepts : [])].filter(Boolean);
    const correct = isStrictTypingAnswerAny(typed, answers);
    setSpacingHint(!correct && isSpacingOnlyMismatch(typed, answers));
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
    }, 1200);
  }

  useEffect(() => {
    if (done || !current || paused) return undefined;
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
  }, [index, done, paused]);

  if (!current) {
    return <div className="panel p-8 text-center text-sm text-slate-400">{en ? "Could not load verb questions." : "동사 활용 문제를 불러오지 못했습니다."}</div>;
  }

  if (done) {
    return (
      <GameResult
        en={en}
        label={en ? "Conjugation finished" : "동사 활용 종료"}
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
        label={`CONJUGATION ${index + 1}/${pool.length}`}
        score={score}
        combo={combo}
        timeLeft={timeLeft}
        progress={((index + (ROUND_TIME - timeLeft) / ROUND_TIME) / pool.length) * 100}
        accent="text-violet-300"
      />

      <div className="panel relative p-5 sm:p-7">
        {/* 🃏 정답 순간 탁 붙는 점수 팝업(+10 · 연속 콤보) */}
        <ScorePop show={result === "correct"} combo={combo} />
        <p className="eyebrow text-[9px]">{en ? "Type the correct form" : "활용형을 입력하세요"}</p>
        <h3 className="mt-3 font-heading text-2xl font-semibold text-white" data-tutorial="verb-prompt">{current.prompt}</h3>
        {hintFor(current, en) && <p className="mt-1.5 text-xs text-slate-500">{hintFor(current, en)}</p>}
        {guardWarn && (
          <div
            data-testid="typing-guard-warning"
            role="alert"
            className="mt-3 rounded-xl border-2 border-amber-300 bg-amber-400/15 px-3 py-2 text-center font-display text-[12px] font-bold text-amber-100"
          >
            ⚠️ {guardWarn}
          </div>
        )}

        <Input
          ref={inputRef}
          data-tutorial="answer-input"
          value={value}
          onChange={handleChange}
          onKeyDown={(event) => {
            guardRef.current.keyDown();
            if (event.key === "Enter") submit(false);
          }}
          onCompositionStart={(event) => guardRef.current.compositionStart(event?.target?.value)}
          onCompositionEnd={(event) => {
            const verdict = guardRef.current.compositionEnd(value, event.target.value);
            if (!verdict.ok) {
              reportGuardBlockTrace(guardRef.current, verdict.rule || verdict.reason);
              const rollback = verdict.rollbackTo != null ? verdict.rollbackTo : value;
              if (event.target) event.target.value = rollback;
              setValue(rollback);
              warnBlocked();
            }
          }}
          onPaste={(event) => {
            event.preventDefault();
            if (!guardRef.current.blockedEvent("paste").ok) warnBlocked();
          }}
          onDrop={(event) => {
            event.preventDefault();
            warnBlocked();
          }}
          onDragOver={(event) => event.preventDefault()}
          readOnly={result !== null}
          placeholder={en ? "e.g. went" : "예: 먹어요"}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          className={`mt-5 h-12 border-white/15 bg-white/[0.04] text-base text-white placeholder:text-slate-600 focus-visible:border-violet-400/60 focus-visible:ring-violet-400/20 ${result === "correct" ? "bl-hit" : ""}`}
        />

        <div className="mt-3 flex items-center justify-between">
          <button
            type="button"
            data-tutorial="submit-btn"
            onClick={() => submit(false)}
            disabled={!value.trim() || result !== null}
            className="rounded-xl bg-violet-400 px-4 py-2 font-display text-xs font-semibold tracking-[0.1em] text-[#0d0718] transition hover:bg-violet-300 disabled:opacity-50"
          >
            {en ? "Submit · ENTER" : "제출 · ENTER"}
          </button>
          {result && (
            <span className={`inline-flex items-center gap-1.5 text-xs ${result === "correct" ? "text-emerald-300" : "text-amber-300"}`}>
              {result === "correct" ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
              {result === "correct" ? (en ? "Correct! +10" : "정확합니다! +10") : `${en ? "Answer:" : "정답:"} ${current.answer}`}
            </span>
          )}
          {result === "wrong" && spacingHint && (
            <span data-testid="typing-spacing-hint" className="rounded-md border border-amber-300/50 bg-amber-300/15 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
              {roomText(getLang(), "띄어쓰기도 확인해 보세요!")}
            </span>
          )}
        </div>

        {result === "wrong" && current.explanation && (
          <p className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] text-slate-400">
            {current.explanation}
          </p>
        )}
      </div>
    </div>
  );
}