import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Flame, Languages } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { BotBattleLauncher } from "@/components/rooms/CreateRoomDialog";
import QuickMatchLauncher from "@/components/rooms/QuickMatchLauncher";
import { useAuth } from "@/lib/AuthContext";
import { ACCENTS, GAMES } from "@/lib/games";
import { DIFFICULTIES, DIFFICULTY_MAP } from "@/lib/categories";
import { getEnglishQuestions } from "@/lib/server-fns";
import { ENGLISH_BANK } from "@/lib/englishBank";

export const Route = createFileRoute("/_authed/english-battle/")({
  head: () => ({
    meta: [
      { title: "English Practice · English Battle" },
      { name: "description", content: "Practise eight English games at beginner, intermediate and advanced levels and track your best score." },
    ],
  }),
  // 비로그인 체험: 서버 없이 앱에 들어 있는 영어 문제 은행으로 바로 플레이한다.
  loader: async ({ context }) => ({ questions: context.user ? await getEnglishQuestions() : ENGLISH_BANK }),
  component: EnglishPractice,
});

function EnglishPractice() {
  const { questions } = Route.useLoaderData();
  const { user } = useAuth();
  const [scores, setScores] = useState([]);
  const [difficulty, setDifficulty] = useState("beginner");

  useEffect(() => {
    if (!user?.email) return;
    base44.entities.GameScore.filter(
      { player_email: user.email, language: "en" },
      { sort: "-created_date", limit: 40 },
    ).then((page) => setScores(page.items || []));
  }, [user?.email]);

  const counts = useMemo(() => {
    const map = {};
    (questions || []).forEach((question) => {
      const key = `${question.game_type}:${question.difficulty}`;
      map[key] = (map[key] || 0) + 1;
    });
    return map;
  }, [questions]);

  const bestOf = (gameId) =>
    scores
      .filter((score) => score.game_type === gameId)
      .reduce((max, score) => Math.max(max, score.score || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {DIFFICULTIES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setDifficulty(item.id)}
              className={`rounded-full border px-3 py-1.5 text-[11px] font-medium transition ${
                difficulty === item.id
                  ? "border-violet-400/60 bg-violet-500/20 text-violet-100"
                  : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/30 hover:text-slate-200"
              }`}
            >
              {item.en}
              <span className="ml-1.5 font-display tabular-nums opacity-60">
                {GAMES.reduce((sum, game) => sum + (counts[`${game.id}:${item.id}`] || 0), 0)}
              </span>
            </button>
          ))}
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-display text-[10px] uppercase tracking-[0.18em] text-slate-400">
          <Languages className="h-3 w-3" /> {questions?.length || 0} Questions
        </span>
        <QuickMatchLauncher language="en" />
        <BotBattleLauncher language="en" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {GAMES.map((game) => {
          const Icon = game.icon;
          const accent = ACCENTS[game.accent];
          const best = bestOf(game.id);
          const available = counts[`${game.id}:${difficulty}`] || 0;
          return (
            <Link
              key={game.id}
              to="/english-battle/$gameId"
              params={{ gameId: game.id }}
              search={{ level: difficulty }}
              className={`group relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] p-5 transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/[0.06] ${accent.border}`}
            >
              <div className={`absolute -right-12 -top-12 h-28 w-28 rounded-full bg-gradient-to-br ${accent.glow} to-transparent blur-2xl`} />
              <div className="relative flex items-start justify-between">
                <div className={`grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-black/25 ${accent.text}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <ArrowUpRight className="h-4 w-4 text-slate-600 transition group-hover:text-white" />
              </div>
              <h2 className="word-keep relative mt-4 text-base font-semibold text-white">{game.enTitle}</h2>
              <p className="word-keep relative text-[11px] text-slate-500">{game.enSub || game.enTitle}</p>
              <p className="word-keep relative mt-2.5 text-xs leading-relaxed text-slate-400">{game.enTagline || game.enSub || game.enTitle}</p>

              <div className="relative mt-3 flex flex-wrap items-center gap-1">
                <span className="rounded-md border border-violet-400/25 bg-violet-500/10 px-1.5 py-0.5 text-[10px] text-violet-200">
                  {DIFFICULTY_MAP[difficulty]?.en}
                </span>
                <span className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] text-slate-400">
                  {`${available} questions`}
                </span>
              </div>

              <div className="relative mt-3 flex items-center justify-start gap-3 border-t border-white/10 pt-3 sm:justify-between">
                <span className="inline-flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.16em] text-slate-500">
                  <Flame className="h-3.5 w-3.5" /> {game.duration}s
                </span>
                {/* 모바일에서는 PLAY/BEST 를 왼쪽으로 모은다 — 카드 오른쪽 아래 모서리의
                    플로팅 버튼(AI·🐛)이 글자를 가리지 않게(2026-12-17 재검수 #37758). */}
                <span className={`font-display text-xs font-semibold tabular-nums ${accent.text}`}>
                  {best > 0 ? `BEST ${best.toLocaleString("en-US")}` : "PLAY"}
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      {scores.length === 0 && (
        <div className="panel px-5 py-8 text-center text-sm text-slate-400">
          {user
            ? "No English battle records yet. Pick a game and start your first round."
            : "You can play right now. Sign in to save your scores and join the ranking."}
        </div>
      )}
    </div>
  );
}