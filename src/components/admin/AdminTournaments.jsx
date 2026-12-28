import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Crown, Loader2, Play, RotateCcw, Trash2, Trophy } from "lucide-react";
import AdminTournamentPipeline from "@/components/admin/AdminTournamentPipeline";
import AdminCoursePanel from "@/components/admin/AdminCoursePanel";
import CreatePipelineDialog from "@/components/tournaments/CreatePipelineDialog";
import { useTournaments } from "@/hooks/useArenaData";
import { adminDeleteTournament, adminResetTournament, startTournament } from "@/lib/server-fns";
import { RELAY_LABELS, relayGamesOf } from "@/lib/relay";

const STATUS = {
  draft: { label: "개최 준비", tone: "border-amber-400/30 bg-amber-400/10 text-amber-200" },
  live: { label: "진행 중", tone: "border-cyan-400/30 bg-cyan-400/10 text-cyan-200" },
  finished: { label: "종료", tone: "border-slate-500/30 bg-slate-500/10 text-slate-300" },
};

export default function AdminTournaments() {
  const { tournaments, loading, reload } = useTournaments();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const run = async (id, fn) => {
    setBusy(id);
    setError("");
    try {
      await fn();
    } catch (err) {
      setError(err?.message || "작업을 완료하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-4">
      {/* 🏆 2026-12-28 「대회 코스」 프리셋 — 버튼 1클릭으로 1·3·5종 코스를 연다(관리자 전용). */}
      <AdminCoursePanel />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Tournament Control</p>
          <h2 className="mt-1.5 text-lg font-semibold text-white">대회 관리</h2>
          <p className="mt-1 text-xs text-slate-500">
            4·8·16팀 브래킷을 만들고 시작하면 1라운드 룸이 즉시 열립니다.
          </p>
        </div>
        <CreatePipelineDialog compact />
      </div>

      {error && (
        <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">{error}</p>
      )}

      {loading ? (
        <div className="panel px-5 py-12 text-center text-sm text-slate-500">불러오는 중…</div>
      ) : tournaments.length === 0 ? (
        <div className="panel px-5 py-12 text-center text-sm text-slate-400">아직 대회가 없습니다.</div>
      ) : (
        <div className="panel divide-y divide-white/5">
          {tournaments.map((tournament) => {
            const status = STATUS[tournament.status] || STATUS.draft;
            const relay = relayGamesOf(tournament);
            const pending = busy === tournament.id;
            return (
              <div key={tournament.id} className="flex flex-col gap-3 px-4 py-4 lg:flex-row lg:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full border px-2 py-0.5 font-display text-[9px] uppercase tracking-[0.16em] ${status.tone}`}>
                      {status.label}
                    </span>
                    <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 font-display text-[9px] text-slate-400">
                      {tournament.size}팀 · {tournament.mode} · {tournament.format === "relay5" ? "5게임 릴레이" : "단판"}
                    </span>
                    {tournament.champion && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[9px] text-amber-200">
                        <Crown className="h-2.5 w-2.5" /> {tournament.champion}
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 truncate text-sm font-medium text-slate-100">{tournament.name}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {tournament.host_name || "호스트"} · 라운드 {tournament.current_round || 0}
                    {tournament.format === "relay5" && (
                      <span className="ml-1 text-slate-600">
                        ({relay.map((id) => RELAY_LABELS[id] || id).join(" → ")})
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {tournament.status === "draft" && (
                    <button
                      type="button"
                      onClick={() => run(tournament.id, () => startTournament({ data: { tournamentId: tournament.id } }))}
                      disabled={pending}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 font-display text-[11px] font-semibold text-[#1a1204] transition hover:bg-amber-300 disabled:opacity-60"
                    >
                      {pending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
                      시작
                    </button>
                  )}
                  <Link
                    to="/tournaments/$tournamentId"
                    params={{ tournamentId: tournament.id }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-[11px] text-slate-300 transition hover:border-white/30 hover:bg-white/5"
                  >
                    <Trophy className="h-3 w-3" /> 브래킷
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      if (!window.confirm(`'${tournament.name}'을(를) 초기화할까요? 소속 매치룸이 삭제됩니다.`)) return;
                      run(tournament.id, () => adminResetTournament({ data: { tournamentId: tournament.id } }));
                    }}
                    disabled={pending}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-[11px] text-slate-300 transition hover:border-white/30 hover:bg-white/5 disabled:opacity-60"
                  >
                    <RotateCcw className="h-3 w-3" /> 초기화
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const ok = window.confirm(
                        `'${tournament.name}' 대회를 완전히 삭제할까요?\n\n함께 삭제되는 것:\n· 대진표·단계·참가 명단·팀 등록·예약\n· 경기방과 점수 기록\n· 감사 로그\n· 이 대회가 자동 생성한 공지사항\n\n되돌릴 수 없습니다.`,
                      );
                      if (!ok) return;
                      run(tournament.id, () => adminDeleteTournament({ data: { tournamentId: tournament.id } }));
                    }}
                    disabled={pending}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/30 px-3 py-1.5 text-[11px] text-rose-200 transition hover:bg-rose-500/10 disabled:opacity-60"
                  >
                    <Trash2 className="h-3 w-3" /> 삭제
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <AdminTournamentPipeline tournaments={tournaments} onChanged={reload} />
    </div>
  );
}