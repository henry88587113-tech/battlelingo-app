import { useNavigate } from "@tanstack/react-router";
import { Lock, Users } from "lucide-react";
import { CountryFlag } from "@/components/profile/CountryFlag";
import { countryOf } from "@/lib/countries";
import { RoomTitle } from "@/components/rooms/RoomCard";
import { ROOM_CATEGORIES } from "@/lib/communityHub";

const TONES = {
  COUNTRY: "border-cyan-400/30 bg-cyan-400/10 text-cyan-200",
  HOBBY: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
  FRIEND: "border-fuchsia-400/30 bg-fuchsia-400/10 text-fuchsia-200",
  GAME: "border-violet-400/30 bg-violet-400/10 text-violet-200",
  OFFICIAL: "border-amber-400/30 bg-amber-400/10 text-amber-200",
};

export default function CommunityRoomCard({ room }) {
  const navigate = useNavigate();
  const category = ROOM_CATEGORIES.find((item) => item.id === room.category) || { id: "FRIEND", ko: "친구방" };
  const members = Object.keys(room.members || {}).length;
  const open = () =>
    navigate({ to: "/community/rooms/$roomId", params: { roomId: room.id } });

  return (
    <div
      onClick={open}
      className="panel panel-hover flex h-full cursor-pointer flex-col rounded-3xl border border-white/10 bg-card p-4"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={`rounded-full border px-2 py-0.5 font-display text-[9px] uppercase tracking-[0.16em] ${
            TONES[category.id] || TONES.FRIEND
          }`}
        >
          {category.ko}
        </span>
        {room.official && (
          <span className="rounded-full border border-amber-400/40 bg-amber-400/15 px-2 py-0.5 font-display text-[9px] uppercase tracking-[0.16em] text-amber-200">
            OFFICIAL
          </span>
        )}
        {room.visibility === "PRIVATE" && (
          <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.06] px-2 py-0.5 font-display text-[9px] uppercase tracking-[0.16em] text-slate-300">
            <Lock className="h-2.5 w-2.5" /> 비공개
          </span>
        )}
      </div>

      <p className="mt-2.5 truncate text-sm font-bold text-white"><RoomTitle title={room.name} fallback="커뮤니티 방" /></p>
      <p className="mt-1 line-clamp-2 min-h-[2.4em] text-[11.5px] leading-relaxed text-slate-500">
        {room.topic || "소개가 아직 없습니다."}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10.5px] text-slate-400">
        <span className="inline-flex items-center gap-1">
          <CountryFlag code={room.country} className="h-3 w-4" />
          {room.country ? countryOf(room.country).ko : "전체"}
        </span>
        <span className="text-slate-600">·</span>
        <span>{room.language === "en" ? "영어" : "한국어"}</span>
        <span className="text-slate-600">·</span>
        <span className="inline-flex items-center gap-1">
          <Users className="h-3 w-3" /> {members}명
        </span>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/5 pt-3">
        <span className="truncate font-display text-[10px] uppercase tracking-[0.14em] text-slate-500">
          HOST {room.hostName || "-"}
        </span>
        <span className="shrink-0 rounded-lg bg-cyan-400 px-3 py-1.5 font-display text-[11px] font-semibold text-[#04101a]">
          입장
        </span>
      </div>
    </div>
  );
}