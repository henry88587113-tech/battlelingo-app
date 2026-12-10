import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Clock, Swords } from "lucide-react";
import { gameTitleOf } from "@/lib/games";
import { subscribeRecentGames } from "@/lib/communityHub";

const minutesAgo = (at) => {
  const time = Number(at) || 0;
  if (!time) return "-";
  const diff = Math.max(0, Date.now() - time);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "방금 전";
  if (minutes < 60) return `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}시간 전`;
  return `${Math.floor(hours / 24)}일 전`;
};

export default function RecentCommunityGames() {
  const navigate = useNavigate();
  const [games, setGames] = useState([]);

  useEffect(() => subscribeRecentGames((rows) => setGames(rows.slice(0, 5))), []);

  return (
    <section className="panel rounded-3xl border border-white/10 bg-card p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
        <Clock className="h-4 w-4 text-cyan-300" /> 최근 커뮤니티 게임
      </h2>

      {games.length === 0 ? (
        <p className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-6 text-center text-[11.5px] text-slate-500">
          최근 커뮤니티 게임 기록이 없습니다.
        </p>
      ) : (
        <div className="mt-3 space-y-1.5">
          {games.map((game) => (
            <button
              key={game.id}
              type="button"
              onClick={() => navigate({ to: "/rooms/$code", params: { code: game.code } })}
              className="flex w-full items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-left transition hover:border-cyan-400/40"
            >
              <Swords className="h-3.5 w-3.5 shrink-0 text-fuchsia-300" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11.5px] font-medium text-white">
                  {gameTitleOf(game.gameId, game.language)}
                  <span className="ml-1.5 font-display text-[9px] uppercase tracking-[0.14em] text-slate-500">{game.mode}</span>
                </p>
                <p className="truncate text-[10.5px] text-slate-500">
                  {game.roomName || "커뮤니티 방"} · {game.code}
                  {game.members?.length ? ` · ${game.members.join(", ")}` : ""}
                </p>
              </div>
              <span className="shrink-0 font-display text-[9.5px] text-slate-500">{minutesAgo(game.at)}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}