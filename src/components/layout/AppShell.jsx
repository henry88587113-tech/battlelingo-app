import { useEffect, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  ArrowUpRight,
  Sparkles,
  BarChart3,
  Bell,
  Castle,
  CheckCheck,
  ChevronDown,
  Gamepad2,
  GraduationCap,
  HelpCircle,
  Languages,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessagesSquare,
  Radio,
  School,
  Shield,
  Trophy,
  UserRound,
} from "lucide-react";
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet";
import { base44 } from "@/api/base44Client";
import { adsFor } from "@/lib/broadcast";
import InstallAppButton from "@/components/layout/InstallAppButton";
import BgmToggle from "@/components/layout/BgmToggle";
import InstallGuideDialog from "@/components/layout/InstallGuideDialog";
import InstallIconButton from "@/components/layout/InstallIconButton";
import ProfileAvatar from "@/components/profile/ProfileAvatar";
import UsageGuideButton from "@/components/help/UsageGuide";
import { guideIdForPath, hasPageGuide } from "@/lib/usageGuides";
import { useAuth } from "@/lib/AuthContext";
import { useAnnouncements } from "@/hooks/useAnnouncements";
import { useInstallPrompt } from "@/hooks/useInstallPrompt";
import { useNotifyEngine } from "@/hooks/useNotifyEngine";
import NotificationSettings from "@/components/notify/NotificationSettings";
import { appPath } from "@/lib/basePath";
import { useMyProfile } from "@/hooks/useMyProfile";
import { cn, LANGS, setLang, useLang, localeOf } from "@/lib/utils";
import { enterUiPause } from "@/lib/gameplayMode";
import { startInstall } from "@/lib/openInstall";

const NAV = [
  { to: "/", label: "홈", en: "Home", icon: LayoutDashboard },
  // 중계화면은 공개 카테고리다. 로그인하지 않은 관중도 열린 대회·경기를 볼 수 있다.
  { to: "/broadcast", label: "중계화면", en: "Broadcast", icon: Radio, highlight: true },
  { to: "/tournaments", label: "대회", en: "Tournament", icon: Trophy },
  { to: "/rental", label: "대회 대여", en: "Rental", icon: School },
  { to: "/studio", label: "대회 스튜디오", en: "Studio", icon: Sparkles, memberOnly: true },
  { to: "/korean-battle", label: "한국어 배틀", en: "Korean", icon: Gamepad2 },
  { to: "/english-battle", label: "영어 배틀", en: "English", icon: Languages },
  { to: "/escape", label: "방탈출 대회", en: "Escape 25", icon: Castle },
  { to: "/teacher-bank", label: "교사 문제 올리기", en: "Teacher", icon: GraduationCap },
  { to: "/rankings", label: "랭킹", en: "Ranking", icon: BarChart3 },
  { to: "/community", label: "글로벌 커뮤니티", en: "Community", icon: MessagesSquare },
  { to: "/announcements", label: "공지사항", en: "Notice", icon: Megaphone },
  { to: "/faq", label: "자주 묻는 질문", en: "FAQ", icon: HelpCircle },
  { to: "/mypage", label: "마이페이지", en: "My Page", icon: UserRound },
  { to: "/admin", label: "관리자 모드", en: "Admin", icon: Shield, adminOnly: true },
];

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-3">
      <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-cyan-300 via-cyan-400 to-violet-600 font-display text-sm font-bold text-[#05091a] ring-cyan-glow">
        BL
      </div>
      <div className="leading-tight">
        <p className="font-display text-[13px] font-bold tracking-[0.22em] text-white">BATTLE LINGO</p>
        <p className="text-[10px] tracking-[0.24em] text-cyan-300/70">배틀링고 · KOREA</p>
      </div>
    </Link>
  );
}

