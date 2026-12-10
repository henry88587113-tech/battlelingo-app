import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { CalendarClock, Loader2, Swords } from "lucide-react";
import { countdownLabel, kstClock, matchTiming } from "@/lib/matchSchedule";
import { CalendarAlertButton } from "@/components/tournaments/MatchBoard";
import { ensureMatchRoom } from "@/lib/tournament-fns";

// Countdown banner for the player's next tournament match.
export default function NextMatchBanner({ match, myNames = [], onChanged, calendar }) {
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!match) return null;

  const timing = matchTiming(match, now);
  const names = myNames.map((name) => String(name || "").trim().toLowerCase());
  const onSideA = [match.team_a, ...(match.players_a || [])]
    .map((name) => String(name || "").trim().toLowerCase())
    .some((name) => name && names.includes(name));
  const opponent = onSideA ? match.team_b : match.team_a;
  const late = timing.valid && timing.started && !match.room_code;

  const enter = async () => {
    setBusy(true);
    setError("");
    try {
      const room = await ensureMatchRoom({ data: { matchId: match.id } });
      if (room?.room_code) navigate({ to: "/rooms/$code", params: { code: room.room_code } });
      else onChanged?.();
    } catch (err) {
      setError(err?.message || "입장하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel flex flex-wrap items-center justify-between gap-3 border-amber-400/30 bg-amber-400/[0.06] px-4 py-3">
      <div className="flex items-center gap-3">
        <span className="grid h-9 w-9 place-items-center rounded-xl border border-amber-400/30 bg-amber-400/10">
          <CalendarClock className="h-4 w-4 text-amber-200" />
        </span>
        <div>
          <p className="font-display text-[9px] uppercase tracking-[0.2em] text-amber-200/80">My Next Match</p>
          <p className="mt-0.5 text-sm font-semibold text-white">
            {match.round_label} · {match.match_key} <span className="text-slate-500">vs</span> {opponent || "TBD"}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10px] text-slate-400">
            <span>{timing.valid ? `${kstClock(match.scheduled_at)} KST 예정` : "일정 미정"}</span>
            {timing.valid && (
              <span className={`font-display tabular-nums ${late ? "text-rose-300" : "text-cyan-200"}`}>
                {late && !match.room_code ? "시작 시간 경과" : countdownLabel(timing.scheduled, now)}
              </span>
            )}
          </p>
        </div>
      </div>

      <div className="flex flex-col items-end gap-1">
        {match.room_code ? (
          <Link
            to="/rooms/$code"
            params={{ code: match.room_code }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1.5 font-display text-[11px] font-semibold text-[#1a1204] transition hover:bg-amber-300"
          >
            <Swords className="h-3.5 w-3.5" /> 방 입장 · {match.room_code}
          </Link>
        ) : timing.valid && timing.open ? (
          <button
            type="button"
            disabled={busy}
            onClick={enter}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1.5 font-display text-[11px] font-semibold text-[#1a1204] transition hover:bg-amber-300 disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Swords className="h-3.5 w-3.5" />} 입장하기
          </button>
        ) : (
          <span className="rounded-xl border border-white/12 px-3 py-1.5 font-display text-[10px] text-slate-400">
            10분 전 오픈
          </span>
        )}
        {error && <span className="text-[10px] text-rose-300">{error}</span>}
        {calendar && <CalendarAlertButton calendar={calendar} language={calendar.language} />}
      </div>
    </section>
  );
}