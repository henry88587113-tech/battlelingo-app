import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useRef, useState, useEffect } from "react";
import { ArrowLeft, Languages } from "lucide-react";
import GamePlayer from "@/components/games/GamePlayer";
import SaveStatusProvider from "@/components/games/SaveStatus";
import DifficultyPicker from "@/components/games/DifficultyPicker";
import { GAME_MAP } from "@/lib/games";
import { DIFFICULTY_MAP } from "@/lib/categories";
import { getEnglishQuestions, saveSolo } from "@/lib/server-fns";
import { useAuth } from "@/lib/AuthContext";
import { ENGLISH_BANK } from "@/lib/englishBank";
import { readLastPlay, writeLastPlay } from "@/lib/lastPlay";

export const Route = createFileRoute("/_authed/english-battle/$gameId")({
  validateSearch: (search) => ({ level: search.level }),
  head: ({ params }) => ({
    meta: [{ title: `${GAME_MAP[params.gameId]?.enTitle || "English Battle"} · English Battle` }],
  }),
  // 비로그인 체험: 서버 없이 앱에 들어 있는 영어 문제 은행으로 바로 플레이한다.
  loader: async ({ context }) => ({ questions: context.user ? await getEnglishQuestions() : ENGLISH_BANK }),
  component: EnglishGameRoute,
});

const MIN_POOL = 3;

function EnglishGameRoute() {
  const { gameId } = Route.useParams();
  const { level } = Route.useSearch();
  const { questions } = Route.useLoaderData();
  const { user } = useAuth();
  const navigate = useNavigate();
  // 2026-12-26 🃏 탭=즉시 시작 — 주소에 난이도(level)가 없으면 마지막으로 고른 영어 난이도를 그대로 쓴다.
  const remembered = readLastPlay();
  const [difficulty, setDifficulty] = useState(
    level || (remembered.lang === "en" && ["beginner", "intermediate", "advanced"].includes(remembered.difficulty) ? remembered.difficulty : "beginner"),
  );
  const [round, setRound] = useState(0);
  const [saving, setSaving] = useState(false);
  const playerRef = useRef(null);
  const game = GAME_MAP[gameId];

  // 이 게임·난이도를 '마지막 선택'으로 기억한다(홈 [▶ 바로 한 판] 이 바로 열 주소).
  useEffect(() => {
    writeLastPlay({ lang: "en", gameId, difficulty });
  }, [gameId, difficulty]);

  // 게임이 화면에 들어와야 타이머가 시작되도록 입장 시 게임 영역을 올린다.
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const scrollToGame = () => {
      const el = playerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.top < 4 || rect.bottom > window.innerHeight - 8) {
        try {
          el.scrollIntoView({ block: "start", behavior: "instant" });
        } catch {
          el.scrollIntoView({ block: "start" });
        }
        window.scrollBy(0, -8);
      }
    };
    const timers = [60, 250, 600, 1100].map((ms) => window.setTimeout(scrollToGame, ms));
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [round, difficulty, gameId]);

  const all = useMemo(
    () => (questions || []).filter((question) => question.game_type === gameId && question.language === "en"),
    [questions, gameId],
  );
  const counts = useMemo(() => {
    const map = {};
    all.forEach((question) => {
      map[question.difficulty] = (map[question.difficulty] || 0) + 1;
    });
    return map;
  }, [all]);

  const picked = all.filter((question) => question.difficulty === difficulty);
  const filled = picked.length < MIN_POOL;
  // English tikkitaka also needs six turns: the chosen level first, and only
  // another level when that one cannot fill the round (2026-12-14).
  const TIKITAKA_TURNS = 6;
  let pool;
  if (gameId === "tikkitaka") {
    const rest = all.filter((question) => question.difficulty !== difficulty);
    pool = [...picked, ...rest].slice(0, Math.max(TIKITAKA_TURNS, picked.length));
  } else {
    pool = filled ? all : picked;
  }
  const mixed = pool.length > picked.length;

  const handleComplete = async (result) => {
    // 비로그인 체험은 결과 화면까지만: 서버 점수 저장(GameScore)은 로그인한 뒤에 한다.
    if (!user) return;
    setSaving(true);
    try {
      await saveSolo({
        data: {
          gameType: gameId,
          score: result.score,
          accuracy: result.accuracy,
          combo: result.combo,
          language: "en",
          difficulty,
          elapsedMs: Math.max(0, Math.round(Number(result.elapsedMs) || 0)),
        },
      });
    } finally {
      setSaving(false);
    }
  };

  const changeDifficulty = (next) => {
    setDifficulty(next);
    setRound((value) => value + 1);
  };

  if (!game) {
    return (
      <div className="panel p-8 text-center">
        <p className="text-sm text-slate-400">This game does not exist.</p>
        <Link to="/english-battle" className="mt-4 inline-block text-xs text-violet-300">
          Back to English Battle
        </Link>
      </div>
    );
  }

  const Icon = game.icon;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/english-battle" className="inline-flex items-center gap-1.5 text-xs text-slate-400 transition hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> English Battle
        </Link>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/10 px-3 py-1 font-display text-[10px] uppercase tracking-[0.18em] text-violet-200">
          <Languages className="h-3 w-3" /> English Mode
        </span>
      </div>

      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.05] text-violet-300">
            <Icon className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">{game.enTitle}</h1>
            <p className="text-[11px] text-slate-500">{game.enSub || game.enTitle}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="font-display text-[9px] uppercase tracking-[0.18em] text-slate-500">Difficulty</p>
          <div className="mt-1.5">
            <DifficultyPicker value={difficulty} onChange={changeDifficulty} counts={counts} language="en" />
          </div>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
        <span className="rounded-md border border-violet-400/25 bg-violet-500/10 px-2 py-0.5 text-violet-200">
          {DIFFICULTY_MAP[difficulty]?.en}
        </span>
        <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5">English · en-US</span>
        <span>
          {gameId === "tikkitaka"
            ? `${Math.min(pool.length, TIKITAKA_TURNS)} turns · ${picked.length}-question pool`
            : gameId === "typing"
              ? `60-second round · ${pool.length}-question pool`
              : `${Math.min(pool.length, game.roundSize || pool.length)} questions`}
        </span>
        {mixed && (
          <span className="rounded-md border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-amber-200">
            Not enough questions at this level — other levels fill the rest
          </span>
        )}
      </div>

      <SaveStatusProvider saving={saving}>
        <div ref={playerRef} className="scroll-mt-2">
        <GamePlayer
          key={`${round}-${difficulty}`}
          gameId={gameId}
          questions={pool}
          language="en"
          // 새로고침 이어하기 — 로그인 사용자(또는 체험자)별로 게임·난이도 판을 따로 기억한다.
          sessionKey={`en:${gameId}:${difficulty}:${user?.id || "guest"}`}
          requireVisible
          onComplete={handleComplete}
          onRestart={() => setRound((value) => value + 1)}
          onExit={() => navigate({ to: "/english-battle" })}
        />
        </div>
      </SaveStatusProvider>
    </div>
  );
}