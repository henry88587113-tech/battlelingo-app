import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronDown, X } from "lucide-react";
import QuickMatchLauncher from "@/components/rooms/QuickMatchLauncher";
import { lastPlayLabel, lastPlayRoute, readLastPlay } from "@/lib/lastPlay";
import { roomText } from "@/lib/roomText";
import { useLang } from "@/lib/utils";

// 🎯 2026-12-29 방문자 잡기 홈 (1버튼 + 4큰카드 + 더보기)
//   초등 1학년·70대도 3초 만에 1탭으로 게임을 시작하게 첫 화면을 딱 3층으로 정리한다.
//   1층 — 큰 초록 버튼 [▶ 지금 바로 1판 하기] : 로그인 없이 마지막 게임·난이도 그대로 0초 직결
//   2층 — 큰 카드 4개 (2×2) : ⚡ 즉시 1판(3초 AI 라이벌) · 🐝 스펠링 비 · 🏆 실시간 대회 · 🎓 학습·3D
//   3층 — 📂 더보기 (전체 메뉴) 접힘 : 기존 홈 섹션은 하나도 지우지 않고 그대로 보존 (more prop)
//   기존 기능·라우트·대회·매치 로직은 하나도 건드리지 않는다.

const LEARN_LINKS = [
  {
    href: "https://malmoonclick.com/",
    emoji: "🎮",
    title: "말문클릭",
    sub: "한국어 학습 게임",
    testId: "catch-opt-malmoon",
  },
  {
    href: "https://younggo.kr/",
    emoji: "🔤",
    title: "영고",
    sub: "영어 학습 게임",
    testId: "catch-opt-younggo",
  },
  {
    href: "https://henry88587113-tech.github.io/playon-3d/",
    emoji: "🏝️",
    title: "PLAY ON 3D",
    sub: "3D 체험관",
    testId: "catch-opt-playon3d",
  },
];

const CARD_CLASS =
  "relative flex min-h-[116px] w-full flex-col items-center justify-center gap-0.5 rounded-2xl border-2 px-2 py-3 text-center transition active:scale-[0.98] sm:min-h-[136px] sm:py-4";

