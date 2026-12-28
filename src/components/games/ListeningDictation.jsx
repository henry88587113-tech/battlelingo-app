import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Volume2, XCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import GameHud from "./GameHud";
import GameResult from "./GameResult";
import ScorePop from "./ScorePop";
import { useKoreanSpeech } from "@/hooks/useKoreanSpeech";
import { accuracyOf, hintFor, isCorrectAnswer, shuffle } from "@/lib/gameUtils";
import { liveViewOf } from "@/lib/liveView";
import { clearSoloSession, orderPoolByIds, questionKeyOf, readSoloSession, restoreIndex, writeSoloSession } from "@/lib/soloSession";
import { bindBeforeInputGuard, createTypingGuard } from "@/lib/typingGuard";
import { roomText } from "@/lib/roomText";
import { getLang } from "@/lib/utils";

const ROUND_TIME = 20;

export default function ListeningDictation({ questions, count, language, sessionKey = "", recordKey = "", onComplete, onProgress, onRestart, onExit, paused = false }) {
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
  // 🛡️ 2026-12-25 부정행위 차단 — 음성 입력·붙여넣기·끌어놓기·자동완성 치환을 막는다(정상 타자·IME 는 통과).
  const [guardWarn, setGuardWarn] = useState("");
  const guardRef = useRef(null);
  if (!guardRef.current) guardRef.current = createTypingGuard();
  const guardTimerRef = useRef(0);
  const current = pool[index];
  const en = language === "en" || current?.language === "en";
  const { supported, speaking, failed, speak } = useKoreanSpeech(current?.language === "en" ? "en-US" : "ko-KR");
  // 2026-12-26 🎧 듣기 음성 실패 대비 — 미지원·재생 오류·무음이면 문장 텍스트 폴백을 띄운다(막다른 길 금지).
  const speechFallback = supported === false || failed;
  const hintText = hintFor(current, en);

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
    guardRef.current?.reset?.("");
    setResult(null);
    setTimeLeft(ROUND_TIME);
    locked.current = false;
    if (current) speak(current.prompt);
    inputRef.current?.focus();
  }, [index, current?.id]);

  useEffect(() => () => clearTimeout(guardTimerRef.current), []);

  // 2026-12-25: 네이티브 beforeinput(inputType) 차단 — insertFromPaste·insertFromDrop·insertFromYank·insertFromDictation.
  // (insertReplacementText 는 모바일 한글 자판 정상 음절 확정·자동교정이라 beforeinput 에서 막지 않는다 — checkInput 에서 6글자+ 교체만)
  useEffect(() => {
    if (done) return undefined;
    return bindBeforeInputGuard(inputRef.current, guardRef.current, () => warnBlocked());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, current?.id, done]);

  // 채점 표시 중에도 입력창을 readOnly 로만 두어 모바일 키보드가 내려가지 않게 하고, 다음 문제로 넘어가면 곧바로 다시 포커스한다.
  useEffect(() => {
    if (done || result !== null) return undefined;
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
  }, [index, result, done]);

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

  // 음성 입력·붙여넣기·끌어놓기 차단 안내(7개국어).
  function warnBlocked() {
    setGuardWarn(roomText(getLang(), "음성 입력·복사 붙여넣기는 대회에서 금지됩니다. 직접 타이핑해 주세요!"));
    if (guardTimerRef.current) clearTimeout(guardTimerRef.current);
    guardTimerRef.current = setTimeout(() => {
      guardTimerRef.current = 0;
      setGuardWarn("");
    }, 3200);
  }

  function handleChange(event) {
    if (result !== null) return;
    const next = event.target.value;
    const native = event.nativeEvent || {};
    // 2026-12-25: 음성 입력(급작스러운 비조합 버스트)·붙여넣기·자동완성 치환 감지 — IME 조합과 일반 타자는 통과.
    const verdict = guardRef.current.checkInput(value, next, {
      inputType: native.inputType || "",
      isComposing: Boolean(native.isComposing),
    });
    if (!verdict.ok) {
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

  function submit(force) {
    if (paused || locked.current || !current) return;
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, done, paused]);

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

      <div className="panel relative p-5 sm:p-7">
        {/* 🃏 정답 순간 탁 붙는 점수 팝업(+10 · 연속 콤보) */}
        <ScorePop show={result === "correct"} combo={combo} />
        {guardWarn && (
          <div
            data-testid="typing-guard-warning"
            role="alert"
            className="mb-3 rounded-xl border-2 border-amber-300 bg-amber-400/15 px-3 py-2 text-center font-display text-[12px] font-bold text-amber-100"
          >
            ⚠️ {guardWarn}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="eyebrow text-[9px]">듣고 그대로 입력하세요</p>
          <button
            type="button"
            onClick={() => speak(current.prompt)}
            disabled={supported === false}
            data-tutorial="dictation-replay"
            data-testid="dictation-replay-btn"
            data-speaking={speaking ? "1" : "0"}
            className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-3 py-2 font-display text-[11px] font-semibold tracking-[0.12em] text-cyan-200 transition hover:bg-cyan-400/20 disabled:opacity-50"
          >
            <Volume2 className={`h-4 w-4 ${speaking ? "animate-pulse" : ""}`} /> {en ? "Replay" : "다시 듣기"}
          </button>
        </div>

        {/* 2026-12-26 🎧 음성을 못 불러왔을 때 — 안내 + 받아쓰기 문장을 글로 보여 준다(답 입력 전에도). */}
        {speechFallback && (
          <div
            data-testid="listening-fallback"
            role="status"
            className="mt-3 rounded-xl border border-amber-400/45 bg-amber-400/10 px-3 py-2.5"
          >
            <p className="text-[12px] font-semibold text-amber-200">
              {roomText(getLang(), "음성을 불러오지 못했어요 — 문장을 보고 풀어 주세요")}
            </p>
            <p className="mt-1 font-display text-[9px] uppercase tracking-[0.16em] text-amber-200/70">
              {roomText(getLang(), "듣기 문장")}
            </p>
            <p className="mt-0.5 break-keep break-words text-sm font-semibold text-white">{current.prompt}</p>
          </div>
        )}
        {/* 정답 입력 전에는 들려준 문장을 노출하지 않는다(2026-12-14 수정). */}
        {result !== null && <p className="mt-2 text-lg font-semibold text-white">{current.prompt}</p>}

        <Input
          ref={inputRef}
          data-testid="dictation-answer-input"
          data-tutorial="dictation-input"
          value={value}
          onChange={handleChange}
          onKeyDown={(event) => {
            // 어떤 키든 눌렀다 — 받아쓰기 버스트 판정의 '짝전 키 입력' 기록(일반 타자 보호).
            guardRef.current.keyDown();
            if (event.key !== "Enter") return;
            // 한글 조합을 확정하는 Enter(조합 중)는 제출이 아니다.
            if (event.nativeEvent?.isComposing || event.keyCode === 229) return;
            event.preventDefault();
            submit(false);
          }}
          onCompositionStart={() => guardRef.current.compositionStart()}
          onCompositionEnd={(event) => {
            // 조합 확정 직후 받아쓰기 버스트(한 번에 8글자+ 커밋)인지 확인.
            const verdict = guardRef.current.compositionEnd(value, event.target.value);
            if (!verdict.ok) {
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
          placeholder="들린 문장을 입력하세요…"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="send"
          className={`mt-4 h-12 border-white/15 bg-white/[0.04] text-base text-white placeholder:text-slate-600 focus-visible:border-cyan-400/60 focus-visible:ring-cyan-400/20 ${result === "correct" ? "bl-hit" : ""}`}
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
          {/* 🃏 TOP5 #4 — 한국어 문제의 뜻(영문 번역)은 답을 낸 뒤에 공개. 영어 문제의 구조 힌트는 답 전에 보여 준다. */}
          {hintText && (en || result !== null) && <span className="ml-1 text-slate-600">({hintText})</span>}
        </p>
      </div>
    </div>
  );
}