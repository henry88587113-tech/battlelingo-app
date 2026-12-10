import { useEffect, useState } from "react";
import { CalendarClock, Check, Crown, DoorOpen, Loader2, RotateCcw, UserX } from "lucide-react";
import { adminForfeit, adminNoShow, adminOpenMatchRoom, adminReopenMatch, adminReportMatch, adminSetMatchSchedule } from "@/lib/tournament-fns";
import { fromLocalInput, kstClock, toLocalInput } from "@/lib/matchSchedule";

const pad = (values, size) =>
  Array.from({ length: size }, (_, index) => (values && values[index] != null ? String(values[index]) : ""));

export default function AdminMatchControl({ matches = [], onChanged }) {
  // 부전승 카드는 자동 확정이라 조작할 것이 없다 — 점수 입력 목록에서 뺀다.
  const playable = matches.filter((match) => match.result !== "BYE");
  const rounds = [...new Set(playable.map((match) => match.round))].sort((a, b) => a - b);
  const firstOpen = rounds.find((round) => playable.some((match) => match.round === round && !["finished", "void"].includes(match.status)));
  const [picked, setPicked] = useState("");
  if (!matches.length) {
    return <p className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-4 text-center text-[11px] text-slate-500">아직 생성된 브래킷 경기가 없습니다.</p>;
  }
  // 64강처럼 경기가 많으면 지금 진행 중인 라운드만 먼저 보여 준다(탭으로 전환).
  const active = picked || (playable.length > 16 && firstOpen ? `round:${firstOpen}` : "");
  const visible = active.startsWith("round:")
    ? playable.filter((match) => String(match.round) === active.slice(6))
    : playable;
  const labelOf = (round) => playable.find((match) => match.round === round)?.round_label || `ROUND ${round}`;
  return (
    <div className="space-y-2">
      <div className="no-scrollbar flex gap-1 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setPicked("all")}
          className={`shrink-0 rounded-lg border px-2.5 py-1 font-display text-[10px] transition ${
            active === "all" || active === "" ? "border-cyan-400/70 bg-cyan-400/15 text-cyan-100" : "border-white/10 bg-white/[0.03] text-slate-400"
          }`}
        >
          전체 {playable.length}
        </button>
        {rounds.map((round) => {
          const rows = playable.filter((match) => match.round === round);
          const remaining = rows.filter((match) => !["finished", "void"].includes(match.status)).length;
          return (
            <button
              key={round}
              type="button"
              onClick={() => setPicked(`round:${round}`)}
              className={`shrink-0 rounded-lg border px-2.5 py-1 font-display text-[10px] transition ${
                active === `round:${round}`
                  ? "border-cyan-400/70 bg-cyan-400/15 text-cyan-100"
                  : remaining
                    ? "border-amber-400/40 bg-amber-400/[0.06] text-amber-100"
                    : "border-white/10 bg-white/[0.03] text-slate-500"
              }`}
            >
              {labelOf(round)} <span className="opacity-60">{remaining ? `${remaining}/${rows.length}` : "✓"}</span>
            </button>
          );
        })}
      </div>
      {visible.map((match) => (
        <MatchRow key={match.id} match={match} onChanged={onChanged} />
      ))}
    </div>
  );
}

