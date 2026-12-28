import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Headphones, Volume2, XCircle } from "lucide-react";
import TypingBattle from "./TypingBattle";
import SentenceOrder from "./SentenceOrder";
import VerbTyping from "./VerbTyping";
import FillBlank from "./FillBlank";
import ListeningMcq from "./ListeningMcq";
import ListeningDictation from "./ListeningDictation";
import ImageClick from "./ImageClick";
import TikitakaGame from "./TikitakaGame";
import WordDefense from "./WordDefense";
import TidySpeed from "./TidySpeed";
import GameHud from "./GameHud";
import GameResult from "./GameResult";
import ScorePop from "./ScorePop";
import QuestionReportButton from "./QuestionReportButton";
import GameTutorialOverlay from "@/components/tutorial/GameTutorialOverlay";
import { TutorialContext } from "@/components/tutorial/TutorialContext";
import { getGameTutorial, shouldAutoShowTutorial, tutorialUi } from "@/lib/gameTutorials";
import { useLang, getLang } from "@/lib/utils";
import { roomText } from "@/lib/roomText";
import { useGameplayMode, useUiPaused } from "@/lib/gameplayMode";
import { useKoreanSpeech } from "@/hooks/useKoreanSpeech";
import { accuracyOf, shuffle } from "@/lib/gameUtils";
import { liveViewOf } from "@/lib/liveView";
import { clearSoloSession, orderPoolByIds, questionKeyOf, readSoloSession, restoreIndex, writeSoloSession } from "@/lib/soloSession";
import { TOPIK_ROUND_SIZE, topikBandOf } from "@/lib/questionBank";

const REGISTRY = {
  typing: TypingBattle,
  "sentence-order": SentenceOrder,
  "verb-typing": VerbTyping,
  "fill-blank": FillBlank,
  listening: ListeningMcq,
  "listening-dictation": ListeningDictation,
  "image-click": ImageClick,
  tikkitaka: TikitakaGame,
  topik: TopikBattle,
  "word-defense": WordDefense,
  "tidy-speed": TidySpeed,
};

const OPTION_MARKS = ["①", "②", "③", "④"];
const TOPIK_SECONDS = 30;

// TOPIK 보기 4개를 정답 위치만 바꿔 새로 배치한다(오답 순서는 그대로).
function choicesWithAnswerAt(question, position) {
  const choices = Array.isArray(question?.choices) ? [...question.choices] : [];
  const answer = question?.answer;
  if (!choices.length || !choices.includes(answer)) return choices;
  const rest = choices.filter((choice) => choice !== answer);
  const target = ((Number(position) || 0) % choices.length + choices.length) % choices.length;
  const out = [];
  let restIndex = 0;
  for (let i = 0; i < choices.length; i += 1) {
    if (i === target) out.push(answer);
    else out.push(rest[restIndex++]);
  }
  return out;
}

