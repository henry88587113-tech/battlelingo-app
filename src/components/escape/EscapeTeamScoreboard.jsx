import { Crown, Users } from "lucide-react";
import { ESCAPE_TEAM_ORDER, ESCAPE_TEAMS, ESCAPE_TEAM_SIZE, escapeTeamTotals } from "@/lib/escapeRoom";

/**
 * 팀전 점수판 — 🔵 블루팀 vs 🔴 레드팀의 실시간 합산(통과 문 수 · 점수 · 완주 인원).
 * 2:2 팀전이면 만점이 /50(25문×2명), 3:3 팀전이면 /75(25문×3명)로 표시된다(teamSize prop).
 * 중계 보드(16:9)에서는 compact, 방 안 중계·대기실에서는 기본 크기로 쓴다.
 * 선수 레코드의 team(blue/red)만 있으면 되고, map 이 있으면 문 등급까지 반영해 점수를 정확히 센다.
 */
export default function EscapeTeamScoreboard({ players, map = null, language = "ko", compact = false, className = "", teamSize = ESCAPE_TEAM_SIZE }) {
  const ko = language !== "en";
  const totals = escapeTeamTotals(players, map, teamSize);
  if (!totals.players) return null;

  const side = (teamId) => {
    const team = totals[teamId];
    const meta = ESCAPE_TEAMS[teamId];
    const leading = totals.leader === teamId;
    const members = team.members.length;
    const size = team.size || teamSize;
    const ratio = team.maxDoors ? Math.min(1, team.doors / team.maxDoors) : 0;
    return (
      <div
        key={teamId}
        data-escape-team={teamId}
        className={`relative flex min-w-0 flex-col justify-center overflow-hidden rounded-xl border ${
          leading ? "border-white/35" : "border-white/12"
        } ${compact ? "gap-0.5 px-2.5 py-1" : "gap-1.5 px-3 py-2.5"}`}
        style={{ background: `linear-gradient(100deg, ${meta.soft}, rgba(4,10,22,0.35))` }}
      >
        <span className="pointer-events-none absolute inset-y-0 left-0 w-[3px]" style={{ background: meta.color }} />
        <div className="flex items-center gap-1.5">
          <span className={`inline-flex items-center gap-1 rounded font-display font-bold ${compact ? "text-[13px]" : "text-[14px]"}`} style={{ color: meta.color }}>
            {meta.icon} {ko ? meta.ko : meta.en}
          </span>
          {leading ? <Crown className={compact ? "h-3.5 w-3.5 text-amber-300" : "h-4 w-4 text-amber-300"} /> : null}
          <span className={`ml-auto inline-flex items-center gap-0.5 font-display tabular-nums text-slate-300 ${compact ? "text-[11px]" : "text-[12px]"}`}>
            <Users className="h-3 w-3" />
            {members}/{size}
          </span>
        </div>
        <div className="flex items-end justify-between gap-2">
          <p className={`font-display font-black leading-none tabular-nums text-white ${compact ? "text-[22px]" : "text-[26px]"}`}>
            {team.doors}
            <span className={`font-bold text-slate-400 ${compact ? "text-[12px]" : "text-[14px]"}`}> / {team.maxDoors}</span>
          </p>
          <p className={`font-display font-bold leading-none tabular-nums ${compact ? "text-[14px]" : "text-[16px]"}`} style={{ color: meta.color }}>
            {team.score}
            <span className="ml-0.5 text-[10px] font-semibold text-slate-400">{ko ? "점" : "pt"}</span>
          </p>
        </div>
        {!compact ? (
          <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-black/40">
            <div className="h-full rounded-full" style={{ width: `${ratio * 100}%`, background: meta.color }} />
          </div>
        ) : null}
        {!compact ? (
          <p className="text-[10.5px] leading-none text-slate-400">
            {ko ? "통과 문 합계" : "doors"} · {ko ? "완주" : "escaped"} {team.escaped}/{size}
          </p>
        ) : null}
      </div>
    );
  };

  return (
    <div
      data-escape-team-board=""
      data-escape-team-size={teamSize}
      className={`grid items-stretch ${
        compact ? "w-[420px] grid-cols-[1fr_auto_1fr] gap-1" : "grid-cols-[1fr_auto_1fr] gap-1.5"
      } ${className}`}
    >
      {side(ESCAPE_TEAM_ORDER[0])}
      <div className="flex flex-col items-center justify-center px-0.5">
        <span className={`font-display font-black leading-none text-amber-200/90 ${compact ? "text-[15px]" : "text-[17px]"}`}>VS</span>
        <span className={`mt-0.5 font-display font-bold leading-none ${compact ? "text-[9px]" : "text-[10px]"} ${totals.leader ? "text-amber-100" : "text-slate-500"}`}>
          {totals.leader ? (ko ? "리드" : "LEAD") : ko ? "동점" : "TIE"}
        </span>
      </div>
      {side(ESCAPE_TEAM_ORDER[1])}
    </div>
  );
}
