import { useEffect, useState } from "react";
import { BarChart3, ChevronLeft, ChevronRight, ExternalLink, QrCode, Trophy, Users } from "lucide-react";

// 관리자 모드에서 등록한 공식 스폰서 배너를 8초마다 자동 전환하며 보여 준다.
// 이미지 배너가 있으면 이미지를, 없으면 브랜드 컬러 기반 카드를 그린다.
function SponsorCard({ sponsors }) {
  const [index, setIndex] = useState(0);
  const total = sponsors.length || 1;
  const sponsor = sponsors[index % total] || sponsors[0];

  useEffect(() => {
    if (total < 2) return undefined;
    const timer = setInterval(() => setIndex((value) => (value + 1) % total), 8000);
    return () => clearInterval(timer);
  }, [total]);

  // 배너가 삭제되어 목록이 줄어도 범위를 벗어난 인덱스에 머물지 않는다.
  useEffect(() => {
    if (index >= total) setIndex(0);
  }, [index, total]);

  if (!sponsor) return null;
  const accent = sponsor.accent || "#22d3ee";

  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-white/10 bg-[rgba(10,18,40,0.85)] p-3">
      <div className="flex shrink-0 items-center justify-between">
        <p className="font-display text-[13px] font-semibold uppercase tracking-[0.18em] text-slate-400">공식 스폰서</p>
        <div className="flex items-center gap-1 text-slate-400">
          <button
            type="button"
            onClick={() => setIndex((value) => (value - 1 + total) % total)}
            aria-label="이전 스폰서"
            className="grid h-6 w-6 place-items-center rounded border border-white/12 transition hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="font-display text-[12px] tabular-nums">
            {index + 1} / {total}
          </span>
          <button
            type="button"
            onClick={() => setIndex((value) => (value + 1) % total)}
            aria-label="다음 스폰서"
            className="grid h-6 w-6 place-items-center rounded border border-white/12 transition hover:text-white"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div
        className="relative mt-2 flex min-h-0 flex-1 items-center justify-center gap-5 overflow-hidden rounded-xl border border-white/10"
        style={{
          background: `radial-gradient(circle at 26% 16%, ${accent}33, transparent 60%), linear-gradient(145deg, #101a35, #070d20 62%, #050a18)`,
        }}
      >
        <div
          className="pointer-events-none absolute inset-x-4 bottom-0 h-28 opacity-50"
          style={{ background: `radial-gradient(ellipse at bottom, ${accent}55, transparent 72%)` }}
        />

        {sponsor.image && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-60 blur-2xl"
            style={{ backgroundImage: `url(${sponsor.image})`, backgroundSize: "cover", backgroundPosition: "center" }}
          />
        )}

        {sponsor.image ? (
          <img
            src={sponsor.image}
            alt={`${sponsor.brand || "공식 스폰서"} 배너`}
            className="relative h-full w-full object-contain"
          />
        ) : (
          <>
            <div className="relative h-[190px] w-[98px] shrink-0 rounded-[16px] border border-white/25 bg-black/45 p-1.5 shadow-[0_18px_40px_-18px_rgba(0,0,0,0.9)]">
              <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 rounded-[11px] border border-white/10 bg-gradient-to-b from-white/[0.12] to-white/[0.02] px-2 text-center">
                <span className="text-[10px] tracking-[0.14em] text-white/55">국내 No.1</span>
                <span className="text-[12px] font-semibold leading-tight text-white">한국어 학습 앱</span>
                <span
                  className="mt-1 grid h-11 w-11 place-items-center rounded-xl font-display text-[24px] font-bold text-[#050a1c]"
                  style={{ backgroundColor: accent, boxShadow: `0 0 30px -8px ${accent}` }}
                >
                  {(sponsor.brand || "B").slice(0, 1).toUpperCase()}
                </span>
              </div>
              <span className="absolute left-1/2 top-2 h-1 w-7 -translate-x-1/2 rounded-full bg-white/25" />
            </div>

            <div className="relative min-w-0 max-w-[46%]">
              <p className="font-display text-[22px] font-bold leading-tight" style={{ color: accent }}>
                {sponsor.brand}
              </p>
              <p className="mt-1 text-[12px] leading-snug text-white/60">KOREAN LEARNING APP</p>
            </div>
          </>
        )}

        {sponsor.link && (
          <a
            href={sponsor.link}
            target="_blank"
            rel="noreferrer"
            aria-label={`${sponsor.brand || "공식 스폰서"} 홈페이지 열기`}
            className="absolute inset-0"
          />
        )}
      </div>

      <div className="mt-2 shrink-0">
        {sponsor.image && sponsor.brand && (
          <p className="font-display text-[12px] font-bold tracking-[0.16em]" style={{ color: accent }}>
            {sponsor.brand}
          </p>
        )}
        {!sponsor.image && (
          <p className="line-clamp-2 text-[20px] font-bold leading-snug text-white">{sponsor.headline}</p>
        )}
        <div className="mt-1 flex items-end justify-between gap-2">
          {!sponsor.image && <p className="line-clamp-2 text-[12px] text-slate-400">{sponsor.subcopy}</p>}
          {sponsor.link && (
            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-cyan-300/80">
              자세히 보기 <ExternalLink className="h-3 w-3" />
            </span>
          )}
        </div>
      </div>

      <div className="mt-1.5 flex shrink-0 justify-center gap-1.5">
        {Array.from({ length: total }).map((_, dot) => (
          <span
            key={dot}
            className={`h-1.5 w-1.5 rounded-full ${dot === index % total ? "bg-cyan-300" : "bg-white/20"}`}
          />
        ))}
      </div>
    </div>
  );
}

