import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { Flame, LogIn, Timer, Trophy } from "lucide-react";
import {
  INSTANT_QUIZ_SECONDS,
  instantQuizQuestion,
  instantScoreOf,
  isInstantCorrect,
  kstDateString,
  normalizeInstantLang,
  readInstantStats,
  recordInstantAnswer,
  writeInstantStats,
} from "@/lib/instantQuiz";
import { returnToSearch } from "@/lib/authReturnTo";
import { useAuth } from "@/lib/AuthContext";
import { useLang } from "@/lib/utils";

// ⚡ 2027-01-01 오늘의 10초 문제 — 첫 화면 맨 위에서 로그인 없이 1초 안에 바로 푸는 4지선다 한 문제.
//   · 초1·70대도 3초에 이해: 큰 글씨 문제 1개 + 큰 보기 4개(2×2) → 누르면 즉시 정답/오답.
//   · 정답을 맞히면 [▶ 1판 더 (타이핑 배틀)] · [점수 저장·로그인] 두 큰 버튼이 열린다.
//   · 문항·채점·점수 모두 브라우저 안에서만 돈다(서버 호출 0 · AI 0 · ₩0). 기존 로그인·홈 버튼은 하나도 건드리지 않는다.
//   · variant="login" 이면 [점수 저장·로그인] 이 아래 로그인 입력칸으로 부드럽게 내려가 이메일 칸에 커서를 둔다.

const TEXT = {
  ko: {
    badge: "⚡ 오늘의 10초 문제",
    tabKo: "한국어",
    tabEn: "English",
    seconds: (n) => `${n}초`,
    hint: "보기 4개 중 정답 하나를 누르세요",
    correct: "정답이에요! 🎉",
    wrong: "아쉬워요!",
    timeout: "시간 초과! ⏰",
    answerIs: (a) => `정답은 「${a}」`,
    meaning: "뜻",
    streak: (n) => `연속 ${n}개 정답`,
    today: (n) => `오늘 ${n}점`,
    play: "▶ 1판 더 (타이핑 배틀)",
    login: "점수 저장·로그인",
    loginHere: "점수 저장·로그인 ↓",
    myPage: "내 기록 보기",
    next: "다음 문제 →",
    tabAria: "문제 언어",
  },
  en: {
    badge: "⚡ Today's 10-second quiz",
    tabKo: "한국어",
    tabEn: "English",
    seconds: (n) => `${n}s`,
    hint: "Tap one of the 4 choices",
    correct: "Correct! 🎉",
    wrong: "Not quite!",
    timeout: "Time's up! ⏰",
    answerIs: (a) => `Answer: ${a}`,
    meaning: "Meaning",
    streak: (n) => `${n} in a row`,
    today: (n) => `${n} pts today`,
    play: "▶ Play 1 more (Typing Battle)",
    login: "Save score · Log in",
    loginHere: "Save score · Log in ↓",
    myPage: "My records",
    next: "Next question →",
    tabAria: "Question language",
  },
};

const CHOICE_BASE =
  "flex min-h-[58px] w-full items-center justify-center rounded-2xl border-2 px-2 py-2 text-center text-lg font-black leading-tight transition active:scale-[0.97] sm:min-h-[62px] sm:text-xl";
const CHOICE_IDLE = "border-cyan-300/50 bg-white/[0.07] text-white hover:border-cyan-200 hover:bg-white/[0.12]";
const CHOICE_RIGHT = "border-emerald-300 bg-emerald-400 text-[#04210f] shadow-[0_0_28px_-6px_rgba(52,211,153,0.95)]";
const CHOICE_WRONG = "border-rose-400 bg-rose-500/80 text-white";
const CHOICE_DIM = "border-white/10 bg-white/[0.02] text-slate-500";

