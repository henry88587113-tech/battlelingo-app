import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { DoorOpen, Loader2, RotateCcw } from "lucide-react";
import { AdBannerSlot } from "@/components/layout/AppShell";
import CommunityFeatureCards from "@/components/community-global/CommunityFeatureCards";
import CommunityFilters from "@/components/community-global/CommunityFilters";
import CommunityHero from "@/components/community-global/CommunityHero";
import CommunityRoomCard from "@/components/community-global/CommunityRoomCard";
import CreateCommunityRoomDialog from "@/components/community-global/CreateCommunityRoomDialog";
import FriendsPanel from "@/components/community-global/FriendsPanel";
import InvitedGameRooms from "@/components/community-global/InvitedGameRooms";
import OfficialCountryRooms from "@/components/community-global/OfficialCountryRooms";
import RecentCommunityGames from "@/components/community-global/RecentCommunityGames";
import CreateRoomDialog from "@/components/rooms/CreateRoomDialog";
import { useAuth } from "@/lib/AuthContext";
import { COUNTRIES, normalizeCountry } from "@/lib/countries";
import { subscribeCommunityRooms } from "@/lib/communityHub";
import { useMyProfile } from "@/hooks/useMyProfile";

export const Route = createFileRoute("/_authed/community/")({
  head: () => ({
    meta: [
      { title: "글로벌 커뮤니티 · BATTLE LINGO" },
      {
        name: "description",
        content: "전 세계 플레이어와 언어로 만나고, 친구가 되고, 함께 성장하는 배틀링고 글로벌 커뮤니티.",
      },
    ],
  }),
  component: CommunityHubPage,
});

const lower = (value) => String(value || "").trim().toLowerCase();

function CommunityHubPage() {
  const { user } = useAuth();
  const { name, photo, profile } = useMyProfile();
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL");
  const [language, setLanguage] = useState("all");
  const [country, setCountry] = useState("all");
  const [visibility, setVisibility] = useState("all");
  const [chatOpen, setChatOpen] = useState(false);
  const [gameOpen, setGameOpen] = useState(false);

  useEffect(
    () =>
      subscribeCommunityRooms((rows) => {
        setRooms(rows);
        setLoading(false);
      }),
    [],
  );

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

  const visible = useMemo(() => {
    const needle = lower(search);
    return rooms.filter((room) => {
      const members = Object.keys(room.members || {});
      const official = Boolean(room.official) || room.category === "OFFICIAL";
      // 사람이 한 명도 없는 비공식 방은 목록에 남기지 않는다(공식 국가방은 상시 유지).
      if (!official && members.length === 0) return false;

      if (category === "OFFICIAL") {
        if (!room.official && room.category !== "OFFICIAL") return false;
      } else if (category !== "ALL" && room.category !== category) {
        return false;
      }

      if (language !== "all" && room.language !== language) return false;
      if (country !== "all" && room.country !== country) return false;
      if (visibility === "PUBLIC" && room.visibility === "PRIVATE") return false;
      if (visibility === "PRIVATE" && (room.visibility !== "PRIVATE" || !members.includes(me.uid))) return false;

      if (!needle) return true;
      return [room.name, room.topic, room.hostName].some((value) => lower(value).includes(needle));
    });
  }, [rooms, category, language, country, visibility, search, me.uid]);

    const roomCount = useMemo(
    () =>
      rooms.filter((room) => {
        if (room.visibility === "PRIVATE") return false;
        const official = Boolean(room.official) || room.category === "OFFICIAL";
        return official || Object.keys(room.members || {}).length > 0;
      }).length,
    [rooms],
  );

  const resetFilters = () => {
    setCategory("ALL");
    setLanguage("all");
    setCountry("all");
    setVisibility("all");
    setSearch("");
  };

  return (
    <div className="space-y-4">
      <CommunityHero
        search={search}
        onSearchChange={setSearch}
        onCreateChat={() => setChatOpen(true)}
        onCreateGame={() => setGameOpen(true)}
        roomCount={roomCount}
      />

      <CommunityFilters
        category={category}
        onCategoryChange={setCategory}
        language={language}
        onLanguageChange={setLanguage}
        country={country}
        onCountryChange={setCountry}
        visibility={visibility}
        onVisibilityChange={setVisibility}
        countryOptions={COUNTRIES}
      />

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white">커뮤니티 방 탐색</h2>
            <p className="mt-0.5 text-[11.5px] text-slate-500">나라별·취미별·게임별로 열린 방을 찾아보세요.</p>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 font-display text-[10px] tabular-nums text-slate-300">
              총 {visible.length}개
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-full border border-white/10 px-2.5 py-1 text-[10.5px] text-slate-400 transition hover:border-cyan-400/40 hover:text-cyan-200"
            >
              <RotateCcw className="h-3 w-3" /> 필터 초기화
            </button>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((row) => (
              <div key={row} className="panel h-[178px] animate-pulse rounded-3xl border border-white/10 bg-card" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="panel flex flex-col items-center gap-2 rounded-3xl border border-white/10 bg-card px-5 py-14 text-center">
            <DoorOpen className="h-8 w-8 text-slate-600" />
            <p className="text-sm text-slate-300">아직 열린 방이 없습니다</p>
            <p className="text-[11.5px] text-slate-500">첫 번째 채팅방을 만들어 보세요.</p>
            <button
              type="button"
              onClick={() => setChatOpen(true)}
              className="mt-1 rounded-xl bg-gradient-to-r from-rose-500 to-red-600 px-4 py-2 font-display text-xs font-semibold text-white transition hover:from-rose-400 hover:to-red-500"
            >
              채팅방 만들기
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {visible.map((room) => (
              <CommunityRoomCard key={room.id} room={room} />
            ))}
          </div>
        )}
      </section>

      <AdBannerSlot placement="community" />

      <div className="grid gap-3 xl:grid-cols-3">
        <div className="space-y-3 xl:col-span-2">
          <InvitedGameRooms />
          <RecentCommunityGames />
        </div>
        <div className="space-y-3">
          <OfficialCountryRooms me={me} />
          <CommunityFeatureCards />
        </div>
      </div>

      <FriendsPanel />

      <CreateCommunityRoomDialog open={chatOpen} onOpenChange={setChatOpen} me={me} />
      <CreateRoomDialog open={gameOpen} onOpenChange={setGameOpen} hideTrigger />
      {loading && (
        <p className="flex items-center justify-center gap-2 text-[11px] text-slate-600">
          <Loader2 className="h-3 w-3 animate-spin" /> 커뮤니티 방을 불러오는 중…
        </p>
      )}
    </div>
  );
}