import { useMemo } from "react";
import { Crown, Flag, Timer } from "lucide-react";
import { ESCAPE_DOORS, ESCAPE_TEAMS, ESCAPE_TEAM_SIZE, escapePlayerSummary, escapeTeamOf, escapeTeamTotals, formatEscapeTime, rankEscapePlayers } from "@/lib/escapeRoom";
// 방탈출 순위표 — 방(실시간)·예선(기록전)·주최자 화면이 같은 규칙을 쓴다.
// 정렬: 탈출 완료(빠른 기록) → 통과 문 수 → 오답 적은 순.
export default function EscapeLeaderboard({
  players,
  language = "ko",
  meUid = "",
  limit = 100,
  emptyText,
  compact = false,
  showHeader = true,
  teamSize = ESCAPE_TEAM_SIZE,
  startedAt = 0,
  now = Date.now(),
}) {
  const ko = language !== "en";
  const rows = useMemo(() => {
    const list = Array.isArray(players) ? players : Object.values(players || {});
    return rankEscapePlayers(Object.fromEntries(list.map((player, index) => [player.uid || `p${index}`, player]))).slice(0, limit);
  }, [players, limit]);
  // 팀전이면 순위표 위에 팀 합산(통과 문 수 · 점수)을 같이 보여 준다. teamSize로 2:2(/50)·3:3(/75)을 가른다.
  const totals = useMemo(() => escapeTeamTotals(rows, null, teamSize), [rows, teamSize]);

  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02]">
      {showHeader ? (
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-2.5">
          <p className="font-display text-[11px] uppercase tracking-[0.18em] text-slate-400">
            {ko ? "실시간 순위" : "Live standings"} · {rows.length}
            {ko ? "명" : ""}
          </p>
          <p className="font-display text-[9px] uppercase tracking-[0.16em] text-slate-600">
            {ko ? "탈출 기록 → 문 수 → 오답" : "time → doors → misses"}
          </p>
        </div>
      ) :null}

      {totals.players ? (
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 border-b border-white/10 bg-black/20 px-2 py-1.5">
          {["blue", "red"].flatMap((teamId, index) => {
            const team = totals[teamId];
            const meta = ESCAPE_TEAMS[teamId];
            const cell = (
              <div
                key={teamId}
                data-escape-team={teamId}
                className={`flex min-w-0 items-center gap-1.5 rounded-lg border px-2 py-1 ${
                  totals.leader === teamId ? "border-white/30" : "border-white/10"
                } ${teamId === "red" ? "flex-row-reverse text-right" : ""}`}
                style={{ background: meta.soft }}
              >
                <span className="shrink-0 font-display text-[11px] font-bold" style={{ color: meta.color }}>
                  {meta.icon} {ko ? meta.ko : meta.en}
                </span>
                <span className="shrink-0 font-display text-[13px] font-black tabular-nums text-white">
                  {team.doors}
                  <span className="text-[9px] font-semibold text-slate-400"> / {team.maxDoors}</span>
                </span>
                <span className="truncate font-display text-[10px] tabular-nums" style={{ color: meta.color }}>
                  {team.score}{ko ? "점" : "pt"}
                </span>
                <span className="ml-auto shrink-0 font-display text-[9px] text-slate-400">
                  {team.members.length}/{team.size || teamSize}
                </span>
                {totals.leader === teamId ? <Crown className="h-3 w-3 shrink-0 text-amber-300" /> : null}
              </div>
            );
            if (index === 1) return [cell];
            return [cell, <span key="vs" className="px-1 font-display text-[10px] font-black text-amber-200/80">VS</span>];
          })}
        </div>
      ) : null}

      {rows.length === 0 ? (
        <p className="px-3 py-6 text-center text-[11px] text-slate-500">
          {emptyText || (ko ? "아직 기록이 없습니다." : "No records yet.")}
        </p>
      ) : (
        <ul className="divide-y divide-white/5">
          {rows.map((row) => {
            const doors = Math.min(ESCAPE_DOORS, Number(row.doors) || 0);
            const mine = meUid && row.uid === meUid;
            return (
              <li key={row.uid} className={`flex items-center gap-2.5 px-3 py-2 ${mine ? "bg-cyan-400/[0.07]" : ""}`}>
                <span
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-md font-display text-[10px] font-bold ${
                    row.rank === 1
                      ? "bg-amber-400 text-[#1a1204]"
                      : row.rank === 2
                        ? "bg-slate-300 text-[#101623]"
                        : row.rank === 3
                          ? "bg-amber-700 text-white"
                          : "bg-white/10 text-slate-300"
                  }`}
                >
                  {row.rank === 1 ? <Crown className="h-3.5 w-3.5" /> : row.rank}
                </span>

                <div className="min-w-0 flex-1">
                  <p data-no-i18n className={`flex items-center gap-1 truncate text-[12px] font-medium ${mine ? "text-cyan-100" : "text-slate-200"}`}>
                    {escapeTeamOf(row) ? (
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: ESCAPE_TEAMS[escapeTeamOf(row)].color }} />
                    ) : null}
                    <span className="truncate">{row.name || "PLAYER"}</span>
                    {row.guest ? <span className="ml-1 shrink-0 text-[9px] text-slate-500">GUEST</span> : null}
                  </p>
                  <div className="mt-1 flex items-center gap-2">
                    <div className="h-1.5 w-full max-w-[150px] overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full rounded-full ${row.escaped ? "bg-emerald-400" : "bg-cyan-400/80"}`}
                        style={{ width: `${(doors / ESCAPE_DOORS) * 100}%` }}
                      />
                    </div>
                    <span className="shrink-0 font-display text-[10px] tabular-nums text-slate-400">{escapePlayerSummary(row)}</span>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  {row.escaped ? (
                    <p className="font-display text-[12px] font-semibold tabular-nums text-emerald-200">{formatEscapeTime(row.escapedMs)}</p>
                  ) : (
                    <p className="flex items-center justify-end gap-1 font-display text-[10px] tabular-nums text-slate-500">
                      <Timer className="h-3 w-3" />
                      {startedAt ? formatEscapeTime(Math.max(0, now - startedAt)) : ko ? "진행 중" : "Running"}
                    </p>
                  )}
                  {!compact ? (
                    <p className="font-display text-[9px] uppercase tracking-[0.12em] text-slate-600">
                      {row.escaped ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400/80">
                          <Flag className="h-2.5 w-2.5" />
                          {ko ? "탈출" : "ESC"}
                        </span>
                      ) : (
                        `${ko ? "오답" : "miss"} ${row.penalties || 0}`
                      )}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
