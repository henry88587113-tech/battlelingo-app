import { useEffect, useState } from "react";
import { Swords } from "lucide-react";
import InviteCard from "@/components/community-global/InviteCard";
import { useAuth } from "@/lib/AuthContext";
import { subscribeMyInvites } from "@/lib/communityHub";

const EXPIRE_MS = 10 * 60 * 1000;

export default function InvitedGameRooms() {
  const { user } = useAuth();
  const [invites, setInvites] = useState([]);

  const me = {
    uid: user?.id || "",
    email: user?.email || "",
    name: user?.full_name || "",
  };

  useEffect(() => {
    if (!user?.email) return undefined;
    return subscribeMyInvites(user.email, (rows) => {
      const now = Date.now();
      setInvites(
        rows.filter(
          (row) => String(row.status || "").toUpperCase() === "PENDING" && now - (Number(row.at) || 0) < EXPIRE_MS,
        ),
      );
    });
  }, [user?.email]);

  return (
    <section className="panel rounded-3xl border border-white/10 bg-card p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
        <Swords className="h-4 w-4 text-fuchsia-300" /> 초대받은 게임방
      </h2>

      {invites.length === 0 ? (
        <p className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-6 text-center text-[11.5px] text-slate-500">
          초대받은 게임방이 없습니다.
        </p>
      ) : (
        <div className="mt-3 space-y-2">
          {invites.map((invite) => (
            <InviteCard key={invite.id} invite={invite} roomId={invite.roomId} me={me} compact />
          ))}
        </div>
      )}
    </section>
  );
}