export default function VisitorCatchHero({ more = null, status = null }) {
  const [uiLang] = useLang();
  const t = (key, vars) => roomText(uiLang, key, vars);
  const last = useMemo(() => readLastPlay(), []);
  const quickRoute = lastPlayRoute(last);
  const quickHint = t("지난번 그대로 · {summary}", { summary: lastPlayLabel(last, uiLang) });

  const [qmSignal, setQmSignal] = useState(0); // 2층 카드1 → 기존 빠른 대전 창 열기
  const [sheetOpen, setSheetOpen] = useState(false); // 2층 카드4 → 학습·3D 선택 시트
  const [moreOpen, setMoreOpen] = useState(false); // 3층 더보기

  useEffect(() => {
    if (!sheetOpen) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setSheetOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheetOpen]);

  return (
    <div className="space-y-4">
      {/* ── 1층 + 2층 : 첫 화면 핵심 ─────────────────────────────── */}
      <section
        data-testid="visitor-catch-hero"
        className="relative overflow-hidden rounded-[28px] border border-emerald-400/30 bg-gradient-to-br from-emerald-500/15 via-cyan-500/10 to-[#050a1c] p-4 sm:p-6"
      >
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-emerald-400/20 blur-3xl" />
        <div className="relative">
          <p className="eyebrow text-emerald-300">{t("⚡ 1탭이면 바로 시작")}</p>
          <h1 className="word-keep mt-1 text-xl font-black leading-tight text-white sm:text-2xl">
            {t("한국어·영어, 게임으로!")}
          </h1>

          {/* 1층 — 큰 초록 버튼 딱 1개. 로그인 없이 마지막 게임·난이도 그대로 0초 시작 */}
          <Link
            to={quickRoute.to}
            params={quickRoute.params}
            search={quickRoute.search}
            data-testid="catch-play-btn"
            title={quickHint}
            className="mt-3 flex h-16 w-full items-center justify-center gap-2 rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-400 via-green-400 to-lime-300 px-4 text-xl font-black tracking-tight text-[#04210f] shadow-[0_0_36px_-6px_rgba(52,211,153,0.95)] ring-2 ring-emerald-200/60 transition hover:brightness-105 active:scale-[0.99] sm:h-[72px] sm:text-2xl"
          >
            <span className="break-keep">{t("▶ 지금 바로 1판 하기")}</span>
          </Link>
          <p className="mt-2 text-center text-[12px] font-bold text-emerald-100/90" data-testid="catch-play-hint">
            {t("로그인 없이 · 0초 시작")} · {quickHint}
          </p>

          {/* 2층 — 큰 그림 카드 4개 (2×2) */}
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:gap-3" data-testid="catch-card-grid">
            {/* 1. ⚡ 즉시 1판 — 기존 3초 AI 라이벌 빠른 대전 창을 기존 그대로 연다 */}
            <button
              type="button"
              data-testid="catch-card-quick"
              onClick={() => setQmSignal((n) => n + 1)}
              className={`${CARD_CLASS} border-cyan-300/60 bg-gradient-to-br from-cyan-500/30 to-sky-900/40 text-white shadow-[0_10px_28px_-14px_rgba(34,211,238,0.9)] hover:border-cyan-200`}
            >
              <span className="text-4xl leading-none sm:text-5xl" aria-hidden="true">⚡</span>
              <span className="mt-1.5 text-lg font-black leading-tight sm:text-xl">{t("즉시 1판")}</span>
              <span className="text-[11px] font-bold leading-tight text-cyan-100/90 sm:text-xs">{t("3초 AI 라이벌")}</span>
            </button>

            {/* 2. 🐝 스펠링 비 */}
            <Link
              to="/spelling-bee"
              data-testid="catch-card-spelling"
              className={`${CARD_CLASS} border-amber-300/60 bg-gradient-to-br from-amber-400/30 to-orange-900/30 text-white shadow-[0_10px_28px_-14px_rgba(251,191,36,0.9)] hover:border-amber-200`}
            >
              <span className="text-4xl leading-none sm:text-5xl" aria-hidden="true">🐝</span>
              <span className="mt-1.5 text-lg font-black leading-tight sm:text-xl">{t("스펠링 비")}</span>
              <span className="text-[11px] font-bold leading-tight text-amber-100/90 sm:text-xs">{t("한·영 철자 배틀")}</span>
            </Link>

            {/* 3. 🏆 실시간 대회 */}
            <Link
              to="/tournaments"
              data-testid="catch-card-tournament"
              className={`${CARD_CLASS} border-violet-300/60 bg-gradient-to-br from-violet-500/30 to-fuchsia-900/30 text-white shadow-[0_10px_28px_-14px_rgba(167,139,250,0.9)] hover:border-violet-200`}
            >
              <span className="text-4xl leading-none sm:text-5xl" aria-hidden="true">🏆</span>
              <span className="mt-1.5 text-lg font-black leading-tight sm:text-xl">{t("실시간 대회")}</span>
              <span className="text-[11px] font-bold leading-tight text-violet-100/90 sm:text-xs">{t("1:1 ~ 3:3 팀 배틀 입장")}</span>
            </Link>

            {/* 4. 🎓 학습·3D — 말문클릭 · 영고 · PLAY ON 3D 선택 시트 */}
            <button
              type="button"
              data-testid="catch-card-learn"
              onClick={() => setSheetOpen(true)}
              className={`${CARD_CLASS} border-emerald-300/60 bg-gradient-to-br from-emerald-500/30 to-teal-900/30 text-white shadow-[0_10px_28px_-14px_rgba(52,211,153,0.9)] hover:border-emerald-200`}
            >
              <span className="text-4xl leading-none sm:text-5xl" aria-hidden="true">🎓</span>
              <span className="mt-1.5 text-lg font-black leading-tight sm:text-xl">{t("학습·3D")}</span>
              <span className="text-[11px] font-bold leading-tight text-emerald-100/90 sm:text-xs">{t("말문클릭 · 영고 · PLAY ON 3D")}</span>
            </button>
          </div>

          {/* 기존 빠른 대전(3초 AI 라이벌) 창 — 트리거 버튼은 숨기고 카드1이 여는 신호만 보낸다 */}
          <QuickMatchLauncher language="ko" hideTrigger openSignal={qmSignal} />
        </div>
      </section>

      {/* 오늘의 대회 등 실시간 상태 카드(있을 때만 스스로 표시) */}
      {status}

      {/* ── 3층 : 더보기 (전체 메뉴) ─────────────────────────────── */}
      <section data-testid="home-more">
        <button
          type="button"
          data-testid="home-more-toggle"
          aria-expanded={moreOpen}
          aria-controls="home-more-panel"
          onClick={() => setMoreOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-2 rounded-2xl border-2 border-dashed border-white/20 bg-white/[0.04] px-4 py-3.5 text-left text-base font-extrabold text-slate-200 transition hover:border-white/35 hover:bg-white/[0.07]"
        >
          <span>{moreOpen ? t("📂 접기 (메뉴 닫기)") : t("📂 더보기 (전체 메뉴)")}</span>
          <ChevronDown className={"h-5 w-5 shrink-0 text-slate-400 transition " + (moreOpen ? "rotate-180" : "")} aria-hidden="true" />
        </button>
        {moreOpen && (
          <div id="home-more-panel" data-testid="home-more-panel" className="mt-10 space-y-12 sm:mt-14 sm:space-y-16">
            {more}
          </div>
        )}
      </section>

      {/* 2층 카드4 — 학습·3D 선택 시트 */}
      {sheetOpen && (
        <div
          data-testid="catch-sheet"
          role="dialog"
          aria-modal="true"
          aria-label={t("학습·3D")}
          className="fixed inset-0 z-[2147483200] flex items-end justify-center bg-black/70 sm:items-center sm:p-4"
          onClick={() => setSheetOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-t-3xl border border-white/10 bg-[#070d24] p-4 shadow-2xl sm:rounded-3xl sm:p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-white sm:text-lg">{t("학습·3D — 하나를 고르세요")}</h2>
              <button
                type="button"
                data-testid="catch-sheet-close"
                aria-label={t("닫기")}
                onClick={() => setSheetOpen(false)}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/15 bg-white/[0.05] text-slate-300 transition hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-3 space-y-2">
              {LEARN_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid={item.testId}
                  className="flex min-h-[64px] items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.05] px-3 py-2.5 text-left transition hover:border-emerald-300/60 hover:bg-white/[0.09]"
                >
                  <span className="text-3xl leading-none" aria-hidden="true">{item.emoji}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-black text-white">{t(item.title)}</span>
                    <span className="block text-xs font-bold text-slate-400">{t(item.sub)}</span>
                  </span>
                  <span className="text-slate-500" aria-hidden="true">↗</span>
                </a>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
