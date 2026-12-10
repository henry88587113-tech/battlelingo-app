import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Loader2, Swords } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CountryFlag } from "@/components/profile/CountryFlag";
import { useAuth } from "@/lib/AuthContext";
import { GAMES, gameTitleOf } from "@/lib/games";
import { RELAY_DEFAULT } from "@/lib/relay";
import {
  addRecentCommunityGame,
  sendGameInviteToRoom,
  subscribeRoomMembers,
} from "@/lib/communityHub";
import { publishJoin, publishRoom } from "@/lib/rtdbArena";
import { createRoom } from "@/lib/server-fns";

const MODES = ["1v1", "2v2", "3v3"];
const FORMATS = [
  { id: "single", label: "단판" },
  { id: "relay5", label: "5게임 릴레이" },
];

const rand = () => Math.random().toString(36).slice(2, 8);

const chip = (active) =>
  `rounded-lg border px-2.5 py-1.5 text-[11px] transition ${
    active
      ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-100"
      : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25"
  }`;

export default function GameInviteDialog({ open, onOpenChange, room, me }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [gameId, setGameId] = useState("typing");
  const [mode, setMode] = useState("1v1");
  const [format, setFormat] = useState("single");
  const [target, setTarget] = useState("all");
  const [members, setMembers] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !room?.id) return undefined;
    return subscribeRoomMembers(room.id, setMembers);
  }, [open, room?.id]);

  const others = members.filter((member) => member.uid && member.uid !== me?.uid);

  const send = async () => {
    if (!room?.id) return;
    setBusy(true);
    setError("");
    try {
      const title = `${room.name} · ${gameTitleOf(gameId, room.language)}`;
      const match = await createRoom({
        data: {
          title,
          mode,
          format,
          difficulty: "beginner",
          language: room.language === "en" ? "en" : "ko",
          gameId: format === "single" ? gameId : undefined,
          relayGames: format === "relay5" ? RELAY_DEFAULT : [],
        },
      });
      await publishRoom(match);
      await publishJoin(match, user);

      const chosen = mode === "1v1" && target !== "all" ? others.find((member) => member.uid === target) : null;
      await sendGameInviteToRoom(room.id, me, {
        id: `inv_${Date.now()}_${rand()}`,
        roomName: room.name,
        code: match.code,
        gameId,
        mode,
        format,
        language: room.language,
        title,
        hostName: me?.name,
        status: "PENDING",
        ...(chosen ? { toUid: chosen.uid, toEmail: chosen.email, toName: chosen.name } : {}),
      });
      await addRecentCommunityGame({
        code: match.code,
        title,
        gameId,
        mode,
        format,
        language: room.language,
        hostName: me?.name,
        roomId: room.id,
        roomName: room.name,
        members: [me?.name].filter(Boolean),
      });

      onOpenChange(false);
      navigate({ to: "/rooms/$code", params: { code: match.code } });
    } catch (err) {
      setError(err?.message || "게임방을 만들지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto border-white/10 bg-[#070d24] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-lg text-white">게임 같이하기</DialogTitle>
          <DialogDescription className="text-xs text-slate-400">
            {room?.name || "커뮤니티 방"} 플레이어에게 배틀 초대를 보냅니다.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">종목</p>
            <div className="flex flex-wrap gap-1.5">
              {GAMES.map((game) => (
                <button key={game.id} type="button" onClick={() => setGameId(game.id)} className={chip(gameId === game.id)}>
                  {gameTitleOf(game.id, room?.language)}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">인원</p>
            <div className="flex flex-wrap gap-1.5">
              {MODES.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    setMode(item);
                    if (item !== "1v1") setTarget("all");
                  }}
                  className={chip(mode === item)}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">방식</p>
            <div className="flex flex-wrap gap-1.5">
              {FORMATS.map((item) => (
                <button key={item.id} type="button" onClick={() => setFormat(item.id)} className={chip(format === item.id)}>
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">초대 대상</p>
            <div className="space-y-1.5">
              {mode === "1v1" &&
                others.map((member) => (
                  <button
                    key={member.uid}
                    type="button"
                    onClick={() => setTarget(member.uid)}
                    className={`flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition ${
                      target === member.uid
                        ? "border-cyan-400/50 bg-cyan-400/10"
                        : "border-white/10 bg-white/[0.03] hover:border-white/25"
                    }`}
                  >
                    <span
                      className={`h-3 w-3 shrink-0 rounded-full border ${
                        target === member.uid ? "border-cyan-300 bg-cyan-400" : "border-white/30"
                      }`}
                    />
                    <CountryFlag code={member.country} className="h-3 w-4" />
                    <span className="truncate text-[11.5px] text-white">{member.name || member.email}</span>
                  </button>
                ))}
              <button
                type="button"
                onClick={() => setTarget("all")}
                className={`flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition ${
                  target === "all"
                    ? "border-cyan-400/50 bg-cyan-400/10"
                    : "border-white/10 bg-white/[0.03] hover:border-white/25"
                }`}
              >
                <span className={`h-3 w-3 shrink-0 rounded-full border ${target === "all" ? "border-cyan-300 bg-cyan-400" : "border-white/30"}`} />
                <span className="text-[11.5px] text-white">방 전체에게 모집</span>
              </button>
            </div>
          </div>

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <button
            type="button"
            onClick={send}
            disabled={busy}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 py-3 font-display text-sm font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Swords className="h-4 w-4" />} 게임방 만들고 초대
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}