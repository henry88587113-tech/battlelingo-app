import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Loader2, Swords } from "lucide-react";
import { gameTitleOf } from "@/lib/games";
import { respondCommunityInvite } from "@/lib/communityHub";
import { publishJoin } from "@/lib/rtdbArena";
import { joinRoom } from "@/lib/server-fns";
import { reportUserBlock } from "@/lib/errorReporter";

const EXPIRE_MS = 10 * 60 * 1000;

const STATUS = {
  PENDING: { label: "대기", tone: "border-amber-400/40 bg-amber-400/10 text-amber-200" },
  ACCEPTED: { label: "수락됨", tone: "border-emerald-400/40 bg-emerald-400/10 text-emerald-200" },
  DECLINED: { label: "거절됨", tone: "border-rose-400/40 bg-rose-400/10 text-rose-200" },
  EXPIRED: { label: "만료", tone: "border-white/15 bg-white/[0.06] text-slate-400" },
};

export default function InviteCard({ invite, roomId, me, compact = false }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const at = Number(invite.at) || 0;
  const expired = at > 0 && Date.now() - at > EXPIRE_MS;
  const raw = String(invite.status || "PENDING").toUpperCase();
  const status = expired && raw === "PENDING" ? "EXPIRED" : raw;
  const badge = STATUS[status] || STATUS.PENDING;
  const mine = Boolean(invite.fromUid && me?.uid && invite.fromUid === me.uid);
  const canRespond = status === "PENDING" && !mine;
  const hostName = invite.hostName || invite.fromName || "플레이어";

  const accept = async () => {
    setBusy("accept");
    setError("");
    try {
      const room = await joinRoom({ data: { code: invite.code } });
      await publishJoin(room, { id: me?.uid, email: me?.email, full_name: me?.name });
      await respondCommunityInvite(invite.id, roomId, "ACCEPTED");
      navigate({ to: "/rooms/$code", params: { code: invite.code } });
    } catch (err) {
      setError("정원이 마감되었습니다.");
      reportUserBlock({ site: "battlelingo", action: "room_join", code: err?.code || "invite-accept-failed", message: err?.message || "초대 수락 입장 실패" });
    } finally {
      setBusy("");
    }
  };

  const decline = async () => {
    setBusy("decline");
    try {
      await respondCommunityInvite(invite.id, roomId, "DECLINED");
    } finally {
      setBusy("");
    }
  };

  return (
    <div
      className={`rounded-xl border border-violet-400/30 bg-gradient-to-br from-violet-500/10 to-cyan-400/10 ${
        compact ? "p-2.5" : "p-3"
      }`}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2 py-0.5 font-display text-[9px] uppercase tracking-[0.16em] text-cyan-200">
          <Swords className="h-2.5 w-2.5" /> {gameTitleOf(invite.gameId, invite.language)}
        </span>
        <span className="font-display text-[9px] uppercase tracking-[0.16em] text-slate-500">
          {invite.mode} · {invite.format === "relay5" ? "5게임 릴레이" : "단판"}
        </span>
        <span className={`ml-auto rounded-full border px-2 py-0.5 font-display text-[9px] ${badge.tone}`}>{badge.label}</span>
      </div>

      <p className="mt-1.5 truncate text-[12px] font-medium text-white">{invite.title || "게임 초대"}</p>
      <p className="mt-0.5 truncate text-[10.5px] text-slate-500">
        {hostName} · 코드 {invite.code || "-"}
      </p>

      {error && <p className="mt-1 text-[10.5px] text-rose-300">{error}</p>}

      {canRespond && (
        <div className="mt-2 flex gap-1.5">
          <button
            type="button"
            onClick={accept}
            disabled={Boolean(busy)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-2.5 py-1.5 font-display text-[10.5px] font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-60"
          >
            {busy === "accept" && <Loader2 className="h-3 w-3 animate-spin" />} 수락하고 입장
          </button>
          <button
            type="button"
            onClick={decline}
            disabled={Boolean(busy)}
            className="rounded-lg border border-white/15 px-2.5 py-1.5 text-[10.5px] text-slate-300 transition hover:border-white/30 disabled:opacity-60"
          >
            {busy === "decline" ? <Loader2 className="h-3 w-3 animate-spin" /> : "거절"}
          </button>
        </div>
      )}
    </div>
  );
}