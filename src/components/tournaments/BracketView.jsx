import { Link } from "@tanstack/react-router";
import { Crown } from "lucide-react";

function TeamRow({ team, score, winner }) {
  return (
    <div
      className={`mt-1 flex items-center justify-between gap-2 rounded-md px-1.5 py-1 text-[11px] ${
        winner ? "bg-amber-400/10 text-amber-200" : "text-slate-300"
      }`}
    >
      <span className="flex min-w-0 items-center gap-1">
        {winner && <Crown className="h-2.5 w-2.5 shrink-0 text-amber-300" />}
        <span className={`truncate ${team ? "" : "text-slate-600"}`}>{team || "TBD"}</span>
      </span>
      <span className="font-display tabular-nums text-slate-500">{score || 0}</span>
    </div>
  );
}

function MatchCard({ match }) {
  const isLive = match.status === "live";
  const isDone = match.status === "finished";
  return (
    <div
      className={`rounded-xl border p-2.5 transition ${
        isLive
          ? "border-cyan-400/45 bg-cyan-400/[0.08] shadow-[0_0_24px_-10px_rgba(34,211,238,0.8)]"
          : isDone
            ? "border-white/10 bg-white/[0.02]"
            : "border-white/10 bg-white/[0.035]"
      }`}
    >
      <div className="flex items-center justify-between">
        <span className="font-display text-[8px] uppercase tracking-[0.18em] text-slate-500">
          {match.round_label} · MATCH {match.slot}
        </span>
        {isLive && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-400" />}
      </div>
      <TeamRow team={match.team_a} score={match.score_a} winner={Boolean(match.winner) && match.winner === match.team_a} />
      <TeamRow team={match.team_b} score={match.score_b} winner={Boolean(match.winner) && match.winner === match.team_b} />
      {match.room_code && isLive && (
        <Link
          to="/rooms/$code"
          params={{ code: match.room_code }}
          className="mt-2 block rounded-md border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 text-center font-display text-[9px] tracking-[0.16em] text-cyan-200 transition hover:bg-cyan-400/20"
        >
          ROOM {match.room_code}
        </Link>
      )}
    </div>
  );
}

export default function BracketView({ bracket = [] }) {
  const rounds = [...new Set(bracket.map((match) => match.round))].sort((a, b) => a - b);
  if (rounds.length === 0) {
    return <div className="panel px-5 py-10 text-center text-sm text-slate-500">아직 브래킷이 생성되지 않았습니다.</div>;
  }

  return (
    <div className="overflow-x-auto pb-2">
      <div className="flex min-w-max gap-3">
        {rounds.map((round) => {
          const matches = bracket.filter((match) => match.round === round);
          return (
            <div key={round} className="w-[232px] shrink-0">
              <p className="mb-2 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">
                {matches[0]?.round_label || `ROUND ${round}`}
              </p>
              <div className="flex flex-col justify-around gap-3">
                {matches.map((match) => (
                  <MatchCard key={match.id} match={match} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}