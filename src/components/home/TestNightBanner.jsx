import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { getTeamBoard } from "@/lib/team-fns";
import { teamSizeOfTournament } from "@/lib/teamMode";
import { translateUi, useLang } from "@/lib/utils";

// 2026-12-21 밤 23:00(KST) 2:2 실전 테스트 — 메인 최상단 배너 (이 대회 전용).
// 실제 대회·팀 현황은 getTeamBoard 로 읽기만 한다(데이터 수정 없음).
export const TEST_NIGHT_TOURNAMENT_ID = "6a3f4fad5c3768e896e869c0";

export default function TestNightBanner() {
  const [lang] = useLang();
  const [board, setBoard] = useState(null);

  useEffect(() => {
    let alive = true;
    getTeamBoard({ data: { tournamentId: TEST_NIGHT_TOURNAMENT_ID } })
      .then((result) => {
        if (alive) setBoard(result);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const tournament = board?.tournament;
  if (!tournament) return null;
  if (tournament.champion || tournament.status === "finished") return null;
  const endsMs = Date.parse(tournament.ends_at || "");
  if (Number.isFinite(endsMs) && Date.now() > endsMs) return null;

  const teams = board?.teams || [];
  const total = Number(tournament.max_teams) || Number(board?.capacity) || teams.length || 16;
  const left = Array.isArray(board?.preparedTeams) && board.preparedTeams.length
    ? board.preparedTeams.length
    : Math.max(
        0,
        total - teams.filter((team) => (team.members || []).length > 0 && (team.members || []).every((m) => m.joined)).length,
      );
  if (left <= 0 && !board?.myTeam) return null;
  const ready = Math.max(0, total - left);

  const teamSize = teamSizeOfTournament(tournament);
  const startMs = Date.parse(tournament.starts_at || "");
  const hhmm = Number.isFinite(startMs)
    ? new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false }).format(
        new Date(startMs),
      )
    : "23:00";
  const enTime = Number.isFinite(startMs)
    ? new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", hour: "numeric", minute: "2-digit", hour12: true }).format(
        new Date(startMs),
      )
    : "11:00 PM";
  const koMode = `${teamSize}:${teamSize}`;
  const enMode = `${teamSize}v${teamSize}`;
  const koHeadline = `🎯 오늘 밤 ${hhmm} 실전 테스트 (${koMode}) · ${ready}/${total}팀 완료 (${left}팀 남음!)`;
  const enHeadline = `🎯 Tonight ${enTime} Live Test (${enMode}) · ${ready}/${total} Teams Ready (${left} Spots Left!)`;
  const headline = lang === "en" ? enHeadline : translateUi(koHeadline, lang);

  return (
    <section className="relative overflow-hidden rounded-2xl border-2 border-amber-400/60 bg-gradient-to-r from-amber-400/20 via-rose-500/15 to-cyan-400/15 px-4 py-4 shadow-[0_0_36px_-12px_rgba(251,191,36,0.65)] sm:px-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <p className="font-display text-[10px] uppercase tracking-[0.22em] text-amber-200">LIVE TEST NIGHT</p>
          <p className="text-[15px] font-extrabold leading-snug text-white sm:text-xl">{headline}</p>
          <p className="text-[11px] leading-relaxed text-slate-200 sm:text-xs">
            {translateUi("팀 코드 없이도 카드에서 팀을 고르면 바로 합류돼요.", lang)}
          </p>
        </div>
        <Link
          to="/team-register"
          search={{ tournament: TEST_NIGHT_TOURNAMENT_ID, join: "1" }}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 font-display text-xs font-extrabold text-[#1a1204] shadow-[0_8px_24px_-8px_rgba(251,191,36,0.9)] transition hover:bg-amber-300"
        >
          {translateUi("🚀 테스트 팀 합류하기", lang)}
        </Link>
      </div>
    </section>
  );
}
