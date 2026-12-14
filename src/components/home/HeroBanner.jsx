import { Link } from "@tanstack/react-router";
import { Gamepad2, Radio, Swords, Trophy } from "lucide-react";
import { Image } from "@/components/ui/image";
import ShareButton from "@/components/share/ShareButton";
import { useAuth } from "@/lib/AuthContext";

const HERO_IMAGE =
  "https://base44.app/api/apps/6b1145ffc3b0a43102d7144f/files/mp/public/6b1145ffc3b0a43102d7144f/708534f077b7357438ff8a5282d4323b_battle-lingo-hero.jpg";

const ACTIONS = [
  { to: "/games", icon: Gamepad2, ko: "솔로 연습" },
  { to: "/rooms", icon: Swords, ko: "매치룸" },
  { to: "/tournaments", icon: Trophy, ko: "토너먼트" },
  { to: "/broadcast", icon: Radio, ko: "라이브 방송", adminOnly: true },
];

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
  const actions = ACTIONS.filter((action) => !action.adminOnly || user?.role === "admin");

  return (
    <section className="overflow-hidden rounded-[28px] border border-white/10 bg-[#050a1c]">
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
          {/* 🔗 공유하기 — 메인에서 가장 눈에 띄는 히어로 바에 둔다 */}
          <ShareButton label="공유하기" tone="solid" size="hero" />
        </div>
      </div>

      {/* Mobile: the artwork stays uncropped, buttons sit below in a 2×2 grid */}
      <div className="lg:hidden">
        <div className="aspect-video w-full">
          <Image
            src={HERO_IMAGE}
            alt="세종대왕이 세계를 제패하다 · BATTLE LINGO"
            className="h-full w-full object-cover object-center"
            fittingType="fill"
          />
        </div>
        <div className="grid grid-cols-2 gap-2 p-3">
          {actions.map((action) => (
            <ActionButton key={action.to} action={action} dense />
          ))}
          {/* 🔗 공유하기 — 모바일은 2×2 그리드 아래 한 줄 전체 */}
          <div className="col-span-2">
            <ShareButton label="공유하기" tone="solid" size="md" className="w-full" />
          </div>
        </div>
      </div>
    </section>
  );
}