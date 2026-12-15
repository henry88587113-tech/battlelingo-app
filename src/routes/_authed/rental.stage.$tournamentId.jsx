import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Loader2, Timer, Trophy, Users } from "lucide-react";
import { base44 } from "@/api/base44Client";
import EscapeEventLink from "@/components/escape/EscapeEventLink";
import { useAuth } from "@/lib/AuthContext";
import { nickOfUser } from "@/lib/escapeEvent";
import { formatKstDateTime, planOf, rentalReport } from "@/lib/rental";
import { listRentalMatches, listRentalTeams } from "@/lib/rentalData";

export const Route = createFileRoute("/_authed/rental/stage/$tournamentId")({
  head: () => ({ meta: [{ title: "대회 중계 · BATTLE LINGO" }] }),
  component: RentalStagePage,
});

function RentalStagePage() {
  const { tournamentId } = Route.useParams();
  const { user } = useAuth();
  const [tournament, setTournament] = useState(null);
  const [teams, setTeams] = useState([]);
  const [matches, setMatches] = useState([]);
  const [rooms, setRooms] = useState({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const record = await base44.entities.Tournament.get(tournamentId);
      setTournament(record?.scope === "rental" ? record : null);
      if (record?.scope === "rental") {
        const [teamRows, matchRows] = await Promise.all([listRentalTeams(tournamentId), listRentalMatches(tournamentId)]);
        setTeams(teamRows);
        setMatches(matchRows);
        // 점수는 진행 중인 경기의 방만 읽는다(끝난 대회·대기 중에는 방 조회를 하지 않아 무료 읽기 한도를 아낀다).
        const codes = record.status === "live"
          ? [...new Set(matchRows.filter((row) => row.status === "live" && row.room_code).map((row) => row.room_code))]
          : [];
        const live = {};
        for (const code of codes.slice(0, 16)) {
          const page = await base44.entities.MatchRoom.filter({ code }, { limit: 1 }).catch(() => null);
          const room = (Array.isArray(page) ? page : page?.items || [])[0];
          if (room) live[code] = room;
        }
        setRooms(live);
      }
    } catch {
      setTournament(null);
    } finally {
      setLoading(false);
    }
  }, [tournamentId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    let alive = true;
    let stop = () => {};
    try {
      stop = base44.entities.RentalMatch.subscribe(() => {
        if (alive) load();
      });
    } catch {
      stop = () => {};
    }
    // 진행 중일 때만 30초에 한 번 점수를 다시 읽는다(Spark 무료 한도·관중 화면 부하를 낮춘다).
    const timer = setInterval(() => {
      if (alive && tournament?.status === "live") load();
    }, 30000);
    return () => {
      alive = false;
      clearInterval(timer);
      try {
        stop?.();
      } catch {
        /* noop */
      }
    };
  }, [load, tournament?.status]);

  const rounds = useMemo(() => {
    const map = new Map();
    matches.forEach((match) => {
      const key = match.round_index;
      if (!map.has(key)) map.set(key, { index: key, label: match.round_label, rows: [] });
      map.get(key).rows.push(match);
    });
    return [...map.values()].sort((a, b) => a.index - b.index);
  }, [matches]);

  const report = useMemo(() => rentalReport({ tournament, teams, matches }), [tournament, teams, matches]);
  const champion = report.champion;

  if (loading) {
    return (
      <div className="panel flex items-center justify-center gap-2 px-5 py-16 text-sm text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" /> 중계 화면을 준비하는 중…
      </div>
    );
  }

  if (!tournament) {
    return (
      <div className="panel mx-auto max-w-xl px-5 py-12 text-center">
        <p className="text-sm text-slate-300">대회를 찾을 수 없습니다.</p>
        <Link to="/rental" className="mt-3 inline-flex items-center gap-1.5 text-xs text-cyan-300">
          <ArrowLeft className="h-3.5 w-3.5" /> 대회 대여 안내
        </Link>
      </div>
    );
  }

  const branding = tournament.branding || {};
  const color = branding.color || "#22d3ee";
  const liveCount = Object.values(rooms).filter((room) => room?.status === "live").length;

  return (
    <div className="mx-auto max-w-[1180px] space-y-4 pb-20">
      <section
        className="relative overflow-hidden rounded-3xl border border-white/10 px-5 py-6 sm:px-8"
        style={{ background: `radial-gradient(circle at 10% -10%, ${color}38, transparent 55%), rgba(255,255,255,0.03)` }}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            {branding.logo ? (
              <img
                src={branding.logo}
                alt={branding.org_name || "기관 로고"}
                className="h-16 w-16 rounded-2xl border border-white/15 bg-white object-contain p-1.5 sm:h-20 sm:w-20"
              />
            ) : (
              <span
                className="grid h-16 w-16 place-items-center rounded-2xl font-display text-xl font-bold text-[#04101a] sm:h-20 sm:w-20"
                style={{ background: color }}
              >
                {(branding.org_name || tournament.organizer_name || "BL").slice(0, 1)}
              </span>
            )}
            <div className="min-w-0">
              <p className="font-display text-[10px] uppercase tracking-[0.24em] text-white/60">
                {branding.org_name || tournament.organizer_name || "BATTLE LINGO"} · LIVE STAGE
              </p>
              <h1 className="mt-1 break-keep text-2xl font-bold leading-tight text-white sm:text-3xl">{tournament.name}</h1>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-slate-300">
                <span className="inline-flex items-center gap-1"><Users className="h-3 w-3" /> {teams.length}팀</span>
                <span>{tournament.team_size === 3 ? "3:3 팀전" : "1:1 개인전"}</span>
                <span>{tournament.language === "en" ? "ENGLISH" : "한국어"}</span>
                <span>{tournament.format === "single" ? "단판" : "5게임 릴레이"}</span>
                <span className="rounded-full border border-white/15 px-2 py-0.5 font-display text-[9px] tracking-[0.14em] text-white/70">
                  {planOf(tournament.plan).name}
                </span>
              </p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-display text-[10px] tracking-[0.16em] ${
                tournament.status === "finished"
                  ? "border-slate-500/40 bg-slate-500/10 text-slate-300"
                  : tournament.status === "live"
                    ? "border-rose-400/50 bg-rose-500/15 text-rose-200"
                    : "border-amber-400/40 bg-amber-400/10 text-amber-200"
              }`}
            >
              {tournament.status === "live" && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-400" />}
              {tournament.status === "finished" ? "종료" : tournament.status === "live" ? `진행 중${liveCount ? ` · ${liveCount}경기 LIVE` : ""}` : "참가 접수 중"}
            </span>
            {tournament.starts_at && (
              <span className="inline-flex items-center gap-1 text-[10.5px] text-slate-400">
                <Timer className="h-3 w-3" /> {formatKstDateTime(tournament.starts_at)}
              </span>
            )}
          </div>
        </div>
      </section>

      {champion && (
        <section className="relative overflow-hidden rounded-3xl border border-amber-400/40 bg-gradient-to-r from-amber-400/20 via-amber-300/5 to-transparent px-5 py-5 sm:px-8">
          <p className="font-display text-[10px] uppercase tracking-[0.24em] text-amber-200/80">Champion</p>
          <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold text-amber-100 sm:text-3xl">🏆 {champion.name}</h2>
              <p className="mt-1 text-[12px] text-amber-200/80">
                {(champion.players || []).map((player) => player.name).join(" · ")}
              </p>
            </div>
            <div className="text-right text-[12px] text-amber-200/80">
              {report.runnerUp && <p>🥈 준우승 {report.runnerUp.name}</p>}
              {report.third?.length > 0 && <p className="mt-0.5">🥉 {report.third.map((row) => row.name).join(", ")}</p>}
            </div>
          </div>
        </section>
      )}

      {/* 🎮 스페셜 이벤트 — 대회를 마친 참가자를 3:3 방탈출 팀전으로 이어 준다. */}
      <EscapeEventLink variant="panel" nick={nickOfUser(user)} from="rental" />

      {rounds.length === 0 ? (
        <section className="panel px-5 py-12 text-center">
          <Trophy className="mx-auto h-8 w-8 text-slate-600" />
          <p className="mt-3 text-sm font-semibold text-white">대진표 준비 중</p>
          <p className="mt-1 text-xs text-slate-400">참가 팀이 모이면 주최자가 대회를 시작하고 대진표가 공개됩니다.</p>
          <Link
            to={`/rental/join/${tournament.invite_code}`}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-4 py-2 font-display text-[11px] font-bold text-[#04101a]"
          >
            팀 등록하러 가기
          </Link>
        </section>
      ) : (
        <section className="overflow-x-auto pb-2">
          <div className="flex min-w-max gap-3">
            {rounds.map((round) => (
              <div key={round.index} className="w-[248px] shrink-0 space-y-2">
                <p className="sticky top-0 rounded-lg bg-[#070d24]/80 px-2 py-1 font-display text-[10px] uppercase tracking-[0.18em] text-cyan-200 backdrop-blur">
                  {round.label}
                </p>
                {round.rows.map((match) => {
                  const room = match.room_code ? rooms[match.room_code] : null;
                  const done = match.status === "done";
                  const live = !done && (room?.status === "live" || match.status === "live");
                  return (
                    <article
                      key={match.id}
                      className={`rounded-xl border px-2.5 py-2 transition ${
                        live
                          ? "border-rose-400/60 bg-rose-500/[0.08]"
                          : done
                            ? "border-white/10 bg-white/[0.04]"
                            : "border-white/[0.07] bg-white/[0.02]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-[9px] uppercase tracking-[0.12em] text-slate-500">
                          {match.status === "bye" ? "부전승" : live ? "LIVE" : done ? "종료" : "대기"}
                        </span>
                        {live && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-400" />}
                      </div>
                      {[
                        { id: match.team_a_id, name: match.team_a_name, score: match.score_a },
                        { id: match.team_b_id, name: match.team_b_name, score: match.score_b },
                      ].map((side) => {
                        const winner = done && match.winner_team_id === side.id;
                        const liveScore = live
                          ? side.id === match.team_a_id
                            ? room?.red_score
                            : room?.blue_score
                          : side.score;
                        return (
                          <div key={side.id || side.name} className="mt-0.5 flex items-center justify-between gap-2">
                            <p className={`min-w-0 truncate text-[12px] ${winner ? "font-semibold text-amber-200" : "text-white"}`}>
                              {winner ? "👑 " : ""}
                              {side.name || <span className="text-slate-600">—</span>}
                            </p>
                            <span className={`shrink-0 font-display text-[12px] tabular-nums ${winner ? "text-amber-200" : "text-slate-400"}`}>
                              {liveScore === undefined || liveScore === null ? "-" : Number(liveScore).toLocaleString("en-US")}
                            </span>
                          </div>
                        );
                      })}
                      {match.room_code && !done && (
                        <Link
                          to="/rooms/$code"
                          params={{ code: match.room_code }}
                          className="mt-1.5 inline-flex w-full items-center justify-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-400/10 py-1 font-display text-[10px] font-semibold text-cyan-100 hover:bg-cyan-400/20"
                        >
                          방 {match.room_code} 입장
                        </Link>
                      )}
                    </article>
                  );
                })}
              </div>
            ))}
          </div>
        </section>
      )}

      {tournament.status === "finished" && report.standings.length > 0 && (
        <section className="panel overflow-hidden">
          <header className="flex items-center justify-between gap-2 border-b border-white/5 px-4 py-3">
            <div>
              <p className="eyebrow">Final Report</p>
              <h2 className="mt-0.5 text-base font-bold text-white">최종 성적</h2>
            </div>
            <span className="text-[10.5px] text-slate-500">
              {report.teams}팀 · {report.playedCount}경기
            </span>
          </header>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="bg-white/[0.03] font-display text-[9px] uppercase tracking-[0.14em] text-slate-500">
                <tr>
                  <th className="px-4 py-2">#</th>
                  <th className="px-2 py-2">팀</th>
                  <th className="px-2 py-2">승</th>
                  <th className="px-2 py-2">패</th>
                  <th className="px-4 py-2">도달</th>
                </tr>
              </thead>
              <tbody>
                {report.standings.map((row, index) => (
                  <tr key={row.id} className="border-t border-white/5 text-slate-200">
                    <td className="px-4 py-2 font-display text-slate-500">{index + 1}</td>
                    <td className="px-2 py-2 font-medium">{row.name}</td>
                    <td className="px-2 py-2">{row.wins}</td>
                    <td className="px-2 py-2">{row.losses}</td>
                    <td className="px-4 py-2 text-slate-400">{row.reached}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
