import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Sparkles } from "lucide-react";
import { sponsorsOf } from "@/lib/broadcast";
import { useLang } from "@/lib/utils";

// ================================================================
// 16:9 중계 보드 하단 공식 스폰서 배너 바 (가로형)
// ----------------------------------------------------------------
//  · 운영진이 /admin/broadcast 에서 등록한 배너(sponsors)를 그대로 쓴다.
//    → 중계 화면과 같은 데이터라 문구·이미지·링크를 한 곳에서 고치면 즉시 반영된다.
//  · 비로그인 관중에게는 config 가 없으므로 기본 파트너 배너(broadcast.js DEFAULT_SPONSORS)가 나간다.
//  · 등록된 배너가 여러 개면 7초마다 자동 전환하고, 점(●)을 눌러 바로 바꿀 수 있다.
//  · 타사 로고는 쓰지 않는다. 배틀링고 패밀리(배틀링고·영고·말문클릭·플레이온·코리언클릭) 기본값.
// ================================================================

const ROTATE_MS = 7000;

export default function BroadcastSponsorBar({ config, sponsorText = "", className = "" }) {
  const [lang] = useLang();
  const sponsors = useMemo(() => sponsorsOf(config, lang), [config, lang]);
  const total = sponsors.length || 1;
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (total < 2) return undefined;
    const timer = setInterval(() => setIndex((value) => (value + 1) % total), ROTATE_MS);
    return () => clearInterval(timer);
  }, [total]);

  useEffect(() => {
    if (index >= total) setIndex(0);
  }, [index, total]);

  const sponsor = sponsors[index % total] || sponsors[0];
  if (!sponsor) return null;

  const accent = sponsor.accent || "#e6c46a";
  const partnerLine = String(config?.sponsor_text || sponsorText || "BATTLELINGO · YOUNGGO · MALMUNCLICK · PLAYON · KOREANCLICK").trim();

  return (
    <div className={`bt-gold relative flex h-[84px] shrink-0 items-stretch overflow-hidden ${className}`}>
      <div className="pointer-events-none absolute inset-x-20 top-0 h-px bg-gradient-to-r from-transparent via-amber-100/45 to-transparent" />

      {/* 왼쪽 — 무엇을 보여 주는 자리인지 */}
      <div className="relative flex w-[190px] shrink-0 flex-col justify-center gap-1 border-r border-amber-200/20 px-4">
        <p className="font-display text-[11.5px] font-bold uppercase leading-none tracking-[0.22em] text-amber-100/90">공식 스폰서</p>
        <p className="font-display text-[8.5px] uppercase leading-none tracking-[0.26em] text-slate-500">OFFICIAL SPONSORS</p>
        <p data-no-i18n className="mt-0.5 line-clamp-1 font-display text-[9.5px] leading-none tracking-[0.02em] text-amber-100/45">
          {partnerLine}
        </p>
      </div>

      {/* 가운데 — 등록된 스폰서 배너(자동 전환) */}
      <div className="relative flex min-w-0 flex-1 items-center gap-4 px-5">
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: `radial-gradient(circle at 8% 50%, ${accent}26, transparent 58%)` }}
        />
        {sponsor.image ? (
          <img
            src={sponsor.image}
            alt={`${sponsor.brand || "공식 스폰서"} 배너`}
            className="relative h-[64px] w-full object-contain object-left"
          />
        ) : (
          <>
            <span
              className="relative grid h-[52px] w-[52px] shrink-0 place-items-center rounded-xl border border-white/25 font-display text-[25px] font-black text-[#0a0f1e]"
              style={{ backgroundColor: accent, boxShadow: `0 0 46px -12px ${accent}` }}
            >
              {(sponsor.brand || "B").slice(0, 1).toUpperCase()}
            </span>
            <div className="relative min-w-0 flex-1">
              <p data-no-i18n className="truncate font-display text-[26px] font-black leading-none tracking-[0.01em]" style={{ color: accent }}>
                {sponsor.brand || "BATTLE LINGO"}
              </p>
              {sponsor.headline && (
                <p data-no-i18n className="mt-1.5 line-clamp-1 text-[14.5px] font-bold leading-none text-white">
                  {sponsor.headline}
                </p>
              )}
            </div>
            {sponsor.subcopy && (
              <p data-no-i18n className="relative hidden max-w-[420px] shrink-0 truncate text-[12.5px] leading-none text-slate-400 lg:block">
                {sponsor.subcopy}
              </p>
            )}
          </>
        )}
      </div>

      {/* 오른쪽 — 배너 전환 */}
      <div className="relative flex w-[176px] shrink-0 flex-col items-end justify-center gap-1.5 border-l border-amber-200/20 px-4">
        <span className="font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">
          PARTNER <span className="tabular-nums text-amber-100/80">{(index % total) + 1}/{total}</span>
        </span>
        <div className="flex items-center gap-1.5">
          {sponsors.slice(0, 5).map((item, dot) => {
            const active = dot === index % total;
            return (
              <button
                key={`${item.brand || "sponsor"}-${dot}`}
                type="button"
                onClick={() => setIndex(dot)}
                aria-label={`${item.brand || "스폰서"} 배너 보기`}
                className={`h-1.5 rounded-full transition-all ${active ? "w-5 bg-amber-200" : "w-1.5 bg-white/25 hover:bg-white/50"}`}
              />
            );
          })}
        </div>
        {sponsor.link ? (
          <span className="inline-flex items-center gap-1 font-display text-[9.5px] text-amber-200/70">
            <Sparkles className="h-3 w-3" /> 자세히 보기 <ExternalLink className="h-3 w-3" />
          </span>
        ) : (
          <span className="font-display text-[9.5px] uppercase tracking-[0.12em] text-slate-600">BATTLELINGO 2026</span>
        )}
      </div>
    </div>
  );
}

