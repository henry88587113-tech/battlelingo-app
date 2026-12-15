import { useMemo } from "react";
import { Crown, Radio, Timer } from "lucide-react";
import { ESCAPE_DOORS, ESCAPE_TEAMS, escapeTeamOf, formatEscapeTime, rankEscapePlayers } from "@/lib/escapeRoom";

// 중계 오른쪽 패널 — 참가한 모든 선수의 실시간 현황(탈출 완료/탈출 중, 통과 문, 시간).
// 행을 누르면 왼쪽 중계 화면의 대상이 바로 바뀐다.
export default function EscapeStatusBoard({ players, language = "ko", startedAt = 0, selectedUid = "", onSelect, now = Date.now() }) {
  const ko = language !== "en";
  const rows = useMemo(() => {
    const list = Array.isArray(players) ? players : Object.values(players || {});
    return rankEscapePlayers(Object.fromEntries(list.map((player, index) => [player.uid || `p${index}`, player])));
  }, [players]);

  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#050b18]/60">
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
        <p className="flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.18em] text-slate-400">
          <Radio className="h-3 w-3 text-rose-300" /> {ko ? "전체 선수 현황" : "All players"} · {rows.length}
        </p>
        <p className="font-display text-[9px] uppercase tracking-[0.14em] text-slate-600">{ko ? "선수 클릭 → 중계 전환" : "click to broadcast"}</p>
      </div>
      {rows.length === 0 ? (
        <p className="px-3 py-8 text-center text-[11px] text-slate-500">{ko ? "참가자가 없습니다." : "No players."}</p>
      ) : (
        <ul className="max-h-[420px] divide-y divide-white/5 overflow-y-auto">
          {rows.map((row) => {
            const doors = Math.min(ESCAPE_DOORS, Number(row.doors) || 0);
            const escaped = row.escapedMs != null;
            const elapsed = escaped ? Number(row.escapedMs) : startedAt ? Math.max(0, now - startedAt) : 0;
            const selected = row.uid === selectedUid;
            return (
              <li key={row.uid}>
                <button
                  type="button"
                  onClick={() => onSelect?.(row.uid)}
                  className={`flex w-full items-center gap-2 px-2.5 py-2 text-left transition ${
                    selected ? "bg-cyan-400/[0.12]" : "hover:bg-white/[0.04]"
                  }`}
                >
                  <span
                    className={`grid h-6 w-6 shrink-0 place-items-center rounded-md font-display text-[10px] font-bold ${
                      row.rank === 1
                        ? "bg-amber-400 text-[#1a1204]"
                        : selected
                          ? "bg-cyan-400 text-[#04101a]"
                          : "bg-white/10 text-slate-300"
                    }`}
                  >
                    {row.rank === 1 ? <Crown className="h-3.5 w-3.5" /> : row.rank}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      {escapeTeamOf(row) ? (
                        <span
                          className="shrink-0 rounded px-1 py-0.5 font-display text-[8px] font-bold leading-none"
                          style={{ background: ESCAPE_TEAMS[escapeTeamOf(row)].soft, color: ESCAPE_TEAMS[escapeTeamOf(row)].color }}
                        >
                          {ESCAPE_TEAMS[escapeTeamOf(row)].icon}
                        </span>
                      ) : null}
                      <span data-no-i18n className={`truncate text-[12px] ${selected ? "text-cyan-100" : "text-slate-200"}`}>
                        {row.name || "PLAYER"}
                      </span>
                      <span
                        className={`shrink-0 rounded px-1 py-0.5 font-display text-[8px] font-bold ${
                          escaped ? "bg-emerald-400/20 text-emerald-200" : "bg-cyan-400/15 text-cyan-200"
                        }`}
                      >
                        {escaped ? (ko ? "탈출 완료" : "ESCAPED") : ko ? "탈출 중" : "RUNNING"}
                      </span>
                    </span>
                    <span className="mt-1 flex items-center gap-1.5">
                      <span className="h-1.5 w-full max-w-[110px] overflow-hidden rounded-full bg-white/10">
                        <span
                          className={`block h-full ${escaped ? "bg-emerald-400" : "bg-cyan-400/80"}`}
                          style={{ width: `${(doors / ESCAPE_DOORS) * 100}%` }}
                        />
                      </span>
                      <span className="shrink-0 font-display text-[9px] tabular-nums text-slate-400">
                        {doors}/{ESCAPE_DOORS}
                      </span>
                      {row.activeDoor && !escaped ? (
                        <span className="shrink-0 rounded bg-white/10 px-1 font-display text-[8px] text-white">{row.activeDoor}</span>
                      ) : null}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className={`block font-display text-[11px] font-semibold tabular-nums ${escaped ? "text-emerald-200" : "text-slate-300"}`}>
                      {formatEscapeTime(elapsed)}
                    </span>
                    <span className="flex items-center justify-end gap-0.5 font-display text-[8px] uppercase tracking-[0.1em] text-slate-600">
                      {escaped ? (ko ? "기록" : "final") : <Timer className="h-2.5 w-2.5" />}
                      {!escaped ? (ko ? "진행" : "live") : ""}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