// 관중 QR: 항상 현재 사이트 메인(예: https://battle-lingo-arena.base44.app)을 가리킨다.
function QrCard({ siteUrl }) {
  const src = siteUrl
    ? `https://api.qrserver.com/v1/create-qr-code/?size=192x192&bgcolor=ffffff&color=050a1c&ecc=M&data=${encodeURIComponent(siteUrl)}`
    : "";
  return (
    <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-white/10 bg-[rgba(10,18,40,0.85)] p-3">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <Users className="h-4 w-4 text-cyan-300" />
          <p className="text-[15px] font-bold leading-snug text-white">관중도 함께 풀어보세요!</p>
        </div>
        <p className="mt-1 line-clamp-2 text-[12px] leading-snug text-slate-400">
          지금 QR로 접속해 배틀링고에서 함께 즐겨보세요!
        </p>
        {siteUrl && (
          <p className="mt-1 truncate font-display text-[10px] tracking-[0.04em] text-cyan-300/70">{siteUrl}</p>
        )}
      </div>
      {src ? (
        <img src={src} alt="배틀링고 접속 QR" className="h-24 w-24 shrink-0 rounded-lg border border-cyan-400/40 bg-white p-1" />
      ) : (
        <span className="grid h-24 w-24 shrink-0 place-items-center rounded-lg border border-cyan-400/40 text-slate-600">
          <QrCode className="h-8 w-8" />
        </span>
      )}
    </div>
  );
}

function RateRow({ label, value, tone }) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <span className="text-[14px] text-slate-400">{label}</span>
        <span className="font-display text-[16px] font-bold tabular-nums text-white">{value}%</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

export default function BroadcastSidebar({ model, siteUrl }) {
  const hasResponses = (model.audience?.responses || 0) > 0;
  const audience = model.audience;
  const stage = model.stage.endsWith("전") ? model.stage : `${model.stage}전`;

  return (
    <div className="flex min-h-0 flex-col gap-2.5">
      <SponsorCard sponsors={model.sponsors} />

      {model.tournament && (
        <div className="shrink-0 rounded-2xl border border-amber-400/20 bg-[rgba(10,18,40,0.85)] p-3">
          <div className="flex items-center gap-1.5 font-display text-[13px] font-semibold uppercase tracking-[0.16em] text-amber-300">
            <Trophy className="h-5 w-5" /> 대회 정보
          </div>
          <p className="mt-2 line-clamp-1 text-[16px] font-bold leading-snug text-white">{model.tournament.name}</p>
          <p className="mt-1 line-clamp-1 text-[16px] font-bold leading-snug text-white">{stage}</p>
        </div>
      )}

      <QrCard siteUrl={siteUrl} />

      {hasResponses && (
        <div className="relative shrink-0 rounded-2xl border border-white/10 bg-[rgba(10,18,40,0.85)] p-3">
          <div className="flex items-center gap-1.5 font-display text-[13px] font-semibold uppercase tracking-[0.16em] text-slate-400">
            <BarChart3 className="h-4 w-4 text-violet-300" /> 실시간 관중 정답률
          </div>
          <div className="mt-2.5 space-y-2.5">
            <RateRow label="RED 응원석" value={audience.red} tone="bg-rose-400" />
            <RateRow label="BLUE 응원석" value={audience.blue} tone="bg-cyan-400" />
            <RateRow label="전체 관중 정답률" value={audience.total} tone="bg-violet-400" />
          </div>
        </div>
      )}
    </div>
  );
}
