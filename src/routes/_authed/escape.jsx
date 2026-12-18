import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import UsageGuideButton from "@/components/help/UsageGuide";

export const Route = createFileRoute("/_authed/escape")({
  head: () => ({
    meta: [
      { title: "25문항 방탈출 대회 · BATTLE LINGO" },
      {
        name: "description",
        content:
          "탑다운 미로에서 잠긴 문 25개를 풀고 탈출하세요. 같은 미로·같은 25문, 3·2·1 동시 출발, 1/1000초 탈출 기록으로 순위를 정합니다.",
      },
    ],
  }),
  component: EscapeLayout,
});

const TABS = [
  { to: "/escape", label: "방탈출 입구", en: "Escape", exact: true },
  { to: "/escape/practice", label: "연습 모드", en: "Practice" },
  { to: "/escape/manage", label: "주최자 화면", en: "Host" },
];

function EscapeLayout() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  return (
    <div className="space-y-6 pb-16">
      <header className="relative overflow-hidden rounded-3xl border border-cyan-400/20 bg-gradient-to-br from-[#0a1330] via-[#080f24] to-transparent p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-cyan-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-10 h-48 w-48 rounded-full bg-violet-600/20 blur-3xl" />
        <div className="relative">
          {/* ❓ 사용법 — 지금 보는 화면(입구 · 주최자)에 맞는 순서를 팝업으로 보여 준다. */}
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <p className="eyebrow text-cyan-300/80">Escape 25 · New Event</p>
            <UsageGuideButton
              guideId={pathname.startsWith("/escape/manage") ? "escape-manage" : "escape"}
              testId="escape-usage-guide"
            />
          </div>
          <h1 className="mt-2 flex items-center gap-2 text-2xl font-bold text-white sm:text-3xl">
            🏰 25문항 방탈출 대회
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-400">
            미로를 누비며 잠긴 문 25개를 풀고 탈출구로 나가세요. 참가자 전원이 <span className="text-cyan-200">같은 미로·같은 25문</span>,
            3·2·1 동시 출발로 겨루고 <span className="text-cyan-200">탈출 기록(1/1000초) + 통과 문 수</span>로 순위를 정합니다. 문마다 <span className="text-cyan-200">4지선다·타이핑·문장 나열</span> 미션이 번갈아 나오고,
            <span className="text-amber-200">보스 문은 연속 3~5문제</span>를 맞혀야 열립니다. 오답이면 문이 1.5초 잠깁니다.
          </p>
        </div>
      </header>

      <div className="flex flex-wrap gap-1.5">
        {TABS.map((tab) => {
          const active = tab.exact ? pathname === tab.to || pathname === `${tab.to}/` : pathname.startsWith(tab.to);
          return (
            <Link
              key={tab.to}
              to={tab.to}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
                active
                  ? "border-cyan-400/50 bg-cyan-400/15 text-cyan-100"
                  : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25 hover:text-slate-200"
              }`}
            >
              {tab.label}
              <span className="font-display text-[9px] uppercase tracking-[0.18em] text-slate-500">{tab.en}</span>
            </Link>
          );
        })}
      </div>

      <Outlet />
    </div>
  );
}
