import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CheckCircle2, Loader2 } from "lucide-react";
import { getTeamBoard } from "@/lib/team-fns";
import { translateUi, useLang } from "@/lib/utils";

// 운영진이 미리 준비해 둔 팀(빈 좌석 + 공개된 팀 코드)을 카드 버튼으로 보여 준다.
//  · onJoin 을 주면(team-register 페이지) 카드를 눌러 그 자리에서 바로 합류.
//  · 없으면(대회 페이지) 팀 코드가 자동 입력된 team-register 합류 화면으로 이동한다.
export function PreparedTeamCards({ teams = [], tournamentId = "", onJoin = null, busy = false }) {
  const [lang] = useLang();
  if (!teams.length) return null;
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {teams.map((team) => {
        const label = team.team_name_ko || team.team_name;
        const members = team.members || [];
        const joined = members.filter((member) => member.joined).length;
        const inner = (
          <>
            <span className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-bold text-white">{label}</span>
              <span className="shrink-0 rounded border border-cyan-400/40 bg-cyan-400/10 px-1.5 py-0.5 font-display text-[10px] tracking-[0.18em] text-cyan-200">
                {team.code}
              </span>
            </span>
            <span className="mt-1 block text-[10px] text-slate-300">
              {translateUi("빈자리", lang)} {translateUi(`${team.open_seats}명 남음`, lang)} · {joined}/{members.length}
            </span>
            <span className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 font-display text-[11px] font-bold text-[#1a1204]">
              {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />}{" "}
              {translateUi("이 팀으로 합류", lang)}
            </span>
          </>
        );
        if (onJoin) {
          return (
            <button
              key={team.code}
              type="button"
              onClick={() => onJoin(team)}
              disabled={busy}
              className="rounded-xl border border-amber-400/50 bg-amber-400/[0.08] px-3 py-2.5 text-left transition hover:border-amber-300 hover:bg-amber-400/15 disabled:opacity-50"
            >
              {inner}
            </button>
          );
        }
        return (
          <Link
            key={team.code}
            to="/team-register"
            search={{ tournament: tournamentId, join: "1", code: team.code }}
            className="block rounded-xl border border-amber-400/50 bg-amber-400/[0.08] px-3 py-2.5 transition hover:border-amber-300 hover:bg-amber-400/15"
          >
            {inner}
          </Link>
        );
      })}
    </div>
  );
}

export default function PreparedTeamsPanel({ tournamentId, myTeam = null, board: boardProp = null, className = "" }) {
  const [lang] = useLang();
  const [board, setBoard] = useState(boardProp);

  useEffect(() => {
    setBoard(boardProp);
  }, [boardProp]);

  useEffect(() => {
    if (boardProp || !tournamentId) return undefined;
    let alive = true;
    getTeamBoard({ data: { tournamentId } })
      .then((result) => {
        if (alive) setBoard(result);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [boardProp, tournamentId]);

  const prepared = board?.preparedTeams || [];
  if (myTeam || !prepared.length) return null;

  return (
    <section className={`panel space-y-2 border-2 border-amber-400/50 bg-amber-400/[0.07] px-4 py-3 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <p className="font-display text-[10px] uppercase tracking-[0.18em] text-amber-200">
          {translateUi("준비된 테스트 팀 · 카드를 누르면 바로 합류", lang)}
        </p>
        <span className="text-[10px] text-slate-400">{translateUi("이미 만들어 둔 팀이에요. 카드를 누르면 합류 화면으로 이동합니다.", lang)}</span>
      </div>
      <PreparedTeamCards teams={prepared} tournamentId={tournamentId} />
    </section>
  );
}
