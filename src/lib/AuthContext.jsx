import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { currentUrl } from "@/lib/authReturnTo";
import { appUrl } from "@/lib/basePath";
import { noteAuthUser } from "@/lib/liveActivityTracker";

/**
 * The visitor, resolved once per page load and cached in the router's QueryClient:
 * the login gate (src/components/auth/AuthGate.jsx) reads it with
 * `context.queryClient.ensureQueryData(authQuery)`, components with `useAuth()`.
 * Resolves to `{ user, error }`: an anonymous visitor (no token, or a 401/403) is `{ user: null, error: null }`.
 * Anything else, an outage (429, 503) or a request that never got an answer, rejects instead,
 * so it is never cached as "signed out" and the next read asks again.
 */
export const authQuery = queryOptions({
  queryKey: ["auth", "me"],
  queryFn: async () => {
    // No token means no session; /me could only answer 401.
    if (!base44.auth.hasToken()) return { user: null, error: null };
    try {
      return { user: await base44.auth.me(), error: null };
    } catch (err) {
      if (err?.data?.extra_data?.reason === "user_not_registered") {
        return { user: null, error: { type: "user_not_registered", message: "Not registered" } };
      }
      if (err?.status === 401 || err?.status === 403) return { user: null, error: null };
      throw err;
    }
  },
  staleTime: Infinity,
  retry: false,
});

const AuthContext = createContext(null);

/**
 * Client-side session state. The server renders every page anonymously and the
 * query only runs in the browser after hydration, so the first client render
 * matches the server markup. Gate user-specific UI on `isLoadingAuth`.
 */
export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const { data, error, isPending } = useQuery(authQuery);

  // 운영진·테스트·QA 계정으로 로그인한 브라우저는 live_activity 에 is_internal:true 로 남는다
  // (관제탑의 실사용 집계에서 빠진다 — localStorage bl_internal='1' 로 이 브라우저에 기억된다).
  useEffect(() => {
    noteAuthUser(data?.user ?? null);
  }, [data?.user]);

  // Google 로그인이 리다이렉트(팝업 차단 폴백)로 돌아온 경우, 그 결과로 세션을 만든 뒤
  // 원래 가려던 페이지로 새로 이동한다. 돌아온 로그인 결과가 없으면 아무 일도 하지 않는다.
  useEffect(() => {
    let cancelled = false;
    base44.auth
      .completeRedirectSignIn?.()
      .then((result) => {
        if (cancelled || !result?.access_token) return;
        window.location.replace(result.returnTo || appUrl("/"));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const value = useMemo(
    () => ({
      user: data?.user ?? null,
      isAuthenticated: !!data?.user,
      isLoadingAuth: isPending,
      authError: data?.error ?? (error ? { type: "unknown", message: error.message ?? "Failed to load session" } : null),
      refresh: () => queryClient.fetchQuery({ ...authQuery, staleTime: 0 }),
      logout: () => {
        queryClient.setQueryData(authQuery.queryKey, { user: null, error: null });
        // 하위 경로(/battlelingo-app)로 서비스되는 배포판이라 오리진 루트가 아니라 앱 홈으로 보낸다.
        base44.auth.logout(appUrl("/"));
      },
      // Firebase 로그아웃은 위 logout 이 함께 처리한다.
      // Full-page sign-in: /login with the current page as the way back. A hard
      // navigation on purpose — on an app served behind the platform login the
      // platform answers /login itself; an app with its own auth pages serves its /login route.
      navigateToLogin: () => base44.auth.redirectToLogin(currentUrl()),
    }),
    [data, error, isPending, queryClient],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within <AuthProvider>");
  return ctx;
}
