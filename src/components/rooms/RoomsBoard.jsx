import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Radio, Swords, Wifi, WifiOff } from "lucide-react";
import { toast } from "sonner";
import CreateRoomDialog from "@/components/rooms/CreateRoomDialog";
import { BotBattleLauncher } from "@/components/rooms/CreateRoomDialog";
import QuickMatchLauncher from "@/components/rooms/QuickMatchLauncher";
import JoinRoomForm from "@/components/rooms/JoinRoomForm";
import RoomCard from "@/components/rooms/RoomCard";
import { useRooms } from "@/hooks/useArenaData";
import { useRtdbLobby } from "@/hooks/useRtdbLobby";
import useProfileDirectory from "@/hooks/useProfileDirectory";
import { useAuth } from "@/lib/AuthContext";
import { joinRoom, reapStaleRoom } from "@/lib/server-fns";
import { publishJoin, removeRoomNodes } from "@/lib/rtdbArena";
import { liveLobbyEntries, normalizeRoomStatus, openRoomsOf } from "@/lib/openRooms";
import { isEscapeLobbyRoomOpen, subscribeEscapeLobby } from "@/lib/escapeRoomData";
import { translateUi, useLang } from "@/lib/utils";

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
  const [uiLang] = useLang();
  const { entries, synced } = useRtdbLobby();
  const { user } = useAuth();
  const directory = useProfileDirectory();
  const navigate = useNavigate();
  const [joining, setJoining] = useState("");

  // 🏰 열린 방탈출 공개 방 — 같은 실시간 로비(arenaV5/escape/lobby)를 읽어 매치룸 목록에도 함께 보여 준다.
  //    🔒 잠금 방(학원·학교 전용)은 여기서는 보이지 않는다.
  const [escapeRooms, setEscapeRooms] = useState([]);
  useEffect(() => {
    if (language === "en") return undefined;
    return subscribeEscapeLobby((rows) => setEscapeRooms(rows || []));
  }, [language]);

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
  // 방탈출 공개 방 — 대기/카운트다운/진행 중이고 사람이 있으며, 30분 넘게 신호가 없는 방은 뺌
  // (대기 방은 escapeRoomData.isEscapeLobbyRoomOpen 과 같은 만료 기준: 30분·빈 방 1분).
  const escapeOpen = useMemo(() => {
    if (language === "en") return [];
    return escapeRooms
      .filter((r) => {
        if (!r?.code || r.locked) return false;
        if (!["waiting", "countdown", "live"].includes(r.status)) return false;
        if (!isEscapeLobbyRoomOpen(r, nowTick)) return false;
        if (Number(r.playerCount || 0) <= 0) return false;
        const updated = Number(r.updatedAt || 0);
        if (updated && nowTick - updated > 30 * 60 * 1000) return false;
        return true;
      })
      .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
      .slice(0, 6);
  }, [escapeRooms, language, nowTick]);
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
          <Link
            to="/broadcast"
            className="inline-flex items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2.5 font-display text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20"
          >
            <Radio className="h-4 w-4" /> {translateUi("중계 보기", uiLang)}
          </Link>
          <QuickMatchLauncher language={language === "en" ? "en" : "ko"} basePath={basePath} />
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

      {escapeOpen.length > 0 && (
        <section data-testid="rooms-public-escape" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-white">
              🏰 열린 방탈출 공개 방
              <span className="rounded-full border border-violet-400/40 bg-violet-500/15 px-2 py-0.5 font-display text-[10px] text-violet-100">{escapeOpen.length}</span>
            </h2>
            <Link to="/escape" className="inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:underline">
              방탈출 입구로 <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {escapeOpen.map((room) => (
              <Link
                key={room.code}
                to="/escape/room/$code"
                params={{ code: room.code }}
                data-testid={`rooms-escape-card-${room.code}`}
                className="panel group flex flex-col gap-2 border-violet-400/25 bg-gradient-to-br from-violet-500/10 to-transparent p-4 transition hover:border-violet-400/55"
              >
                <div className="flex items-center gap-1.5">
                  <span className="rounded border border-violet-400/50 bg-violet-500/15 px-1.5 py-0.5 font-display text-[9px] font-bold tracking-[0.14em] text-violet-100">
                    🏰 방탈출 {Number(room.teamSize) > 0 ? `${room.teamSize}:${room.teamSize} 팀전` : "개인전"}
                  </span>
                  <span
                    className={`ml-auto rounded px-1.5 py-0.5 font-display text-[9px] font-bold ${
                      room.status === "live" || room.status === "countdown"
                        ? "bg-rose-500/20 text-rose-200"
                        : "bg-emerald-400/15 text-emerald-200"
                    }`}
                  >
                    {room.status === "waiting" ? "대기 중" : room.status === "countdown" ? "곧 시작" : "진행 중"}
                  </span>
                </div>
                <p data-no-i18n className="truncate text-sm font-semibold text-white">
                  {room.title}
                </p>
                <p className="text-[11px] text-slate-400">
                  {room.code} · {room.playerCount || 0}/{room.maxPlayers || 0}명 · {room.language === "en" ? "English" : "한국어"}
                </p>
                <span className="mt-auto inline-flex items-center gap-1 pt-1 text-[11px] font-semibold text-cyan-200 transition group-hover:text-cyan-100">
                  방탈출 방 입장 <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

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