// 오른쪽 사이드바 전용 — "공식 스폰서" 카드(세로형). 같은 배너 데이터를 8초마다 돌린다.
export function SponsorCard({ config, className = "" }) {
  const [lang] = useLang();
  const sponsors = useMemo(() => sponsorsOf(config, lang), [config, lang]);
  const total = sponsors.length || 1;
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (total < 2) return undefined;
    const timer = setInterval(() => setIndex((value) => (value + 1) % total), 8000);
    return () => clearInterval(timer);
  }, [total]);

  useEffect(() => {
    if (index >= total) setIndex(0);
  }, [index, total]);

  const sponsor = sponsors[index % total] || sponsors[0];
  if (!sponsor) return null;
  const accent = sponsor.accent || "#e6c46a";

  return (
    <div className={`bt-gold relative flex h-[168px] shrink-0 flex-col overflow-hidden p-2.5 ${className}`}>
      <div className="flex shrink-0 items-center justify-between">
        <div>
          <p className="font-display text-[10.5px] font-bold uppercase leading-none tracking-[0.18em] text-amber-100/90">공식 스폰서</p>
          <p className="mt-0.5 font-display text-[7.5px] uppercase leading-none tracking-[0.24em] text-slate-500">Official Sponsors</p>
        </div>
        <span className="font-display text-[9.5px] tabular-nums text-slate-400">
          {(index % total) + 1}/{total}
        </span>
      </div>

      <div className="relative mt-1.5 flex min-h-0 flex-1 items-center overflow-hidden rounded-xl border border-amber-200/25 bg-[linear-gradient(150deg,#0a1226,#050a18)] px-2.5">
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: `radial-gradient(circle at 18% 30%, ${accent}2e, transparent 64%)` }}
        />
        <div className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-amber-200/60 to-transparent" />
        {sponsor.image ? (
          <img src={sponsor.image} alt={`${sponsor.brand || "공식 스폰서"} 배너`} className="relative max-h-full w-full object-contain p-1" />
        ) : (
          <div className="relative flex min-w-0 items-center gap-2.5">
            <span
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/20 font-display text-[16px] font-black text-[#0a0f1e]"
              style={{ backgroundColor: accent, boxShadow: `0 0 34px -10px ${accent}` }}
            >
              {(sponsor.brand || "B").slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p data-no-i18n className="truncate font-display text-[15px] font-black leading-none" style={{ color: accent }}>
                {sponsor.brand || "BATTLE LINGO"}
              </p>
              {sponsor.headline && (
                <p data-no-i18n className="mt-1 line-clamp-2 text-[10.5px] font-semibold leading-snug text-white">
                  {sponsor.headline}
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="mt-1.5 flex shrink-0 items-center gap-1">
        {sponsors.slice(0, 5).map((item, dot) => {
          const active = dot === index % total;
          return (
            <button
              key={`${item.brand || "sponsor"}-${dot}`}
              type="button"
              onClick={() => setIndex(dot)}
              className={`min-w-0 flex-1 truncate rounded border px-1 py-0.5 font-display text-[8px] uppercase tracking-[0.04em] transition ${
                active ? "border-amber-200/60 bg-amber-200/15 text-amber-100" : "border-white/10 bg-white/[0.03] text-slate-500 hover:text-slate-300"
              }`}
            >
              {(item.brand || "SPONSOR").slice(0, 6)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