function NavList({ onNavigate, unread, isAdmin, hasUser }) {
  const [lang] = useLang();
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  return (
    <nav className="flex flex-col gap-1">
      {NAV.filter((item) => (!item.adminOnly || isAdmin) && (!item.memberOnly || hasUser)).map((item) => {
        const Icon = item.icon;
        const active = item.to === "/" ? pathname === "/" : pathname.startsWith(item.to);
        // 중계화면은 사이드바에서 가장 눈에 띄는 LIVE 카테고리로 그린다.
        const live = Boolean(item.highlight);
        return (
          <Link
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            data-nav={live ? "broadcast" : undefined}
            className={cn(
              "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 transition-all duration-200",
              live && "border border-rose-400/35 bg-gradient-to-r from-rose-500/20 via-rose-500/8 to-transparent shadow-[0_0_24px_-12px_rgba(244,63,94,0.9)]",
              active
                ? live
                  ? "border-rose-400/70 bg-rose-500/25 text-white"
                  : "bg-white/[0.07] text-white"
                : live
                  ? "text-rose-50 hover:border-rose-300/60 hover:bg-rose-500/25"
                  : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100",
            )}
          >
            <span
              className={cn(
                "absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-full bg-cyan-400 transition-all",
                live && "bg-rose-400",
                active ? "opacity-100" : "opacity-0",
              )}
            />
            <Icon
              className={cn(
                "h-4 w-4 transition-colors",
                live ? "text-rose-300" : active ? "text-cyan-300" : "text-slate-500 group-hover:text-cyan-300/80",
              )}
            />
            {
              /* 한글 메뉴가 좁은 사이드바에서 글자 단위로 쪼개지거나 줄바꿈되지 않게 한 줄로 고정한다. */
            }
            <span className={cn("min-w-0 flex-1 whitespace-nowrap break-keep text-sm font-medium leading-snug", live && "font-semibold text-white")}>{item.label}</span>
            {item.to === "/announcements" && unread > 0 && (
              <span className="grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1.5 font-display text-[10px] font-bold text-white">
                {unread > 99 ? "99+" : unread}
              </span>
            )}
            {live ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500 px-1.5 py-0.5 font-display text-[8px] font-bold uppercase tracking-[0.12em] text-white">
                <span className="h-1 w-1 animate-pulse rounded-full bg-white" /> LIVE
              </span>
            ) : (
              lang !== "en" && (
                <span className="shrink-0 whitespace-nowrap font-display text-[8px] uppercase leading-tight tracking-[0.1em] text-slate-600">{item.en}</span>
              )
            )}
          </Link>
        );
      })}
    </nav>
  );
}

function PlayerCard({ name, photo, color, team }) {
  return (
    <div className="mb-2 flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
      <ProfileAvatar name={name} photo={photo} color={color} className="h-8 w-8" textClassName="text-[12px]" />
      <div className="min-w-0 leading-tight">
        <p data-no-i18n className="truncate text-xs font-medium text-white">{name}</p>
        <p data-no-i18n className="truncate text-[10px] text-slate-500">{team || "PLAYER"}</p>
      </div>
    </div>
  );
}

// 2026-12-28 오픈 리서치(익명 통계 데이터 개방) — 연구자용 안내 페이지 /research/ (정적 페이지)
function ForResearchersLink({ className = "" }) {
  return (
    <a
      href="/research/"
      data-no-i18n
      translate="no"
      className={cn(
        "inline-flex items-center gap-1 text-[10px] font-semibold text-cyan-300/90 underline-offset-2 transition hover:text-cyan-200 hover:underline",
        className,
      )}
    >
      For Researchers · Open Data ↗
    </a>
  );
}

// 2026-12-28 awelist 재심사 — 개인정보 안내(/privacy/)·공개 대회 결과(/results/) 정적 페이지 링크
function LegalLinks({ className = "" }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-400", className)}>
      <a href="/privacy/" data-no-i18n translate="no" className="underline-offset-2 transition hover:text-cyan-200 hover:underline">
        Privacy Policy
      </a>
      <span aria-hidden="true" className="text-slate-600">·</span>
      <a href="/results/" data-no-i18n translate="no" className="underline-offset-2 transition hover:text-cyan-200 hover:underline">
        Results
      </a>
    </div>
  );
}

function SideFooter() {
  return (
    <div className="rounded-xl border border-white/10 bg-gradient-to-br from-violet-600/20 via-transparent to-cyan-500/10 p-3">
      <p className="eyebrow text-[9px]">World Cup 2026</p>
      <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
        언어로 세계를 정복하라. 8개 종목 · 자동 브래킷 · 라이브 중계.
      </p>
      <ForResearchersLink className="mt-2" />
      <LegalLinks className="mt-1" />
    </div>
  );
}

