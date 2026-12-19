import { ArrowUpRight, Globe2 } from "lucide-react";

/**
 * ThreeDSpotlightSection — 배틀링고(신버전 이식판) 메인의 'PLAY ON 3D · 독도 글로벌 체험관' 배너.
 * 인천공항·제주·부산 3개 출발 코스 → 울릉도 → 독도 최종 행사장까지 미니게임 미션을 깨고
 * 명예 방문 인증서를 받는 3D 독도 체험관으로 새 탭 이동한다.
 */
const HUB_URL = "https://henry88587113-tech.github.io/playon-3d/";

const CHIPS = ["✈️ 인천공항 · 제주 · 부산 3개 코스", "🏝️ 울릉도 → 독도 최종 행사장", "📜 명예 방문 인증서 발급"];

export default function ThreeDSpotlightSection() {
  return (
    <section data-testid="home-3d-section">
      <div className="grid overflow-hidden rounded-[28px] border border-white/10 bg-[#050a1c] shadow-[0_0_40px_-16px_rgba(34,211,238,0.35)] lg:grid-cols-[1.05fr_0.95fr]">
        {/* 왼쪽: 카피 + 버튼 */}
        <div className="flex flex-col justify-center p-6 sm:p-8 lg:p-10">
          <p className="eyebrow flex items-center gap-1.5 text-cyan-300">
            <Globe2 className="h-3.5 w-3.5" /> PLAY ON 3D · LIVE
          </p>
          <h2 className="word-keep mt-2 text-2xl font-semibold text-white sm:text-3xl">
            PLAY ON 3D · 독도 글로벌 체험관
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-400">
            인천공항·제주·부산 3개 출발 코스에서 미니게임 미션을 깨고 울릉도를 거쳐 독도 최종 행사장까지!
            도착하면 명예 방문 인증서를 받고, 기념사진 포토존에서 추억을 남겨요.
          </p>

          <div className="mt-4 flex flex-wrap gap-1.5">
            {CHIPS.map((c) => (
              <span
                key={c}
                className="rounded-md border border-white/10 bg-black/30 px-2 py-1 font-display text-[10px] tracking-[0.06em] text-slate-300"
              >
                {c}
              </span>
            ))}
          </div>

          <div className="mt-6">
            <a
              href={HUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="home-3d-cta"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-5 py-3 text-[13px] font-bold text-slate-950 shadow-[0_0_28px_-8px_rgba(34,211,238,0.9)] transition hover:-translate-y-0.5 hover:brightness-105"
            >
              🏝️ 3D 체험관 열기 →
            </a>
          </div>
        </div>

        {/* 오른쪽: 실제 독도 3D 캡처 */}
        <div className="relative min-h-[220px] sm:min-h-[280px] lg:min-h-[340px]">
          <img
            src={`${import.meta.env.BASE_URL}3d/dokdo-global-venue.jpg`}
            alt="PLAY ON 3D · 독도 글로벌 체험관 — 독도 최종 행사장 3D 화면"
            className="absolute inset-0 h-full w-full object-cover"
            loading="lazy"
            draggable="false"
          />
          <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-2.5 py-1 text-[10.5px] font-black text-white shadow">
            <span className="h-1.5 w-1.5 rounded-full bg-white" /> LIVE
          </span>
        </div>
      </div>
    </section>
  );
}
