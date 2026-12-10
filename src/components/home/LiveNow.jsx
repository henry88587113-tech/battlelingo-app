import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Radio, ArrowRight, Trophy } from "lucide-react";
import { useRooms } from "@/hooks/useArenaData";
import { useRtdbLobby } from "@/hooks/useRtdbLobby";
import { useAuth } from "@/lib/AuthContext";
import { openRoomsOf } from "@/lib/openRooms";

export default function LiveNow() {
  const { rooms, loading } = useRooms();
  const { user } = useAuth();
  const { entries, synced } = useRtdbLobby();
  const [nowTick, setNowTick] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  const liveRooms = useMemo(() => openRoomsOf(rooms, entries, synced, nowTick).slice(0, 3), [rooms, entries, synced, nowTick]);
  const live = liveRooms;

  if (loading || live.length === 0) return null;

  return (
    <section>
      <div className="mb-3 flex items-end justify-between">
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500" />
          <h2 className="text-sm font-semibold text-white">지금 열린 매치</h2>
        </div>
        <Link to="/rooms" className="inline-flex items-center gap-1 text-xs text-cyan-300 hover:text-cyan-200">
          전체 보기 <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        {live.map((room) => (
          <Link
            key={room.id}
            to="/rooms/$code"
            params={{ code: room.code }}
            className="panel panel-hover flex items-center justify-between gap-3 px-3.5 py-3"
          >
            <div className="min-w-0">
              <p className="font-display text-[9px] uppercase tracking-[0.18em] text-slate-500">
                {room.mode} · {room.format === "relay5" ? "5판 릴레이" : "단판"}
              </p>
              <p className="mt-0.5 truncate text-xs text-slate-200">{room.title}</p>
            </div>
            <span className="shrink-0 font-display text-xs font-bold tracking-[0.18em] text-cyan-300">{room.code}</span>
          </Link>
        ))}
      </div>

      {user?.role === "admin" ? (
        <Link
          to="/broadcast"
          className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-rose-300 hover:text-rose-200"
        >
          <Radio className="h-3 w-3" /> 라이브 방송 화면으로 보기
        </Link>
      ) : (
        <Link
          to="/tournaments"
          className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-amber-300 hover:text-amber-200"
        >
          <Trophy className="h-3 w-3" /> 대진표·실시간 결과 보기 →
        </Link>
      )}
    </section>
  );
}