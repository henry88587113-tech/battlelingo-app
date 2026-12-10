import { useCallback, useEffect, useState } from "react";
import { Crown, Loader2, UserPlus } from "lucide-react";
import { CountryFlag } from "@/components/profile/CountryFlag";
import { subscribeRoomMembers } from "@/lib/communityHub";
import { getFriendOverview, sendFriendRequestByEmail } from "@/lib/server-fns";

const lower = (value) => String(value || "").trim().toLowerCase();

export default function CommunityRoomMembers({ room, roomId, me }) {
  const [members, setMembers] = useState([]);
  const [relations, setRelations] = useState({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => subscribeRoomMembers(roomId, setMembers), [roomId]);

  const loadRelations = useCallback(async () => {
    if (!me?.email) return;
    try {
      const data = await getFriendOverview();
      const map = {};
      data.friends.forEach((row) => {
        map[lower(row.email)] = "FRIEND";
      });
      data.outgoing.forEach((row) => {
        map[lower(row.email)] = "PENDING_SENT";
      });
      data.incoming.forEach((row) => {
        map[lower(row.email)] = "PENDING_RECEIVED";
      });
      setRelations(map);
    } catch {
      setRelations({});
    }
  }, [me?.email]);

  useEffect(() => {
    loadRelations();
  }, [loadRelations]);

  const addFriend = async (member) => {
    setBusy(member.email);
    setError("");
    try {
      await sendFriendRequestByEmail({ data: { email: member.email } });
      await loadRelations();
    } catch (err) {
      setError(err?.message || "친구 요청을 보내지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  return (
    <section className="panel rounded-3xl border border-white/10 bg-card p-4">
      <h2 className="text-sm font-semibold text-white">
        참여자 <span className="font-display text-[11px] tabular-nums text-slate-500">{members.length}명</span>
      </h2>

      {error && <p className="mt-2 rounded-lg border border-rose-400/30 bg-rose-500/10 px-2.5 py-1.5 text-[10.5px] text-rose-200">{error}</p>}

      <div className="mt-2.5 space-y-1.5">
        {members.map((member) => {
          const isHost = member.uid && member.uid === room?.hostUid;
          const isMe = member.uid && member.uid === me?.uid;
          const relation = relations[lower(member.email)];
          return (
            <div key={member.uid || member.email} className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2">
              {member.photo ? (
                <img src={member.photo} alt="" className="h-6 w-6 rounded-full object-cover" />
              ) : (
                <span className="grid h-6 w-6 place-items-center rounded-full bg-white/10 font-display text-[9.5px] text-slate-300">
                  {(member.name || "?").slice(0, 1)}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 truncate text-[11.5px] text-white">
                  <CountryFlag code={member.country} className="h-2.5 w-3.5 shrink-0" />
                  <span className="truncate">{member.name || member.email}</span>
                  {isHost && (
                    <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-400/40 bg-amber-400/10 px-1.5 py-0.5 font-display text-[8px] text-amber-200">
                      <Crown className="h-2 w-2" /> HOST
                    </span>
                  )}
                  {isMe && <span className="font-display text-[9px] text-cyan-300">(나)</span>}
                </p>
              </div>
              {!isMe && member.email && (
                relation === "FRIEND" ? (
                  <span className="shrink-0 font-display text-[9.5px] text-emerald-300">친구</span>
                ) : relation === "PENDING_SENT" ? (
                  <span className="shrink-0 font-display text-[9.5px] text-slate-500">요청됨</span>
                ) : relation === "PENDING_RECEIVED" ? (
                  <span className="shrink-0 font-display text-[9.5px] text-amber-300">요청 확인</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => addFriend(member)}
                    disabled={busy === member.email}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2 py-1 font-display text-[9.5px] text-cyan-100 transition hover:bg-cyan-400/20 disabled:opacity-50"
                  >
                    {busy === member.email ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <UserPlus className="h-2.5 w-2.5" />}
                    친구 추가
                  </button>
                )
              )}
            </div>
          );
        })}
        {members.length === 0 && <p className="py-4 text-center text-[11px] text-slate-500">참여자가 없습니다.</p>}
      </div>
    </section>
  );
}