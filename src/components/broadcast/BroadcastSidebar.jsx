import { useEffect, useState } from "react";
import { BarChart3, ChevronLeft, ChevronRight, ExternalLink, QrCode, Sparkles, Trophy, Users } from "lucide-react";
import AudienceQrModal, { qrImageUrl } from "./AudienceQr";

// 관리자 모드에서 등록한 공식 스폰서 배너를 8초마다 자동 전환하며 보여 준다.
// 등록된 배너만 나가고(없으면 BattleLingo 자체 배너), 타사 로고는 쓰지 않는다.
function SponsorPanel({ sponsors }) {
  const [index, setIndex] = useState(0);
  const total = sponsors.length || 1;
  const sponsor = sponsors[index % total] || sponsors[0];

  useEffect(() => {
    if (total < 2) return undefined;
    const timer = setInterval(() => setIndex((value) => (value + 1) % total), 8000);
    return () => clearInterval(timer);
  }, [total]);

  useEffect(() => {
    if (index >= total) setIndex(0);
  }, [index, total]);

  if (!sponsor) return null;
  const accent = sponsor.accent || "#e6c46a";

  return (
    <div className="bt-gold flex min-h-0 flex-1 flex-col overflow-hidden p-3">
      <div className="flex shrink-0 items-center justify-between">
        <div>
          <p className="font-display text-[12px] font-semibold uppercase tracking-[0.22em] text-amber-100/90">OFFICIAL SPONSOR</p>
          <p className="font-display text-[9px] uppercase tracking-[0.24em] text-slate-500">OFFICIAL SPONSORS</p>
        </div>
        <div className="flex items-center gap-1 text-slate-400">
          <button
            type="button"
            onClick={() => setIndex((value) => (value - 1 + total) % total)}
            aria-label="이전 스폰서"
            className="grid h-6 w-6 place-items-center rounded border border-amber-200/25 transition hover:border-amber-200/70 hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="font-display text-[11px] tabular-nums">
            {index + 1} / {total}
          </span>
          <button
            type="button"
            onClick={() => setIndex((value) => (value + 1) % total)}
            aria-label="다음 스폰서"
            className="grid h-6 w-6 place-items-center rounded border border-amber-200/25 transition hover:border-amber-200/70 hover:text-white"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="relative mt-2 flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-xl border border-amber-200/25 bg-[linear-gradient(150deg,#0a1226,#050a18)]">
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: `radial-gradient(circle at 50% 22%, ${accent}2e, transparent 62%)` }}
        />
        <div className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-amber-200/60 to-transparent" />

        {sponsor.image ? (
          <img src={sponsor.image} alt={`${sponsor.brand || "공식 스폰서"} 배너`} className="relative max-h-full w-full object-contain p-2" />
        ) : (
          <div className="relative flex h-full w-full flex-col items-center justify-center gap-2.5 px-5 text-center">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 grid place-items-center font-display text-[190px] font-black leading-none text-white/[0.035]"
            >
              {(sponsor.brand || "B").slice(0, 1).toUpperCase()}
            </span>
            <span className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between font-display text-[8.5px] uppercase tracking-[0.26em] text-amber-100/40">
              <span>Official Partner</span>
              <span>2026</span>
            </span>

            <span
              className="relative grid h-16 w-16 place-items-center rounded-2xl border border-white/20 font-display text-[26px] font-black text-[#0a0f1e]"
              style={{ backgroundColor: accent, boxShadow: `0 0 52px -12px ${accent}` }}
            >
              {(sponsor.brand || "B").slice(0, 1).toUpperCase()}
            </span>
            <p data-no-i18n className="relative font-display text-[26px] font-black leading-tight tracking-[0.02em]" style={{ color: accent }}>
              {sponsor.brand || "BATTLE LINGO"}
            </p>
            {sponsor.headline && (
              <p data-no-i18n className="relative line-clamp-2 text-[15px] font-bold leading-snug text-white">
                {sponsor.headline}
              </p>
            )}
            {sponsor.subcopy && <p data-no-i18n className="relative line-clamp-2 text-[12px] leading-snug text-slate-400">{sponsor.subcopy}</p>}
            <span className="relative mt-1 inline-flex items-center gap-1 rounded-full border border-amber-200/30 bg-black/35 px-3 py-1 font-display text-[9px] uppercase tracking-[0.2em] text-amber-100/70">
              BATTLELINGO Official
            </span>
          </div>
        )}

        {sponsor.link && (
          <a href={sponsor.link} target="_blank" rel="noreferrer" aria-label={`${sponsor.brand || "공식 스폰서"} 열기`} className="absolute inset-0" />
        )}
      </div>

      {/* 2026-12-31 (뮤즈 재검수 #2): 스폰서 탭 칩 5개를 같은 폭(flex-1)으로 나누다 보니
          "BATTLE LINGO" · "코리언클릭 국제교육원" 이 "BATTLE ..." 로 말줄임됐다(1280×937 실측 83px→63px).
          이제 이름 대신 점(dot) 표시로 바꾸고, 지금 스폰서 이름은 폭이 충분한 한 줄에 말줄임 없이 보여 준다. */}
      <div className="mt-2 flex shrink-0 items-center gap-1.5">
        <div className="flex shrink-0 items-center" role="tablist" aria-label="스폰서 선택">
          {sponsors.slice(0, 5).map((item, dot) => {
            const active = dot === index % total;
            const brand = item.brand || "SPONSOR";
            return (
              <button
                key={`${brand}-${dot}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`${brand} 보기`}
                title={brand}
                data-testid={`sponsor-dot-${dot}`}
                onClick={() => setIndex(dot)}
                className="grid h-5 w-5 place-items-center rounded-full transition hover:bg-white/10"
              >
                <span
                  className={`block rounded-full transition-all ${
                    active ? "h-2 w-4 bg-amber-300 shadow-[0_0_10px_rgba(253,230,138,0.9)]" : "h-1.5 w-1.5 bg-white/25"
                  }`}
                />
              </button>
            );
          })}
        </div>
        <span
          data-no-i18n
          data-testid="sponsor-active-name"
          className="ml-auto min-w-0 text-right font-display text-[9.5px] font-semibold uppercase leading-tight tracking-[0.06em] text-amber-100/70"
          style={{ overflowWrap: "anywhere" }}
        >
          {sponsor.brand || "SPONSOR"}
        </span>
      </div>

      {sponsor.link && (
        <span className="mt-1.5 inline-flex shrink-0 items-center gap-1 text-[10.5px] text-amber-200/70">
          <Sparkles className="h-3 w-3" /> 공식 파트너 · 자세히 보기 <ExternalLink className="h-3 w-3" />
        </span>
      )}
    </div>
  );
}

// 관중 QR: 항상 현재 사이트 메인(현재 접속 도메인)을 가리킨다. 누르면 중앙에 초대형 QR.
function QrCard({ siteUrl, en = false }) {
  const [zoom, setZoom] = useState(false);
  const src = qrImageUrl(siteUrl, 560);
  return (
    <div className="bt-gold shrink-0 p-3">
      <div className="flex items-center justify-center">
        <p className="font-display text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-100/90">{en ? "JOIN NOW!" : "지금 바로 참여하세요!"}</p>
      </div>
      <p className="text-center font-display text-[8.5px] uppercase tracking-[0.22em] text-slate-500">JOIN THE AUDIENCE</p>

      <button type="button" onClick={() => setZoom(true)} title="눌러서 QR 크게 보기" className="mt-2 flex w-full items-center justify-center">
        {src ? (
          <img src={src} alt="배틀링고 접속 QR" className="h-[156px] w-[156px] rounded-lg border border-amber-200/40 bg-white p-2 transition hover:border-amber-200/80" />
        ) : (
          <span className="grid h-[156px] w-[156px] place-items-center rounded-lg border border-amber-200/40 text-slate-600">
            <QrCode className="h-12 w-12" />
          </span>
        )}
      </button>

      <p className="mt-2 line-clamp-2 text-center text-[11px] leading-snug text-slate-400">
        {en ? "Scan the QR code to join the live quiz" : "QR 코드를 스캔해 실시간 퀴즈에 참여하세요"}
      </p>
      {siteUrl && <p className="mt-1 truncate text-center font-display text-[9.5px] tracking-[0.04em] text-amber-200/60">{siteUrl}</p>}
      <p className="mt-1 text-center font-display text-[9px] text-amber-100/50">{en ? "Tap the QR code to enlarge" : "QR을 누르면 크게 볼 수 있습니다"}</p>

      <AudienceQrModal open={zoom} onClose={() => setZoom(false)} siteUrl={siteUrl} label="관중 참여 QR" />
    </div>
  );
}

function RateRow({ label, value, tone }) {
  return (
    <div>
      <div className="flex items-center justify-between text-[11.5px]">
        <span className="text-slate-400">{label}</span>
        <span className="font-display text-[12.5px] font-bold tabular-nums text-white">{value}%</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

function Participation({ model }) {
  const audience = model.audience || { red: 0, blue: 0, total: 0, responses: 0 };
  const hasResponses = (audience.responses || 0) > 0;
  return (
    <div className="bt-gold shrink-0 px-3 py-2.5">
      <div className="flex items-center gap-1.5">
        <BarChart3 className="h-3.5 w-3.5 text-amber-200" />
        <p className="font-display text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-100/90">{model.language === "en" ? "LIVE AUDIENCE" : "실시간 참여 현황"}</p>
      </div>
      <div className="mt-2 flex items-end justify-between gap-2">
        <div>
          <p className="font-display text-[9px] uppercase tracking-[0.16em] text-slate-500">{model.language === "en" ? "Players" : "참가자"}</p>
          <p className="font-display text-[22px] font-black leading-none tabular-nums text-white">
            {(audience.responses || 0).toLocaleString("en-US")}
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 font-display text-[11px] text-slate-300">
          <Users className="h-3 w-3 text-amber-200/80" /> {(model.viewers || 0).toLocaleString("en-US")}
        </span>
      </div>

      {hasResponses ? (
        <div className="mt-2 space-y-1.5">
          <RateRow label={model.language === "en" ? "RED audience accuracy" : "RED 응원석 정답률"} value={audience.red} tone="bg-rose-400" />
          <RateRow label={model.language === "en" ? "BLUE audience accuracy" : "BLUE 응원석 정답률"} value={audience.blue} tone="bg-sky-400" />
          <RateRow label={model.language === "en" ? "Overall accuracy" : "전체 정답률"} value={audience.total} tone="bg-amber-300" />
        </div>
      ) : (
        <p className="mt-2 line-clamp-2 text-[10.5px] leading-snug text-slate-500">{model.language === "en" ? "No audience responses yet. Accuracy fills in as spectators join via QR." : "아직 참여 기록이 없습니다. 관중이 QR로 들어오면 정답률이 채워집니다."}</p>
      )}
    </div>
  );
}

export default function BroadcastSidebar({ model, siteUrl }) {
  const en = model.language === "en";
  const stage = en ? model.stage : model.stage?.endsWith("전") ? model.stage : `${model.stage}전`;

  return (
    <div className="flex min-h-0 flex-col gap-2.5">
      <SponsorPanel sponsors={model.sponsors} />

      {model.tournament ? (
        <div className="bt-gold shrink-0 p-3">
          <div className="flex items-center gap-1.5 font-display text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-200">
            <Trophy className="h-4 w-4" /> {en ? "TOURNAMENT" : "대회 정보"}
          </div>
          <p data-no-i18n className="mt-1.5 line-clamp-1 text-[15px] font-bold leading-snug text-white">
            {model.tournament.name}
          </p>
          <p className="mt-0.5 line-clamp-1 text-[13px] text-amber-100/70">{stage}</p>
        </div>
      ) : (
        <div className="bt-gold shrink-0 p-3">
          <div className="flex items-center gap-1.5 font-display text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-200">
            <Trophy className="h-4 w-4" /> {en ? "MATCH INFO" : "매치 정보"}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {[
              { label: en ? "Mode" : "방식", value: String(model.mode || "3v3").replace("v", ":") },
              { label: en ? "Round" : "경기", value: `${model.round}/${model.total}` },
              { label: en ? "Format" : "진행", value: model.relay ? (en ? "5-game relay" : "5판 릴레이") : en ? "Single" : "단판" },
              { label: en ? "Status" : "상태", value: model.finished ? (en ? "Finished" : "종료") : en ? "Live" : "진행 중" },
            ].map((row) => (
              <div key={row.label} className="bt-gold-soft px-2 py-1">
                <p className="font-display text-[9px] uppercase tracking-[0.14em] text-slate-500">{row.label}</p>
                <p className="font-display text-[13px] font-bold tabular-nums text-white">{row.value}</p>
              </div>
            ))}
          </div>
          <p className="mt-1.5 line-clamp-1 text-[10.5px] text-slate-500">{en ? "On a tie, the faster team wins." : "동점이면 완료 시간이 빠른 팀이 승리합니다."}</p>
        </div>
      )}

      <QrCard siteUrl={siteUrl} en={en} />
      <Participation model={model} />
    </div>
  );
}
