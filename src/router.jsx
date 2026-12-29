import { useEffect, useState } from "react";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { DefaultCatchBoundary } from "@/components/DefaultCatchBoundary";
import { NotFound } from "@/components/NotFound";
import { createQueryClient } from "@/lib/query-client";
import { cleanReopen } from "@/lib/bootRecovery";

// GitHub Pages 하위 경로(/battlelingo-app/)에서도 라우팅이 맞도록 basepath 를 빌드 설정에서 가져온다.
const basepath = (import.meta.env.BASE_URL || "/").replace(/\/$/, "") || "/";

export const queryClient = createQueryClient();

// 라우트(데이터)를 불러오는 동안에도 빈 화면 대신 로딩 표시를 보여 준다.
// M-9: 12초가 지나도 그대로면 큰 [다시 시도] 버튼을 띄워 무한 Loading...을 끝낸다.
// 2026-12-29: 느린 망에서는 안내를 더 늦게(18~30초) 띄우고, 기다리는 중에도 [새로고침]·
//   [🧹 캐시 비우고 다시 열기] 버튼을 준다 — 요청 자체는 끊지 않는다.
function pendingSlowMs() {
  try {
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection || {};
    const et = String(conn.effectiveType || "").toLowerCase();
    if (et === "slow-2g" || et === "2g") return 30000;
    if (et === "3g") return 18000;
  } catch {
    /* noop */
  }
  return 12000;
}

function RoutePending() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), pendingSlowMs());
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-slate-300" role="status" aria-live="polite">
      {slow ? (
        <>
          <div className="text-4xl">📡</div>
          <p className="text-base font-bold text-amber-200">화면을 불러오는 중이에요</p>
          <p className="max-w-[30ch] text-center text-xs text-slate-400">
            연결이 느리면 잠시 더 걸릴 수 있어요. 계속 기다리거나 아래 버튼을 눌러 다시 시도해 주세요.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-1 rounded-2xl bg-amber-300 px-10 py-4 font-display text-lg font-black text-[#1a1204] shadow-[0_0_30px_-6px_rgba(251,191,36,0.9)] transition hover:bg-amber-200"
          >
            👉 다시 시도
          </button>
          <button
            type="button"
            onClick={() => cleanReopen()}
            className="rounded-xl border border-white/15 px-4 py-2.5 text-xs font-bold text-slate-200 transition hover:bg-white/5"
          >
            🧹 캐시 비우고 다시 열기
          </button>
        </>
      ) : (
        <>
          <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-cyan-300/25 border-t-cyan-300" aria-hidden="true" />
          <p className="text-xs tracking-[0.12em] text-slate-400">불러오는 중…</p>
        </>
      )}
    </div>
  );
}

export function getRouter() {
  const router = createRouter({
    routeTree,
    basepath,
    context: { queryClient },
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
    defaultErrorComponent: DefaultCatchBoundary,
    defaultNotFoundComponent: () => <NotFound />,
    defaultPendingComponent: RoutePending,
    defaultPendingMs: 0,
    scrollRestoration: true,
  });
  return router;
}

export const router = getRouter();
