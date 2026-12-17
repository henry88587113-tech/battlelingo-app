import { Link } from "@tanstack/react-router";
import { Crown, MonitorPlay, Trophy } from "lucide-react";
import { CountryFlag } from "@/components/profile/CountryFlag";

// ── 축구 월드컵 모양 대진표 ───────────────────────────────────────────
// 16강 8경기 → 8강 4 → 4강 2 → 결승 1. 다음 라운드 카드는 두 경기 사이
// (span 의 정중앙)에 놓고, 옆 칸에 연결선을 그려 한눈에 이어지게 한다.
//   · 16강은 A조 1위 vs B조 2위, B조 1위 vs A조 2위 식으로 교차 배정된다.
//   · 각 경기 카드에 승(WIN) · 패(LOSE)를 표시하고 승자는 다음 칸으로 올라간다.
const ROUNDS = [
  { key: "R16", label: "16강", span: 1, matches: 8 },
  { key: "QF", label: "8강", span: 2, matches: 4 },
  { key: "SF", label: "4강", span: 4, matches: 2 },
  { key: "FINAL", label: "결승", span: 8, matches: 1 },
];

const ROW_PX = 66;

function SeedRow({ entrant, seedLabel, score, played, winner, side }) {
  const name = entrant?.nickname || seedLabel || "TBD";
  return (
    <div
      className={`flex items-center justify-between gap-1 rounded px-1 py-[3px] ${
        winner ? "bg-amber-400/15" : ""
      }`}
    >
      <span className="flex min-w-0 items-center gap-1">
        {winner ? <Crown className="h-2.5 w-2.5 shrink-0 text-amber-300" /> : null}
        {entrant?.country ? <CountryFlag code={entrant.country} className="h-2.5 w-3.5 shrink-0" /> : null}
        <span
          className={`truncate text-[10.5px] ${
            winner ? "font-bold text-amber-100" : entrant ? "text-slate-200" : "text-slate-500"
          }`}
          title={name}
        >
          {name}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-1">
        {played ? (
          <span className={`font-display text-[10px] tabular-nums ${winner ? "text-amber-200" : "text-slate-400"}`}>
            {Number(score || 0)}
          </span>
        ) : null}
        {played ? (
          <span
            className={`rounded px-1 font-display text-[7.5px] font-bold tracking-[0.08em] ${
              winner ? "bg-emerald-400/20 text-emerald-200" : "bg-rose-500/15 text-rose-300/90"
            }`}
          >
            {winner ? "WIN" : "LOSE"}
          </span>
        ) : null}
      </span>
    </div>
  );
}

function MatchCard({ match, leagueId, canWatch }) {
  const played = Boolean(match.finished);
  const aWin = played && match.winnerSide === "a";
  const bWin = played && match.winnerSide === "b";
  return (
    <div
      className={`rounded-lg border px-1.5 py-1 shadow-[0_6px_18px_-14px_rgba(0,0,0,0.9)] ${
        played ? "border-white/12 bg-[#0b1428]" : "border-white/10 bg-white/[0.04]"
      }`}
    >
      <div className="mb-0.5 flex items-center justify-between gap-1">
        <span className="font-display text-[7.5px] uppercase tracking-[0.14em] text-slate-500">{match.label}</span>
        {match.walkover ? (
          <span className="rounded bg-violet-500/20 px-1 font-display text-[7px] text-violet-200">부전승</span>
        ) : played ? (
          <span className="font-display text-[7px] text-emerald-300/80">종료</span>
        ) : match.scheduledAt ? (
          <span className="font-display text-[7px] text-slate-500">
            {new Date(match.scheduledAt).toLocaleTimeString("ko-KR", {
              timeZone: "Asia/Seoul",
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
            })}
          </span>
        ) : null}
      </div>
      <SeedRow
        entrant={match.a}
        seedLabel={match.aLabel}
        score={match.totalA}
        played={played}
        winner={aWin}
        side="a"
      />
      <SeedRow
        entrant={match.b}
        seedLabel={match.bLabel}
        score={match.totalB}
        played={played}
        winner={bWin}
        side="b"
      />
      {canWatch && match.a && match.b && (
        <Link
          to="/broadcast"
          search={{ sim: leagueId, match: match.key }}
          className="mt-1 flex items-center justify-center gap-1 rounded border border-rose-400/30 bg-rose-500/10 py-[2px] font-display text-[7.5px] text-rose-200 transition hover:bg-rose-500/20"
        >
          <MonitorPlay className="h-2 w-2" /> 중계
        </Link>
      )}
    </div>
  );
}

