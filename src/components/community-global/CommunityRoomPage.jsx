import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { DoorOpen, Loader2, LogOut, Megaphone, Pin, Swords, Trash2, Users } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CountryFlag } from "@/components/profile/CountryFlag";
import CommunityRoomChat from "@/components/community-global/CommunityRoomChat";
import { RoomTitle } from "@/components/rooms/RoomCard";
import CommunityRoomMembers from "@/components/community-global/CommunityRoomMembers";
import GameInviteDialog from "@/components/community-global/GameInviteDialog";
import { useAuth } from "@/lib/AuthContext";
import { useMyProfile } from "@/hooks/useMyProfile";
import { countryOf, normalizeCountry } from "@/lib/countries";
import { ROOM_CATEGORIES } from "@/lib/communityHub";
import {
  deleteCommunityRoom,
  joinCommunityRoom,
  leaveCommunityRoom,
  sendCommunitySystemMessage,
  setCommunityNotice,
  subscribeCommunityRooms,
} from "@/lib/communityHub";

export default function CommunityRoomPage({ roomId }) {
  const { user } = useAuth();
  const { name, photo, profile } = useMyProfile();
  const navigate = useNavigate();
  const [rooms, setRooms] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [noticeText, setNoticeText] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const leftRef = useRef(false);
  const joinedRef = useRef("");
  const roomRef = useRef(null);

  const me = useMemo(
    () => ({
      uid: user?.id || "",
      email: user?.email || "",
      name: name || user?.full_name || "",
      country: normalizeCountry(profile?.country),
      photo: photo || "",
    }),
    [user?.id, user?.email, user?.full_name, name, photo, profile?.country],
  );
  const meRef = useRef(me);
  meRef.current = me;

  useEffect(
    () =>
      subscribeCommunityRooms((rows) => {
        setRooms(rows);
        setLoaded(true);
      }),
    [],
  );

  const room = rooms.find((item) => item.id === roomId) || null;
  roomRef.current = room;
  const isHost = Boolean(room && user?.id && room.hostUid === user.id);
  const canManage = isHost || user?.role === "admin";
  const members = Object.keys(room?.members || {}).length;
  const category = ROOM_CATEGORIES.find((item) => item.id === room?.category);

  const leaveRoom = useCallback(
    async (announce, keepRoom = false) => {
      const current = meRef.current;
      if (leftRef.current || !roomId || !user?.id) return;
      leftRef.current = true;
      if (announce) {
        await sendCommunitySystemMessage(
          roomId,
          `${current.name || current.email || "플레이어"}님이 나갔습니다.`,
          `leave_${user.id}_${Date.now()}`,
        );
      }
      if (roomRef.current?.official) return;
      await leaveCommunityRoom(roomId, user.id, { keepRoom });
    },
    [roomId, user?.id],
  );

  useEffect(() => {
    if (!roomId || !me.uid) return undefined;
    leftRef.current = false;
    joinCommunityRoom(roomId, meRef.current);
    const key = `${roomId}:${me.uid}`;
    if (joinedRef.current !== key) {
      joinedRef.current = key;
      sendCommunitySystemMessage(
        roomId,
        `${meRef.current.name || meRef.current.email}님이 입장했습니다.`,
        `join_${me.uid}_${Date.now()}`,
      );
    }
    return () => {
      leaveRoom(false, true);
    };
  }, [roomId, me.uid, leaveRoom]);

  const exit = async () => {
    await leaveRoom(true);
    navigate({ to: "/community" });
  };

  const removeRoom = async () => {
    if (!window.confirm("이 방을 삭제할까요? 대화 내용도 함께 사라집니다.")) return;
    setBusy("delete");
    try {
      leftRef.current = true;
      await deleteCommunityRoom(roomId);
      navigate({ to: "/community" });
    } finally {
      setBusy("");
    }
  };

  const openNotice = () => {
    setNoticeText(room?.notice?.text || "");
    setNoticeOpen(true);
  };

  const saveNotice = async (clear) => {
    setBusy("notice");
    try {
      await setCommunityNotice(roomId, clear ? "" : noticeText.trim(), me);
      setNoticeOpen(false);
    } finally {
      setBusy("");
    }
  };

  if (loaded && !room) {
    return (
      <div className="panel flex flex-col items-center gap-2 rounded-3xl border border-white/10 bg-card px-5 py-16 text-center">
        <DoorOpen className="h-8 w-8 text-slate-600" />
        <p className="text-sm text-slate-300">방을 찾을 수 없습니다</p>
        <p className="text-[11.5px] text-slate-500">삭제되었거나 주소가 잘못되었을 수 있습니다.</p>
        <Link
          to="/community"
          className="mt-1 rounded-xl bg-cyan-400 px-4 py-2 font-display text-xs font-semibold text-[#04101a] transition hover:bg-cyan-300"
        >
          글로벌 커뮤니티로
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <section className="panel rounded-3xl border border-white/10 bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2 py-0.5 font-display text-[9px] uppercase tracking-[0.16em] text-cyan-200">
                {category?.ko || "커뮤니티"}
              </span>
              {room?.official && (
                <span className="rounded-full border border-amber-400/40 bg-amber-400/15 px-2 py-0.5 font-display text-[9px] uppercase tracking-[0.16em] text-amber-200">
                  OFFICIAL
                </span>
              )}
              {room?.visibility === "PRIVATE" && (
                <span className="rounded-full border border-white/15 bg-white/[0.06] px-2 py-0.5 font-display text-[9px] uppercase tracking-[0.16em] text-slate-300">
                  비공개
                </span>
              )}
            </div>
            <h1 className="mt-2 truncate text-xl font-bold text-white"><RoomTitle title={room?.name} fallback="커뮤니티 방" /></h1>
            <p className="mt-1 max-w-2xl text-[11.5px] leading-relaxed text-slate-500">
              {room?.topic || "소개가 아직 없습니다."}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10.5px] text-slate-400">
              <span className="inline-flex items-center gap-1">
                <CountryFlag code={room?.country} className="h-3 w-4" />
                {room?.country ? countryOf(room.country).ko : "전체"}
              </span>
              <span className="text-slate-600">·</span>
              <span>{room?.language === "en" ? "영어" : "한국어"}</span>
              <span className="text-slate-600">·</span>
              <span className="inline-flex items-center gap-1">
                <Users className="h-3 w-3" /> {members}명
              </span>
              <span className="text-slate-600">·</span>
              <span className="font-display text-[10px] uppercase tracking-[0.14em] text-slate-500">
                HOST {room?.hostName || "-"}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/50 bg-cyan-400/10 px-3 py-2 font-display text-[11px] font-semibold text-cyan-100 transition hover:bg-cyan-400/20"
            >
              <Swords className="h-3.5 w-3.5" aria-hidden="true" />
              <span>게임 같이하기</span>
            </button>
            {canManage && (
              <button
                type="button"
                onClick={openNotice}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-2 font-display text-[11px] text-slate-300 transition hover:border-amber-400/40 hover:text-amber-200"
              >
                <Megaphone className="h-3.5 w-3.5" /> 공지
              </button>
            )}
            {canManage && (
              <button
                type="button"
                onClick={removeRoom}
                disabled={busy === "delete"}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 font-display text-[11px] text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-60"
              >
                {busy === "delete" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />} 방 삭제
              </button>
            )}
            <button
              type="button"
              onClick={exit}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-2 font-display text-[11px] text-slate-300 transition hover:border-white/30"
            >
              <LogOut className="h-3.5 w-3.5" /> 나가기
            </button>
          </div>
        </div>
      </section>

      <div className="grid gap-3 lg:grid-cols-3 lg:items-start">
        <div className="space-y-3 lg:col-span-2">
          {room?.notice?.text && (
            <div className="flex items-start gap-2 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3">
              <Pin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
              <div className="min-w-0">
                <p className="text-[11.5px] leading-relaxed text-amber-100">공지 · {room.notice.text}</p>
                <p className="mt-0.5 font-display text-[9.5px] uppercase tracking-[0.14em] text-amber-300/70">
                  BY {room.notice.byName || room.hostName || "-"}
                </p>
              </div>
            </div>
          )}

          <CommunityRoomChat room={room} roomId={roomId} me={me} />
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setMembersOpen((open) => !open)}
            className="panel flex w-full items-center justify-between rounded-2xl border border-white/10 bg-card px-4 py-2.5 text-left lg:hidden"
          >
            <span className="inline-flex items-center gap-2 text-xs text-slate-200">
              <Users className="h-3.5 w-3.5 text-cyan-300" /> 참여자 {members}명
            </span>
            <span className="font-display text-[10px] uppercase tracking-[0.16em] text-slate-500">
              {membersOpen ? "닫기" : "열기"}
            </span>
          </button>
          <div className={`${membersOpen ? "block" : "hidden"} lg:block`}>
            <CommunityRoomMembers room={room} roomId={roomId} me={me} />
          </div>
        </div>
      </div>

      <Dialog open={noticeOpen} onOpenChange={setNoticeOpen}>
        <DialogContent className="border-white/10 bg-[#070d24] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-lg text-white">방 공지</DialogTitle>
            <DialogDescription className="text-xs text-slate-400">
              방에 들어온 모든 플레이어가 채팅 위에서 공지를 봅니다. (최대 200자)
            </DialogDescription>
          </DialogHeader>
          <textarea
            value={noticeText}
            onChange={(event) => setNoticeText(event.target.value.slice(0, 200))}
            rows={4}
            maxLength={200}
            placeholder="예: 매주 토요일 8시 정기 모임!"
            className="w-full resize-none rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-cyan-400/40 focus:outline-none"
          />
          <p className="text-right font-display text-[9.5px] tabular-nums text-slate-600">{noticeText.length}/200</p>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => saveNotice(false)}
              disabled={busy === "notice" || !noticeText.trim()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-cyan-400 py-2.5 font-display text-xs font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-60"
            >
              {busy === "notice" && <Loader2 className="h-3.5 w-3.5 animate-spin" />} 공지 설정
            </button>
            <button
              type="button"
              onClick={() => saveNotice(true)}
              disabled={busy === "notice"}
              className="rounded-xl border border-white/15 px-3 py-2.5 text-xs text-slate-300 transition hover:border-white/30 disabled:opacity-60"
            >
              공지 해제
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <GameInviteDialog open={inviteOpen} onOpenChange={setInviteOpen} room={room} me={me} />
    </div>
  );
}