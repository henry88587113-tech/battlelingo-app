import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { DefaultCatchBoundary } from "@/components/DefaultCatchBoundary";
import { NotFound } from "@/components/NotFound";
import { createQueryClient } from "@/lib/query-client";

// GitHub Pages 하위 경로(/battlelingo-app/)에서도 라우팅이 맞도록 basepath 를 빌드 설정에서 가져온다.
const basepath = (import.meta.env.BASE_URL || "/").replace(/\/$/, "") || "/";

export const queryClient = createQueryClient();

// 라우트(데이터)를 불러오는 동안에도 빈 화면 대신 로딩 표시를 보여 준다.
function RoutePending() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-slate-300" role="status" aria-live="polite">
      <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-cyan-300/25 border-t-cyan-300" aria-hidden="true" />
      <p className="text-xs tracking-[0.12em] text-slate-400">불러오는 중…</p>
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
