import { useEffect, useMemo, useRef, useState } from "react";
import { Check, CornerDownLeft, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import GameHud from "./GameHud";
import GameResult from "./GameResult";
import ScorePop from "./ScorePop";
import { accuracyOf, hintFor, shuffle } from "@/lib/gameUtils";
import { liveViewOf } from "@/lib/liveView";
import { clearSoloSession, orderPoolByIds, questionKeyOf, readSoloSession, restoreIndex, writeSoloSession } from "@/lib/soloSession";
import { typingSecondsFor, TYPING_MIN_SECONDS } from "@/lib/relay";
import { roomText } from "@/lib/roomText";
import { getLang } from "@/lib/utils";
import {
  bindBeforeInputGuard,
  createTypingGuard,
  isSpacingOnlyMismatch,
  isStrictTypingAnswer,
  normalizeTypingText,
  playTimerBeep,
  readTimerSoundEnabled,
  timerWarnMark,
  unlockTimerSound,
  writeTimerSoundEnabled,
} from "@/lib/typingGuard";
import { reportDictationShadow, reportGuardBlockTrace, reportDictationRoundTrace } from "@/lib/dictationShadow";

// 2026-12-22: 문제 수에 비례한 제한 시간 — 문제당 18초, 최소 60초.
// 예전에는 60초 고정이라 5문제 중 2문제만 풀고 끝나는 선수가 있었다.
const FEEDBACK_MS = 800;

export default function TypingBattle({ questions, count, language, sessionKey = "", recordKey = "", onComplete, onProgress, onRestart, onExit, paused = false }) {
  // paused: 2026-12-26 인터랙티브 튜토리얼이 열려 있는 동안 타이머·입력을 멈춘다(첫 문제 시간 보호).
  // 방장이 고른 문제 수(없으면 제한 없이 60초 동안 이어서 출제).
  const limit = Math.max(0, Math.round(Number(count) || 0));
  // 새로고침 이어하기 — 문제 순서·문항 번호·점수·남은 시간을 되살린다.
  const resume = useMemo(() => readSoloSession(sessionKey), [sessionKey]);
  // Shuffle once per question set, not on every new array reference.
  const questionSignature = useMemo(() => (questions || []).map((q) => q.id).join("|"), [questions]);
  const pool = useMemo(() => {
    const base = (questions || []).filter((q) => q.game_type === "typing");
    return orderPoolByIds(base, resume?.ids, limit || base.length, shuffle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questionSignature, limit]);
  // 이번 판의 전체 제한 시간(초) — 방(문제 수 있음)은 18초×문항 수(최소 60), 솔로는 60초.
  const totalSeconds = limit > 0 ? typingSecondsFor(pool.length || limit) : TYPING_MIN_SECONDS;
  const [index, setIndex] = useState(() => restoreIndex(resume, pool.length));
  const [value, setValue] = useState("");
  const [score, setScore] = useState(() => Number(resume?.score) || 0);
  const [timeLeft, setTimeLeft] = useState(() => {
    const saved = Number(resume?.timeLeft);
    return Number.isFinite(saved) && saved > 0 && saved <= totalSeconds ? saved : totalSeconds;
  });
  const [done, setDone] = useState(false);
  const [feedback, setFeedback] = useState(null); // "correct" | "wrong" | null
  const [spacingHint, setSpacingHint] = useState(false);
  // 2026-12-23: 제한시간 종료 임박 경고(15·10·5초) 배너 + 비프음(사용자 토글).
  const [warnMark, setWarnMark] = useState(0);
  const [soundOn, setSoundOn] = useState(() => readTimerSoundEnabled());
  // 음성 입력·붙여넣기 감지 토스트(3초 뒤 자동 소거).
  const [guardWarn, setGuardWarn] = useState("");
  const guardRef = useRef(null);
  if (!guardRef.current) guardRef.current = createTypingGuard();
  const warnTimerRef = useRef(0);
  const guardTimerRef = useRef(0);
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;
  // 콤보는 쓰지 않는다(외국인 학습자는 띄어쓰기만으로 콤보가 끊겨 불리하다).
  const stats = useRef({
    score: Number(resume?.stats?.score) || Number(resume?.score) || 0,
    correct: Number(resume?.stats?.correct) || 0,
    submitted: Number(resume?.stats?.submitted) || 0,
  });
  const finished = useRef(false);
  const locked = useRef(false);
  const advanceTimer = useRef(null);
  const inputRef = useRef(null);

  const current = pool.length ? pool[index % pool.length] : null;
  // prompt is the sentence shown as the question (English in English mode),
  // prompt_en is the small hint under it, answer is what gets graded.
  const target = current?.answer || "";
  const shown = current?.prompt || target;
  const en = language === "en" || current?.language === "en";
  const accuracy = accuracyOf(stats.current.correct, stats.current.submitted);

  useEffect(() => {
    onProgress?.({
      score,
      combo: 0,
      accuracy,
      prompt: current?.prompt || target || "",
      liveView: liveViewOf({
        gameId: "typing",
        // H-2: 중계 힌트는 선수 화면에 보이는 힌트와 같은 것(영어 대회면 영어 힌트)을 내보낸다.
        hint: hintFor(current, en) || "",
        answer: current?.answer || "",
        questionIndex: index,
        totalQuestions: pool.length,
        prompt: current?.prompt || target || "",
        options: [],
        currentInput: value,
        selectedOption: "",
        lastResult: feedback,
        score,
        combo: 0,
        accuracy,
        elapsedMs: (totalSeconds - timeLeft) * 1000,
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, score, value, feedback]);

  useEffect(() => {
    if (!paused) inputRef.current?.focus();
  }, [index, paused]);

  // 2026-12-25: 네이티브 beforeinput(inputType) 차단 — insertFromPaste·insertFromDrop·insertFromYank·insertFromDictation.
  // (insertReplacementText 는 모바일 한글 자판 정상 음절 확정·자동교정이라 beforeinput 에서 막지 않는다 — checkInput 에서 6글자+ 교체만)
  useEffect(() => {
    if (done) return undefined;
    return bindBeforeInputGuard(inputRef.current, guardRef.current, () => warnBlocked());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, done]);

  // 진행을 브라우저에 남긴다 — 새로고침해도 같은 판·남은 시간으로 돌아온다(끝나면 지운다).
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
      timeLeft,
      stats: stats.current,
    });
  }, [sessionKey, done, index, score, timeLeft, pool]);

  useEffect(() => () => {
    clearTimeout(advanceTimer.current);
    clearTimeout(warnTimerRef.current);
    clearTimeout(guardTimerRef.current);
  }, []);

  // 제한시간 15·10·5초 — 강조 배너 + 짧은 비프음(토글 꺼져 있으면 무음).
  useEffect(() => {
    if (done) return undefined;
    const mark = timerWarnMark(timeLeft);
    if (!mark) return undefined;
    setWarnMark(mark);
    if (soundOnRef.current) playTimerBeep(mark);
    if (warnTimerRef.current) clearTimeout(warnTimerRef.current);
    warnTimerRef.current = setTimeout(() => {
      warnTimerRef.current = 0;
      setWarnMark((cur) => (cur === mark ? 0 : cur));
    }, 2400);
    return undefined;
  }, [timeLeft, done]);

  // timedOut: 라운드 제한시간(90초 등)이 다 되어 자동 종료된 경우 true —
  // 2026-12-30 (R16-1 P1④): 기록지에 "(시간 초과)" 배지를 띄우는 근거.
  function finish(timedOut = false) {
    if (finished.current) return;
    finished.current = true;
    locked.current = true;
    clearTimeout(advanceTimer.current);
    setDone(true);
    onComplete({
      score: stats.current.score,
      accuracy: accuracyOf(stats.current.correct, stats.current.submitted),
      combo: 0,
      timedOut: timedOut === true,
    });
  }

  useEffect(() => {
    if (done || paused) return undefined;
    const timer = setInterval(() => {
      setTimeLeft((v) => {
        if (v <= 1) {
          clearInterval(timer);
          return 0;
        }
        return v - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [done, paused]);

  useEffect(() => {
    if (timeLeft <= 0) finish(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft]);

  // 음성 입력·붙여넣기·끌어놓기 차단 안내(7개국어).
  function warnBlocked() {
    setGuardWarn(roomText(getLang(), "음성 입력·복사 붙여넣기는 대회에서 금지됩니다. 직접 타이핑해 주세요!"));
    if (guardTimerRef.current) clearTimeout(guardTimerRef.current);
    guardTimerRef.current = setTimeout(() => {
      guardTimerRef.current = 0;
      setGuardWarn("");
    }, 3200);
  }

  function toggleSound() {
    setSoundOn((prev) => {
      const next = !prev;
      writeTimerSoundEnabled(next);
      if (next) unlockTimerSound();
      return next;
    });
  }

  function handleChange(event) {
    if (done || paused || !current || feedback) return;
    if (soundOnRef.current) unlockTimerSound();
    const next = event.target.value;
    const native = event.nativeEvent || {};
    // 2026-12-23: 음성 입력(급작스러운 비조합 버스트)·붙여넣기 감지 — IME 조합과 일반 타자는 통과.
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
    // Spacing may differ from the target, so allow a few characters of slack.
    if (next.length > target.length + 12) return;
    setValue(next);
  }

  // 엔터 또는 제출 버튼: 맞든 틀리든 채점하고(+10점 / 0점) 바로 다음 문장으로 넘어간다.
  // 2026-12-23 주은 양 피드백: 띄어쓰기 엄격 채점 — 앞뒤 공백·연속 공백만 정리하고 단어 사이 띄어쓰기는 원문과 정확히.
  // 2026-12-25 23:18 성헌님 결정("마침표없이 가자"): 문장부호(. ? ! ,)는 무시하고 띄어쓰기만 본다(normalizeTypingText).
  function submit() {
    if (done || paused || !current || locked.current) return;
    if (normalizeTypingText(value).length === 0) return; // 빈 제출로 문제를 넘기지 못한다.
    locked.current = true;
    // 섀도우 진단: 문항을 마칠 때 이번 문항의 입력 이벤트 흐름 요약(차단·섀도우·자모 0 흔적이 있을 때만 1건).
    reportDictationRoundTrace(guardRef.current);
    const correct = isStrictTypingAnswer(value, target);
    const spacingOnly = !correct && isSpacingOnlyMismatch(value, [target]);
    setSpacingHint(spacingOnly);
    stats.current.submitted += 1;
    if (correct) {
      stats.current.correct += 1;
      stats.current.score += 10;
      setScore(stats.current.score);
    }
    setFeedback(correct ? "correct" : "wrong");
    // 고른 문제 수를 다 풀었으면 라운드를 끝낸다(문제가 남아 있으면 다음 문장).
    const isLast = limit > 0 && index + 1 >= pool.length;
    advanceTimer.current = setTimeout(() => {
      if (finished.current) return;
      locked.current = false;
      setFeedback(null);
      setSpacingHint(false);
      setValue("");
      guardRef.current.reset?.("");
      if (isLast) finish(false);
      else setIndex((i) => i + 1);
    }, spacingOnly ? 1500 : FEEDBACK_MS);
  }

  function handleKeyDown(event) {
    // 어떤 키든 눌렀다 — 받아쓰기 버스트 판정의 '직전 키 입력' 기록(일반 타자 보호).
    guardRef.current.keyDown();
    if (paused) return;
    if (soundOnRef.current) unlockTimerSound();
    if (event.key !== "Enter") return;
    // 한글 조합을 확정하는 Enter(조합 중)는 제출이 아니다.
    if (event.nativeEvent?.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    submit();
  }

  // 붙여넣기·끌어놓기는 이벤트 자체를 막고 안내한다.
  function handlePaste(event) {
    if (done || !current || feedback) return;
    event.preventDefault();
    if (!guardRef.current.blockedEvent("paste").ok) warnBlocked();
  }

  function handleDrop(event) {
    if (done || !current || feedback) return;
    event.preventDefault();
    warnBlocked();
  }

  if (!current) {
    return <div className="panel p-8 text-center text-sm text-slate-400">문제를 불러오지 못했습니다.</div>;
  }

  if (done) {
    return (
      <GameResult
        en={en}
        label={en ? `Typing finished · ${stats.current.correct} correct` : `타자 배틀 종료 · 정답 ${stats.current.correct}문장`}
        score={stats.current.score}
        accuracy={accuracyOf(stats.current.correct, stats.current.submitted)}
        combo={0}
        showCombo={false}
        total={stats.current.submitted}
        recordKey={recordKey}
        onRestart={onRestart}
        onExit={onExit}
      />
    );
  }

  const canSubmit = normalizeTypingText(value).length > 0 && !feedback;
  // 글자별 색상도 normalizeTypingText 와 같은 규칙으로 칠한다 — 문장부호(. ? ! ,)는 무시(중립), 띄어쓰기는 엄격.
  const typedNorm = normalizeTypingText(value);
  let typedCursor = 0;
  const marks = Array.from(shown).map((char, i) => {
    let tone = "text-slate-500";
    // 문장부호는 채점에서 무시되므로 입력 여부와 관계없이 중립 색으로 둔다.
    if (/\p{P}/u.test(char)) return { char, i, tone };
    if (typedCursor < typedNorm.length) {
      tone = typedNorm[typedCursor] === char.toLowerCase() ? "text-cyan-300" : "text-rose-400 underline decoration-rose-500/70";
    } else if (typedCursor === typedNorm.length) {
      tone = "rounded bg-cyan-400/20 text-white";
    }
    typedCursor += 1;
    return { char, i, tone };
  });

  return (
    <div className="space-y-3">
      {warnMark > 0 && (
        <div
          data-testid="typing-time-warning"
          role="alert"
          className="animate-pulse rounded-xl border-2 border-rose-400 bg-rose-500/20 px-4 py-2.5 text-center font-display text-[15px] font-bold tracking-[0.02em] text-rose-100 shadow-[0_0_24px_-6px_rgba(244,63,94,0.9)]"
        >
          ⏰ {roomText(getLang(), "{n}초 남았습니다 · 곧 다음 게임으로 이동합니다", { n: warnMark })}
        </div>
      )}
      {guardWarn && (
        <div
          data-testid="typing-guard-warning"
          role="alert"
          className="rounded-xl border-2 border-amber-300 bg-amber-400/15 px-4 py-2.5 text-center font-display text-[13px] font-bold text-amber-100"
        >
          ⚠️ {guardWarn}
        </div>
      )}
      <GameHud
        label={en ? "SPEED · accuracy first" : "SPEED · 정확도 우선"}
        score={score}
        combo={0}
        showCombo={false}
        timeLeft={timeLeft}
        progress={((totalSeconds - timeLeft) / totalSeconds) * 100}
      />

      <div className="panel relative p-5 sm:p-7">
        {/* 🃏 정답 순간 탁 붙는 점수 팝업(+10) — 타자 배틀은 콤보를 쓰지 않는다(기존 방침 유지). */}
        <ScorePop show={feedback === "correct"} combo={0} />
        {/* 2026-12-22: 이 판의 시간 규칙을 문제 바로 위에 분명하게 — "{n}초 타임어택 · 답한 만큼 점수" */}
        <div className="mb-3 flex items-stretch gap-2">
          <p
            className="inline-flex flex-1 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-400/10 px-3 py-1.5 font-display text-[11.5px] font-bold tracking-[0.04em] text-cyan-100"
            data-testid="typing-time-rule"
          >
            {roomText(getLang(), "{n}초 타임어택 · 답한 만큼 점수", { n: totalSeconds })}
          </p>
          <button
            type="button"
            onClick={toggleSound}
            aria-label={soundOn ? "타이머 경고음 켜짐" : "타이머 경고음 꺼짐"}
            title={soundOn ? "타이머 경고음 켜짐" : "타이머 경고음 꺼짐"}
            data-testid="typing-sound-toggle"
            className="shrink-0 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-1.5 font-display text-[12px] text-slate-300 transition hover:border-cyan-400/40 hover:text-white"
          >
            {soundOn ? "🔊" : "🔇"}
          </button>
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className="eyebrow shrink-0 text-[9px]">{en ? "Type the sentence" : "문장을 그대로 입력하세요"}</p>
          {/* 힌트가 길어도 잘리지 않게: 모바일에서는 줄바꿈, 넓은 화면에서만 한 줄 처리 */}
          <p className="min-w-0 flex-1 break-words text-right text-[11px] leading-snug text-slate-500 sm:truncate">
            {en ? hintFor(current, true) : current.prompt_en}
          </p>
        </div>

        <div className={`mt-4 rounded-xl border border-white/10 bg-black/30 p-4 ${feedback === "correct" ? "bl-hit" : ""}`}>
          <p className="font-heading text-xl leading-relaxed sm:text-2xl">
            {marks.map(({ char, i, tone }) => (
              <span key={`${char}-${i}`} className={tone}>
                {char}
              </span>
            ))}
          </p>
        </div>

        <div className="mt-3 flex items-stretch gap-2">
          <Input
            ref={inputRef}
            data-tutorial="answer-input"
            value={value}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            onCompositionStart={(event) => guardRef.current.compositionStart(event?.target?.value)}
            onCompositionEnd={(event) => {
              // 조합 확정 직후 받아쓰기 버스트(한 번에 8글자+ 커밋)인지 확인.
              const verdict = guardRef.current.compositionEnd(value, event.target.value);
              if (!verdict.ok) {
                reportGuardBlockTrace(guardRef.current, verdict.rule || verdict.reason);
                const rollback = verdict.rollbackTo != null ? verdict.rollbackTo : value;
                if (event.target) event.target.value = rollback;
                setValue(rollback);
                warnBlocked();
              }
            }}
            onPaste={handlePaste}
            onDrop={handleDrop}
            onDragOver={(event) => event.preventDefault()}
            readOnly={Boolean(feedback)}
            enterKeyHint="send"
            placeholder={en ? "Type here and press Enter ↵" : "여기에 입력하고 Enter ↵"}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            className="h-12 flex-1 border-white/15 bg-white/[0.04] text-base text-white placeholder:text-slate-600 focus-visible:border-cyan-400/60 focus-visible:ring-cyan-400/20"
          />
          <button
            type="button"
            data-tutorial="submit-btn"
            onClick={submit}
            disabled={!canSubmit}
            className="inline-flex h-12 shrink-0 items-center gap-1.5 rounded-xl bg-cyan-400 px-4 font-display text-sm font-semibold tracking-[0.08em] text-[#04101a] transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-slate-500"
          >
            {en ? "Submit" : "제출"}
            <CornerDownLeft className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 min-h-[44px]">
          {feedback === "correct" ? (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-400/10 px-3 py-2.5 text-sm text-emerald-200">
              <Check className="h-4 w-4 shrink-0" />
              <span className="font-semibold">{en ? "Correct!" : "정답!"}</span>
              <span className="font-display text-emerald-300">{en ? "+10 points" : "+10점"}</span>
              <span className="ml-auto shrink-0 text-[11px] text-emerald-300/70">{en ? "Next sentence…" : "다음 문장으로…"}</span>
            </div>
          ) : feedback === "wrong" ? (
            <div className="flex items-center gap-2 rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-2.5 text-sm text-rose-200">
              <X className="h-4 w-4 shrink-0" />
              <span className="shrink-0 font-semibold">{en ? "0 pts" : "0점"}</span>
              <span className="min-w-0 truncate text-[12px] text-rose-100/80">{en ? "Answer:" : "정답:"} {target}</span>
              {spacingHint && (
                <span data-testid="typing-spacing-hint" className="shrink-0 rounded-md border border-amber-300/50 bg-amber-300/15 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                  {roomText(getLang(), "띄어쓰기도 확인해 보세요!")}
                </span>
              )}
              <span className="ml-auto shrink-0 text-[11px] text-rose-300/70">{en ? "Next sentence…" : "다음 문장으로…"}</span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-500">
              <span>
                {en ? (
                  <>
                    Press <b className="font-semibold text-slate-300">Enter ↵</b> or the submit button when done. Spaces must match the original exactly — periods and punctuation are optional.
                  </>
                ) : (
                  <>
                    다 입력했으면 <b className="font-semibold text-slate-300">Enter ↵</b> 또는 제출 버튼을 누르세요. {roomText(getLang(), "띄어쓰기만 원문과 정확히 같으면 정답입니다. 마침표·문장부호는 없어도 괜찮아요.")}
                  </>
                )}
              </span>
              <span className="font-display tracking-[0.14em] text-slate-400">
                Q {(index % pool.length) + 1}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}