function MatchRow({ match, onChanged }) {
  const size = match.mode === "3v3" ? 3 : match.mode === "2v2" ? 2 : 1;
  const [scoresA, setScoresA] = useState(() => pad(match.scores_a, size));
  const [scoresB, setScoresB] = useState(() => pad(match.scores_b, size));
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [pendingSide, setPendingSide] = useState("");
  const [schedule, setSchedule] = useState(() => toLocalInput(match.scheduled_at));

  useEffect(() => {
    setSchedule(toLocalInput(match.scheduled_at));
  }, [match.scheduled_at]);

  const sumA = scoresA.reduce((sum, value) => sum + (Number(value) || 0), 0);
  const sumB = scoresB.reduce((sum, value) => sum + (Number(value) || 0), 0);
  const done = match.status === "finished";
  // Same rule as the rooms and the broadcast: score first, then faster finish.
  const leader = sumA === sumB ? "" : sumA > sumB ? "a" : "b";

  const run = async (key, action) => {
    setBusy(key);
    setError("");
    try {
      await action();
      onChanged?.();
    } catch (err) {
      setError(err?.message || "처리하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const advance = (side) => {
    if (leader && leader !== side && pendingSide !== side) {
      setPendingSide(side);
      setError(
        `점수 우위는 ${leader.toUpperCase()} 팀입니다. 동점이면 완료 시간이 짧은 쪽이 승리합니다. 한 번 더 누르면 ${side.toUpperCase()} 진출로 확정됩니다.`,
      );
      return;
    }
    run(`adv-${side}`, () =>
      adminReportMatch({
        data: {
          matchId: match.id,
          scoresA: scoresA.map((value) => Number(value) || 0),
          scoresB: scoresB.map((value) => Number(value) || 0),
          winner: side,
          reason: leader && leader !== side ? "관리자 수동 진출(점수 우위와 다름)" : "관리자 수동 진출",
        },
      }),
    );
  };

  const saveSchedule = (iso) => {
    if (!iso) {
      setError("예정 시각을 선택해 주세요.");
      return;
    }
    run("schedule", () => adminSetMatchSchedule({ data: { matchId: match.id, scheduledAt: iso } }));
  };
  const quickSchedule = (minutes) => saveSchedule(new Date(Date.now() + minutes * 60000).toISOString());

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display text-[9px] uppercase tracking-[0.16em] text-slate-500">
          {match.round_label} · {match.match_key}
        </p>
        <div className="flex items-center gap-1.5">
          {match.scheduled_at && (
            <span className="rounded border border-white/10 px-1.5 py-0.5 font-display text-[9px] tabular-nums text-slate-300">
              {kstClock(match.scheduled_at)} KST
            </span>
          )}
          {match.result && (
            <span className="rounded border border-rose-400/40 bg-rose-500/10 px-1.5 py-0.5 font-display text-[9px] text-rose-200">
              {match.result}
            </span>
          )}
          {match.room_code && (
            <span className="rounded border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 font-display text-[9px] text-cyan-200">
              {match.room_code}
            </span>
          )}
          <span className="rounded border border-white/10 px-1.5 py-0.5 text-[9px] text-slate-400">
            {done ? "확정" : match.status}
          </span>
        </div>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-white/10 bg-black/15 px-2 py-1.5">
        <CalendarClock className="h-3 w-3 shrink-0 text-slate-500" />
        <input
          type="datetime-local"
          value={schedule}
          onChange={(event) => setSchedule(event.target.value)}
          className="rounded border border-white/12 bg-black/20 px-1.5 py-0.5 text-[10px] text-slate-200 outline-none"
        />
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => saveSchedule(fromLocalInput(schedule))}
          className="rounded border border-cyan-400/40 bg-cyan-400/10 px-2 py-0.5 text-[9px] text-cyan-200 transition hover:bg-cyan-400/20 disabled:opacity-60"
        >
          {busy === "schedule" ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : "일정 저장"}
        </button>
        {[0, 1, 10].map((minutes) => (
          <button
            key={minutes}
            type="button"
            disabled={Boolean(busy)}
            onClick={() => quickSchedule(minutes)}
            className="rounded border border-white/15 px-2 py-0.5 text-[9px] text-slate-300 transition hover:bg-white/5 disabled:opacity-60"
          >
            {minutes === 0 ? "지금" : `지금+${minutes}분`}
          </button>
        ))}
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={() => run("open", () => adminOpenMatchRoom({ data: { matchId: match.id } }))}
          className="inline-flex items-center gap-1 rounded border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 text-[9px] text-amber-200 transition hover:bg-amber-400/20 disabled:opacity-60"
        >
          {busy === "open" ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <DoorOpen className="h-2.5 w-2.5" />} 방 열기/재개
        </button>
      </div>

      <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
        <Side
          team={match.team_a}
          players={match.players_a}
          scores={scoresA}
          total={sumA}
          winner={done && match.winner === match.team_a}
          onChange={(index, value) => setScoresA((prev) => prev.map((row, i) => (i === index ? value : row)))}
        />
        <Side
          team={match.team_b}
          players={match.players_b}
          scores={scoresB}
          total={sumB}
          winner={done && match.winner === match.team_b}
          onChange={(index, value) => setScoresB((prev) => prev.map((row, i) => (i === index ? value : row)))}
        />
      </div>

      <p className="mt-1.5 text-[10px] text-slate-500">
        동점이면 완료 시간이 짧은 팀 승 · 현재 점수 우위: {leader ? `${leader.toUpperCase()} 팀` : "동점"}
      </p>

      {error && <p className="mt-1.5 rounded-lg border border-rose-400/30 bg-rose-500/10 px-2 py-1 text-[10px] text-rose-200">{error}</p>}

      <div className="mt-2 flex flex-wrap gap-1.5">
        {!done && (
          <button
            type="button"
            disabled={busy === "confirm"}
            onClick={() =>
              run("confirm", () =>
                adminReportMatch({
                  data: {
                    matchId: match.id,
                    scoresA: scoresA.map((value) => Number(value) || 0),
                    scoresB: scoresB.map((value) => Number(value) || 0),
                  },
                }),
              )
            }
            className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 font-display text-[10px] font-semibold text-[#1a1204] transition hover:bg-amber-300 disabled:opacity-60"
          >
            {busy === "confirm" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />} 승자 확정
          </button>
        )}
        {!done && (
          <>
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => advance("a")}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2.5 py-1 text-[10px] text-cyan-200 transition hover:bg-cyan-400/20 disabled:opacity-60"
            >
              A 진출
            </button>
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => advance("b")}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2.5 py-1 text-[10px] text-cyan-200 transition hover:bg-cyan-400/20 disabled:opacity-60"
            >
              B 진출
            </button>
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => run("ns-a", () => adminForfeit({ data: { matchId: match.id, side: "a", reason: "운영진 몰수 처리 (A팀)" } }))}
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-[10px] text-slate-300 transition hover:bg-white/5 disabled:opacity-60"
            >
              <UserX className="h-3 w-3" /> A팀 몰수
            </button>
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => run("ns-b", () => adminForfeit({ data: { matchId: match.id, side: "b", reason: "운영진 몰수 처리 (B팀)" } }))}
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-[10px] text-slate-300 transition hover:bg-white/5 disabled:opacity-60"
            >
              <UserX className="h-3 w-3" /> B팀 몰수
            </button>
          </>
        )}
        {done && (
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => run("reopen", () => adminReopenMatch({ data: { matchId: match.id, reason: "재경기" } }))}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-[10px] text-slate-300 transition hover:bg-white/5 disabled:opacity-60"
          >
            <RotateCcw className="h-3 w-3" /> 재경기
          </button>
        )}
        {done && match.winner && (
          <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-[10px] text-amber-200">
            <Crown className="h-3 w-3" /> {match.winner}
          </span>
        )}
      </div>
    </div>
  );
}

function Side({ team, players = [], scores, total, winner, onChange }) {
  return (
    <div className={`rounded-lg border px-2 py-1.5 ${winner ? "border-amber-400/40 bg-amber-400/10" : "border-white/10 bg-white/[0.02]"}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[11px] text-slate-200">{team || "TBD"}</span>
        <span className="font-display text-[11px] tabular-nums text-cyan-200">{total.toLocaleString("en-US")}</span>
      </div>
      <div className="mt-1 space-y-1">
        {scores.map((value, index) => (
          <div key={index} className="flex items-center gap-1.5">
            <span className="min-w-0 flex-1 truncate text-[10px] text-slate-500">{players[index] || `P${index + 1}`}</span>
            <input
              value={value}
              onChange={(event) => onChange(index, event.target.value.replace(/[^\d]/g, ""))}
              inputMode="numeric"
              placeholder="0"
              className="w-16 rounded border border-white/12 bg-black/20 px-1.5 py-0.5 text-right text-[11px] tabular-nums text-white outline-none focus:border-cyan-400/50"
            />
          </div>
        ))}
      </div>
    </div>
  );
}