function Connector({ pairRows }) {
  // pairRows 개의 행을 묶어 두 자식 카드의 가운데를 세로선으로 잇고,
  // 부모 카드 쪽으로 가운데에서 한 줄 내보낸다.
  const topPct = 100 / (pairRows * 2);
  const heightPct = 100 - 100 / pairRows;
  return (
    <div className="relative h-full w-full" aria-hidden="true">
      <span
        className="absolute left-0 w-px bg-white/20"
        style={{ top: `${topPct}%`, height: `${heightPct}%` }}
      />
      <span className="absolute left-0 w-1/2 bg-white/20" style={{ top: `${topPct}%`, height: 1 }} />
      <span className="absolute left-0 w-1/2 bg-white/20" style={{ top: `${100 - topPct}%`, height: 1 }} />
      <span className="absolute left-1/2 w-1/2 bg-white/20" style={{ top: "50%", height: 1 }} />
    </div>
  );
}

export default function WorldCupBracket({ sim, leagueId, canWatch = false }) {
  if (!sim) return null;
  const columns = [];
  ROUNDS.forEach((round, index) => {
    columns.push({ type: "round", ...round, index, matches: sim.knockoutByStage[round.key] || [] });
    if (index < ROUNDS.length - 1) columns.push({ type: "conn", index, pairRows: round.span * 2 });
  });

  const champion = sim.champion;

  return (
    <div className="overflow-x-auto pb-2">
      <div className="mb-2 flex flex-wrap items-center gap-2 text-[10px] text-slate-500">
        <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 font-display text-[9px] text-amber-200">
          A조 1위 vs B조 2위 · B조 1위 vs A조 2위 교차 배정
        </span>
        <span>16강 → 8강 → 4강 → 결승 · 5게임 합산 · 동점이면 완료 시간이 빠른 쪽 승</span>
      </div>
      <div
        className="grid min-w-max gap-x-0"
        style={{
          gridTemplateColumns: `196px 30px 196px 30px 196px 30px 196px 30px 170px`,
          gridTemplateRows: `20px repeat(8, ${ROW_PX}px)`,
        }}
      >
        {columns.map((column) =>
          column.type === "conn" ? (
            Array.from({ length: 8 / column.pairRows }, (_, pair) => (
              <div
                key={`conn-${column.index}-${pair}`}
                style={{
                  gridColumn: column.index * 2 + 2,
                  gridRow: `${pair * column.pairRows + 2} / span ${column.pairRows}`,
                }}
              >
                <Connector pairRows={column.pairRows} />
              </div>
            ))
          ) : (
            <div key={`head-${column.key}`} style={{ gridColumn: column.index * 2 + 1, gridRow: 1 }} className="self-start">
              <p className="font-display text-[9px] uppercase tracking-[0.2em] text-slate-500">{column.label}</p>
            </div>
          ),
        )}

        {columns.map((column) => {
          if (column.type === "conn") return null;
          const span = column.span;
          return column.matches.map((match, index) => (
            <div
              key={match.key}
              style={{
                gridColumn: column.index * 2 + 1,
                gridRow: `${index * span + 2} / span ${span}`,
                alignSelf: "center",
              }}
              className="px-0.5"
            >
              <MatchCard match={match} leagueId={leagueId} canWatch={canWatch} />
            </div>
          ));
        })}

        <div style={{ gridColumn: 9, gridRow: "2 / span 8" }} className="flex items-center pl-1">
          <div className="w-full rounded-xl border border-amber-400/40 bg-gradient-to-b from-amber-400/15 to-transparent px-2 py-2 text-center">
            <Trophy className="mx-auto h-4 w-4 text-amber-300" />
            <p className="mt-1 font-display text-[7.5px] uppercase tracking-[0.16em] text-amber-200/80">CHAMPION</p>
            <p className="mt-0.5 truncate text-[11.5px] font-bold text-white">{champion || "TBD"}</p>
            {sim.runnerUp && <p className="text-[9px] text-slate-400">준우승 {sim.runnerUp}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
