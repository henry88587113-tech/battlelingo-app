import { createFileRoute } from "@tanstack/react-router";
import { AdBannerSlot } from "@/components/layout/AppShell";
import TestNightBanner from "@/components/home/TestNightBanner";
import HeroBanner from "@/components/home/HeroBanner";
import ThreeDSpotlightSection from "@/components/home/ThreeDSpotlightSection";
import ShareInvite from "@/components/home/ShareInvite";
import InstallBanner from "@/components/home/InstallBanner";
import QuickActions from "@/components/home/QuickActions";
import LiveNow from "@/components/home/LiveNow";
import StageStrip from "@/components/home/StageStrip";
import GameShowcase from "@/components/home/GameShowcase";
import ArenaPulse from "@/components/home/ArenaPulse";

export const Route = createFileRoute("/_authed/")({
  head: () => ({
    meta: [
      { title: "BATTLE LINGO · 배틀링고 아레나" },
      {
        name: "description",
        content: "한국어 이스포츠 언어 아레나. 타자 배틀, 문장 배열, 듣기, 자동 토너먼트, 라이브 방송.",
      },
    ],
  }),
  component: LobbyPage,
});

function LobbyPage() {
  return (
    <div className="space-y-12 pb-16 sm:space-y-16">
      <TestNightBanner />
      <HeroBanner />
      {/* 🏝️ PLAY ON 3D · 독도 글로벌 체험관 — 3D 독도 체험관으로 새 탭 이동 */}
      <ThreeDSpotlightSection />
      <ShareInvite />
      <InstallBanner />
      <AdBannerSlot placement="home" />
      <QuickActions />
      <LiveNow />
      <StageStrip />
      <GameShowcase />
      <ArenaPulse />
    </div>
  );
}