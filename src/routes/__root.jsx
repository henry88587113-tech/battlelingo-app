import { useEffect } from "react";
import { HeadContent, Outlet, createRootRoute, useLocation } from "@tanstack/react-router";
import { DefaultCatchBoundary } from "@/components/DefaultCatchBoundary";
import { PWA_ICONS, PWA_THEME_COLOR, registerServiceWorker } from "@/lib/pwa";
import { startI18n } from "@/lib/utils";
import { trackPageView } from "@/lib/analytics";
import { NotFound } from "@/components/NotFound";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider, useAuth } from "@/lib/AuthContext";
import { setMood as setBgmMood } from "@/lib/bgmEngine";

export const Route = createRootRoute({
  // Per-page <title>/meta come from each route's head(); this is the shared base.
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "google", content: "notranslate" },
      { title: "배틀링고" },
      { name: "theme-color", content: PWA_THEME_COLOR },
      { name: "apple-mobile-web-app-title", content: "배틀링고" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      {
        name: "description",
        content:
          "한국어 실력으로 겨루는 에듀스포츠 언어 아레나. 타자 배틀, 문장 배열, 듣기, 토너먼트 브래킷과 라이브 방송.",
      },
    ],
    // App icons and the PWA manifest (public/manifest.webmanifest) drive the home-screen install.
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@400;500;600;700&family=Noto+Sans+KR:wght@300;400;500;700;900&display=swap",
      },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "icon", type: "image/png", sizes: "192x192", href: PWA_ICONS.icon192 },
      { rel: "icon", type: "image/png", sizes: "512x512", href: PWA_ICONS.icon512 },
      { rel: "apple-touch-icon", sizes: "180x180", href: PWA_ICONS.icon512 },
    ],
  }),
  errorComponent: DefaultCatchBoundary,
  notFoundComponent: () => <NotFound />,
  component: RootComponent,
});

function RootComponent() {
  // Registers the install-supporting service worker once, in the browser only.
  useEffect(() => {
    registerServiceWorker();
    startI18n();
  }, []);

  return (
    // translate="no" + notranslate: keeps Chrome / Samsung Internet auto-translate
    // from rewriting the brand, the menu and the game questions.
    <div translate="no" className="notranslate">
      <HeadContent />
      <AuthProvider>
        <VisitTracker />
        <BgmMoodSync />
        <Outlet />
        <Toaster />
      </AuthProvider>
    </div>
  );
}

// 🎵 길마다 BGM 분위기 — 방탈출은 긴장(미스터리 · 0.28), 퀴즈·배틀·홈 등 모든 게임은 밝고 경쾌(브라이트 · 0.36)
export function bgmMoodForPath(pathname) {
  const p = String(pathname || "/");
  if (/^\/escape(\/|$)/.test(p) || /\/escape\//.test(p)) return "mystery";
  return "bright";
}

function BgmMoodSync() {
  const { pathname } = useLocation();
  useEffect(() => {
    setBgmMood(bgmMoodForPath(pathname));
  }, [pathname]);
  return null;
}

// 페이지가 바뀔 때마다 방문 1건(PV)을 남긴다. 비로그인 게스트도 포함하고,
// 로그인 여부가 확정된 뒤에만 보내 게스트/회원 구분이 섞이지 않게 한다.
function VisitTracker() {
  const location = useLocation();
  const { user, isLoadingAuth } = useAuth();
  const pathname = location.pathname;

  useEffect(() => {
    if (isLoadingAuth) return;
    trackPageView({ path: pathname, member: Boolean(user?.id) });
  }, [pathname, isLoadingAuth, user?.id]);

  return null;
}
