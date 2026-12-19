import { useEffect, useState } from "react";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { DefaultCatchBoundary } from "@/components/DefaultCatchBoundary";
import { NotFound } from "@/components/NotFound";
import { createQueryClient } from "@/lib/query-client";

// GitHub Pages 하위 경로(/battlelingo-app/)에서도 라우팅이 맞도록 basepath 를 빌드 설정에서 가져온다.
const basepath = (import.meta.env.BASE_URL || "/").replace(/\/$/, "") || "/";

export const queryClient = createQueryClient();

// 라우트(데이터)를 불러오는 동안에도 빈 화면 대신 로딩 표시를 보여 준다.
// M-9: 12초가 지나도 그대로면 큰 [다시 시도] 버튼을 띄워 무한 Loading...을 끝낸다.
function RoutePending() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 12000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-slate-300" role="status" aria-live="polite">
      {slow ? (
        <>
          <div className="text-4xl">📡</div>
          <p className="text-base font-bold text-amber-200">화면을 불러오지 못했어요</p>
          <p className="max-w-[30ch] text-center text-xs text-slate-400">인터넷이 잠깐 끊겼거나 휴대폰이 바빴어요. 아래 큰 버튼을 눌러 다시 시도해 주세요.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-1 rounded-2xl bg-amber-300 px-10 py-4 font-display text-lg font-black text-[#1a1204] shadow-[0_0_30px_-6px_rgba(251,191,36,0.9)] transition hover:bg-amber-200"
          >
            👉 다시 시도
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
