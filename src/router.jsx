import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { DefaultCatchBoundary } from "@/components/DefaultCatchBoundary";
import { NotFound } from "@/components/NotFound";
import { createQueryClient } from "@/lib/query-client";

// GitHub Pages 하위 경로(/battlelingo-app/)에서도 라우팅이 맞도록 basepath 를 빌드 설정에서 가져온다.
const basepath = (import.meta.env.BASE_URL || "/").replace(/\/$/, "") || "/";

export const queryClient = createQueryClient();

export function getRouter() {
  const router = createRouter({
    routeTree,
    basepath,
    context: { queryClient },
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
    defaultErrorComponent: DefaultCatchBoundary,
    defaultNotFoundComponent: () => <NotFound />,
    scrollRestoration: true,
  });
  return router;
}

export const router = getRouter();
