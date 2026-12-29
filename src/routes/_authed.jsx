import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AuthGateError, requireSignedIn } from "@/components/auth/AuthGate";
// 사이트 공통 헤더/사이드바 레이아웃(AppShell) + 페이지 광고 배너 컴포넌트
import AppShell from "@/components/layout/AppShell";
import { authQuery } from "@/lib/AuthContext";
import { useGlobalTournamentScheduler } from "@/hooks/useGlobalTournamentScheduler";

// 로그인 없이 바로 체험하는 페이지(홈·배틀·랭킹·대회). 나머지(매치룸·커뮤니티·마이페이지·관리자)는
// 예전처럼 로그인 화면으로 안내한다. 기록 저장·참가 신청 같은 개인 기능은 각 화면에서 로그인을 요구한다.
const GUEST_PAGES = ["/korean-battle", "/english-battle", "/rankings", "/tournaments", "/team-register", "/faq", "/escape", "/games", "/teacher-bank", "/spelling-bee"];

function isGuestPage(pathname) {
  const path = String(pathname || "/");
  if (path === "/") return true;
  // 대회 대여 안내·초대·중계는 로그인 없이 볼 수 있다(팀 등록·경기 입장은 그 화면에서 로그인).
  if (path === "/rental" || path.startsWith("/rental/join") || path.startsWith("/rental/stage")) return true;
  return GUEST_PAGES.some((base) => path === base || path.startsWith(base + "/"));
}

export const Route = createFileRoute("/_authed")({
  ssr: false,
  beforeLoad: async ({ context, location }) => {
    if (!isGuestPage(location.pathname)) return requireSignedIn({ context, location });
    // 체험 페이지는 로그인 없이 열되, 로그인한 방문자는 그대로 사용자 정보를 쓴다.
    const { user } = await context.queryClient.ensureQueryData(authQuery);
    return { user: user ?? null };
  },
  errorComponent: AuthGateError,
  component: AuthedLayout,
});

function AuthedLayout() {
  // 대회 스케줄러: 이 화면을 열어 둔 접속자(참가자·관중)의 브라우저에서 30초마다 돈다.
  useGlobalTournamentScheduler();
  // 방문 집계는 루트 레이아웃의 VisitTracker 가 페이지 단위로 남긴다.
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}