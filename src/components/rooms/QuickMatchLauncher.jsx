import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Loader2, LogIn, Swords } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { createBotRoom, createRoom, joinRoom } from "@/lib/server-fns";
import { useAuth } from "@/lib/AuthContext";
import { publishJoin, publishPlayer, publishRoom } from "@/lib/rtdbArena";
import { rtdbRemove, rtdbSet } from "@/lib/firebase";
import { serverNow } from "@/lib/serverClock";
import { QUICK_GAMES, gameLabelOf } from "@/lib/games";
import { translateUi, useLang } from "@/lib/utils";
import { appPath } from "@/lib/basePath";
import { useQuickQueue } from "@/hooks/useQuickQueue";
import {
  QUICK_LEVELS,
  QUICK_PER_GAME_QUESTIONS,
  QUICK_WAIT_EXTENDED_MS,
  QUICK_WAIT_SECONDS,
  createQuickEntry,
  findQuickInvite,
  hasQuickAiChallenger,
  pickQuickPair,
  quickEntryPath,
  quickLevelOf,
} from "@/lib/quickMatch";

const STORE_KEY = "bl.quickMatch.v1";
const LEVEL_IDS = QUICK_LEVELS.map((level) => level.id);

function readPrefs() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORE_KEY) || "null");
    return {
      difficulty: LEVEL_IDS.includes(saved?.difficulty) ? saved.difficulty : "intermediate",
      gameId: QUICK_GAMES.some((game) => game.id === saved?.gameId) ? saved.gameId : "typing",
    };
  } catch {
    return { difficulty: "intermediate", gameId: "typing" };
  }
}

function writePrefs(prefs) {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(prefs));
  } catch {
    /* 저장소를 못 써도 이번 판은 그대로 동작한다 */
  }
}

