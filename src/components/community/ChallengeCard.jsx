import { CalendarClock, Target, Trophy, Users } from "lucide-react";
import { GAMES } from "@/lib/games";
import { daysLeft, formatDate } from "@/lib/community";

export default function ChallengeCard({ challenge, onJoin, joining }) {
  const game = GAMES.find((item) => item.id === challenge.game_type);
  const left = daysLeft(challenge.ends_at);
  const ended = left !== null && left < 0;
  const mine = challenge.myEntry?.best_score || 0;
  const target = challenge.target_score || 1;
  const progress = Math.min(100, Math.round((mine / target) * 100));

  return (
    <div className="panel space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="rounded-md border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 text-[9px] text-cyan-200">
          {game?.ko || challenge.game_type}
        </span>
        <span
          className={`rounded-md border px-1.5 py-0.5 font-display text-[9px] ${
            ended ? "border-white/10 bg-white/[0.03] text-slate-400" : "border-rose-400/30 bg-rose-500/10 text-rose-200"
          }`}
        >
          {ended ? "종료" : left === 0 ? "오늘 마감" : `D-${left}`}
        </span>
        <span className="ml-auto inline-flex items-center gap-1 font-display text-[10px] tabular-nums text-slate-500">
          <CalendarClock className="h-3 w-3" /> ~ {formatDate(challenge.ends_at)}
        </span>
      </div>

      <div>
        <h3 className="text-[15px] font-bold text-white">{challenge.title}</h3>
        {challenge.description && (
          <p className="mt-1 text-[11.5px] leading-relaxed text-slate-400">{challenge.description}</p>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2">
          <p className="flex items-center gap-1 font-display text-[9px] uppercase tracking-[0.14em] text-slate-500">
            <Target className="h-3 w-3" /> 목표
          </p>
          <p className="mt-0.5 font-display text-sm tabular-nums text-amber-300">
            {target.toLocaleString("en-US")}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2">
          <p className="flex items-center gap-1 font-display text-[9px] uppercase tracking-[0.14em] text-slate-500">
            <Users className="h-3 w-3" /> 참가자
          </p>
          <p className="mt-0.5 font-display text-sm tabular-nums text-white">{challenge.participants || 0}명</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2">
          <p className="flex items-center gap-1 font-display text-[9px] uppercase tracking-[0.14em] text-slate-500">
            <Trophy className="h-3 w-3" /> 내 최고
          </p>
          <p className="mt-0.5 font-display text-sm tabular-nums text-cyan-300">
            {challenge.myEntry ? mine.toLocaleString("en-US") : "—"}
          </p>
        </div>
      </div>

      <div>
        <div className="h-2 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-400"
            style={{ width: `${progress}%` }}
          />
        </div>
        <p className="mt-1 text-right text-[10px] text-slate-500">
          {challenge.myEntry ? `목표의 ${progress}%` : "참가하면 내 기록이 집계됩니다"}
        </p>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onJoin(challenge)}
          disabled={joining || ended}
          className="flex-1 rounded-xl bg-cyan-400 px-3 py-2.5 font-display text-xs font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-50"
        >
          {joining ? "집계 중…" : challenge.myEntry ? "기록 갱신" : "참가하기"}
        </button>
        {challenge.myEntry && challenge.myRank > 0 && (
          <span className="rounded-xl border border-white/10 px-3 py-2.5 font-display text-[11px] text-slate-300">
            {challenge.myRank}위
          </span>
        )}
      </div>

      <div className="rounded-xl border border-white/10 bg-white/[0.02]">
        <p className="border-b border-white/5 px-3 py-2 font-display text-[9px] uppercase tracking-[0.16em] text-slate-500">
          참가자 리더보드
        </p>
        {challenge.leaders.length === 0 ? (
          <p className="px-3 py-4 text-center text-[11px] text-slate-500">
            아직 참가자가 없습니다. 첫 참가자가 되어 보세요.
          </p>
        ) : (
          <div className="divide-y divide-white/5">
            {challenge.leaders.map((entry, index) => {
              const isMine = challenge.myEntry && entry.email === challenge.myEntry.email;
              return (
                <div
                  key={entry.id}
                  className={`flex items-center gap-2 px-3 py-1.5 ${isMine ? "bg-cyan-400/10" : ""}`}
                >
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white/5 font-display text-[9px] text-slate-400">
                    {index + 1}
                  </span>
                  <span className={`min-w-0 flex-1 truncate text-[11.5px] ${isMine ? "text-cyan-100" : "text-slate-300"}`}>
                    {entry.nickname || entry.email}
                  </span>
                  <span className="shrink-0 font-display text-[11px] tabular-nums text-slate-400">
                    {(entry.best_score || 0).toLocaleString("en-US")}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}