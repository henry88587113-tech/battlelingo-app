import { createFileRoute } from "@tanstack/react-router";
import { AdBannerSlot } from "@/components/layout/AppShell";
import TodayCourseCard from "@/components/tournaments/TodayCourseCard";
import TestNightBanner from "@/components/home/TestNightBanner";
import HeroBanner from "@/components/home/HeroBanner";
import ThreeDSpotlightSection from "@/components/home/ThreeDSpotlightSection";
import InstallBanner from "@/components/home/InstallBanner";
import QuickActions from "@/components/home/QuickActions";
import LiveNow from "@/components/home/LiveNow";
import StageStrip from "@/components/home/StageStrip";
import GameShowcase from "@/components/home/GameShowcase";
import ArenaPulse from "@/components/home/ArenaPulse";
import QuickMatchLauncher from "@/components/rooms/QuickMatchLauncher";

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
      {/* 🏆 「오늘의 대회」 카드 1개 — 열린 코스가 없으면 스스로 숨는다(새 메뉴 0개). */}
      <TodayCourseCard />
      <TestNightBanner />
      <HeroBanner />
      {/* ⚡ 3초 즉시매칭 — 빠른 대전: 사람이 없으면 AI 라이벌 즉시 출발, 사람이 들어오면 원클릭 전환 */}
      <section data-testid="home-quick-match">
        <QuickMatchLauncher language="ko" variant="banner" />
      </section>
      {/* 🏝️ PLAY ON 3D · 독도 글로벌 체험관 — 3D 독도 체험관으로 새 탭 이동 */}
      <ThreeDSpotlightSection />
      {/* 2026-12-22: 히어로 바에 이미 [공유하기]가 있어 중복 버튼(ShareInvite)은 홈에서 제거 */}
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