// ⚡ 3초 즉시매칭 — 빠른 대전 버튼 → (난이도·종목 선택) → 큰 카운트다운 3 → 2 → 1
// → 사람이 없으면 "지금 바로 AI 라이벌과 1판!" 자동 출발.
// AI 라이벌은 기존 로컬 봇 방(createBotRoom · quickMatch)이고 외부 유료 AI API 는 0건이다.
// 실제 사람이 같은 대기열에 있으면 서로 1:1 사람 방으로 매칭한다(공식 대회 방 아님).
export default function QuickMatchLauncher({
  language = "ko",
  basePath = "/rooms",
  variant = "button",
  className = "",
  // 2026-12-29 방문자 잡기 홈 2층 카드 — 다른 버튼(카드)에서 이 창만 열 수 있게 한다.
  hideTrigger = false,
  openSignal = 0,
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [uiLang] = useLang();
  const t = useCallback(
    (key, vars) => {
      let text = translateUi(key, uiLang);
      if (vars) {
        Object.entries(vars).forEach(([name, value]) => {
          text = text.replaceAll(`{${name}}`, String(value));
        });
      }
      return text;
    },
    [uiLang],
  );

  const quickLang = language === "en" ? "en" : "ko";
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState("select"); // select | searching | found-ai | matched-human
  const [prefs, setPrefs] = useState(() => (typeof window !== "undefined" ? readPrefs() : { difficulty: "intermediate", gameId: "typing" }));
  const difficulty = prefs.difficulty;
  const gameId = prefs.gameId;
  const [count, setCount] = useState(QUICK_WAIT_SECONDS);
  const [extending, setExtending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needLogin, setNeedLogin] = useState(false);

  const displayName = user?.nickname || user?.full_name || user?.email || "PLAYER";

  // 렌더 값은 ref 로도 들고 있어, 비동기 콜백과 정리(cleanup)가 항상 최신 값을 보게 한다.
  const userRef = useRef(user);
  const quickLangRef = useRef(quickLang);
  const gameIdRef = useRef(gameId);
  const difficultyRef = useRef(difficulty);
  const displayNameRef = useRef(displayName);
  const phaseRef = useRef(phase);
  const entriesRef = useRef([]);
  userRef.current = user;
  quickLangRef.current = quickLang;
  gameIdRef.current = gameId;
  difficultyRef.current = difficulty;
  displayNameRef.current = displayName;
  phaseRef.current = phase;

  const myEntryRef = useRef(null);
  const startedAtRef = useRef(0);
  const joinedAtRef = useRef(0);
  const resolvingRef = useRef(false);
  const fallbackRef = useRef(false);
  const aiStartingRef = useRef(false);
  const mountedRef = useRef(true);
  // 이미 실패한 방 초대 코드 / 짝(재시도 무한 루프 방지)
  const badInvitesRef = useRef(new Set());
  const fallbackToAiRef = useRef(null);

  // 한 번 열면 최대한 "가벼운 단일 리스너 1개" — 이 대기열만 구독한다.
  const { entries, now } = useQuickQueue(quickLang, open && Boolean(user?.id));
  entriesRef.current = entries;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      // 대기(searching) 중에 화면을 떠나면 내 항목을 지운다. (matched·ai 는 방/상대가 이어서 쓴다)
      const entry = myEntryRef.current;
      const currentUser = userRef.current;
      if (entry?.status === "searching" && currentUser?.id) {
        rtdbRemove(quickEntryPath(quickLangRef.current, currentUser.id)).catch(() => {});
      }
    };
  }, []);

  const writeEntry = useCallback(async (patch) => {
    const currentUser = userRef.current;
    if (!currentUser?.id) return null;
    const entry = createQuickEntry(currentUser, {
      name: displayNameRef.current,
      language: quickLangRef.current,
      gameId: gameIdRef.current,
      difficulty: difficultyRef.current,
      ...patch,
    });
    myEntryRef.current = entry;
    await rtdbSet(quickEntryPath(quickLangRef.current, currentUser.id), entry).catch(() => {});
    return entry;
  }, []);

  const failBackToSearching = useCallback(() => {
    resolvingRef.current = false;
    aiStartingRef.current = false;
    if (!mountedRef.current) return;
    if (serverNow() - startedAtRef.current >= QUICK_WAIT_SECONDS * 1000) {
      // 3초가 지났으면 AI 라이벌로 출발 (대기열 재확인 없이 — 실패한 초대를 다시 잡지 않게)
      fallbackRef.current = true;
      fallbackToAiRef.current?.(true);
    } else {
      fallbackRef.current = false;
      setPhase("searching");
    }
  }, []);

  const joinHumanInvite = useCallback(
    async (invite) => {
      const currentUser = userRef.current;
      if (!currentUser?.id || resolvingRef.current) return;
      if (!invite?.roomCode || badInvitesRef.current.has(invite.roomCode)) return;
      resolvingRef.current = true;
      setPhase("matched-human");
      try {
        const updated = await joinRoom({ data: { code: invite.roomCode } });
        await publishJoin(updated, { ...currentUser, nickname: displayNameRef.current }).catch(() => {});
        myEntryRef.current = null;
        await rtdbRemove(quickEntryPath(quickLangRef.current, currentUser.id)).catch(() => {});
        if (!mountedRef.current) return;
        setOpen(false);
        navigate({ to: `${basePath}/$code`, params: { code: updated.code } });
      } catch {
        badInvitesRef.current.add(invite.roomCode);
        failBackToSearching();
      }
    },
    [basePath, failBackToSearching, navigate],
  );

  const createHumanRoom = useCallback(
    async (partner) => {
      const currentUser = userRef.current;
      if (!currentUser?.id || resolvingRef.current) return;
      resolvingRef.current = true;
      setPhase("matched-human");
      try {
        const room = await createRoom({
          data: {
            title: "⚡ 빠른 대전",
            mode: "1v1",
            format: "single",
            difficulty: difficultyRef.current,
            questionsPerGame: QUICK_PER_GAME_QUESTIONS,
            language: quickLangRef.current,
            gameId: gameIdRef.current,
            quickMatch: true,
          },
        });
        await publishRoom(room).catch(() => {});
        await publishJoin(room, { ...currentUser, nickname: displayNameRef.current }).catch(() => {});
        await writeEntry({
          status: "matched",
          roomCode: room.code,
          partnerUid: partner?.uid || "",
          joinedAt: joinedAtRef.current,
        });
        if (!mountedRef.current) return;
        setOpen(false);
        navigate({ to: `${basePath}/$code`, params: { code: room.code } });
      } catch {
        failBackToSearching();
      }
    },
    [basePath, failBackToSearching, navigate, writeEntry],
  );

  const fallbackToAi = useCallback(
    async (skipQueue = false) => {
      const currentUser = userRef.current;
      if (!currentUser?.id) return;
      if (resolvingRef.current || aiStartingRef.current) return;
      if (!skipQueue) {
        // 막판에 실제 사람이 잡혔으면 그 사람과 먼저 붙는다.
        const invite = findQuickInvite(entriesRef.current, currentUser.id, serverNow());
        if (invite?.roomCode && !badInvitesRef.current.has(invite.roomCode)) {
          resolvingRef.current = false;
          fallbackRef.current = false;
          return joinHumanInvite(invite);
        }
        const pair = pickQuickPair(entriesRef.current, currentUser.id, serverNow());
        if (pair?.iAmCreator) {
          resolvingRef.current = false;
          fallbackRef.current = false;
          return createHumanRoom(pair.partner);
        }
      }
      aiStartingRef.current = true;
      setPhase("found-ai");
      try {
        const room = await createBotRoom({
          data: {
            language: quickLangRef.current,
            difficulty: difficultyRef.current,
            format: "single",
            gameId: gameIdRef.current,
            questionsPerGame: QUICK_PER_GAME_QUESTIONS,
            quickMatch: true,
          },
        });
        await publishRoom(room).catch(() => {});
        await publishJoin(room, { ...currentUser, nickname: displayNameRef.current }).catch(() => {});
        const botEmail = (room.blue_emails || [])[0] || "";
        if (botEmail) {
          await publishPlayer(room.code, String(botEmail).split("@")[0], {
            name: (room.blue_names || [])[0] || "[BOT]",
            email: botEmail,
            team: "blue",
            isBot: true,
            ready: true,
            status: "waiting",
            score: 0,
            combo: 0,
            accuracy: 0,
            elapsedMs: 0,
            currentPrompt: "",
            joinedAt: Date.now(),
          }).catch(() => {});
        }
        // 방에 도착한 RoomArena 가 이 항목을 이어서 하트비트한다(상태 ai · roomCode).
        await writeEntry({
          status: "ai",
          roomCode: room.code,
          partnerUid: "",
          joinedAt: joinedAtRef.current,
        });
        // "지금 바로 AI 라이벌과 1판!" 을 잠깐 보여 주고 방으로 출발
        await new Promise((resolve) => setTimeout(resolve, 850));
        if (!mountedRef.current) return;
        setOpen(false);
        navigate({ to: `${basePath}/$code`, params: { code: room.code } });
      } catch (err) {
        aiStartingRef.current = false;
        if (!mountedRef.current) return;
        setPhase("select");
        setError(err?.message || translateUi("AI 라이벌 방을 만들지 못했습니다.", uiLang));
      }
    },
    [basePath, createHumanRoom, joinHumanInvite, navigate, uiLang, writeEntry],
  );
  fallbackToAiRef.current = fallbackToAi;

  const startSearch = async () => {
    const currentUser = userRef.current;
    if (!currentUser?.id) {
      setNeedLogin(true);
      return;
    }
    if (busy || resolvingRef.current || aiStartingRef.current) return;
    setError("");
    setNeedLogin(false);
    setBusy(true);
    resolvingRef.current = false;
    fallbackRef.current = false;
    badInvitesRef.current = new Set();
    const startedAt = serverNow();
    startedAtRef.current = startedAt;
    joinedAtRef.current = startedAt;
    setCount(QUICK_WAIT_SECONDS);
    setExtending(false);
    setPhase("searching");
    await writeEntry({ status: "searching", joinedAt: startedAt, roomCode: "", partnerUid: "" });
    if (mountedRef.current) setBusy(false);
  };

  const startInstantAi = () => {
    const currentUser = userRef.current;
    if (!currentUser?.id) {
      // 2026-12-31 뮤즈 FAIL: 비로그인 방문자가 [바로 AI와 연습]을 눌러도 아무 반응이 없었다
      // (needLogin 은 이미 true 라 화면이 그대로) → 로그인해야 시작할 수 있다고 바로 알려 준다.
      setNeedLogin(true);
      setError(t("AI 라이벌 연습은 로그인 후 바로 시작할 수 있어요. 아래 [로그인하고 빠른 대전 시작]을 눌러 주세요."));
      return;
    }
    setError("");
    if (busy || resolvingRef.current || aiStartingRef.current) return;
    fallbackRef.current = true;
    if (myEntryRef.current?.status === "searching") {
      myEntryRef.current = null;
      rtdbRemove(quickEntryPath(quickLangRef.current, currentUser.id)).catch(() => {});
    }
    fallbackToAi(true);
  };

  const cancelSearch = () => {
    fallbackRef.current = true;
    resolvingRef.current = false;
    aiStartingRef.current = false;
    const currentUser = userRef.current;
    if (myEntryRef.current?.status === "searching" && currentUser?.id) {
      rtdbRemove(quickEntryPath(quickLangRef.current, currentUser.id)).catch(() => {});
    }
    myEntryRef.current = null;
    setPhase("select");
    setBusy(false);
    setError("");
  };

  // 큰 카운트다운 3 → 2 → 1. 3초가 지나면 AI 라이벌로 출발한다.
  useEffect(() => {
    if (!open || phase !== "searching") return undefined;
    const startedAt = startedAtRef.current;
    const tick = () => {
      const elapsed = serverNow() - startedAt;
      const left = Math.max(1, QUICK_WAIT_SECONDS - Math.floor(elapsed / 1000));
      setCount(left);
      if (elapsed >= QUICK_WAIT_SECONDS * 1000 && !fallbackRef.current && !resolvingRef.current) {
        // 3초가 지났는데 이미 다른 AI 라이벌 방에 있는 실제 사람이 대기열에 보이면,
        // 그 사람이 [대결하기]를 누를 수 있게 잠깐만 더 기다린다(최대 6초).
        const currentUser = userRef.current;
        if (elapsed < QUICK_WAIT_EXTENDED_MS && hasQuickAiChallenger(entriesRef.current, currentUser?.id, serverNow(), currentUser?.email)) {
          setExtending(true);
          return;
        }
        fallbackRef.current = true;
        fallbackToAi();
      } else if (elapsed < QUICK_WAIT_SECONDS * 1000) {
        setExtending(false);
      }
    };
    const timer = setInterval(tick, 100);
    tick();
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, phase]);

  // 대기 중 실제 사람이 나타나면: 나를 지목한 방 초대 → 자동 입장 / 짝이 되면 먼저 대기한 쪽이 방 생성.
  useEffect(() => {
    if (!open || phase !== "searching" || !user?.id || resolvingRef.current) return;
    const currentUser = userRef.current;
    if (!currentUser?.id) return;
    const invite = findQuickInvite(entries, currentUser.id, now);
    if (invite?.roomCode) {
      if (!badInvitesRef.current.has(invite.roomCode)) joinHumanInvite(invite);
      return;
    }
    const pair = pickQuickPair(entries, currentUser.id, now);
    if (pair?.iAmCreator) createHumanRoom(pair.partner);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, now, phase, open, user?.id]);

  const handleOpenChange = (next) => {
    if (next) {
      setPhase("select");
      setError("");
      setNeedLogin(false);
      fallbackRef.current = false;
      resolvingRef.current = false;
      aiStartingRef.current = false;
      setOpen(true);
      return;
    }
    // found-ai / matched-human 은 이미 방으로 출발하는 중이라 닫지 않는다.
    if (phaseRef.current === "found-ai" || phaseRef.current === "matched-human") return;
    if (phaseRef.current === "searching") cancelSearch();
    setOpen(false);
  };

  // 홈 큰 카드에서 보낸 열기 신호(숫자가 바뀌면 기존 빠른 대전 창을 연다) — 다른 화면의 동작은 그대로.
  useEffect(() => {
    if (openSignal > 0) handleOpenChange(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSignal]);

  const pickDifficulty = (id) => {
    setPrefs((prev) => {
      const next = { ...prev, difficulty: id };
      writePrefs(next);
      return next;
    });
  };
  const pickGame = (id) => {
    setPrefs((prev) => {
      const next = { ...prev, gameId: id };
      writePrefs(next);
      return next;
    });
  };

  const goLogin = () => {
    const back = typeof window !== "undefined" ? window.location.pathname + window.location.search : "/";
    if (typeof window !== "undefined") {
      window.location.href = appPath(`/login?returnTo=${encodeURIComponent(back)}`);
    }
  };

  const level = useMemo(() => quickLevelOf(difficulty), [difficulty]);

  const trigger =
    variant === "banner" ? (
      <button
        type="button"
        onClick={() => handleOpenChange(true)}
        data-testid="quick-match-banner"
        className={`group relative w-full overflow-hidden rounded-2xl border border-cyan-300/50 bg-gradient-to-r from-cyan-400/25 via-sky-500/15 to-violet-500/20 p-4 text-left transition hover:border-cyan-200/80 hover:from-cyan-400/35 ${className}`}
      >
        <span className="flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-white/15 bg-black/30 text-2xl" aria-hidden="true">
            ⚡
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-bold text-white sm:text-lg">{t("⚡ 빠른 대전")}</span>
            <span className="mt-0.5 block text-[11px] leading-snug text-cyan-100/85 sm:text-xs">
              {t("3초 안에 도전자를 찾고, 없으면 AI 라이벌과 바로 1판! · 초급·중급·고수")}
            </span>
          </span>
          <span className="shrink-0 rounded-xl bg-cyan-300 px-3.5 py-2.5 font-display text-xs font-bold text-[#04101a] shadow-[0_0_24px_-6px_rgba(34,211,238,0.9)] transition group-hover:bg-cyan-200">
            {t("3초 시작")} →
          </span>
        </span>
      </button>
    ) : (
      <button
        type="button"
        onClick={() => handleOpenChange(true)}
        data-testid="quick-match-btn"
        className={`inline-flex items-center gap-2 rounded-xl border border-cyan-300/60 bg-cyan-400/20 px-4 py-2.5 font-display text-xs font-semibold text-cyan-50 transition hover:bg-cyan-400/30 ${className}`}
      >
        <span aria-hidden="true">⚡</span> {t("빠른 대전")}
      </button>
    );

  return (
    <>
      {hideTrigger ? null : trigger}
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          data-testid="quick-match-dialog"
          className="max-h-[90vh] overflow-y-auto border-white/10 bg-[#070d24] sm:max-w-md"
          onInteractOutside={(event) => {
            if (phase !== "select") event.preventDefault();
          }}
          onEscapeKeyDown={(event) => {
            if (phase !== "select") event.preventDefault();
          }}
        >
          <DialogHeader>
            <DialogTitle className="font-display text-lg text-white">⚡ {t("빠른 대전")}</DialogTitle>
            <DialogDescription className="text-xs leading-relaxed text-slate-400">
              {t("3초 안에 도전자를 찾고, 없으면 AI 라이벌과 바로 1판!")}
            </DialogDescription>
          </DialogHeader>

          {phase === "select" && (
            <div className="space-y-4">
              <div>
                <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">
                  {t("난이도")} · 🤖 {t("AI 라이벌")}
                </p>
                <div className="grid grid-cols-3 gap-1.5" role="group" aria-label={t("난이도")}>
                  {QUICK_LEVELS.map((item) => {
                    const active = difficulty === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => pickDifficulty(item.id)}
                        data-testid={`quick-difficulty-${item.id}`}
                        aria-pressed={active}
                        className={`rounded-xl border px-2 py-2.5 text-center transition ${
                          active
                            ? "border-cyan-300/70 bg-cyan-400/20 ring-2 ring-cyan-300/40"
                            : "border-white/10 bg-white/[0.03] hover:border-white/25"
                        }`}
                      >
                        <span className={`block text-sm font-bold ${active ? "text-white" : "text-slate-300"}`}>
                          {t(item.ko)}
                        </span>
                        <span className="mt-0.5 block text-[10px] leading-tight text-slate-400/80">{t(item.desc)}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                  {t("실제 사람이 없으면 이 난이도의 AI 라이벌이 출전해요.")}
                </p>
              </div>

              <div>
                <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">{t("종목")}</p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_GAMES.map((game) => {
                    const active = gameId === game.id;
                    return (
                      <button
                        key={game.id}
                        type="button"
                        onClick={() => pickGame(game.id)}
                        data-testid={`quick-game-${game.id}`}
                        aria-pressed={active}
                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] transition ${
                          active
                            ? "border-cyan-300/60 bg-cyan-400/15 text-cyan-100"
                            : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25 hover:text-slate-200"
                        }`}
                      >
                        {gameLabelOf(game.id, quickLang)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {!user || needLogin ? (
                <div
                  role="alert"
                  data-testid="quick-match-login"
                  className="rounded-xl border border-amber-400/35 bg-amber-400/10 p-3 text-left"
                >
                  <p className="flex items-center gap-1.5 text-[12px] font-semibold text-amber-100">
                    <LogIn className="h-3.5 w-3.5 shrink-0" /> {t("빠른 대전은 로그인 후 바로 시작할 수 있어요.")}
                  </p>
                  <button
                    type="button"
                    onClick={goLogin}
                    data-testid="quick-match-login-btn"
                    className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-2 font-display text-[11px] font-bold text-[#04101a] transition hover:bg-cyan-300"
                  >
                    <LogIn className="h-3.5 w-3.5" /> {t("로그인하고 빠른 대전 시작")}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={startSearch}
                  disabled={busy}
                  data-testid="quick-match-start"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-300 to-sky-300 py-3.5 font-display text-base font-black text-[#04101a] shadow-[0_0_30px_-6px_rgba(34,211,238,0.9)] transition hover:from-cyan-200 hover:to-sky-200 active:scale-[0.99] disabled:opacity-60"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <span aria-hidden="true">⚡</span>}
                  {t("빠른 대전 시작")} · {t("3초")}
                </button>
              )}

              <button
                type="button"
                onClick={startInstantAi}
                data-testid="quick-match-instant-ai"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-fuchsia-400/45 bg-fuchsia-500/15 py-2.5 font-display text-xs font-semibold text-fuchsia-100 transition hover:bg-fuchsia-500/25"
              >
                <span aria-hidden="true">🤖</span> {t("바로 AI와 연습")} · {t(level.ko)}
              </button>

              {error && (
                <p role="alert" data-testid="quick-match-error" className="text-xs font-semibold text-rose-300">
                  ⚠️ {error}
                </p>
              )}
              <p className="text-center text-[10px] leading-relaxed text-slate-500">
                {t("AI 라이벌은 연습 경기예요. 공식 대회·랭킹에는 반영되지 않아요.")}
              </p>
            </div>
          )}

          {phase === "searching" && (
            <div className="flex flex-col items-center gap-3 py-3 text-center" data-testid="quick-match-searching">
              <div
                data-testid="quick-match-count"
                className="grid h-36 w-36 place-items-center rounded-full border-4 border-cyan-300/80 bg-cyan-400/10 font-display text-7xl font-black text-cyan-100 shadow-[0_0_60px_-10px_rgba(34,211,238,0.95)]"
              >
                {count}
              </div>
              <p className="text-base font-bold text-white">{t("도전자 찾는 중…")}</p>
              <p className="text-[11px] leading-relaxed text-slate-400">
                {extending ? t("실제 도전자 발견! 잠깐 기다리는 중…") : t("3초 안에 사람이 없으면 AI 라이벌과 바로 1판!")}
              </p>
              <div className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] text-slate-300">
                <Swords className="h-3.5 w-3.5 text-cyan-300" /> {t("종목")}: {gameLabelOf(gameId, quickLang)} · 🤖 {t(level.ko)}
              </div>
              <button
                type="button"
                onClick={cancelSearch}
                className="mt-1 rounded-lg border border-white/15 bg-white/[0.04] px-4 py-2 text-xs text-slate-300 transition hover:bg-white/[0.08]"
              >
                {t("취소")}
              </button>
            </div>
          )}

          {phase === "found-ai" && (
            <div className="flex flex-col items-center gap-2 py-6 text-center" data-testid="quick-match-found-ai" role="status">
              <span className="text-4xl" aria-hidden="true">🤖</span>
              <p className="font-display text-xl font-black leading-tight text-amber-100">{t("지금 바로 AI 라이벌과 1판!")}</p>
              <p className="text-xs text-slate-300">
                🤖 {t("AI 라이벌")} · {t(level.ko)} · {gameLabelOf(gameId, quickLang)}
              </p>
              <Loader2 className="mt-1 h-4 w-4 animate-spin text-cyan-300" />
            </div>
          )}

          {phase === "matched-human" && (
            <div className="flex flex-col items-center gap-2 py-6 text-center" data-testid="quick-match-matched-human" role="status">
              <span className="text-4xl" aria-hidden="true">🔥</span>
              <p className="font-display text-lg font-black leading-tight text-emerald-100">
                {t("실제 도전자와 매칭됐어요! 방으로 이동합니다…")}
              </p>
              <Loader2 className="mt-1 h-4 w-4 animate-spin text-cyan-300" />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
