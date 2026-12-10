import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Globe2, Loader2 } from "lucide-react";
import { CountryFlag } from "@/components/profile/CountryFlag";
import { OFFICIAL_COUNTRIES, ensureOfficialRoom, joinCommunityRoom } from "@/lib/communityHub";

export default function OfficialCountryRooms({ me }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState("");

  const enter = async (code) => {
    setBusy(code);
    try {
      const room = await ensureOfficialRoom(code, me);
      if (!room?.id) return;
      await joinCommunityRoom(room.id, me);
      navigate({ to: "/community/rooms/$roomId", params: { roomId: room.id } });
    } finally {
      setBusy("");
    }
  };

  return (
    <section className="panel rounded-3xl border border-white/10 bg-card p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
        <Globe2 className="h-4 w-4 text-cyan-300" /> 국가별 공식방
      </h2>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {OFFICIAL_COUNTRIES.map((item) => (
          <div key={item.code} className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
            <div className="flex items-center gap-1.5">
              <CountryFlag code={item.code} className="h-3.5 w-5" />
              <span className="truncate text-[11.5px] font-medium text-white">{item.ko}</span>
            </div>
            <button
              type="button"
              onClick={() => enter(item.code)}
              disabled={busy === item.code}
              className="mt-2 inline-flex w-full items-center justify-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-400/10 py-1.5 font-display text-[10.5px] font-semibold text-cyan-100 transition hover:bg-cyan-400/20 disabled:opacity-60"
            >
              {busy === item.code && <Loader2 className="h-3 w-3 animate-spin" />} 입장
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}