export default function InstantQuiz({ variant = "home" }) {
  const [uiLang] = useLang();
  const { user } = useAuth();
  const location = useLocation();
  const [tab, setTab] = useState(() => (String(uiLang || "ko").toLowerCase().startsWith("en") ? "en" : "ko"));
  const [dateStr, setDateStr] = useState(() => kstDateString(new Date()));
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState(null); // 고른 보기 문자열 | null
  const [timedOut, setTimedOut] = useState(false);
  const [msLeft, setMsLeft] = useState(INSTANT_QUIZ_SECONDS * 1000);
  const [stats, setStats] = useState(() => readInstantStats(new Date()));
  const statsRef = useRef(stats);
  const promptRef = useRef(null);

  const lang = normalizeInstantLang(tab);
  const T = TEXT[lang];
  const question = useMemo(() => instantQuizQuestion(lang, index, dateStr), [lang, index, dateStr]);
  const answered = picked !== null || timedOut;
  const correct = answered && isInstantCorrect(question, picked);
  const langStats = stats[lang] || { streak: 0, best: 0, correct: 0, answered: 0 };
  const score = instantScoreOf(langStats);

  function commitAnswer(ok) {
    const today = kstDateString(new Date());
    const next = recordInstantAnswer(statsRef.current, lang, ok, today);
    statsRef.current = next;
    setStats(next);
    writeInstantStats(next);
  }

  // 10초 타이머 — 답을 고르면 멈추고, 0초가 되면 시간 초과로 정답을 보여 준다(다음 문제는 언제든 누를 수 있음).
  useEffect(() => {
    if (answered || !question) return undefined;
    const startedAt = Date.now();
    setMsLeft(INSTANT_QUIZ_SECONDS * 1000);
    const tick = setInterval(() => {
      const left = INSTANT_QUIZ_SECONDS * 1000 - (Date.now() - startedAt);
      if (left <= 0) {
        clearInterval(tick);
        setMsLeft(0);
        setTimedOut(true);
        commitAnswer(false);
      } else {
        setMsLeft(left);
      }
    }, 100);
    return () => clearInterval(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answered, lang, index, dateStr, question]);

  function pick(choice) {
    if (answered || !question) return;
    const ok = isInstantCorrect(question, choice);
    setDateStr(kstDateString(new Date()));
    setPicked(choice);
    commitAnswer(ok);
  }

  function nextQuestion() {
    setDateStr(kstDateString(new Date()));
    setIndex((value) => value + 1);
    setPicked(null);
    setTimedOut(false);
    setMsLeft(INSTANT_QUIZ_SECONDS * 1000);
  }

  function switchTab(nextTab) {
    if (nextTab === tab) return;
    setTab(nextTab);
    setIndex(0);
    setPicked(null);
    setTimedOut(false);
    setMsLeft(INSTANT_QUIZ_SECONDS * 1000);
  }

  // /login 화면: 기존 로그인 폼(이메일 칸)으로 부드럽게 내려가 커서를 둔다 — 로그인을 막지 않는다.
  function focusLoginForm() {
    if (typeof document === "undefined") return;
    const input = document.getElementById("login-email");
    if (input) {
      try {
        input.scrollIntoView({ behavior: "smooth", block: "center" });
      } catch {
        input.scrollIntoView();
      }
      setTimeout(() => {
        try {
          input.focus({ preventScroll: true });
        } catch {
          input.focus();
        }
      }, 280);
    }
  }

  if (!question) return null;

  const secondsLeft = Math.max(0, Math.ceil(msLeft / 1000));
  const pct = Math.max(0, Math.min(100, (msLeft / (INSTANT_QUIZ_SECONDS * 1000)) * 100));
  const playTo = lang === "en" ? "/english-battle/$gameId" : "/korean-battle/$gameId";
  const returnTo = location.pathname === "/login" ? "/" : location.pathname || "/";

  return (
    <section
      data-testid="instant-quiz"
      data-variant={variant}
      aria-label={T.badge}
      className="relative overflow-hidden rounded-[28px] border-2 border-amber-300/50 bg-gradient-to-br from-amber-400/15 via-orange-500/10 to-[#050a1c] p-4 shadow-[0_18px_50px_-24px_rgba(251,191,36,0.75)] sm:p-5"
    >
      <div className="pointer-events-none absolute -left-16 -top-16 h-40 w-40 rounded-full bg-amber-400/20 blur-3xl" />
      <div className="relative">
        <div className="flex items-center justify-between gap-2">
          <p className="break-keep font-display text-[13px] font-bold tracking-[0.04em] text-amber-300" data-testid="instant-quiz-badge">
            {T.badge}
          </p>
          <div className="flex shrink-0 items-center gap-1" role="tablist" aria-label={T.tabAria}>
            <button
              type="button"
              role="tab"
              aria-selected={lang === "ko"}
              data-testid="instant-quiz-tab-ko"
              onClick={() => switchTab("ko")}
              className={`h-10 rounded-full border-2 px-3 text-sm font-black transition ${
                lang === "ko"
                  ? "border-amber-300 bg-amber-300 text-[#2a1700]"
                  : "border-white/15 bg-white/[0.05] text-slate-300 hover:border-white/35"
              }`}
            >
              {T.tabKo}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={lang === "en"}
              data-testid="instant-quiz-tab-en"
              onClick={() => switchTab("en")}
              className={`h-10 rounded-full border-2 px-3 text-sm font-black transition ${
                lang === "en"
                  ? "border-amber-300 bg-amber-300 text-[#2a1700]"
                  : "border-white/15 bg-white/[0.05] text-slate-300 hover:border-white/35"
              }`}
            >
              {T.tabEn}
            </button>
          </div>
        </div>

        {/* 오늘 점수·연속 정답 — 한 번이라도 풀었을 때만 작게 보여 준다 */}
        {(langStats.answered > 0 || score > 0) && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px] font-bold">
            <span
              data-testid="instant-quiz-streak"
              className="inline-flex items-center gap-1 rounded-full border border-orange-300/50 bg-orange-400/15 px-2.5 py-1 text-orange-100"
            >
              <Flame className="h-3.5 w-3.5 text-orange-300" aria-hidden="true" />
              {T.streak(langStats.streak)}
            </span>
            <span
              data-testid="instant-quiz-score"
              className="inline-flex items-center gap-1 rounded-full border border-emerald-300/50 bg-emerald-400/15 px-2.5 py-1 text-emerald-100"
            >
              <Trophy className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
              {T.today(score)}
            </span>
          </div>
        )}

        {/* 문제 — 큰 글씨 하나. 자동 번역이 문제를 건드리지 않게 data-no-i18n */}
        <p
          ref={promptRef}
          data-testid="instant-quiz-prompt"
          data-no-i18n
          className="word-keep mt-2.5 break-keep text-[22px] font-black leading-snug text-white sm:text-2xl"
        >
          {question.prompt}
        </p>

        {/* 10초 타이머 막대 */}
        <div className="mt-2.5 flex items-center gap-2">
          <Timer className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10" data-testid="instant-quiz-timer-bar">
            <div
              className={`h-full rounded-full transition-[width] duration-100 ${answered ? "bg-white/25" : "bg-gradient-to-r from-amber-300 to-orange-400"}`}
              style={{ width: `${answered ? 0 : pct}%` }}
            />
          </div>
          <span data-testid="instant-quiz-timer" className="w-10 shrink-0 text-right font-display text-xs font-bold tabular-nums text-amber-100">
            {answered ? "" : T.seconds(secondsLeft)}
          </span>
        </div>

        {!answered && (
          <p className="mt-2 text-[12px] font-bold text-amber-100/90">{T.hint}</p>
        )}

        {/* 보기 4개 — 큰 버튼 2×2 */}
        <div className="mt-2.5 grid grid-cols-2 gap-2.5" data-testid="instant-quiz-choices" data-no-i18n>
          {question.choices.map((choice) => {
            const isAnswer = choice === question.answer;
            const isPicked = picked === choice;
            let look = CHOICE_IDLE;
            if (answered) {
              if (isAnswer) look = CHOICE_RIGHT;
              else if (isPicked) look = CHOICE_WRONG;
              else look = CHOICE_DIM;
            }
            return (
              <button
                key={choice}
                type="button"
                data-testid="instant-quiz-choice"
                data-choice={choice}
                disabled={answered}
                onClick={() => pick(choice)}
                className={`${CHOICE_BASE} ${look}`}
              >
                <span className="break-keep">{choice}</span>
              </button>
            );
          })}
        </div>

        {/* 즉시 정답/오답 피드백 + 해설 + 두 큰 버튼 */}
        {answered && (
          <div className="mt-3 space-y-2.5" data-testid="instant-quiz-result">
            <p
              role="status"
              data-testid="instant-quiz-feedback"
              className={`break-keep text-lg font-black ${correct ? "text-emerald-300" : "text-rose-200"}`}
            >
              {correct ? T.correct : timedOut ? T.timeout : T.wrong}{" "}
              <span className="text-white">{T.answerIs(question.answer)}</span>
            </p>
            {question.hint && lang === "en" && (
              <p data-no-i18n className="text-sm font-bold text-amber-100/90">
                {T.meaning} · {question.hint}
              </p>
            )}
            {question.explanation && (
              <p data-no-i18n className="break-keep text-[13px] leading-relaxed text-slate-300">
                💡 {question.explanation}
              </p>
            )}

            <div className="grid gap-2 pt-1 sm:grid-cols-2">
              <Link
                to={playTo}
                params={{ gameId: "typing" }}
                search={{ level: "beginner" }}
                data-testid="instant-quiz-play"
                className="flex min-h-[58px] w-full items-center justify-center rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-400 via-green-400 to-lime-300 px-3 text-center text-lg font-black tracking-tight text-[#04210f] shadow-[0_0_32px_-8px_rgba(52,211,153,0.95)] ring-2 ring-emerald-200/50 transition hover:brightness-105 active:scale-[0.99]"
              >
                <span className="break-keep">{T.play}</span>
              </Link>
              {variant === "login" && !user ? (
                <button
                  type="button"
                  onClick={focusLoginForm}
                  data-testid="instant-quiz-login"
                  className="flex min-h-[58px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-cyan-300/60 bg-cyan-400/15 px-3 text-center text-lg font-black text-cyan-50 transition hover:bg-cyan-400/25 active:scale-[0.99]"
                >
                  <LogIn className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span className="break-keep">{T.loginHere}</span>
                </button>
              ) : user ? (
                <Link
                  to="/mypage"
                  data-testid="instant-quiz-login"
                  className="flex min-h-[58px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-cyan-300/60 bg-cyan-400/15 px-3 text-center text-lg font-black text-cyan-50 transition hover:bg-cyan-400/25 active:scale-[0.99]"
                >
                  <LogIn className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span className="break-keep">{T.myPage}</span>
                </Link>
              ) : (
                <Link
                  to="/login"
                  search={returnToSearch(returnTo)}
                  data-testid="instant-quiz-login"
                  className="flex min-h-[58px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-cyan-300/60 bg-cyan-400/15 px-3 text-center text-lg font-black text-cyan-50 transition hover:bg-cyan-400/25 active:scale-[0.99]"
                >
                  <LogIn className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span className="break-keep">{T.login}</span>
                </Link>
              )}
            </div>
            <button
              type="button"
              onClick={nextQuestion}
              data-testid="instant-quiz-next"
              className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] px-3 text-sm font-extrabold text-slate-200 transition hover:border-white/35 hover:bg-white/[0.08]"
            >
              {T.next}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