// 📝 TOPIK 실전 모드 — 실제 시험지처럼 [유형 배지] + 지문/대화문 + 4지선다(①②③④).
// 8종 미니게임과 달리 한 문제당 10점, 10문제 100점 만점이며 소요 시간까지 기록한다.
function TopikBattle({ questions, sessionKey = "", paused = false, onComplete, onProgress, onRestart, onExit }) {
  const signature = useMemo(() => (questions || []).map((item) => item.id).join("|"), [questions]);
  //  새로고침 이어하기 — 문제 순서·문항 번호·점수·풀이 시간을 되살린다.
  const resume = useMemo(() => readSoloSession(sessionKey), [sessionKey]);
  const pool = useMemo(
    () => orderPoolByIds((questions || []).filter((item) => item.game_type === "topik"), resume?.ids, TOPIK_ROUND_SIZE, shuffle),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [signature],
  );

  const [index, setIndex] = useState(() => restoreIndex(resume, pool.length));
  const [score, setScore] = useState(() => Number(resume?.score) || 0);
  const [combo, setCombo] = useState(() => Number(resume?.combo) || 0);
  const [timeLeft, setTimeLeft] = useState(TOPIK_SECONDS);
  const [picked, setPicked] = useState(null);
  const [done, setDone] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const stats = useRef({
    score: Number(resume?.stats?.score) || Number(resume?.score) || 0,
    correct: Number(resume?.stats?.correct) || 0,
    total: Number(resume?.stats?.total) || 0,
    maxCombo: Number(resume?.stats?.maxCombo) || 0,
  });
  const locked = useRef(false);
  const timers = useRef([]);
  const startedAt = useRef(Date.now() - (Number(resume?.elapsedMs) || 0));
  const current = pool[index];
  const band = topikBandOf(current?.difficulty);
  const { supported, speaking, failed, speak } = useKoreanSpeech("ko-KR");
  // 2026-12-26 🎧 듣기 음성 실패 대비 — 미지원·재생 오류·무음이면 대본을 글로 보여 준다(막다른 길 금지).
  const speechFallback = supported === false || failed;
  // 보기 순서 섞기 — 한 판(10문항)에서 정답이 ①②③④에 고르게 퍼지도록 위치를 먼저 계획한다.
  // (초급 TOPIK 은 보기 첫 번째가 늘 정답이던 문제를 2026-12-17 수정.)
  const choiceSlots = useMemo(() => {
    const slots = pool.map((_, i) => i % 4);
    for (let i = slots.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [slots[i], slots[j]] = [slots[j], slots[i]];
    }
    return slots;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);
  const displayChoices = useMemo(
    () => (current ? choicesWithAnswerAt(current, choiceSlots[index] ?? 0) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [current, index, choiceSlots],
  );

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // 진행을 브라우저에 남긴다 — 새로고침해도 같은 문제·점수로 돌아온다(끝나면 지운다).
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
      elapsedMs: Date.now() - startedAt.current,
      stats: stats.current,
    });
  }, [sessionKey, done, index, score, combo, pool]);

  // 중계 화면(폰 카드)에는 지금 풀고 있는 시험지 문제와 보기가 그대로 미러링된다.
  useEffect(() => {
    if (!current) return;
    onProgress?.({
      score,
      combo,
      accuracy: accuracyOf(stats.current.correct, stats.current.total),
      prompt: `[${current.type}] ${current.prompt}`,
      liveView: liveViewOf({
        gameId: "topik",
        hint: current?.hint || "",
        answer: current?.answer || "",
        questionIndex: index,
        totalQuestions: pool.length,
        prompt: `[${current.type}] ${current.prompt}`,
        options: displayChoices,
        currentInput: "",
        selectedOption: picked && picked !== "__timeout__" ? picked : "",
        lastResult: picked ? (picked === current.answer ? "correct" : "wrong") : null,
        score,
        combo,
        accuracy: accuracyOf(stats.current.correct, stats.current.total),
        elapsedMs: Date.now() - startedAt.current,
      }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, score, combo, picked]);

  // 듣기 문제는 문제가 바뀔 때 대본을 한 번 들려준다(다시 듣기 버튼으로 반복).
  useEffect(() => {
    if (!current || done || current.section !== "듣기") return;
    speak(current.audio);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, done]);

  function finish() {
    const elapsed = Date.now() - startedAt.current;
    setElapsedMs(elapsed);
    setDone(true);
    onComplete({
      score: stats.current.score,
      accuracy: accuracyOf(stats.current.correct, stats.current.total),
      combo: stats.current.maxCombo,
      elapsedMs: elapsed,
    });
  }

  function answer(choice) {
    if (paused || locked.current || !current) return;
    locked.current = true;
    setPicked(choice || "__timeout__");
    stats.current.total += 1;
    if (choice && choice === current.answer) {
      stats.current.score += 10;
      stats.current.correct += 1;
      stats.current.maxCombo = Math.max(stats.current.maxCombo, combo + 1);
      setScore(stats.current.score);
      setCombo((value) => value + 1);
    } else {
      setCombo(0);
    }
    const isLast = index + 1 >= pool.length;
    timers.current.push(
      setTimeout(() => {
        locked.current = false;
        setPicked(null);
        if (isLast) finish();
        else setIndex((value) => value + 1);
      }, current.section === "듣기" ? 1200 : 1400),
    );
  }

  useEffect(() => {
    if (done || !current || paused) return undefined;
    setTimeLeft(TOPIK_SECONDS);
    const started = Date.now();
    const tick = setInterval(() => {
      const left = TOPIK_SECONDS - Math.floor((Date.now() - started) / 1000);
      setTimeLeft(Math.max(0, left));
      if (left <= 0) {
        clearInterval(tick);
        answer(null);
      }
    }, 200);
    return () => clearInterval(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, done, paused]);

  if (!current) {
    return <div className="panel p-8 text-center text-sm text-slate-400">TOPIK 문제를 불러오지 못했습니다.</div>;
  }

  if (done) {
    return (
      <GameResult
        label={`${band.ko} 실전 종료`}
        score={stats.current.score}
        accuracy={accuracyOf(stats.current.correct, stats.current.total)}
        combo={stats.current.maxCombo}
        total={stats.current.total}
        recordKey="topik"
        elapsedMs={elapsedMs}
        onRestart={onRestart}
        onExit={onExit}
      />
    );
  }

  const revealed = picked !== null;
  const isCorrectPick = picked === current.answer;
  const isListening = current.section === "듣기";

  return (
    <div className="space-y-3">
      <GameHud
        label={`TOPIK ${index + 1}/${pool.length}`}
        score={score}
        combo={combo}
        timeLeft={timeLeft}
        progress={((index + (TOPIK_SECONDS - timeLeft) / TOPIK_SECONDS) / pool.length) * 100}
        accent="text-violet-300"
      />

      <div className="panel relative overflow-hidden p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-10 -top-14 h-36 w-36 rounded-full bg-violet-500/20 blur-3xl" />
        {/* 🃏 정답 순간 탁 붙는 점수 팝업(+10 · 연속 콤보) */}
        <ScorePop show={revealed && isCorrectPick} combo={combo} />

        <div className="relative flex flex-wrap items-center gap-1.5">
          <span className="rounded-md border border-violet-400/45 bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-100">
            [{current.type}]
          </span>
          <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] text-slate-400">{current.topic}</span>
          <span className="rounded-md border border-cyan-400/25 bg-cyan-400/10 px-2 py-0.5 text-[10px] text-cyan-200">
            {isListening ? "듣기" : "읽기"}
          </span>
          <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-display text-[9px] uppercase tracking-[0.12em] text-slate-400">
            {band.ko}
          </span>
          <span className="ml-auto font-display text-[10px] tabular-nums tracking-[0.14em] text-slate-500">
            Q{index + 1} / {pool.length}
          </span>
        </div>

        {isListening ? (
          <div className="relative mt-4 rounded-xl border border-white/10 bg-black/25 px-4 py-4">
            <p className="flex items-center gap-2 text-[11px] text-slate-400">
              <Headphones className="h-3.5 w-3.5 text-cyan-300" />
              대본은 정답을 확인한 뒤에 보여 드립니다.
            </p>
            <button
              type="button"
              onClick={() => speak(current.audio)}
              disabled={supported === false}
              data-testid="topik-replay-btn"
              data-speaking={speaking ? "1" : "0"}
              className="mt-3 inline-flex items-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-4 py-3 font-display text-xs font-semibold tracking-[0.1em] text-cyan-200 transition hover:bg-cyan-400/20 disabled:opacity-50"
            >
              <Volume2 className={`h-4 w-4 ${speaking ? "animate-pulse" : ""}`} /> 🔊 다시 듣기
            </button>
            {supported === false && (
              <p className="mt-3 text-[11px] text-amber-300">
                이 브라우저에서는 음성 재생을 지원하지 않습니다.
              </p>
            )}
            {/* 2026-12-26 🎧 음성을 못 불러왔을 때 — 안내 + 대본을 글로 보여 준다(답을 고르기 전에도). */}
            {speechFallback && (
              <div
                data-testid="listening-fallback"
                role="status"
                className="mt-3 rounded-xl border border-amber-400/45 bg-amber-400/10 px-3 py-2.5"
              >
                <p className="text-[12px] font-semibold text-amber-200">
                  {roomText(getLang(), "음성을 불러오지 못했어요 — 대본을 보고 풀어 주세요")}
                </p>
                <p className="mt-1 font-display text-[9px] uppercase tracking-[0.16em] text-amber-200/70">
                  {roomText(getLang(), "듣기 대본")}
                </p>
                <p className="mt-0.5 whitespace-pre-line break-keep break-words text-sm font-semibold leading-6 text-white">{current.audio}</p>
              </div>
            )}
            {/* 정답을 고르기 전에는 대본을 노출하지 않는다(2026-12-14 수정). */}
            {revealed && (
              <p className="mt-3 whitespace-pre-line break-keep break-words border-t border-white/10 pt-3 text-sm leading-6 text-slate-300">{current.audio}</p>
            )}
          </div>
        ) : (
          current.passage && (
            <div className="relative mt-4 rounded-xl border border-white/12 bg-black/25 px-4 py-3.5">
              <p className="whitespace-pre-line break-keep break-words text-[15px] leading-7 text-slate-100">{current.passage}</p>
            </div>
          )
        )}

        <p className="relative mt-4 break-keep break-words text-sm font-medium leading-relaxed text-white sm:text-[15px]" data-tutorial="topik-question">{current.prompt}</p>

        <div className="relative mt-4 grid gap-2" data-tutorial="topik-choices">
          {displayChoices.map((choice, position) => {
            const isAnswer = choice === current.answer;
            const isPicked = choice === picked;
            let tone = "border-white/10 bg-white/[0.03] text-slate-200 hover:border-violet-400/45 hover:bg-white/[0.07]";
            if (revealed && isAnswer) tone = "border-emerald-400/50 bg-emerald-400/10 text-emerald-100";
            if (revealed && isPicked && !isAnswer) tone = "border-rose-400/50 bg-rose-500/10 text-rose-100";
            return (
              <button
                key={`${choice}-${position}`}
                type="button"
                onClick={() => answer(choice)}
                disabled={revealed}
                className={`flex items-start gap-3 rounded-xl border px-4 py-3.5 text-left text-sm transition-all duration-200 ${tone} ${revealed && isAnswer && isCorrectPick ? "bl-hit" : ""}`}
              >
                <span
                  className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[11px] ${
                    revealed && isAnswer
                      ? "border-emerald-400/60 bg-emerald-400/20 text-emerald-100"
                      : revealed && isPicked
                        ? "border-rose-400/60 bg-rose-400/20 text-rose-100"
                        : "border-white/20 text-slate-400"
                  }`}
                >
                  {OPTION_MARKS[position]}
                </span>
                <span className="flex-1 break-keep break-words leading-relaxed">{choice}</span>
                {revealed && isAnswer && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />}
                {revealed && isPicked && !isAnswer && <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />}
              </button>
            );
          })}
        </div>

        {revealed && (
          <div
            className={`relative mt-4 break-keep break-words rounded-xl border px-4 py-3 text-xs leading-relaxed ${
              isCorrectPick
                ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
                : "border-amber-400/30 bg-amber-400/10 text-amber-200"
            }`}
          >
            {isCorrectPick ? "정답입니다! +10점" : `정답: ${current.answer}`}
            {current.explanation && <span className="ml-1 text-slate-300">{current.explanation}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

export default function GamePlayer({
  gameId,
  questions,
  count,
  language,
  sessionKey = "",
  requireVisible = false,
  roomCode = "",
  // 2026-12-28 대회 종목 공유 시드 · 라운드 번호(싹 정리 스피드가 같은 세트·같은 배치를 재현)
  seed = "",
  roundIndex = 1,
  // 2026-12-26 🎮 인터랙티브 튜토리얼 —
  //  · tutorialAuto=false : 공식 예선(QualifierRunner)처럼 자동 팝업을 절대 띄우면 안 되는 곳
  //  · liveMatch=true      : 실시간 공식 대회 방(MatchRoom · 타이머 도는 본선 경기) — 자동도, 타이머 일시정지도 하지 않는다
  tutorialAuto = true,
  liveMatch = false,
  onComplete,
  onProgress,
  onRestart,
  onExit,
}) {
  // 게임 중에는 우하단 💬·🐛 플로팅 버튼을 숨겨 보기 버튼과 겹치지 않게 한다(2026-12-17 검수 #6).
  useGameplayMode();
  const [uiLang] = useLang();
  const hasTutorial = Boolean(getGameTutorial(gameId));
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const autoTriedRef = useRef("");
  // 연습·자유 플레이에서만 튜토리얼이 열린 동안 게임 타이머를 멈춘다(첫 문제 시간을 뺏기지 않게).
  const tutorialPaused = tutorialOpen && tutorialAuto && !liveMatch;
  // 2026-12-28 🧊 언어 메뉴(드롭다운)를 여는 동안에도 게임 타이머를 멈춘다.
  const uiPaused = useUiPaused();
  const gamePaused = tutorialPaused || uiPaused;
  const [ask, setAsk] = useState({ prompt: "", answer: "" });
  // 각 게임이 문제를 바꿀 때마다 부르는 onProgress 신호에서 "지금 문제"만 붙잡아 둔다.
  // 키 입력마다 setState하지 않도록 문장이 바뀔 때만 갱신한다(1초 문항 신고용).
  const handleProgress = (signal) => {
    const prompt = String(signal?.prompt || "");
    if (prompt && prompt !== ask.prompt) setAsk({ prompt, answer: String(signal?.answer || "") });
    onProgress?.(signal);
  };
  // 게임을 나가면(다른 화면으로 이동) 이 판의 이어하기 저장을 지운다.
  // 새로고침(beforeunload/pagehide) 때는 남겨 두어 F5 이어하기가 된다.
  useEffect(() => {
    if (!sessionKey) return undefined;
    let unloading = false;
    const markUnloading = () => {
      unloading = true;
    };
    window.addEventListener("beforeunload", markUnloading);
    window.addEventListener("pagehide", markUnloading);
    return () => {
      window.removeEventListener("beforeunload", markUnloading);
      window.removeEventListener("pagehide", markUnloading);
      if (!unloading) clearSoloSession(sessionKey);
    };
  }, [sessionKey]);

  // 솔로 게임: 게임 영역이 실제로 화면에 들어오기 전에는 타이머를 시작하지 않는다.
  // (문제·보기가 화면 아래에 있는데 입장 즉시 카운트다운이 도는 문제를 막는다 — 2026-12-17)
  const rootRef = useRef(null);
  const [visible, setVisible] = useState(!requireVisible);
  useEffect(() => {
    if (!requireVisible) {
      setVisible(true);
      return undefined;
    }
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return undefined;
    }
    setVisible(false);
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { threshold: 0.05 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [requireVisible]);

  const Game = REGISTRY[gameId];

  // 2026-12-26 🎮 처음 1번만 자동 실행 — 게임이 화면에 보이기 시작하면 튜토리얼을 연다.
  //  · 실시간 대회 방(liveMatch)·공식 예선(tutorialAuto=false)·이미 본 게임(localStorage bl.tutorial.v1.{gameId})은 열지 않는다.
  //  · 튜토리얼이 열려 있는 동안(paused)에는 게임 타이머가 돌지 않는다.
  useEffect(() => {
    if (!hasTutorial || !visible) return;
    if (autoTriedRef.current === gameId) return;
    autoTriedRef.current = gameId;
    if (shouldAutoShowTutorial({ gameKey: gameId, liveMatch, auto: tutorialAuto })) {
      setTutorialOpen(true);
    }
  }, [hasTutorial, visible, gameId, liveMatch, tutorialAuto]);

  const openTutorial = useCallback(() => {
    if (hasTutorial) setTutorialOpen(true);
  }, [hasTutorial]);

  const tutorialValue = useMemo(
    () => (hasTutorial ? { hasTutorial, openTutorial, helpLabel: tutorialUi("help", uiLang) } : null),
    [hasTutorial, openTutorial, uiLang],
  );

  if (!Game) {
    return <div className="panel p-8 text-center text-sm text-slate-400">지원하지 않는 게임입니다.</div>;
  }
  return (
    <div ref={rootRef} translate="no" className="notranslate" data-no-i18n>
      <TutorialContext.Provider value={tutorialValue}>
        {visible ? (
          <Game
            questions={questions}
            count={count}
            language={language}
            sessionKey={sessionKey}
            recordKey={gameId ? `${gameId}-${language || "ko"}` : ""}
            seed={seed}
            roundIndex={roundIndex}
            paused={gamePaused}
            onComplete={onComplete}
            onProgress={handleProgress}
            onRestart={onRestart}
            onExit={onExit}
          />
        ) : (
          <div className="panel flex min-h-[320px] items-center justify-center p-8 text-center text-xs text-slate-400" data-testid="game-wait-visible">
            <span className="inline-flex items-center gap-2">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-cyan-300/60 border-t-transparent" />
              게임 화면 준비 중…
            </span>
          </div>
        )}
        <QuestionReportButton prompt={ask.prompt} answer={ask.answer} gameId={gameId} language={language} roomCode={roomCode} />
        {hasTutorial && tutorialOpen && (
          <GameTutorialOverlay gameKey={gameId} open={tutorialOpen} onClose={() => setTutorialOpen(false)} />
        )}
      </TutorialContext.Provider>
    </div>
  );
}
