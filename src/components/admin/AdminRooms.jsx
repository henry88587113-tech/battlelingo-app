import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowUpRight, Loader2, RefreshCcw, Scale, Trophy } from "lucide-react";
import { useRooms } from "@/hooks/useArenaData";
import { adminForceDraw, adminRematchRoom, finishRoom } from "@/lib/server-fns";

const STATUS = {
  waiting: { label: "대기", tone: "border-amber-400/30 bg-amber-400/10 text-amber-200" },
  live: { label: "진행 중", tone: "border-cyan-400/30 bg-cyan-400/10 text-cyan-200" },
  finished: { label: "종료", tone: "border-slate-500/30 bg-slate-500/10 text-slate-300" },
};

export default function AdminRooms() {
  const { rooms, loading } = useRooms();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const run = async (id, fn, message) => {
    setBusy(id);
    setError("");
    setNotice("");
    try {
      await fn();
      setNotice(message);
    } catch (err) {
      setError(err?.message || "작업을 완료하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <p className="eyebrow">Room Control</p>
        <h2 className="mt-1.5 text-lg font-semibold text-white">매치룸 관제</h2>
        <p className="mt-1 text-xs text-slate-500">
          모든 매치룸의 상태와 점수를 실시간으로 확인하고, 승자 확정·재경기·무승부 타이브레이커를 처리합니다.
        </p>
      </div>

      {error && (
        <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">{error}</p>
      )}
      {notice && (
        <p className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-2.5 text-xs text-emerald-200">
          {notice}
        </p>
      )}

      {loading ? (
        <div className="panel px-5 py-12 text-center text-sm text-slate-500">불러오는 중…</div>
      ) : rooms.length === 0 ? (
        <div className="panel px-5 py-12 text-center text-sm text-slate-400">아직 매치룸이 없습니다.</div>
      ) : (
        <div className="panel overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 font-display text-[9px] uppercase tracking-[0.18em] text-slate-500">
                <th className="px-4 py-3">Room</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3">Teams</th>
                <th className="px-3 py-3 text-center">Score</th>
                <th className="px-3 py-3 text-center">Players</th>
                <th className="px-3 py-3 text-right">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {rooms.map((room) => {
                const status = STATUS[room.status] || STATUS.waiting;
                const red = room.red_names || [];
                const blue = room.blue_names || [];
                const pending = busy === room.id;
                return (
                  <tr key={room.id} className="align-top">
                    <td className="px-4 py-3">
                      <Link
                        to="/rooms/$code"
                        params={{ code: room.code }}
                        className="inline-flex items-center gap-1 font-display text-[11px] tracking-[0.16em] text-cyan-300 hover:text-cyan-200"
                      >
                        {room.code} <ArrowUpRight className="h-3 w-3" />
                      </Link>
                      <p className="mt-0.5 max-w-[190px] truncate text-[11px] text-slate-400">{room.title || "매치룸"}</p>
                      <p className="text-[10px] text-slate-600">
                        {room.mode} · {room.format === "relay5" ? "5게임 릴레이" : "단판"}
                        {room.tiebreak ? " · 타이브레이커" : ""}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <span className={`rounded-full border px-2 py-0.5 font-display text-[9px] uppercase tracking-[0.14em] ${status.tone}`}>
                        {status.label}
                      </span>
                      {room.winner && (
                        <p className="mt-1 text-[10px] uppercase tracking-[0.14em] text-slate-500">
                          {room.winner === "draw" ? "무승부" : `${room.winner} 승`}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3 text-[11px] text-slate-400">
                      <p className="truncate text-rose-300/90">{room.red_label || "RED"}</p>
                      <p className="truncate text-cyan-300/90">{room.blue_label || "BLUE"}</p>
                    </td>
                    <td className="px-3 py-3 text-center font-display text-sm tabular-nums text-white">
                      <span className="text-rose-300">{room.red_score || 0}</span>
                      <span className="mx-1 text-slate-600">:</span>
                      <span className="text-cyan-300">{room.blue_score || 0}</span>
                    </td>
                    <td className="px-3 py-3 text-center text-[11px] text-slate-400">
                      {red.length + blue.length}/{room.team_size * 2}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap justify-end gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            run(room.id, () => finishRoom({ data: { roomId: room.id, winner: "red" } }), `${room.code} RED 승리로 확정했습니다.`)
                          }
                          disabled={pending || room.status === "finished"}
                          className="rounded-md border border-rose-400/40 px-2 py-1 text-[10px] text-rose-200 transition hover:bg-rose-500/10 disabled:opacity-40"
                        >
                          RED 승
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            run(room.id, () => finishRoom({ data: { roomId: room.id, winner: "blue" } }), `${room.code} BLUE 승리로 확정했습니다.`)
                          }
                          disabled={pending || room.status === "finished"}
                          className="rounded-md border border-cyan-400/40 px-2 py-1 text-[10px] text-cyan-200 transition hover:bg-cyan-400/10 disabled:opacity-40"
                        >
                          BLUE 승
                        </button>
                        <button
                          type="button"
                          onClick={() => run(room.id, () => adminRematchRoom({ data: { roomId: room.id } }), `${room.code} 재경기를 준비했습니다.`)}
                          disabled={pending}
                          className="inline-flex items-center gap-1 rounded-md border border-white/15 px-2 py-1 text-[10px] text-slate-300 transition hover:bg-white/5 disabled:opacity-40"
                        >
                          {pending ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <RefreshCcw className="h-2.5 w-2.5" />}
                          재경기
                        </button>
                        <button
                          type="button"
                          onClick={() => run(room.id, () => adminForceDraw({ data: { roomId: room.id } }), `${room.code} 무승부 타이브레이커 룸을 열었습니다.`)}
                          disabled={pending || room.status === "finished"}
                          className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 px-2 py-1 text-[10px] text-amber-200 transition hover:bg-amber-400/10 disabled:opacity-40"
                        >
                          <Scale className="h-2.5 w-2.5" />
                          무승부
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="flex items-center gap-1.5 text-[11px] text-slate-600">
        <Trophy className="h-3 w-3" /> 토너먼트 룸에서 승자를 확정하면 브래킷이 자동으로 다음 라운드로 진행됩니다.
      </p>
    </div>
  );
}