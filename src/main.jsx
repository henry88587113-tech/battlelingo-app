import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import "./index.css";
import "./start.js";
import "./lib/installux.js";
import { router, queryClient } from "./router.jsx";
import { captureSalesRef } from "./lib/salesLead";
import { BugErrorBoundary, installBugButton, installErrorCollector } from "./lib/errorReporter";
import { installAiHelp } from "./lib/aiHelpWidget";
import { AI_HELP_SITE } from "./lib/aiHelpSite";
import { installAppInstallCounter } from "./lib/appInstallCounter";
import { installSiteVisitCounter } from "./lib/siteVisitCounter";
import { installLiveActivity } from "./lib/liveActivityTracker";
import { ensureServerClock } from "./lib/serverClock";
// 2026-12-29 🚨 무한 로딩(느린 망·옛 조각 404) 복구 — 자동 복구로 붙은 _blcb 를 지우고, 조각 로딩 실패를 잡는다.
import { stripBootCacheBust, recoverFromStaleChunk, isChunkLoadError } from "./lib/bootRecovery";
import { initBgm } from "./lib/bgmEngine";
// 2026-12-30 🛠️ R16-1 P0①: 미전송 점수(localStorage 큐) 전역 재전송 엔진 — 방 화면을 떠나 결과 화면에 있어도 계속 보낸다.
import { installPendingScoreAutoFlush } from "./lib/pendingScoreFlush";

// 2026-12-30 🛠️ R16-1 P0①: 앱 루트 전역 재전송 — RoomArena 언마운트(결과 화면 이동) 뒤에도 큐를 다시 보낸다.
// 2026-12-31 (뮤즈 재검수 #6): 다른 초기화(사운드·시계 등)보다 맨 먼저 설치한다 — 초기화가 중간에 멈춰도
//   전역 핸들은 이미 진짜 핸들로 바뀌어 있고, index.html 조기 스텁도 설치 즉시 대체된다.
try {
  installPendingScoreAutoFlush();
} catch {
  /* 설치 실패는 앱 부팅을 막지 않는다 */
}

stripBootCacheBust();
// Vite 동적 import(preload) 실패 — 새 배포 직후 옛 조각 404 일 때 캐시·SW 를 1회 비우고 다시 연다.
if (typeof window !== "undefined") {
  window.addEventListener("vite:preloadError", (event) => {
    event?.preventDefault?.();
    recoverFromStaleChunk(event?.payload || "vite:preloadError");
  });
  window.addEventListener("unhandledrejection", (event) => {
    if (isChunkLoadError(event?.reason)) recoverFromStaleChunk(event?.reason);
  });
}


initBgm({ storageKey: "bl_bgm_v1", defaultMood: "bright" });

// M-5: 서버 시각 오프셋 측정(기기 시계가 틀린 폰도 유예·입장 시각을 서버 기준으로)
ensureServerClock();

// 영업사원 링크(?ref=사원코드)로 들어온 방문자는 90일간 기억한다.
captureSalesRef();

// 실시간 오류 자동 수집 + 🐛 버그 신고 버튼 (관제탑 bmn-monitor 연동)
installErrorCollector({ site: "battlelingo" });
if (typeof document !== "undefined") {
  if (document.body) installBugButton({ site: "battlelingo" });
  else document.addEventListener("DOMContentLoaded", () => installBugButton({ site: "battlelingo" }));
}

// 💬 AI 안내 도우미 — 내장 FAQ(즉시) + 무료 LLM(0원) 폴백 (우하단 🐛 버튼 위에 뜬다)
if (typeof document !== "undefined") {
  if (document.body) installAiHelp(AI_HELP_SITE);
  else document.addEventListener("DOMContentLoaded", () => installAiHelp(AI_HELP_SITE));
}

// 📲 앱 설치(다운로드) 카운터 — 홈 화면 앱으로 열렸거나 방금 설치했을 때 1기기 1회 기록(관제탑 숫자)
installAppInstallCounter({ site: "battlelingo" });

// 📊 방문자 카운터 — 1기기 1일 1회 (관제탑 「5대 사이트 방문자 · 가입자 현황」)
installSiteVisitCounter({ site: "battlelingo" });

// 👥 비로그인 포함 실제 사람 실시간 활동 — 관제탑 「실제 사람 실시간 활동」 (QA·로봇 자동 제외 · 개인정보 0)
installLiveActivity({
  site: "battlelingo",
  playRoutes: [
    /^\/korean-battle\/(?!rooms\/?$)[^/]+$/,
    /^\/english-battle\/(?!rooms\/?$)[^/]+$/,
    /^\/english-battle\/rooms\/[^/]+$/,
    /^\/escape\/room\/[^/]+/,
    /^\/escape\/q\/[^/]+/,
    /^\/escape\/practice\/?$/,
    /^\/rooms\/[^/]+/,
    /^\/quiz\/?$/,
    /^\/practice\/?$/,
    /^\/rental\/stage\/[^/]+/,
  ],
  completeRoutes: [/\/result(\/|$)/i],
});

// 첫 화면은 바로 그린다 — 저장소(Firestore/로컬) 초기화는 각 데이터 읽기가 initStore() 로 기다린다.
// (예전에는 초기화가 끝날 때까지 #root 가 비어 있어 첫 로딩이 수 초간 빈 화면이었다 — 2026-12-17)
createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BugErrorBoundary site="battlelingo">
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </BugErrorBoundary>
  </StrictMode>,
);
// 부팅 완료 — index.html 인라인 스플래시의 느린 연결 안내·오류 타이머를 끈다(다운로드 중 자동 새로고침 없음).
try {
  window.__blBootDone?.();
} catch {
  /* noop */
}
