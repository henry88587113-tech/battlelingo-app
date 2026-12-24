import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Loader2, LogIn } from "lucide-react";
import { Input } from "@/components/ui/input";
import { joinRoom } from "@/lib/server-fns";
import { useAuth } from "@/lib/AuthContext";
import { publishJoin } from "@/lib/rtdbArena";
import { reportUserBlock } from "@/lib/errorReporter";

export default function JoinRoomForm({ basePath = "/rooms" }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    const value = code.trim().toUpperCase();
    if (value.length < 3) {
      setError("6자리 방 코드를 입력해 주세요.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const room = await joinRoom({ data: { code: value } });
      await publishJoin(room, user);
      navigate({ to: `${basePath}/$code`, params: { code: room.code } });
    } catch (err) {
      setError(err?.message || "입장하지 못했습니다.");
      reportUserBlock({ site: "battlelingo", action: "room_join", code: err?.code || "join-failed", message: err?.message || "입장하지 못했습니다." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="panel p-4">
      <p className="font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">Join by code</p>
      <div className="mt-2 flex gap-2">
        <Input
          value={code}
          onChange={(event) => setCode(event.target.value.toUpperCase())}
          placeholder="BL2K9Q"
          maxLength={8}
          className="h-10 border-white/15 bg-white/[0.04] font-display tracking-[0.24em] text-white placeholder:text-slate-600"
        />
        <button
          type="submit"
          disabled={busy}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-3 font-display text-xs font-semibold text-cyan-200 transition hover:bg-cyan-400/20 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LogIn className="h-3.5 w-3.5" />}
          입장
        </button>
      </div>
      {error && <p className="mt-2 text-[11px] text-rose-400">{error}</p>}
    </form>
  );
}