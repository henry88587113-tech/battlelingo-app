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
import VisitorCatchHero from "@/components/home/VisitorCatchHero";
import InstantQuiz from "@/components/quiz/InstantQuiz";

export const Route = createFileRoute("/_authed/")({
  head: () => ({
    meta: [
      { title: "BATTLE LINGO · 배틀링고 아레나" },
      {
        name: "description",
        content: "한국어 에듀스포츠 언어 아레나. 타자 배틀, 문장 배열, 듣기, 자동 토너먼트, 라이브 방송.",
      },
    ],
  }),
  component: LobbyPage,
});

// 🎯 2026-12-29 방문자 잡기 홈 — 첫 화면은 「1버튼 + 4큰카드 + 더보기」 3층만.
//    기존 홈 섹션(히어로·빠른 대전 배너·3D·설치·퀵액션·라이브·게임쇼케이스·아레나 펄스)은
//    하나도 삭제하지 않고 3층 📂 더보기(전체 메뉴) 접힘 안에 그대로 보존한다.
//    · 오늘의 대회(TodayCourseCard)·테스트 배너(TestNightBanner)는 있을 때만 스스로 표시되는 실시간 상태 카드라
//      카드 그리드 바로 아래에 그대로 둔다(열린 대회가 없으면 렌더 0).
//    · 대회·매치·점수·RTDB 로직은 손대지 않는다.
function LobbyPage() {
  return (
    <div className="space-y-4 pb-16">
      {/* ⚡ 2027-01-01 오늘의 10초 문제 — 첫 화면 맨 위에서 로그인 없이 1초 안에 바로 푸는 4지선다.
          기존 1버튼+4큰카드(VisitorCatchHero)와 모든 홈 섹션은 그대로 그 아래에 둔다(삭제 0). */}
      <InstantQuiz variant="home" />
      <VisitorCatchHero
        status={
          <>
            <TodayCourseCard />
            <TestNightBanner />
          </>
        }
        more={
          <>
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
          </>
        }
      />
    </div>
  );
}
