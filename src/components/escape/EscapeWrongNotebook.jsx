import { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, CalendarClock, Check, Play, RotateCcw, Trash2, X } from "lucide-react";
import { useLang } from "@/lib/utils";
import {
  BL_WRONG_NOTEBOOK_EVENT,
  loadWrongNotebook,
  removeWrongAnswer,
  clearWrongNotebook,
} from "@/lib/escapeWrongNotebook";
import {
  FSRS_EVENT,
  REVIEW_GRADES,
  dueCount,
  dueItems,
  forgetReviewCard,
  formatInterval,
  formatReviewWhen,
  fsrsText,
  gradeLabel,
  gradeReview,
  nextDueAt,
  previewReview,
  syncReviewCards,
} from "@/lib/fsrsReview";

function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function optionsFor(item) {
  const correct = item.correct;
  const pool = (item.choices || []).filter((c) => c && c !== correct);
  const mine = item.userAnswer && item.userAnswer !== correct && !/무응답|시간|timeout/i.test(item.userAnswer)
    ? item.userAnswer : "";
  const uniq = Array.from(new Set([...pool, mine].filter(Boolean))).slice(0, 3);
  if (uniq.length === 0) return [];
  return shuffle([correct, ...uniq]);
}

function dueLabelsFor(items, cards, now, lang) {
  const out = {};
  for (const it of items) {
    const row = cards[it.key];
    if (!row || !row.due) continue;
    const at = Date.parse(row.due) || 0;
    out[it.key] = at <= now ? fsrsText(lang).today : formatInterval(at, now, lang);
  }
  return out;
}

/**
 * EscapeWrongNotebook — 마이페이지 '방탈출 오답노트'
 *
 * 방탈출에서 틀린 문제가 자동으로 모인다(연습·대결방·팀전·예선 모두).
 *  · 목록에서 문제 · 내 답 · 정답 · 해설을 다시 본다.
 *  · [틀린 문제만 다시 풀기] / [지금 복습 시작(FSRS)] 으로 한 문제씩 다시 푼다.
 *  · ts-fsrs 가 다음 복습일을 잡는다(맞히면 '좋음', 틀리면 '다시').
 *  · 3번 이상 맞히고 간격이 14일 넘게 벌어지면 오답노트 졸업.
 */
