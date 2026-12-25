import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { Gamepad2, Radio, Swords, Trophy } from "lucide-react";
import { Image } from "@/components/ui/image";
import ShareButton from "@/components/share/ShareButton";
import { useAuth } from "@/lib/AuthContext";
import { lastPlayLabel, lastPlayRoute, readLastPlay } from "@/lib/lastPlay";
import { roomText } from "@/lib/roomText";
import { useLang } from "@/lib/utils";

const HERO_IMAGE =
  "https://base44.app/api/apps/6b1145ffc3b0a43102d7144f/files/mp/public/6b1145ffc3b0a43102d7144f/708534f077b7357438ff8a5282d4323b_battle-lingo-hero.jpg";

const ACTIONS = [
  { to: "/games", icon: Gamepad2, ko: "솔로 연습" },
  { to: "/rooms", icon: Swords, ko: "매치룸" },
  { to: "/tournaments", icon: Trophy, ko: "토너먼트" },
  { to: "/broadcast", icon: Radio, ko: "라이브 방송", adminOnly: true },
];

// 2026-12-26 🃏 고스톱 첫 3초 룰 — 첫 화면에서 가장 밝고 큰 버튼은 게임 시작 [▶ 바로 한 판] 하나뿐이다.
//   · 마지막으로 고른 언어·종목·난이도(localStorage bl.lastPlay.v1) 그대로 바로 시작한다.
//   · [공유하기]는 조용한 보조 스타일(ghost)로 낮춘다.
const QUICK_PLAY_CLASS =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-200/80 bg-gradient-to-r from-cyan-300 via-cyan-300 to-sky-300 font-display font-extrabold tracking-[0.02em] text-[#04121a] shadow-[0_0_30px_-4px_rgba(34,211,238,0.95)] ring-2 ring-cyan-200/60 transition hover:from-cyan-200 hover:to-sky-200 active:scale-[0.99]";

function ActionButton({ action, dense }) {
  const Icon = action.icon;
  return (
    <Link
      to={action.to}
      className={`group inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-black/50 font-display font-semibold text-white backdrop-blur-md transition hover:border-cyan-400/70 hover:bg-black/65 hover:shadow-[0_0_28px_-6px_rgba(34,211,238,0.85)] ${
        dense ? "px-3 py-2.5 text-xs" : "flex-1 px-4 py-2.5 text-[13px]"
      }`}
    >
      <Icon className="h-4 w-4 text-cyan-300 transition group-hover:text-cyan-200" />
      {action.ko}
    </Link>
  );
}

export default function HeroBanner() {
  const { user } = useAuth();
  const [uiLang] = useLang();
  const last = useMemo(() => readLastPlay(), []);
  const quickRoute = lastPlayRoute(last);
  const actions = ACTIONS.filter((action) => !action.adminOnly || user?.role === "admin");
  const quickLabel = roomText(uiLang, "▶ 바로 한 판");
  const quickHint = roomText(uiLang, "지난번 그대로 · {summary}", { summary: lastPlayLabel(last, uiLang) });
  const shareLabel = roomText(uiLang, "공유하기");

  return (
    <section
      data-testid="home-hero"
      className="overflow-hidden rounded-[28px] border border-white/10 bg-[#050a1c]"
    >
      {/* Desktop: full-width 16:9 key visual with a thin control bar over the bottom edge */}
      <div className="relative hidden lg:block">
        <div className="aspect-video w-full">
          <Image
            src={HERO_IMAGE}
            alt="세종대왕이 세계를 제패하다 · BATTLE LINGO"
            className="h-full w-full object-cover object-center"
            fittingType="fill"
          />
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[11%] bg-gradient-to-t from-[#03060f]/95 via-[#03060f]/60 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex h-[11%] items-center gap-2 px-5">
          {actions.map((action) => (
            <ActionButton key={action.to} action={action} />
          ))}
          {/* ▶ 바로 한 판 — 히어로에서 유일하게 밝은 버튼 */}
          <Link
            to={quickRoute.to}
            params={quickRoute.params}
            search={quickRoute.search}
            data-testid="hero-quick-play-desktop"
            title={quickHint}
            className={`${QUICK_PLAY_CLASS} shrink-0 px-5 py-2.5 text-[13px]`}
          >
            {quickLabel}
          </Link>
          {/* 🔗 공유하기 — 조용한 보조 버튼으로 낮춤 */}
          <ShareButton
            label={shareLabel}
            tone="ghost"
            size="hero"
            dataTestId="hero-share-btn-desktop"
            className="shrink-0 text-slate-300"
          />
        </div>
      </div>

      {/* Mobile: the artwork stays uncropped; [▶ 바로 한 판] is the one bright hero button */}
      <div className="lg:hidden">
        <div className="aspect-video w-full">
          <Image
            src={HERO_IMAGE}
            alt="세종대왕이 세계를 제패하다 · BATTLE LINGO"
            className="h-full w-full object-cover object-center"
            fittingType="fill"
          />
        </div>
        <div className="space-y-2 p-3">
          <Link
            to={quickRoute.to}
            params={quickRoute.params}
            search={quickRoute.search}
            data-testid="hero-quick-play"
            className={`${QUICK_PLAY_CLASS} w-full px-4 py-3.5 text-lg`}
          >
            {quickLabel}
          </Link>
          <p className="text-center text-[11px] text-slate-400" data-testid="hero-quick-hint">
            {quickHint}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {actions.map((action) => (
              <ActionButton key={action.to} action={action} dense />
            ))}
          </div>
          {/* 🔗 공유하기 — 2×2 그리드 아래 조용한 보조 버튼 */}
          <div className="flex justify-center pt-0.5">
            <ShareButton
              label={shareLabel}
              tone="ghost"
              size="sm"
              dataTestId="hero-share-btn"
              className="text-slate-300"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
