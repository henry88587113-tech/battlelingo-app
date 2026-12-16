import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ArrowLeft, Clock, ListChecks } from "lucide-react";
import GamePlayer from "@/components/games/GamePlayer";
import SaveStatusProvider from "@/components/games/SaveStatus";
import DifficultyPicker from "@/components/games/DifficultyPicker";
import { GAME_MAP } from "@/lib/games";
import { AREA_MAP, DIFFICULTY_MAP, areaOf } from "@/lib/categories";
import { getQuestions, saveSolo } from "@/lib/server-fns";
import { useAuth } from "@/lib/AuthContext";
import { QUESTION_BANK, TOPIK_BANDS, topikBandOf, topikCounts, topikPool } from "@/lib/questionBank";

export const Route = createFileRoute("/_authed/korean-battle/$gameId")({
  validateSearch: (search) => ({ level: search.level }),
  head: ({ params }) => ({
    meta: [{ title: `${GAME_MAP[params.gameId]?.ko || "게임"} · 한국어 배틀` }],
  }),
  // 비로그인 체험: 서버 없이 앱에 들어 있는 문제 은행으로 바로 플레이한다.
  loader: async ({ context }) => ({ questions: context.user ? await getQuestions() : QUESTION_BANK }),
  component: KoreanGameRoute,
});

const MIN_POOL = 3;

function KoreanGameRoute() {
  const { gameId } = Route.useParams();
  const { level } = Route.useSearch();
  const { questions } = Route.useLoaderData();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [difficulty, setDifficulty] = useState(level || "beginner");
  const [round, setRound] = useState(0);
  const [saving, setSaving] = useState(false);
  const game = GAME_MAP[gameId];
  // 📝 TOPIK 실전 모드: 8종 미니게임과 달리 DB 문항이 아니라 시험지형 문제 은행을 쓴다.
  const isTopik = gameId === "topik";

  const all = useMemo(() => (questions || []).filter((question) => question.game_type === gameId), [questions, gameId]);
  const counts = useMemo(() => {
    if (isTopik) return topikCounts();
    const map = {};
    all.forEach((question) => {
      map[question.difficulty] = (map[question.difficulty] || 0) + 1;
    });
    return map;
  }, [all, isTopik]);

  const picked = all.filter((question) => question.difficulty === difficulty);
  const filled = !isTopik && picked.length < MIN_POOL;
  // 티키타카는 한 판에 6턴이 필요하다. 다만 '초급'을 골랐는데 고급 문항이 섞이면 안 되므로,
  // 고른 난이도 문항을 먼저 채우고 6개에 모자랄 때만 다른 난이도로 채운다(2026-12-14 수정).
  const TIKITAKA_TURNS = 6;
  let pool;
  if (isTopik) {
    pool = topikPool(topikBandOf(difficulty).id);
  } else if (gameId === "tikkitaka") {
    const rest = all.filter((question) => question.difficulty !== difficulty);
    pool = [...picked, ...rest].slice(0, Math.max(TIKITAKA_TURNS, picked.length));
  } else {
    pool = filled ? all : picked;
  }
  // 고른 난이도만으로 채우지 못한 경우에만 안내를 띄운다(티키타카 6턴 채우기 포함).
  const mixed = !isTopik && pool.length > picked.length;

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
          language: "ko",
          difficulty,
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
        <p className="text-sm text-slate-400">존재하지 않는 게임입니다.</p>
        <Link to="/korean-battle" className="mt-4 inline-block text-xs text-cyan-300">
          한국어 배틀로 돌아가기
        </Link>
      </div>
    );
  }

  const Icon = game.icon;
  const band = topikBandOf(difficulty);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/korean-battle" className="inline-flex items-center gap-1.5 text-xs text-slate-400 transition hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> 한국어 배틀
        </Link>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-display text-[10px] uppercase tracking-[0.18em] text-slate-400">
          <Clock className="h-3 w-3" /> {isTopik ? "TOPIK Exam Mode" : "Solo Practice"}
        </span>
      </div>

      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className={`grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.05] ${isTopik ? "text-violet-300" : "text-cyan-300"}`}>
            <Icon className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">
              {isTopik ? `${game.emoji} ${game.ko}` : game.ko}
            </h1>
            <p className="font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">
              {isTopik ? "TOPIK I · II 실제 시험 유형" : `${AREA_MAP[areaOf(gameId)]?.ko} · ${game.en}`}
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="font-display text-[9px] uppercase tracking-[0.18em] text-slate-500">
            {isTopik ? "급수 선택" : "난이도 선택"}
          </p>
          <div className="mt-1.5">
            {isTopik ? (
              <div className="flex flex-wrap justify-end gap-1.5">
                {TOPIK_BANDS.map((item) => {
                  const active = difficulty === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => changeDifficulty(item.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium transition ${
                        active
                          ? "border-violet-400/60 bg-violet-500/20 text-violet-100"
                          : "border-white/12 bg-white/[0.03] text-slate-400 hover:border-white/30 hover:text-slate-200"
                      }`}
                    >
                      {item.ko}
                      <span className="font-display text-[9px] tabular-nums opacity-70">{counts[item.id] || 0}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <DifficultyPicker value={difficulty} onChange={changeDifficulty} counts={counts} />
            )}
          </div>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
        <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5">
          {isTopik
            ? `${band.ko} · 정답당 10점`
            : `${DIFFICULTY_MAP[difficulty]?.ko} · ${DIFFICULTY_MAP[difficulty]?.topik === "topik1" ? "TOPIK I" : "TOPIK II"}`}
        </span>
        {isTopik ? (
          <>
            <span className="inline-flex items-center gap-1">
              <ListChecks className="h-3 w-3" /> 어휘·문법 · 순서 배열 · 내용 일치 · 중심 생각 · 듣기
            </span>
            <span>10문제 · 100점 만점 · 문제당 30초</span>
          </>
        ) : (
          <>
            <span>
              {gameId === "tikkitaka"
                ? `총 ${picked.length}문항 풀 · ${Math.min(pool.length, TIKITAKA_TURNS)}턴 진행`
                : gameId === "typing"
                  ? `60초 동안 진행 · ${pool.length}문항 풀`
                  : `${Math.min(pool.length, game.roundSize || pool.length)}문항으로 진행`}
            </span>
            {mixed && (
              <span className="rounded-md border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-amber-200">
                선택한 난이도 문항이 부족해 다른 난이도 문항으로 채웁니다
              </span>
            )}
          </>
        )}
      </div>

      <SaveStatusProvider saving={saving}>
        <GamePlayer
          key={`${round}-${difficulty}`}
          gameId={gameId}
          questions={pool}
          language="ko"
          // 새로고침 이어하기 — 로그인 사용자(또는 체험자)별로 게임·난이도 판을 따로 기억한다.
          sessionKey={`ko:${gameId}:${difficulty}:${user?.id || "guest"}`}
          onComplete={handleComplete}
          onRestart={() => setRound((value) => value + 1)}
          onExit={() => navigate({ to: "/korean-battle" })}
        />
      </SaveStatusProvider>
    </div>
  );
}