export default function EscapeWrongNotebook() {
  const [uiLang] = useLang();
  const ko = uiLang !== "en";
  const lang = ko ? "ko" : "en";
  const T = fsrsText(lang);
  const [items, setItems] = useState(() => loadWrongNotebook());
  const [cards, setCards] = useState(() => syncReviewCards(loadWrongNotebook()));
  const [now, setNow] = useState(() => Date.now());
  const [mode, setMode] = useState("list"); // list | quiz | done
  const [queueKind, setQueueKind] = useState("all"); // all | due
  const [queue, setQueue] = useState([]);
  const [qi, setQi] = useState(0);
  const [selected, setSelected] = useState(null);
  const [answered, setAnswered] = useState(null); // 'correct' | 'wrong'
  const [revealed, setRevealed] = useState(false);
  const [schedule, setSchedule] = useState(null);
  const [stats, setStats] = useState({ correct: 0, wrong: 0, total: 0 });

  const reload = useCallback(() => {
    const next = loadWrongNotebook();
    setItems(next);
    setCards(syncReviewCards(next));
  }, []);

  useEffect(() => {
    window.addEventListener(BL_WRONG_NOTEBOOK_EVENT, reload);
    window.addEventListener(FSRS_EVENT, reload);
    window.addEventListener("storage", reload);
    return () => {
      window.removeEventListener(BL_WRONG_NOTEBOOK_EVENT, reload);
      window.removeEventListener(FSRS_EVENT, reload);
      window.removeEventListener("storage", reload);
    };
  }, [reload]);

  useEffect(() => {
    reload();
  }, [reload]);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(t);
  }, []);

  const due = useMemo(() => dueCount(items, now, cards), [items, cards, now]);
  const dueList = useMemo(() => dueItems(items, now, cards), [items, cards, now]);
  const nextAt = useMemo(() => nextDueAt(items, now, cards), [items, cards, now]);
  const dueLabels = useMemo(() => dueLabelsFor(items, cards, now, lang), [items, cards, now, lang]);

  const current = queue[qi] || null;
  const options = useMemo(() => (current ? optionsFor(current) : []), [current]);
  const isMcq = options.length >= 2;
  const preview = useMemo(
    () => (current && !isMcq && revealed ? previewReview(current.key, now) : null),
    [current, isMcq, revealed, now],
  );

  function startReview(list, kind = "all") {
    const source = Array.isArray(list) ? list : items;
    if (!source.length) return;
    setQueueKind(kind);
    setQueue(shuffle(source));
    setQi(0);
    setSelected(null);
    setAnswered(null);
    setRevealed(false);
    setSchedule(null);
    setStats({ correct: 0, wrong: 0, total: 0 });
    setMode("quiz");
  }

  function applyGrade(item, grade) {
    const res = gradeReview(item.key, grade, Date.now());
    setSchedule({ grade, dueAt: res.dueAt || 0, graduated: !!res.graduated });
    if (res.graduated) {
      removeWrongAnswer(item.key);
      forgetReviewCard(item.key);
    }
    setCards(syncReviewCards(loadWrongNotebook()));
    setItems(loadWrongNotebook());
    return res;
  }

  function chooseOption(opt) {
    if (answered || !current) return;
    setSelected(opt);
    const ok = opt === current.correct;
    setAnswered(ok ? "correct" : "wrong");
    applyGrade(current, ok ? "good" : "again");
    setStats((prev) => ({ ...prev, correct: prev.correct + (ok ? 1 : 0), wrong: prev.wrong + (ok ? 0 : 1), total: prev.total + 1 }));
  }

  function gradeCard(grade) {
    if (!current) return;
    const ok = grade === "good" || grade === "easy";
    applyGrade(current, grade);
    setAnswered(ok ? "correct" : "wrong");
    setStats((prev) => ({ ...prev, correct: prev.correct + (ok ? 1 : 0), wrong: prev.wrong + (ok ? 0 : 1), total: prev.total + 1 }));
  }

  function advance() {
    if (qi + 1 >= queue.length) {
      setMode("done");
      return;
    }
    setQi((n) => n + 1);
    setSelected(null);
    setAnswered(null);
    setRevealed(false);
    setSchedule(null);
  }

  function handleClear() {
    if (typeof window !== "undefined" && !window.confirm(ko ? "방탈출 오답노트를 모두 비울까요? (되돌릴 수 없어요)" : "Clear all escape mistakes?")) return;
    clearWrongNotebook();
    setItems([]);
    setCards(syncReviewCards([]));
    setMode("list");
  }

  /* ── 복습 퀴즈 ── */
  if (mode === "quiz" && current) {
    const stateOf = (opt) => {
      if (!answered) return "idle";
      if (opt === current.correct) return "correct";
      if (opt === selected) return "wrong";
      return "dim";
    };
    return (
      <div className="panel space-y-3 p-4" data-testid="bl-wrong-review">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-cyan-200">
            📝 {queueKind === "due" ? (ko ? "오늘 복습" : "Due review") : (ko ? "틀린 문제 다시 풀기" : "Retry mistakes")} · {qi + 1}/{queue.length}
          </p>
          <button type="button" onClick={() => setMode("list")} className="text-[11px] text-slate-400 hover:text-white">
            {ko ? "목록으로" : "Back to list"}
          </button>
        </div>

        <p data-testid="bl-wrong-review-prompt" className="break-keep text-[15px] font-semibold leading-relaxed text-white">
          {current.prompt}
        </p>

        {isMcq ? (
          <div className="grid gap-2" data-testid="bl-wrong-review-options">
            {options.map((opt, i) => {
              const state = stateOf(opt);
              const tone =
                state === "correct"
                  ? "border-emerald-400/70 bg-emerald-400/15 text-emerald-100"
                  : state === "wrong"
                    ? "border-rose-400/70 bg-rose-500/15 text-rose-100"
                    : state === "dim"
                      ? "border-white/10 bg-white/[0.02] text-slate-500"
                      : "border-white/15 bg-white/[0.05] text-slate-100 hover:border-cyan-400/50";
              return (
                <button
                  key={`${opt}-${i}`}
                  type="button"
                  data-testid="bl-wrong-review-option"
                  data-choice={opt}
                  disabled={!!answered}
                  onClick={() => chooseOption(opt)}
                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-[13px] transition ${tone}`}
                >
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md bg-white/10 font-display text-[10px] text-slate-300">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">{opt}</span>
                  {answered && opt === current.correct ? <Check className="h-4 w-4 shrink-0 text-emerald-300" /> : null}
                  {answered && opt === selected && opt !== current.correct ? <X className="h-4 w-4 shrink-0 text-rose-300" /> : null}
                </button>
              );
            })}
          </div>
        ) : !revealed ? (
          <button
            type="button"
            data-testid="bl-wrong-review-reveal"
            onClick={() => setRevealed(true)}
            className="w-full rounded-xl bg-cyan-400 py-2.5 text-[13px] font-semibold text-[#04101a] hover:bg-cyan-300"
          >
            {ko ? "정답 보기" : "Show answer"}
          </button>
        ) : (
          <div className="space-y-2">
            <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-[12.5px]">
              <p className="text-emerald-200">
                {ko ? "정답" : "Answer"}: <b>{current.correct}</b>
              </p>
              {current.userAnswer ? (
                <p className="mt-0.5 text-rose-200">
                  {ko ? "내 답" : "My answer"}: {current.userAnswer}
                </p>
              ) : null}
              {current.explanation ? <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{current.explanation}</p> : null}
            </div>
            {!answered ? (
              <div className="grid grid-cols-4 gap-1.5" data-testid="bl-wrong-grades">
                {REVIEW_GRADES.map((g) => (
                  <button
                    key={g}
                    type="button"
                    data-testid={`bl-wrong-grade-${g}`}
                    onClick={() => gradeCard(g)}
                    className="rounded-lg border border-white/15 bg-white/[0.05] px-1.5 py-2 text-[11px] font-semibold text-slate-100 hover:border-cyan-400/50"
                  >
                    <span className="block">{gradeLabel(g, lang)}</span>
                    <span className="block text-[9px] text-slate-400">{preview ? formatInterval(preview[g].dueAt, now, lang) : ""}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        )}

        {answered ? (
          <div className="space-y-2">
            <div
              data-testid="bl-wrong-review-feedback"
              data-result={answered}
              className={`rounded-xl border px-3 py-2 text-[12px] ${
                answered === "correct"
                  ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"
                  : "border-rose-400/40 bg-rose-500/10 text-rose-200"
              }`}
            >
              {schedule?.graduated
                ? `🎓 ${T.graduated}`
                : answered === "correct"
                  ? (isMcq ? T.autoGood : T.nextReview)
                  : (isMcq ? T.autoAgain : T.nextReview)}
              {schedule?.dueAt && !schedule.graduated ? (
                <span className="block text-[11px] text-slate-300">
                  📅 {T.nextReview}: {formatReviewWhen(schedule.dueAt, Date.now(), lang)}
                </span>
              ) : null}
              {isMcq && current.explanation ? (
                <span className="mt-1 block text-[11px] text-slate-400">{current.explanation}</span>
              ) : null}
            </div>
            <button
              type="button"
              data-testid="bl-wrong-review-next"
              onClick={advance}
              className="w-full rounded-xl bg-cyan-400 py-2.5 text-[13px] font-semibold text-[#04101a] hover:bg-cyan-300"
            >
              {qi + 1 >= queue.length ? (ko ? "결과 보기" : "See result") : (ko ? "다음 문제" : "Next")}
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  /* ── 복습 결과 ── */
  if (mode === "done") {
    const total = stats.total || 1;
    return (
      <div className="panel space-y-3 p-4" data-testid="bl-wrong-done">
        <p className="text-sm font-semibold text-emerald-200">🏆 {ko ? "방탈출 오답 복습 완료" : "Escape review complete"}</p>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl border border-white/10 bg-black/20 px-2 py-2">
            <p className="font-display text-lg font-bold text-emerald-300">{stats.correct}</p>
            <p className="text-[10px] text-slate-400">{ko ? "맞힘" : "Correct"}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/20 px-2 py-2">
            <p className="font-display text-lg font-bold text-rose-300">{stats.wrong}</p>
            <p className="text-[10px] text-slate-400">{ko ? "다시" : "Again"}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/20 px-2 py-2">
            <p className="font-display text-lg font-bold text-cyan-200">{Math.round((stats.correct / total) * 100)}%</p>
            <p className="text-[10px] text-slate-400">{ko ? "정답률" : "Accuracy"}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMode("list")}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-white/10 py-2.5 text-[12.5px] font-semibold text-slate-100 hover:bg-white/20"
        >
          <BookOpen className="h-4 w-4" /> {ko ? "오답노트로 돌아가기" : "Back to notebook"}
        </button>
      </div>
    );
  }

  /* ── 목록 ── */
  return (
    <section className="panel space-y-3 p-4" data-testid="bl-escape-wrong-notebook">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="eyebrow">Escape wrong answers</p>
          <h2 className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-white">
            📝 {ko ? "방탈출 오답노트" : "Escape wrong-answer notebook"}
            <span data-testid="bl-wrong-count" className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-display text-[10px] tabular-nums text-cyan-200">
              {items.length}
            </span>
          </h2>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {ko
              ? "방탈출(연습·대결)에서 틀린 문제가 자동으로 모여요. 다시 풀고, 맞히면 복습 간격이 늘어나요."
              : "Mistakes from escape runs (practice and rooms) collect here automatically."}
          </p>
        </div>
        {items.length > 0 ? (
          <button
            type="button"
            data-testid="bl-wrong-clear"
            onClick={handleClear}
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-400 hover:border-rose-400/40 hover:text-rose-200"
          >
            <Trash2 className="h-3.5 w-3.5" /> {ko ? "비우기" : "Clear"}
          </button>
        ) : null}
      </div>

      {items.length === 0 ? (
        <p data-testid="bl-wrong-empty" className="rounded-xl border border-white/10 bg-black/20 px-3 py-6 text-center text-[12px] text-slate-400">
          {ko ? "아직 방탈출에서 틀린 문제가 없어요. 틀리면 여기에 자동으로 모여 공부할 수 있어요." : "No escape mistakes yet."}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-cyan-400/25 bg-cyan-400/[0.06] px-3 py-2.5" data-testid="bl-wrong-due-panel">
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-semibold text-cyan-100">
                📅 {T.dueBadge} <b data-testid="bl-wrong-due-count">{due}</b>{ko ? T.dueUnit : ""}
              </p>
              <p className="mt-0.5 text-[10.5px] text-slate-400" data-testid="bl-wrong-next-label">
                {due > 0 ? T.dueHint : (nextAt ? `${T.nextUp}: ${formatReviewWhen(nextAt, now, lang)}` : T.noDue)}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-1.5">
              <button
                type="button"
                data-testid="bl-wrong-start-review"
                disabled={due === 0}
                onClick={() => startReview(dueList, "due")}
                className="inline-flex items-center gap-1 rounded-lg bg-cyan-400 px-2.5 py-1.5 text-[11px] font-semibold text-[#04101a] hover:bg-cyan-300 disabled:opacity-40"
              >
                <CalendarClock className="h-3.5 w-3.5" /> {T.start}{due > 0 ? ` (${due})` : ""}
              </button>
              <button
                type="button"
                data-testid="bl-wrong-start-all"
                onClick={() => startReview(items, "all")}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-slate-100 hover:border-cyan-400/50"
              >
                <Play className="h-3.5 w-3.5" /> {ko ? `틀린 문제 다시 풀기 (${items.length})` : `Retry all (${items.length})`}
              </button>
            </div>
          </div>

          <ul className="space-y-2" data-testid="bl-wrong-list">
            {items.map((it, i) => (
              <li key={it.key} data-testid="bl-wrong-item" className="rounded-xl border border-white/10 bg-black/20 px-3 py-2.5">
                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                  <span className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-display text-slate-300">Q{i + 1}</span>
                  <span className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-slate-400">
                    🚪 {ko ? "방탈출" : "Escape"}
                    {it.kind === "typing" ? (ko ? " · 타이핑" : " · Typing") : it.kind === "order" ? (ko ? " · 문장 나열" : " · Order") : ""}
                  </span>
                  {it.wrongCount > 1 ? <span className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-rose-300">{it.wrongCount}{ko ? "번 틀림" : " misses"}</span> : null}
                  {dueLabels[it.key] ? (
                    <span data-testid="bl-wrong-item-due" className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-slate-400">
                      🗓 {dueLabels[it.key]}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    data-testid="bl-wrong-remove"
                    onClick={() => { removeWrongAnswer(it.key); forgetReviewCard(it.key); reload(); }}
                    aria-label={ko ? "이 오답 지우기" : "Remove"}
                    className="ml-auto grid h-6 w-6 place-items-center rounded-md border border-white/10 text-rose-300 hover:border-rose-400/40"
                  >
                    ✕
                  </button>
                </div>
                <p className="mt-1.5 break-keep text-[12.5px] font-semibold leading-relaxed text-white">{it.prompt}</p>
                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px]">
                  <span className="text-rose-200">
                    <span className="text-slate-500">{ko ? "내 답" : "My answer"} · </span>
                    {it.userAnswer}
                  </span>
                  <span className="text-emerald-200">
                    <span className="text-slate-500">{ko ? "정답" : "Answer"} · </span>
                    {it.correct}
                  </span>
                </div>
                {it.explanation ? (
                  <p className="mt-1 break-keep text-[11px] leading-relaxed text-slate-400">💡 {it.explanation}</p>
                ) : null}
              </li>
            ))}
          </ul>
          <p className="flex items-center gap-1 text-[10px] text-slate-500">
            <RotateCcw className="h-3 w-3" /> {ko ? "3번 이상 맞히고 복습 간격이 14일 넘게 벌어지면 오답노트에서 졸업해요." : "Graduates after 3 correct reviews with a 14+ day interval."}
          </p>
        </>
      )}
    </section>
  );
}
