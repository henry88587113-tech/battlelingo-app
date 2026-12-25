import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Crown, Lock, RotateCcw, Unlock, X } from "lucide-react";
import { ESCAPE_DOORS, ESCAPE_TIERS } from "@/lib/escapeRoom";
import {
  MISSION_BADGES,
  normalizeDoorMission,
  shuffledTokens,
  typingIsCopy,
} from "@/lib/escapeMissions";
import { bindBeforeInputGuard, createTypingGuard } from "@/lib/typingGuard";
import { roomText } from "@/lib/roomText";
import { getLang } from "@/lib/utils";

// 문 앞에서 뜨는 미션 팝업. 제한 시간은 두지 않는다(천천히 풀어도 된다).
//  - 일반 문: 4지선다 · 타이핑 · 문장 나열 중 1문제 → 정답이면 문이 열린다
//  - 보스 문: 미션 3~5문제를 연속으로 맞춰야 문이 열린다(하나라도 틀리면 처음부터)
//  - 📖 연습(혼자 공부): 오답이면 정답·해설을 천천히 보고 [확인]을 눌러야 창이 닫힌다(자동 닫힘 없음)
//  - 🏆 대회(대결방·팀전·예선): 오답이면 정답을 숨기고 "틀렸어요!"만 → 1.5초 뒤 다른 새 문제가 나온다
export default function EscapeQuiz({
  door,
  question,
  openedCount = 0,
  penaltyLeft = 0,
  lastPick = null,
  index = 0,
  cleared = 0,
  onSubmit,
  onClose,
  onAck = null,
  practice = false,
  language = "ko",
  // 중계 화면 실시간 입력 표시 — 타이핑 글자·단어 칩 선택·4지선다 선택을 부모(EscapeArena)에 알린다.
  onDraft = null,
}) {
  const tier = ESCAPE_TIERS[door?.tier] || ESCAPE_TIERS.normal;
  const ko = language !== "en";
  const locked = penaltyLeft > 0;
  const mission = useMemo(() => normalizeDoorMission(question, door?.tier), [question, door?.tier]);
  const step = mission?.steps?.[Math.min(index, (mission?.steps?.length || 1) - 1)] || null;
  const isBoss = mission?.kind === "boss";
  const badge = MISSION_BADGES[isBoss ? "boss" : step?.kind || "choice"] || MISSION_BADGES.choice;

  const [typed, setTyped] = useState("");
  const [picks, setPicks] = useState([]);
  const inputRef = useRef(null);
  // 🛡️ 2026-12-25 부정행위 차단 — 방탈출 타이핑 미션에도 음성 입력·붙여넣기·끌어놓기·자동완성 치환을 막는다.
  const [guardWarn, setGuardWarn] = useState("");
  const guardRef = useRef(null);
  if (!guardRef.current) guardRef.current = createTypingGuard();
  const guardTimerRef = useRef(0);
  const onDraftRef = useRef(onDraft);
  onDraftRef.current = onDraft;
  const stepKey = `${door?.id || ""}:${index}:${step?.prompt || ""}:${step?.answer || ""}`;
  const draftBase = (kind) => ({ doorId: door?.id || "", stepIndex: index, kind, text: "", picks: [], choice: -1 });
  const reportDraft = (kind, patch = {}) => {
    onDraftRef.current?.({ ...draftBase(kind), ...patch });
  };

  // 문제가 바뀌면 입력·칩을 초기화하고(보스 미션 다음 문제), 데스크톱이면 입력창에 포커스를 준다.
  // 중계 화면에도 빈 입력을 곧바로 알린다(앞 문제에서 치던 글자가 남지 않게).
  useEffect(() => {
    setTyped("");
    setPicks([]);
    guardRef.current?.reset?.("");
    setGuardWarn("");
    if (step) onDraftRef.current?.({ doorId: door?.id || "", stepIndex: index, kind: step.kind || "choice", text: "", picks: [], choice: -1 });
    if (step?.kind === "typing" && typeof window !== "undefined") {
      const fine = window.matchMedia?.("(pointer: fine)")?.matches;
      if (fine) {
        const timer = setTimeout(() => inputRef.current?.focus(), 120);
        return () => clearTimeout(timer);
      }
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepKey, step?.kind]);

  useEffect(() => () => clearTimeout(guardTimerRef.current), []);

  const chips = useMemo(() => (step?.kind === "order" ? shuffledTokens(step) : []), [step]);
  const placed = picks.map((pick) => chips[pick]).filter((token) => token != null);
  const allPlaced = step?.kind === "order" && chips.length > 0 && picks.length === chips.length;
  const feedbackWrong = lastPick && lastPick.correct === false;
  const feedbackStep = lastPick && lastPick.correct === true;
  // 📖 연습 모드 오답 — 정답·해설을 읽고 [확인]을 누를 때까지 입력을 막고 창을 유지한다
  const awaitingAck = practice && feedbackWrong && !!lastPick?.awaitingAck;
  const blocked = locked || awaitingAck;
  const canSubmitTyping = step?.kind === "typing" && typed.trim().length > 0 && !blocked;

  // 2026-12-25: 네이티브 beforeinput(inputType) 차단 — insertFromPaste·insertFromDrop·insertFromYank·insertFromDictation.
  // (insertReplacementText 는 모바일 한글 자판 정상 음절 확정·자동교정이라 beforeinput 에서 막지 않는다 — checkInput 에서 6글자+ 교체만)
  useEffect(() => {
    if (step?.kind !== "typing" || blocked) return undefined;
    return bindBeforeInputGuard(inputRef.current, guardRef.current, () => warnBlocked());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepKey, step?.kind, blocked]);

  // 음성 입력·붙여넣기·끌어놓기 차단 안내(7개국어).
  function warnBlocked() {
    setGuardWarn(roomText(getLang(), "음성 입력·복사 붙여넣기는 대회에서 금지됩니다. 직접 타이핑해 주세요!"));
    if (guardTimerRef.current) clearTimeout(guardTimerRef.current);
    guardTimerRef.current = setTimeout(() => {
      guardTimerRef.current = 0;
      setGuardWarn("");
    }, 3200);
  }

  function changeTyped(event) {
    if (blocked) return;
    const next = event.target.value;
    const native = event.nativeEvent || {};
    const verdict = guardRef.current.checkInput(typed, next, {
      inputType: native.inputType || "",
      isComposing: Boolean(native.isComposing),
    });
    if (!verdict.ok) {
      event.preventDefault?.();
      if (verdict.rollbackTo != null) {
        // React 상태가 이미 rollbackTo 와 같으면 re-render 가 없어 입력창(DOM)이 안 돌아온다 — DOM 도 직접 되돌린다.
        if (event.target) event.target.value = verdict.rollbackTo;
        setTyped(verdict.rollbackTo);
      }
      warnBlocked();
      return;
    }
    setTyped(next);
    reportDraft("typing", { text: next });
  }

  const submitTyping = () => {
    if (!canSubmitTyping) return;
    reportDraft("typing", { text: typed });
    onSubmit?.(step, typed);
  };

  const submitOrder = () => {
    if (!allPlaced || blocked) return;
    reportDraft("order", { picks });
    onSubmit?.(step, placed.join(" "));
  };

  const title = isBoss
    ? `${badge.icon} ${ko ? "보스 미션" : "Boss mission"}`
    : `${badge.icon} ${ko ? badge.ko : badge.en}`;
  // 문제 문장이 실제로 존댓말(어요/아요/습니다)로 끝날 때만 "존댓말 어미까지"를 요구한다.
  // 반말 문장을 그대로 입력하는 문제에 그 안내를 붙이면 안내문과 정답이 서로 모순된다.
  const politeSentence = /(니다|어요|아요|해요|예요|이에요|세요|으세요|까요|나요|지요|네요)[.!?]?$/.test(
    String(step?.prompt || "").trim(),
  );
  const subtitle = isBoss
    ? ko
      ? `연속 ${cleared}/${mission.need} · 하나라도 틀리면 처음부터`
      : `Streak ${cleared}/${mission.need} · one miss resets`
    : `${door?.id} · ${ko ? "문" : "Door"} ${openedCount}/${ESCAPE_DOORS} ${ko ? "통과" : "cleared"}`;

  return (
    <div
      data-escape-quiz={door?.id || ""}
      data-testid="escape-quiz"
      data-door-tier={door?.tier || ""}
      data-mission-kind={isBoss ? "boss" : step?.kind || "choice"}
      data-boss-need={isBoss ? mission.need : ""}
      data-boss-cleared={isBoss ? cleared : ""}
      data-mission-index={index}
      data-prompt={question?.prompt || ""}
      className="fixed inset-0 z-[160] flex items-end justify-center bg-[#03060f]/80 p-3 backdrop-blur-sm sm:items-center"
    >
      <div
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border bg-[#070d1f] shadow-2xl"
        style={{ borderColor: tier.line, boxShadow: `0 0 40px ${tier.soft}` }}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 px-4 py-3 backdrop-blur" style={{ background: `linear-gradient(180deg, ${tier.soft}, rgba(7,13,31,0.92))` }}>
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg font-display text-[11px] font-bold"
              style={{ background: tier.color, color: "#04101a" }}
            >
              {isBoss ? <Crown className="h-4 w-4" /> : door?.id?.slice(1) || "?"}
            </span>
            <div className="min-w-0 leading-tight">
              <p className="truncate font-display text-[11px] uppercase tracking-[0.14em]" style={{ color: tier.color }}>
                {title}
                {isBoss ? <span className="ml-1 text-white">· {cleared}/{mission.need}</span> : null}
              </p>
              <p className="truncate text-[10px] text-slate-400">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-testid="escape-quiz-close"
            aria-label={ko ? "닫기" : "Close"}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 text-slate-400 transition hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isBoss ? (
          <div className="flex gap-1 px-4 pt-3" data-boss-progress>
            {Array.from({ length: mission.need }).map((_, segment) => (
              <span
                key={segment}
                className="h-1.5 flex-1 rounded-full"
                style={{ background: segment < cleared ? "#fbbf24" : "rgba(255,255,255,0.14)" }}
              />
            ))}
          </div>
        ) : null}

        <div className="space-y-3 px-4 py-4">
          {step?.kind === "choice" ? (
            <>
              <p className="text-[15px] font-semibold leading-relaxed text-white">{step.prompt}</p>
              {step.prompt_en ? <p className="text-[11px] leading-relaxed text-slate-500">{step.prompt_en}</p> : null}
              <div className="grid gap-2">
                {step.choices.map((choice, choiceIndex) => {
                  const picked = lastPick?.value === choice;
                  // 대회 모드 오답은 lastPick.answer 가 없다 → 정답 보기(초록)를 표시하지 않는다(정답 노출 방지)
                  const isAnswer = lastPick != null && lastPick.answer != null && choice === lastPick.answer;
                  return (
                    <button
                      key={`${choice}-${choiceIndex}`}
                      type="button"
                      data-choice={choice}
                      data-testid="escape-quiz-option"
                      disabled={blocked}
                      onClick={() => {
                        reportDraft("choice", { choice: choiceIndex });
                        onSubmit?.(step, choice);
                      }}
                      className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-[13px] transition ${
                        isAnswer
                          ? "border-emerald-400/70 bg-emerald-400/15 text-emerald-100"
                          : picked
                            ? "border-rose-400/70 bg-rose-400/15 text-rose-100"
                            : "border-white/12 bg-white/[0.04] text-slate-200 hover:border-white/30"
                      } ${blocked ? "opacity-60" : ""}`}
                    >
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-white/10 font-display text-[10px] text-slate-300">
                        {choiceIndex + 1}
                      </span>
                      <span className="word-keep game-line min-w-0 flex-1">{choice}</span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : null}

          {step?.kind === "typing" ? (
            <>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
                <p className="font-display text-[9px] uppercase tracking-[0.18em] text-cyan-300/80">
                  {typingIsCopy(step)
                    ? ko
                      ? isBoss
                        ? politeSentence
                          ? "이 문장을 그대로 입력하세요 · 존댓말 어미(어요/아요/습니다)까지"
                          : "이 문장을 그대로 입력하세요"
                        : politeSentence
                          ? "이 문장을 그대로 입력하세요 · 존댓말 어미(어요/아요/습니다)까지"
                          : "이 문장을 그대로 입력하세요"
                      : isBoss
                        ? "Type this sentence exactly — including the ending (어요/아요/습니다)"
                        : "Type this sentence exactly"
                    : ko
                      ? "정답을 입력하세요"
                      : "Type the answer"}
                </p>
                <p data-typing-prompt className="mt-1 text-[15px] font-semibold leading-relaxed text-white">
                  {step.prompt}
                </p>
                {step.prompt_en ? <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{step.prompt_en}</p> : null}
              </div>
              {guardWarn ? (
                <div
                  data-testid="typing-guard-warning"
                  role="alert"
                  className="rounded-xl border-2 border-amber-300 bg-amber-400/15 px-3 py-2 text-center font-display text-[12px] font-bold text-amber-100"
                >
                  ⚠️ {guardWarn}
                </div>
              ) : null}
              <input
                ref={inputRef}
                data-typing-input
                data-testid="escape-quiz-typing-input"
                value={typed}
                onChange={changeTyped}
                onKeyDown={(event) => {
                  guardRef.current.keyDown();
                  if (event.key !== "Enter") return;
                  // 한글 조합을 확정하는 Enter(조합 중)는 제출이 아니다.
                  if (event.nativeEvent?.isComposing || event.keyCode === 229) return;
                  event.preventDefault();
                  submitTyping();
                }}
                onCompositionStart={() => guardRef.current.compositionStart()}
                onCompositionEnd={(event) => {
                  const verdict = guardRef.current.compositionEnd(typed, event.target.value);
                  if (!verdict.ok) {
                    const rollback = verdict.rollbackTo != null ? verdict.rollbackTo : typed;
                    if (event.target) event.target.value = rollback;
                    setTyped(rollback);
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
                disabled={blocked}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder={ko ? "여기에 입력" : "Type here"}
                className="w-full rounded-xl border border-cyan-400/30 bg-[#040a18] px-3 py-3 text-[15px] text-white outline-none placeholder:text-slate-600 focus:border-cyan-300/70 disabled:opacity-60"
              />
              <button
                type="button"
                data-typing-submit
                data-testid="escape-quiz-submit"
                onClick={submitTyping}
                disabled={!canSubmitTyping}
                className="w-full rounded-xl bg-cyan-400 py-2.5 font-display text-[13px] font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-40"
              >
                {ko ? "확인" : "Check"} <span className="ml-1 text-[10px] opacity-70">Enter</span>
              </button>
              <p data-testid="escape-typing-hint" className="text-[10px] leading-relaxed text-slate-500">
                {ko
                  ? isBoss
                    ? politeSentence
                      ? "보스 미션은 문제 문장을 그대로 — 존댓말 어미(어요/아요/습니다)까지 — 입력해야 정답입니다. 띄어쓰기만 달라도 정답으로 인정합니다."
                      : "보스 미션은 문제 문장을 그대로 입력해야 정답입니다. 띄어쓰기만 달라도 정답으로 인정합니다."
                    : "한글은 띄어쓰기가 달라도 정답으로 인정합니다. 문장이 그대로 나오는 문제는 문제 문장과 같게(어미까지) 써 주세요."
                  : isBoss
                    ? "Boss missions need the sentence exactly as shown, ending included. Only spacing is forgiven."
                    : "Korean answers forgive spacing. When the sentence is given, keep the ending the same as shown."}
              </p>
            </>
          ) : null}

          {step?.kind === "order" ? (
            <>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
                <p className="font-display text-[9px] uppercase tracking-[0.18em] text-cyan-300/80">
                  {ko ? "단어 칩을 순서대로 눌러 문장을 완성하세요" : "Tap the word chips in order"}
                </p>
                {step.prompt_en ? (
                  <p data-order-hint className="mt-1 text-[12px] leading-relaxed text-slate-400">
                    {step.prompt_en}
                  </p>
                ) : null}
              </div>

              <div
                data-order-slots
                className="flex min-h-[54px] flex-wrap items-center gap-1.5 rounded-xl border border-cyan-400/25 bg-[#040a18] px-2.5 py-2"
              >
                {placed.length === 0 ? (
                  <span className="text-[11px] text-slate-600">{ko ? "여기에 문장이 조립됩니다" : "Your sentence appears here"}</span>
                ) : (
                  placed.map((token, position) => (
                    <button
                      key={`${token}-${position}`}
                      type="button"
                      disabled={blocked}
                      onClick={() => {
                        const next = picks.filter((__, at) => at !== position);
                        setPicks(next);
                        reportDraft("order", { picks: next });
                      }}
                      className="rounded-lg border border-cyan-400/40 bg-cyan-400/15 px-2 py-1.5 text-[13px] text-cyan-50"
                    >
                      {token}
                    </button>
                  ))
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {chips.map((token, chipIndex) => {
                  const used = picks.includes(chipIndex);
                  return (
                    <button
                      key={`${token}-${chipIndex}`}
                      type="button"
                      data-token={token}
                      data-testid="escape-quiz-order-chip"
                      disabled={blocked || used}
                      onClick={() => {
                        const next = [...picks, chipIndex];
                        setPicks(next);
                        reportDraft("order", { picks: next });
                      }}
                      className={`rounded-lg border px-2.5 py-2 text-[13px] transition ${
                        used
                          ? "border-white/5 bg-white/[0.02] text-slate-600"
                          : "border-white/15 bg-white/[0.06] text-slate-100 hover:border-cyan-400/50"
                      }`}
                    >
                      {token}
                    </button>
                  );
                })}
              </div>

              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setPicks([]);
                    reportDraft("order", { picks: [] });
                  }}
                  disabled={blocked || !picks.length}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/15 px-3 py-2 text-[11px] text-slate-300 transition hover:border-white/35 disabled:opacity-40"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> {ko ? "다시" : "Reset"}
                </button>
                <button
                  type="button"
                  data-order-submit
                  data-testid="escape-quiz-submit"
                  onClick={submitOrder}
                  disabled={!allPlaced || blocked}
                  className="flex-1 rounded-xl bg-cyan-400 py-2.5 font-display text-[13px] font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-40"
                >
                  {ko ? "확인" : "Check"}
                </button>
              </div>
            </>
          ) : null}

          {locked ? (
            <div data-testid="escape-notice" data-result="wrong" className="flex items-center gap-2 rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-2.5 text-[12px] text-rose-200">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span className="font-display tabular-nums">
                {ko ? "틀렸어요!" : "Wrong!"}
                {isBoss ? (ko ? " · 연속 처음부터" : " · streak reset") : ""} · {(penaltyLeft / 1000).toFixed(1)}s
              </span>
            </div>
          ) : awaitingAck ? (
            <div data-testid="escape-quiz-result" data-result="wrong" className="space-y-1.5 rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-2.5 text-[12px] text-rose-100">
              <p className="font-semibold">
                {isBoss
                  ? (ko ? "보스 미션 오답 — 진행도가 0으로 돌아갑니다." : "Boss miss — streak resets.")
                  : (ko ? "아쉬워요. 오답이에요." : "Not quite.")}{" "}
                {ko ? "정답:" : "Answer:"}{" "}
                <span data-testid="escape-quiz-answer" className="font-semibold text-emerald-200">{step?.answer}</span>
              </p>
              {step?.explanation ? (
                <p data-testid="escape-quiz-explanation" className="text-[11px] leading-relaxed text-slate-300">{step.explanation}</p>
              ) : null}
              <button
                type="button"
                data-testid="escape-quiz-ack"
                onClick={onAck}
                className="w-full rounded-xl bg-cyan-400 py-2.5 font-display text-[13px] font-semibold text-[#04101a] transition hover:bg-cyan-300"
              >
                {ko ? "확인 · 계속하기" : "OK · Continue"}
              </button>
            </div>
          ) : feedbackStep ? (
            <div data-testid="escape-quiz-result" data-result="correct" className="flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-400/10 px-3 py-2.5 text-[12px] text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {isBoss
                ? ko
                  ? `정답! 연속 ${cleared}/${mission.need}`
                  : `Correct! Streak ${cleared}/${mission.need}`
                : ko
                  ? "정답 — 문이 열렸습니다!"
                  : "Correct — the door opened!"}
            </div>
          ) : feedbackWrong ? (
            <div data-testid="escape-quiz-result" data-result="wrong" className="flex items-center gap-2 rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-2.5 text-[12px] text-rose-200">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span className="min-w-0">{ko ? "틀렸어요!" : "Wrong!"}</span>
            </div>
          ) : (
            <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
              {isBoss ? <Crown className="h-3.5 w-3.5 text-amber-300" /> : <Lock className="h-3.5 w-3.5" />}
              {isBoss
                ? ko
                  ? `보스 미션 ${mission.need}문제를 연속으로 맞혀야 지름길이 열립니다 · 오답이면 1.5초 잠금`
                  : `Clear ${mission.need} in a row to open the shortcut · wrong answer = 1.5s lock`
                : practice
                  ? ko
                    ? "시간 제한은 없습니다 · 틀리면 정답·해설을 보고 [확인]을 누르세요"
                    : "No time limit · a miss shows the answer — tap OK to continue"
                  : ko
                    ? "시간 제한은 없습니다 · 정답이면 문이 열리고, 틀리면 1.5초 뒤 새 문제"
                    : "No time limit · correct opens the door · a miss gives a new question after 1.5s"}
            </p>
          )}

          {feedbackStep && isBoss ? (
            <p className="flex items-center gap-1.5 text-[11px] text-emerald-300/80">
              <Unlock className="h-3.5 w-3.5" /> {ko ? "다음 문제로 이어집니다" : "Next mission problem"}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
