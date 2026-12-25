import { useEffect, useRef, useState } from "react";
import { CalendarClock, Clock, Loader2, Lock, Play, RotateCcw, ShieldCheck } from "lucide-react";
import QualifierRunner from "@/components/tournaments/QualifierRunner";
import { STAGE_META, formatSlot, slotOptions } from "@/lib/tournament";
import { reserveSlot } from "@/lib/tournament-fns";

export default function ReservationPanel({ pipeline, onChanged, autoStart = false }) {
  const { tournament, stages, myEntry, myReservations } = pipeline;
  const [slot, setSlot] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [entered, setEntered] = useState(false);
  const [count, setCount] = useState(10);
  const [running, setRunning] = useState(false);
  const autoStarted = useRef(false);

  const teamPipeline = tournament.pipeline !== "open";
  const qualifier = stages.find((stage) => stage.key === "QUALIFIER");
  const top100 = stages.find((stage) => stage.key === "TOP100");
  const active = qualifier && qualifier.status !== "CONFIRMED" ? qualifier : top100;

  useEffect(() => {
    if (!entered || count <= 0) return undefined;
    const timer = setTimeout(() => setCount((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [entered, count]);

  // 2026-12-25: 마이페이지 "▶ 예선 바로 시작하기"(?qualifier=1)로 들어오면
  // 대기실·10초 카운트 없이 예선을 바로 연다 + 그 카드까지 내려 준다.
  useEffect(() => {
    if (!autoStart || autoStarted.current) return undefined;
    if (!qualifier || qualifier.key !== "QUALIFIER") return undefined;
    if (qualifier.status !== "IN_PROGRESS" || qualifier.locked) return undefined;
    if (myEntry?.status !== "APPROVED") return undefined;
    if (myEntry?.total_score !== undefined && myEntry?.total_score !== null) return undefined;
    const hasReservation = (myReservations || []).some((row) => row.stage_key === "QUALIFIER");
    if (!hasReservation && tournament.pipeline === "open") return undefined;
    autoStarted.current = true;
    setRunning(true);
    const timer = setTimeout(() => {
      document.getElementById("reservation")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 150);
    return () => clearTimeout(timer);
  }, [
    autoStart,
    qualifier,
    myEntry?.status,
    myEntry?.total_score,
    myReservations,
    tournament.pipeline,
  ]);

  if (!active) return null;

  const meta = STAGE_META[active.key];
  const reservation = (myReservations || []).find((row) => row.stage_key === active.key);
  const approved = myEntry?.status === "APPROVED";

  const reserve = async (value) => {
    setBusy(true);
    setError("");
    try {
      await reserveSlot({ data: { tournamentId: tournament.id, stageKey: active.key, slotAt: value } });
      onChanged?.();
    } catch (err) {
      setError(err?.message || "예약을 저장하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  if (!approved) {
    return (
      <section className="panel flex items-center gap-3 p-4">
        <Lock className="h-4 w-4 shrink-0 text-slate-500" />
        <p className="text-[11px] text-slate-400">
          {meta.ko} 예약은 참가 승인 후 열립니다. 신청 → 이메일 인증 → 관리자 승인 순서로 진행해 주세요.
        </p>
      </section>
    );
  }

  if (active.locked) {
    return (
      <section className="panel flex items-center gap-3 p-4">
        <Lock className="h-4 w-4 shrink-0 text-amber-300" />
        <div>
          <p className="text-sm font-semibold text-white">{meta.ko} 단계 잠김</p>
          <p className="mt-0.5 text-[11px] text-slate-400">{active.lockReason}</p>
        </div>
      </section>
    );
  }

  if (active.status === "IN_PROGRESS" && active.key === "QUALIFIER") {
    return (
      <section className="panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="eyebrow">Qualifier Waiting Room</p>
            <h2 className="mt-1 text-sm font-semibold text-white">예선 대기실</h2>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 font-display text-[9px] uppercase tracking-[0.16em] text-amber-200">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-300" /> LIVE
          </span>
        </div>

        <div className="mt-3 grid gap-1.5 sm:grid-cols-3">
          <Check label="참가 승인" ok={approved} />
          <Check label={teamPipeline ? "팀 로스터" : "예선 예약"} ok={Boolean(reservation) || teamPipeline} />
          <Check label="관리자 시작" ok />
        </div>

        {!reservation && !teamPipeline ? (
          <p className="mt-3 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
            예선 예약이 없습니다. 운영팀에 문의해 주세요.
          </p>
        ) : running ? (
          <div className="mt-3">
            <QualifierRunner
              tournament={tournament}
              tournamentId={tournament.id}
              onDone={() => {
                setRunning(false);
                onChanged?.();
              }}
            />
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-400/30 bg-cyan-400/[0.06] px-3.5 py-3">
            <div>
              <p className="text-[11px] text-slate-300">
                {reservation ? `예약 시간 ${formatSlot(reservation.slot_at)}` : "팀 예선 · 지금 응시 가능"} · 5종 연속 예선
              </p>
              <p className="mt-0.5 text-[10px] text-slate-500">중단되면 마지막 저장 지점부터 다시 시작할 수 있습니다.</p>
            </div>
            {!entered ? (
              <button
                type="button"
                onClick={() => setEntered(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-3.5 py-2 font-display text-[11px] font-semibold text-[#04101a] transition hover:bg-cyan-300"
              >
                <Play className="h-3.5 w-3.5" /> 대기실 입장
              </button>
            ) : count > 0 ? (
              <span className="font-display text-2xl font-bold tabular-nums text-cyan-200">{count}</span>
            ) : (
              <button
                type="button"
                onClick={() => setRunning(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 font-display text-[11px] font-semibold text-[#1a1204] transition hover:bg-amber-300"
              >
                <Play className="h-3.5 w-3.5" /> 예선 응시
              </button>
            )}
          </div>
        )}
      </section>
    );
  }

  const slots = slotOptions(active, 6);

  return (
    <section className="panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="eyebrow">{meta.en} Reservation</p>
          <h2 className="mt-1 text-sm font-semibold text-white">{meta.ko} 예약</h2>
        </div>
        <span className="text-[10px] text-slate-500">예약 변경은 1회만 가능합니다</span>
      </div>

      {reservation ? (
        <div className="mt-3 rounded-xl border border-emerald-400/30 bg-emerald-400/[0.07] px-3.5 py-3">
          <p className="text-[10px] uppercase tracking-[0.16em] text-emerald-300">
            {reservation.status === "ASSIGNED" ? "자동 배정" : "예약 완료"}
          </p>
          <p className="mt-1 text-sm font-semibold text-white">{formatSlot(reservation.slot_at)}</p>
          <p className="mt-0.5 text-[10px] text-slate-400">
            변경 {reservation.change_count || 0}/1회 사용
            {reservation.status === "COMPLETED" ? " · 응시 완료" : ""}
          </p>
        </div>
      ) : (
        <p className="mt-3 text-[11px] text-slate-400">
          아직 예약이 없습니다. 마감 후 미예약자는 자동 배정됩니다.
        </p>
      )}

      {(!reservation || (reservation.change_count || 0) < 1) && active.status === "OPEN" && (
        <div className="mt-3 space-y-2">
          <div className="grid gap-1.5 sm:grid-cols-3">
            {slots.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setSlot(value)}
                className={`rounded-lg border px-2.5 py-2 text-left text-[11px] transition ${
                  slot === value
                    ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-100"
                    : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25"
                }`}
              >
                <CalendarClock className="mb-1 h-3 w-3 opacity-70" />
                {formatSlot(value)}
              </button>
            ))}
          </div>
          {error && <p className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">{error}</p>}
          <button
            type="button"
            disabled={!slot || busy}
            onClick={() => reserve(slot)}
            className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2 font-display text-[11px] font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : reservation ? <RotateCcw className="h-3.5 w-3.5" /> : <ShieldCheck className="h-3.5 w-3.5" />}
            {reservation ? "예약 변경 (1회)" : "예약 확정"}
          </button>
        </div>
      )}

      {active.status === "PROVISIONAL" && (
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-violet-400/30 bg-violet-400/10 px-2.5 py-1.5 text-[10px] text-violet-200">
          <Clock className="h-3 w-3" /> 가결과 상태입니다. 관리자 검토 후 확정됩니다.
        </p>
      )}
    </section>
  );
}

function Check({ label, ok }) {
  return (
    <div className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] ${ok ? "border-emerald-400/30 bg-emerald-400/[0.07] text-emerald-100" : "border-white/10 bg-white/[0.03] text-slate-500"}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${ok ? "bg-emerald-400" : "bg-slate-600"}`} /> {label}
    </div>
  );
}