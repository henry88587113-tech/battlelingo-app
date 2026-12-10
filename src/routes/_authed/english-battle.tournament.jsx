import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Crown, Trophy } from "lucide-react";
import { base44 } from "@/api/base44Client";

export const Route = createFileRoute("/_authed/english-battle/tournament")({
  head: () => ({
    meta: [
      { title: "Tournament · 영어 배틀" },
      { name: "description", content: "영어 배틀 대회 일정과 브래킷을 확인하고 참가하세요." },
    ],
  }),
  component: EnglishTournament,
});

const STATUS = {
  draft: { label: "참가 접수", tone: "border-amber-400/30 bg-amber-400/10 text-amber-200" },
  live: { label: "진행 중", tone: "border-cyan-400/30 bg-cyan-400/10 text-cyan-200" },
  finished: { label: "종료", tone: "border-slate-500/30 bg-slate-500/10 text-slate-300" },
};

function EnglishTournament() {
  const [tournaments, setTournaments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    base44.entities.Tournament.list({ sort: "-created_date", limit: 30 }).then((page) => {
      setTournaments((page.items || []).filter((item) => item.language === "en" && item.scope !== "rental"));
      setLoading(false);
    });
  }, []);

  return (
    <div className="space-y-6">
      <div className="panel relative overflow-hidden p-5">
        <div className="pointer-events-none absolute -right-10 -top-16 h-40 w-40 rounded-full bg-violet-500/20 blur-3xl" />
        <p className="eyebrow text-violet-300/80">English Cup</p>
        <h2 className="mt-1.5 text-lg font-semibold text-white">영어 배틀 대회</h2>
        <p className="mt-2 max-w-2xl text-xs leading-relaxed text-slate-400">
          4·8·16팀 브래킷으로 진행되며, 모든 매치룸은 영어 문항으로 열립니다. 참가는 관리자가 대회를 개최하면 1라운드
          룸 코드를 받아 입장하는 방식입니다. 대회 목록에서 브래킷과 열린 룸을 확인하세요.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            to="/tournaments"
            className="inline-flex items-center gap-2 rounded-xl bg-violet-500 px-4 py-2.5 font-display text-xs font-semibold text-white transition hover:bg-violet-400"
          >
            <Trophy className="h-4 w-4" /> 전체 대회 보기
          </Link>
          <Link
            to="/english-battle/rooms"
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 font-display text-xs font-semibold text-slate-200 transition hover:border-white/30"
          >
            영어 매치룸 입장
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="panel px-5 py-12 text-center text-sm text-slate-500">대회 목록을 불러오는 중…</div>
      ) : tournaments.length === 0 ? (
        <div className="panel flex flex-col items-center gap-2 px-5 py-12 text-center">
          <Trophy className="h-6 w-6 text-slate-600" />
          <p className="text-sm text-slate-400">아직 열린 영어 배틀 대회가 없습니다.</p>
          <p className="text-[11px] text-slate-500">관리자 모드 → 대회 관리에서 언어를 영어로 선택해 개최할 수 있습니다.</p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {tournaments.map((tournament) => {
            const status = STATUS[tournament.status] || STATUS.draft;
            return (
              <Link
                key={tournament.id}
                to="/tournaments/$tournamentId"
                params={{ tournamentId: tournament.id }}
                className="panel panel-hover block p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-display text-[9px] uppercase tracking-[0.2em] text-slate-500">
                      {tournament.size}팀 · {tournament.mode} · {tournament.format === "relay5" ? "5게임 릴레이" : "단판"}
                    </p>
                    <h3 className="mt-1 truncate text-sm font-semibold text-white">{tournament.name}</h3>
                  </div>
                  <span className={`shrink-0 rounded-full border px-2 py-0.5 font-display text-[9px] tracking-[0.14em] ${status.tone}`}>
                    {status.label}
                  </span>
                </div>
                <p className="mt-2 line-clamp-2 text-[11px] text-slate-500">{tournament.description || "영어 배틀 대회"}</p>
                {tournament.champion && (
                  <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-amber-200">
                    <Crown className="h-3 w-3" /> 우승 {tournament.champion}
                  </p>
                )}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}