import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { BarChart3, BookOpen, FlaskConical, History, Megaphone, MonitorCheck, Radio, School, Shield, Swords, Trophy, Users } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import UsageGuideButton from "@/components/help/UsageGuide";
import { guideIdForPath } from "@/lib/usageGuides";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/admin")({
  head: () => ({
    meta: [
      { title: "관리자 모드 · BATTLE LINGO" },
      { name: "description", content: "대회 관리, 매치룸 관제, 문제 은행, 방송 제어를 한 곳에서 운영합니다." },
    ],
  }),
  component: AdminLayout,
});

const TABS = [
  { to: "/admin/control", label: "컨트롤 타워", en: "Control", icon: MonitorCheck },
  { to: "/admin", label: "대회 관리", en: "Tournaments", icon: Trophy },
  { to: "/admin/rental", label: "대여 관리", en: "Rental", icon: School },
  { to: "/admin/rooms", label: "매치룸 관제", en: "Rooms", icon: Swords },
  { to: "/admin/questions", label: "문제 은행", en: "Questions", icon: BookOpen },
  { to: "/admin/broadcast", label: "방송 제어", en: "Broadcast", icon: Radio },
  { to: "/admin/announcements", label: "공지사항 관리", en: "Notice", icon: Megaphone },
  { to: "/admin/members", label: "회원관리", en: "Members", icon: Users },
  { to: "/admin/member-history", label: "회원 게임이력", en: "Game Log", icon: History },
  { to: "/admin/stats", label: "마케팅 통계", en: "Analytics", icon: BarChart3 },
];

// 본사 관리자에게만 보이는 탭. 일반 회원·방문자에게는 탭 자체가 그려지지 않는다.
const ADMIN_ONLY_TABS = [
  { to: "/admin/payment-lab", label: "결제 테스트실(비공개)", en: "PayLab", icon: FlaskConical },
];

function AdminLayout() {
  const { user } = useAuth();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const activeRef = useRef(null);
  const tabs = user?.role === "admin" ? [...TABS, ...ADMIN_ONLY_TABS] : TABS;

  // 모바일에서 탭 줄이 가로로 넘칠 때, 지금 보고 있는 탭이 보이도록 그 탭으로 옮긴다.
  useEffect(() => {
    activeRef.current?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [pathname]);

  return (
    <div className="space-y-6 pb-16">
      <header>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="eyebrow flex items-center gap-1.5">
            <Shield className="h-3 w-3" /> Admin Mode
          </p>
          {/* ❓ 사용법 — 지금 열린 탭(대회·대여·매치룸·문제·방송·회원·통계)에 맞는 순서를 보여 준다. */}
          <UsageGuideButton guideId={guideIdForPath(pathname)} testId="admin-usage-guide" />
        </div>
        <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">관리자 모드</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-400">
          실제 대회·매치룸·문제·방송 데이터를 직접 운영합니다. 모든 변경은 아레나에 즉시 반영됩니다.
        </p>
      </header>

      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = tab.to === "/admin" ? pathname === "/admin" : pathname.startsWith(tab.to);          return (
            <Link
              key={tab.to}
              to={tab.to}
              ref={active ? activeRef : undefined}
              className={cn(
                "inline-flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2.5 transition",
                active
                  ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-100"
                  : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25 hover:text-slate-200",
              )}
            >
              <Icon className="h-4 w-4" />
              <span className="text-xs font-medium">{tab.label}</span>
              <span className="font-display text-[9px] uppercase tracking-[0.16em] opacity-60">{tab.en}</span>
            </Link>
          );
        })}
      </div>

      <Outlet />
    </div>
  );
}