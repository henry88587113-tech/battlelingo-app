import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Radio, Swords, Wifi, WifiOff } from "lucide-react";
import { toast } from "sonner";
import CreateRoomDialog from "@/components/rooms/CreateRoomDialog";
import { BotBattleLauncher } from "@/components/rooms/CreateRoomDialog";
import JoinRoomForm from "@/components/rooms/JoinRoomForm";
import RoomCard from "@/components/rooms/RoomCard";
import { useRooms } from "@/hooks/useArenaData";
import { useRtdbLobby } from "@/hooks/useRtdbLobby";
import useProfileDirectory from "@/hooks/useProfileDirectory";
import { useAuth } from "@/lib/AuthContext";
import { joinRoom, reapStaleRoom } from "@/lib/server-fns";
import { publishJoin, removeRoomNodes } from "@/lib/rtdbArena";
import { liveLobbyEntries, normalizeRoomStatus, openRoomsOf } from "@/lib/openRooms";

function lobbyToRoom(entry) {
  return {
    id: entry.code,
    code: entry.code,
    title: entry.title,
    mode: entry.mode,
    status: entry.status,
    language: entry.language,
    format: entry.format || "single",
    difficulty: entry.difficulty || "",
    questions_per_game: entry.questionsPerGame || 0,
    relay_games: entry.relayGames || [],
    game_type: entry.gameType || entry.gameId || "",
    team_size: entry.teamSize || 1,
    red_names: [],
    blue_names: [],
    red_emails: [],
    blue_emails: [],
    red_score: 0,
    blue_score: 0,
  };
}

export default function RoomsBoard({ language = "all", basePath = "/rooms" }) {
  const { rooms, loading } = useRooms();
  const { entries, synced } = useRtdbLobby();
  const { user } = useAuth();
  const directory = useProfileDirectory();
  const navigate = useNavigate();
  const [joining, setJoining] = useState("");

  const [nowTick, setNowTick] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const matches = useMemo(() => {
    const map = new Map();
    rooms.forEach((room) => map.set(String(room.code || "").toUpperCase(), room));
    liveLobbyEntries(entries, nowTick).forEach((entry) => {
      const code = String(entry.code || "").toUpperCase();
      if (!map.has(code)) map.set(code, lobbyToRoom(entry));
    });
    return openRoomsOf([...map.values()], entries, synced, nowTick);
  }, [rooms, entries, synced, nowTick]);

  // 로비 신호가 끊긴 지 10분 넘은 오픈 방은 DB에서도 한 번만 정리한다.
  const reapedRef = useRef(new Set());
  useEffect(() => {
    if (!synced) return;
    const liveCodes = new Set((entries || []).map((entry) => String(entry?.code || "").toUpperCase()));
    const now = Date.now();
    rooms.forEach((room) => {
      const code = String(room.code || "").toUpperCase();
      if (!code || liveCodes.has(code)) return;
      if (!["waiting", "countdown", "live"].includes(normalizeRoomStatus(room.status))) return;
      const created = Date.parse(room.created_date || "");
      if (!Number.isFinite(created) || now - created < 10 * 60 * 1000) return;
      if (reapedRef.current.has(code)) return;
      reapedRef.current.add(code);
      reapStaleRoom({ data: { roomId: room.id } })
        .then((res) => {
          if (res?.deleted) removeRoomNodes(room.code);
        })
        .catch(() => {});
    });
  }, [synced, entries, rooms]);

  const entryOf = (code) =>
    entries.find((entry) => String(entry.code || "").toUpperCase() === String(code || "").toUpperCase()) || null;
  const active = matches.filter((room) => language === "all" || (room.language || "ko") === language);
  const finished = rooms
    .filter(
      (room) => normalizeRoomStatus(room.status) === "finished" && (language === "all" || (room.language || "ko") === language),
    )
    .slice(0, 6);

  const handleJoin = async (room) => {
    if (joining) return;
    setJoining(room.code);
    try {
      const updated = await joinRoom({ data: { code: room.code } });
      const profile = directory.forEmail(user?.email);
      await publishJoin(updated, {
        ...user,
        nickname: profile?.name || user?.nickname || "",
        country: profile?.country || "",
      });
      navigate({ to: `${basePath}/$code`, params: { code: updated.code } });
    } catch (error) {
      toast.error(error?.message || "입장하지 못했습니다.");
    } finally {
      setJoining("");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-2 text-xs text-slate-500">
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-display text-[9px] tracking-[0.16em] ${
              synced ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" : "border-white/10 text-slate-500"
            }`}
          >
            {synced ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {synced ? "실시간" : "기본"}
          </span>
          새 방과 인원 수가 새로고침 없이 갱신됩니다.
        </p>
        <div className="flex flex-wrap gap-2">
          {user?.role === "admin" && (
            <Link
              to="/broadcast"
              className="inline-flex items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2.5 font-display text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20"
            >
              <Radio className="h-4 w-4" /> 방송 보기
            </Link>
          )}
          <BotBattleLauncher language={language === "en" ? "en" : "ko"} basePath={basePath} />
          <CreateRoomDialog language={language === "en" ? "en" : "ko"} basePath={basePath} />
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-[1fr_320px]">
        <div className="order-2 lg:order-1">
          {loading ? (
            <div className="panel px-5 py-10 text-center text-sm text-slate-500">룸 목록을 불러오는 중…</div>
          ) : active.length === 0 ? (
            <div className="panel flex flex-col items-center gap-3 px-5 py-12 text-center">
              <Swords className="h-6 w-6 text-slate-600" />
              <p className="text-sm text-slate-400">진행 중인 룸이 없습니다. 첫 번째 룸을 만들어 보세요.</p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {active.map((room) => (
                <RoomCard
                  key={room.code}
                  room={room}
                  entry={entryOf(room.code)}
                  mine={(room.red_emails || []).includes(user?.email) || (room.blue_emails || []).includes(user?.email)}
                  joining={joining === room.code}
                  onJoin={handleJoin}
                  basePath={basePath}
                />
              ))}
            </div>
          )}
        </div>
        <div className="order-1 space-y-3 lg:order-2">
          <JoinRoomForm basePath={basePath} />
          <div className="panel p-4">
            <p className="font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">Team Size</p>
            <ul className="mt-2 space-y-1.5 text-[11.5px] text-slate-400">
              <li>1v1 · 1:1 승부</li>
              <li>2v2 · 2인 1팀 합산</li>
              <li>3v3 · 3인 1팀 합산</li>
              <li>5게임 릴레이 · 8종목 중 5개</li>
            </ul>
          </div>
        </div>
      </div>

      {finished.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold text-slate-300">최근 종료된 경기</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {finished.slice(0, 6).map((room) => (
              <RoomCard
                key={room.code}
                room={room}
                entry={entryOf(room.code)}
                mine={(room.red_emails || []).includes(user?.email) || (room.blue_emails || []).includes(user?.email)}
                joining={joining === room.code}
                onJoin={handleJoin}
                basePath={basePath}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}