function LanguageSwitcher({ className = "", theme = "dark" }) {
  const [lang] = useLang();
  const [open, setOpen] = useState(false);
  const current = LANGS.find((item) => item.code === lang) || LANGS[0];
  const buttonClass =
    theme === "light"
      ? "inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-foreground transition hover:border-primary/50"
      : "inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-slate-300 transition hover:border-cyan-400/40 hover:text-cyan-300";
  // 2026-12-28 🧊 언어 메뉴를 여는 동안 게임 타이머를 멈춘다(초1·70대가 언어를 고르는 사이에 시간이 흐르지 않게).
  useEffect(() => {
    if (!open || typeof document === "undefined") return undefined;
    const release = enterUiPause();
    return release;
  }, [open]);
  return (
    <div className={cn("relative", className)} data-no-i18n translate="no">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={"Language: " + current.label}
        className={buttonClass}
      >
        <span aria-hidden="true" className="text-sm">🌐</span>
        <span className="text-[11px] font-medium max-sm:hidden">{current.short}</span>
        <span className="hidden text-[11px] font-medium sm:inline">{current.label}</span>
        <ChevronDown className="h-3 w-3 opacity-70 max-sm:hidden" />
      </button>
      {open && (
        <>
          <button
            type="button"
            aria-label="Close"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 cursor-default"
          />
          <div
            role="listbox"
            className="absolute right-0 top-11 z-50 w-[210px] overflow-hidden rounded-2xl border border-white/10 bg-[#070d24] p-1 shadow-2xl"
          >
            {LANGS.map((item) => (
              <button
                key={item.code}
                type="button"
                role="option"
                aria-selected={item.code === lang}
                onClick={() => {
                  setLang(item.code);
                  setOpen(false);
                }}
                className={cn(
                  "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] transition",
                  item.code === lang
                    ? "bg-cyan-400/15 text-cyan-200"
                    : "text-slate-300 hover:bg-white/[0.05] hover:text-white",
                )}
              >
                <span aria-hidden="true">{item.flag}</span>
                <span className="flex-1">{item.label}</span>
                {item.code === lang && <CheckCheck className="h-3.5 w-3.5" />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export { LanguageSwitcher };

export default function AppShell({ children }) {
  const { user, logout } = useAuth();
  const { unread, unreadItems, flash, dismissFlash, markAllRead, markRead } = useAnnouncements();
  const { name, photo, avatarColor, profile } = useMyProfile();
  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const { promptInstall } = useInstallPrompt();
  const [installLang] = useLang();
  // ❓ 사용법 — 어느 화면을 보고 있어도 그 화면의 순서를 바로 볼 수 있게 경로로 안내를 고른다.
  const usagePathname = useRouterState({ select: (state) => state.location.pathname });
  // 게임·방탈출·중계처럼 화면을 바로 써야 하는 곳은 새 공지 배너를 본문 흐름 안에 둔다(HUD를 가리지 않게).
  // 나머지 화면은 헤더 아래 고정 토스트로 띄워 공지가 늦게 떠도 내용이 밀리지 않게 한다.
  const flashInFlow = /^\/(korean-battle|english-battle)\/[^/]+|^\/(escape|broadcast|studio|rental|rooms)(\/|$)/.test(usagePathname || "");

  // 공지·대회 시작 알림 엔진: 화면을 열어 둔 동안 실시간으로 알림을 울린다.
  useNotifyEngine();

  // 공용 설치 안내(InstallUX)를 먼저 쓴다: 설치창이 있으면 그 창을, 없으면 그 브라우저에
  // 맞는 안내를 띄우고, 수락 뒤에는 "설치 중" → "설치 완료"까지 보여 준다.
  // (InstallUX 를 못 불러온 경우에만 예전 안내 모달로 넘어간다.)
  const handleInstall = async () => {
    if (startInstall(installLang)) return;
    const accepted = await promptInstall();
    if (!accepted) setGuideOpen(true);
  };

  return (
    <div className="min-h-screen">
      <aside
        translate="no"
        className="notranslate fixed left-0 top-0 z-40 hidden h-screen w-[258px] flex-col border-r border-white/10 bg-[#050a1c]/85 px-4 py-6 backdrop-blur-xl lg:flex"
      >
        <Brand />
        <div className="mt-7 flex-1 overflow-y-auto pr-1">
          <p className="mb-3 px-3 font-display text-[9px] uppercase tracking-[0.3em] text-slate-600">Arena</p>
          <NavList unread={unread} isAdmin={user?.role === "admin"} hasUser={Boolean(user)} />
        </div>
                {user ? (
          <PlayerCard name={name} photo={photo} color={avatarColor} team={profile?.team} />
        ) : (
          // 비로그인 방문자: 프로필 대신 로그인 카드. 언제든 3초 로그인으로 기록을 남길 수 있다.
          <a
            href={appPath("/login")}
            className="mb-2 flex w-full items-center gap-2.5 rounded-xl border border-cyan-400/30 bg-cyan-400/10 p-2.5 text-left transition hover:bg-cyan-400/20"
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-cyan-400/20 text-base">🔑</span>
            <span className="min-w-0 leading-tight">
              <span className="block text-xs font-semibold text-white">로그인</span>
              <span className="block truncate text-[10px] text-slate-400">기록 저장 · 랭킹 · 매치룸</span>
            </span>
          </a>
        )}
        <InstallAppButton className="mb-2" onInstall={handleInstall} />
        <SideFooter />
      </aside>

      <div className="lg:pl-[258px]">
        <header
          translate="no"
          className="notranslate sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-white/10 bg-[#060b1e]/80 px-3 backdrop-blur-xl sm:gap-3 sm:px-4 lg:px-8"
        >
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 text-slate-300 transition hover:border-cyan-400/40 hover:text-cyan-300 lg:hidden"
                aria-label="메뉴 열기"
              >
                <Menu className="h-4 w-4" />
              </button>
            </SheetTrigger>
            <SheetContent side="left" className="flex w-[272px] flex-col border-white/10 bg-[#050a1c] px-4 py-6">
              <SheetTitle className="sr-only">아레나 메뉴</SheetTitle>
              <Brand />
              <div className="mt-6 flex-1 overflow-y-auto pr-1">
                <NavList onNavigate={() => setMenuOpen(false)} unread={unread} isAdmin={user?.role === "admin"} hasUser={Boolean(user)} />
              </div>
              <InstallAppButton onDone={() => setMenuOpen(false)} onInstall={handleInstall} />
              <ForResearchersLink className="mt-2 px-1" />
              <LegalLinks className="mt-1 px-1" />
            </SheetContent>
          </Sheet>

          <div className="hidden items-center gap-2 text-xs text-slate-500 sm:flex">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
            <span className="font-display tracking-[0.18em]">ARENA ONLINE</span>
          </div>

          {/* 2026-12-28 header-fit: 360·390px 에서 오른쪽 묶음이 넘쳐 '🔑 로그인' 이 화면 밖으로 잘리던 버그 수리
              — 모바일 간격을 줄이고(gap-1) 로그인 버튼 줄바꿈 금지(whitespace-nowrap)·축소 금지(shrink-0) */}
          <div className="ml-auto flex min-w-0 shrink-0 items-center gap-1 sm:gap-3">
            {/* 🎵 배경음악 ON/OFF — 모든 게임 공통 · localStorage(bl_bgm_v1) 기억 */}
            <BgmToggle />
            {/* ❓ 사용법: 지금 화면에 맞는 3~5단계 안내 + 카톡 문구 복사.
                화면 안에 이미 자기 [❓ 사용법] 버튼이 있는 곳(관리자·방탈출·대여·교사)에서는 겹치지 않게 숨긴다. */}
            {hasPageGuide(usagePathname) ? null : (
              <UsageGuideButton
                guideId={guideIdForPath(usagePathname)}
                showLabel={false}
                testId="shell-usage-guide"
                title="사용법 보기"
              />
            )}
            <LanguageSwitcher />
            {/* 🔔 공지 알림: 안 읽은 공지 수 배지 + 최근 안 읽은 공지 드롭다운 */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setBellOpen((open) => !open)}
                aria-label="공지 알림"
                aria-expanded={bellOpen}
                className="relative grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-slate-300 transition hover:border-cyan-400/40 hover:text-cyan-300"
              >
                <Bell className="h-4 w-4" />
                {unread > 0 && (
                  <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 font-display text-[9px] font-bold leading-none text-white ring-2 ring-[#060b1e]">
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
              </button>
              {bellOpen && (
                <>
                  <button
                    type="button"
                    aria-label="알림 닫기"
                    onClick={() => setBellOpen(false)}
                    className="fixed inset-0 z-40 cursor-default"
                  />
                  <div className="fixed left-1/2 top-[4.2rem] z-50 max-h-[calc(100vh-5.5rem)] w-[min(94vw,360px)] -translate-x-1/2 overflow-y-auto rounded-2xl border border-white/10 bg-[#070d24] shadow-2xl sm:absolute sm:left-auto sm:right-0 sm:top-11 sm:translate-x-0">
                    <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2.5">
                      <p className="font-display text-[10px] font-semibold uppercase tracking-[0.16em] text-white">
                        공지 알림 {unread > 0 ? `· ${unread}` : ""}
                      </p>
                      {unread > 0 ? (
                        <button
                          type="button"
                          onClick={() => markAllRead()}
                          className="inline-flex items-center gap-1 text-[10px] font-medium text-cyan-300 transition hover:text-cyan-200"
                        >
                          <CheckCheck className="h-3 w-3" /> 모두 읽음
                        </button>
                      ) : (
                        <span className="text-[10px] text-slate-500">모두 읽음</span>
                      )}
                    </div>
                    <div className="max-h-[220px] overflow-y-auto">
                      {unreadItems.length === 0 ? (
                        <p className="px-3.5 py-7 text-center text-[11px] text-slate-500">새로 올라온 공지가 없습니다.</p>
                      ) : (
                        unreadItems.slice(0, 6).map((item) => (
                          <Link
                            key={item.id}
                            to="/announcements/$announcementId"
                            params={{ announcementId: item.id }}
                            onClick={() => {
                              setBellOpen(false);
                              markRead(item.id).catch(() => {});
                            }}
                            className="flex items-start gap-2 border-b border-white/5 px-3.5 py-2.5 transition last:border-0 hover:bg-white/[0.04]"
                          >
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[12px] font-medium text-slate-100">{item.title}</span>
                              <span className="mt-0.5 block text-[10px] text-slate-500">
                                {item.published_at || item.created_date
                                  ? new Date(item.published_at || item.created_date).toLocaleDateString(localeOf(), {
                                      timeZone: "Asia/Seoul",
                                    })
                                  : "새 공지"}
                              </span>
                            </span>
                          </Link>
                        ))
                      )}
                    </div>
                    <NotificationSettings />
                    <Link
                      to="/announcements"
                      onClick={() => setBellOpen(false)}
                      className="block bg-white/[0.03] px-3.5 py-2.5 text-center text-[11px] font-medium text-cyan-300 transition hover:bg-white/[0.06]"
                    >
                      공지사항 전체 보기
                    </Link>
                  </div>
                </>
              )}
            </div>
            <InstallIconButton className="lg:hidden" onInstall={handleInstall} />
            {user ? (
              <>
                <div className="flex items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.04] py-1 pl-1 pr-3">
                  <ProfileAvatar
                    name={name}
                    photo={photo}
                    color={avatarColor}
                    className="h-7 w-7"
                    textClassName="text-[11px]"
                  />
                  <div className="hidden leading-tight sm:block">
                    <p data-no-i18n className="text-xs font-medium text-slate-100">{name}</p>
                    <p className="text-[10px] text-slate-500">{user?.role === "admin" ? "HOST" : "PLAYER"}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => logout()}
                  className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-slate-400 transition hover:border-rose-400/40 hover:text-rose-300"
                  aria-label="로그아웃"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              // 비로그인 방문자: 헤더 오른쪽에 로그인 버튼만 둔다(로그인 창을 강제하지 않는다).
              <a
                href={appPath("/login")}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-cyan-400 px-2.5 font-display text-[11px] font-bold text-[#04101a] transition hover:bg-cyan-300 sm:px-3"
                data-testid="header-login-btn"
              >
                🔑 로그인
              </a>
            )}
          </div>
        </header>

        {/* 새 공지 알림 — 게임·방탈출·중계처럼 화면을 바로 써야 하는 곳은 본문 흐름 안에 한 줄로,
            그 밖의 화면은 헤더 아래 고정 토스트로 띄운다(공지가 늦게 삽입돼도 제목·탭이 수직으로 밀리지 않게). */}
        {flash && (
          <div
            className={
              flashInFlow
                ? "px-4 pt-3 lg:px-8"
                : "pointer-events-none fixed inset-x-0 top-[72px] z-40 px-4 lg:left-[258px] lg:right-0 lg:px-8"
            }
            data-flash-banner
          >
            <div
              className={`mx-auto flex max-w-[720px] items-center gap-2 rounded-xl border border-cyan-400/40 bg-[#071026]/95 px-3.5 py-2 shadow-xl ${flashInFlow ? "" : "pointer-events-auto"}`}
            >
              <span className="animate-pulse text-sm" aria-hidden="true">
                📢
              </span>
              <Link
                to="/announcements/$announcementId"
                params={{ announcementId: flash.id }}
                onClick={() => dismissFlash()}
                className="min-w-0 flex-1 truncate text-[12px] font-medium text-white hover:text-cyan-200"
              >
                새 공지: {flash.title}
              </Link>
              <Link
                to="/announcements/$announcementId"
                params={{ announcementId: flash.id }}
                onClick={() => dismissFlash()}
                className="shrink-0 rounded-full bg-cyan-400 px-2 py-0.5 font-display text-[9px] font-bold text-[#04101a]"
              >
                바로 보기
              </Link>
              <button
                type="button"
                onClick={() => dismissFlash()}
                aria-label="알림 닫기"
                className="shrink-0 rounded-full px-1 text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        <main
          translate="no"
          className="notranslate mx-auto w-full max-w-[1360px] px-4 py-6 lg:px-8 lg:py-9"
        >
          {children}
        </main>

        {/* 📞 사이트 공통 하단 푸터 — 문의 전화·메일 + 배움누리 · 코리언클릭 국제교육원
            · 오른쪽 아래 떠 있는 AI 도우미 버튼(44px)을 피해 아래 여백을 넉넉히 둔다. */}
        <footer
          className="mx-auto w-full max-w-[1360px] px-4 pb-24 lg:px-8 lg:pb-16"
          data-site-footer
        >
          <div className="flex flex-col gap-1.5 border-t border-white/10 pt-5 text-[11px] leading-relaxed text-slate-400 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-6">
            <p className="font-semibold text-slate-300">배움누리 · 코리언클릭 국제교육원</p>
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="whitespace-nowrap">
                문의 전화{" "}
                <a
                  href="tel:+821033378858"
                  className="font-semibold text-cyan-300 underline-offset-2 transition hover:text-cyan-200 hover:underline"
                >
                  010-3337-8858
                </a>
              </span>
              <span className="whitespace-nowrap">
                문의 메일{" "}
                <a
                  href="mailto:henry88587113@gmail.com"
                  className="font-semibold text-cyan-300 underline-offset-2 transition hover:text-cyan-200 hover:underline"
                >
                  henry88587113@gmail.com
                </a>
              </span>
            </p>
          </div>
        </footer>
      </div>

      {/* Layout root: portaled to <body>, so closing the drawer never removes it. */}
      <InstallGuideDialog open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}


// 사이트 공통 가로 띠 배너(PC·모바일 반응형). 관리자 모드에서 배너마다 고른 노출 위치로
// 홈·매치룸(대기/결과)·랭킹·커뮤니티에 깔린다. 그 위치에 켜진 배너가 0개면 아무것도 그리지 않는다.
function AdBanner({ ad }) {
  const accent = ad.accent || "#22d3ee";
  const initial = (ad.brand || "B").trim().slice(0, 1).toUpperCase();

  // 이미지 배너: 이미지 안에 로고와 문구가 이미 들어 있으므로 납작하게 잘라 덮지 않고
  // 원본 비율 그대로(잘림 0%)를 카드 안에 놓고, 아래에 작은 스폰서 표시만 붙인다.
  if (ad.image) {
    const body = (
      <>
        <span className="relative block w-full bg-[#060b1c]">
          <img
            src={ad.image}
            alt={ad.headline || ad.brand || "광고 배너"}
            loading="lazy"
            className="block h-auto w-full object-contain"
          />
        </span>
        <span className="flex items-center justify-between gap-2 px-3 py-2">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="rounded-[4px] border border-white/25 px-1 font-display text-[8px] uppercase leading-[13px] tracking-[0.14em] text-white/55">
              AD
            </span>
            <span className="truncate font-display text-[10px] uppercase tracking-[0.16em]" style={{ color: accent }}>
              {ad.brand || "SPONSOR"}
            </span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-[10.5px] text-cyan-300/80">
            {ad.link ? "자세히 보기" : "공식 스폰서"}
            {ad.link && <ArrowUpRight className="h-3 w-3" />}
          </span>
        </span>
      </>
    );
    const shell =
      "flex min-w-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#060b1c] transition";
    if (!ad.link) {
      return (
        <div className={shell} data-ad-item>
          {body}
        </div>
      );
    }
    return (
      <a
        href={ad.link}
        target="_blank"
        rel="noopener noreferrer"
        className={shell + " hover:border-cyan-400/40"}
        data-ad-item
      >
        {body}
      </a>
    );
  }

  const content = (
    <>
      <span className="relative flex min-w-0 flex-1 items-center gap-2.5">
        <span
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl font-display text-[13px] font-bold text-[#050a1c]"
          style={{ background: accent }}
        >
          {initial}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="rounded-[4px] border border-white/25 px-1 font-display text-[8px] uppercase leading-[13px] tracking-[0.14em] text-white/55">
              AD
            </span>
            <span className="truncate font-display text-[9.5px] uppercase tracking-[0.16em]" style={{ color: accent }}>
              {ad.brand || "SPONSOR"}
            </span>
          </span>
          <span className="mt-0.5 block truncate text-[12.5px] font-semibold text-white sm:text-[13px]">
            {ad.headline || ad.subcopy || "배너"}
          </span>
          {ad.headline && ad.subcopy && (
            <span className="mt-0.5 hidden truncate text-[11px] text-slate-300/80 sm:block">{ad.subcopy}</span>
          )}
        </span>
        {ad.link && <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-white/70" />}
      </span>
    </>
  );

  const className =
    "relative flex h-[62px] min-w-0 items-center overflow-hidden rounded-2xl border border-white/10 px-3 transition sm:h-[74px]";
  const style = {
    background: "radial-gradient(circle at 6% 12%, " + accent + "30, transparent 60%), rgba(255,255,255,0.025)",
  };

  if (!ad.link) {
    return (
      <div className={className} style={style} data-ad-item>
        {content}
      </div>
    );
  }
  return (
    <a
      href={ad.link}
      target="_blank"
      rel="noopener noreferrer"
      className={className + " hover:border-cyan-400/40 hover:bg-white/[0.03]"}
      style={style}
      data-ad-item
    >
      {content}
    </a>
  );
}

export function AdBannerSlot({ placement = "home", className = "" }) {
  const [ads, setAds] = useState([]);
  // 언어 선택기를 바꾸면 같은 자리의 배너가 그 나라 언어 이미지·문구로 즉시 바뀐다.
  const [lang] = useLang();

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const page = await base44.entities.BroadcastConfig.list({ limit: 1 });
        const config = page?.items?.[0] || null;
        if (alive) setAds(adsFor(config, placement, lang));
      } catch {
        if (alive) setAds([]);
      }
    };
    load();
    let unsubscribe = () => {};
    try {
      unsubscribe = base44.entities.BroadcastConfig.subscribe(() => load());
    } catch {
      unsubscribe = () => {};
    }
    return () => {
      alive = false;
      try {
        unsubscribe?.();
      } catch {
        /* 구독 해제 실패는 화면과 무관하다 */
      }
    };
  }, [placement, lang]);

  if (!ads.length) return null;

  return (
    <section aria-label="광고 배너" data-ad-placement={placement} className={className}>
      <div className={"grid gap-2 " + (ads.length > 1 ? "sm:grid-cols-2 " : "") + (ads.length > 2 ? "lg:grid-cols-3" : "")}>
        {ads.map((ad, index) => (
          <AdBanner key={ad.brand + "-" + ad.headline + "-" + index} ad={ad} />
        ))}
      </div>
    </section>
  );
}
