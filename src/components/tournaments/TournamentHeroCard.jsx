import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, RefreshCw, Trophy, X } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { getMyTournamentHero } from "@/lib/tournament-fns";
import { clockCountdownLabel } from "@/lib/matchSchedule";
import { kstHHMM } from "@/lib/tournamentFlow";
import { translateUi, useLang } from "@/lib/utils";

// 2026-12-25 — 마이페이지 맨 위 "내 경기 바로 입장" 초간단 히어로.
//   · 초등학생 1학년·70살 어르신도 마이페이지를 열면 맨 위에서 지금 할 일 딱 하나를
//     큰 버튼 하나로 바로 누를 수 있게 한다(스크롤 0 · 찾기 0).
//   · 단계 불빛 막대: 완료=초록 ✅, 지금 단계 딱 하나만 금빛 발광(맥박), 나머지=회색 대기.
//   · 진행 중인 내 대회가 없으면 null → 기존 마이페이지 화면을 그대로 보여 준다.
//   · 읽기 전용(15초 폴링 + 탭 복귀 즉시 새로 읽기). 데이터는 getMyTournamentHero 가
//     내 참가 행만 이메일 조건으로 읽어 만든다.

const TONE = {
  emerald: "border-emerald-300/70 bg-emerald-400/15 text-emerald-50",
  gold: "border-amber-300/70 bg-amber-300/20 text-amber-50",
  cyan: "border-cyan-400/50 bg-cyan-400/10 text-cyan-50",
  amber: "border-amber-300/60 bg-amber-300/10 text-amber-50",
  rose: "border-rose-400/60 bg-rose-500/15 text-rose-100",
};

function HeroStep({ step, index, t }) {
  const state = step.state;
  const isDone = state === "done";
  const isCurrent = state === "current";
  const isLost = state === "lost";
  const circle = isDone
    ? "border-2 border-emerald-400/60 bg-emerald-400/20 text-emerald-200"
    : isCurrent
      ? "border-2 border-amber-200 bg-amber-300 text-[#1a1204] shadow-[0_0_26px_2px_rgba(251,191,36,0.95)] ring-4 ring-amber-300/45 animate-pulse"
      : isLost
        ? "border-2 border-rose-400/60 bg-rose-500/20 text-rose-200"
        : "border border-white/15 bg-white/[0.03] text-slate-500";
  const labelClass = isDone
    ? "text-emerald-200/85"
    : isCurrent
      ? "font-black text-amber-100"
      : isLost
        ? "text-rose-200/85"
        : "text-slate-500";
  const caption = isDone ? t("완료") : isCurrent ? t("지금!") : isLost ? t("탈락") : "";
  return (
    <li
      data-testid={`hero-step-${step.key}`}
      data-state={state}
      className="relative flex min-w-0 flex-col items-center gap-0.5"
    >
      {index > 0 && (
        <span
          aria-hidden="true"
          className={`absolute right-1/2 top-[13px] h-[2px] w-full sm:top-[15px] ${
            isDone || isCurrent ? "bg-emerald-400/50" : "bg-white/10"
          }`}
        />
      )}
      <span
        className={`relative z-10 grid h-7 w-7 place-items-center rounded-full font-display text-[12px] font-black sm:h-8 sm:w-8 sm:text-[13px] ${circle}`}
      >
        {isDone ? (
          <Check className="h-4 w-4" strokeWidth={3.2} />
        ) : isLost ? (
          <X className="h-3.5 w-3.5" strokeWidth={3.2} />
        ) : (
          index + 1
        )}
      </span>
      <span className={`w-full truncate text-center font-display text-[11px] leading-tight sm:text-[12.5px] ${labelClass}`} data-no-i18n>
        {step.label}
      </span>
      {caption ? (
        <span
          className={`text-[9px] font-bold leading-none ${
            isCurrent ? "animate-pulse text-amber-300" : isLost ? "text-rose-300/80" : "text-emerald-300/70"
          }`}
        >
          {caption}
        </span>
      ) : (
        <span aria-hidden="true" className="h-[9px] leading-none">
          &nbsp;
        </span>
      )}
    </li>
  );
}

export default function TournamentHeroCard() {
  const { user } = useAuth();
  const [lang] = useLang();
  const t = (text) => translateUi(text, lang);
  const [hero, setHero] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const heroRef = useRef(null);
  const reloadRef = useRef(null);
  const autoRef = useRef(0);

  useEffect(() => {
    if (!user?.email) {
      setHero(null);
      return undefined;
    }
    let alive = true;
    // 2026-12-25: 경기방에서 막 나와 마이페이지를 열었을 때 15초 낡은 대진표로
    // 끝난 경기의 '입장' 버튼이 다시 뜨지 않게 — 첫 로드·탭 복귀·focus 는 캐시를 건너뛰고
    // 방금 읽는다(fresh). 15초 폴링만 기존 캐시(maxAge)를 그대로 쓴다(읽기 요금 보호).
    const load = (fresh = false) =>
      getMyTournamentHero({ data: fresh ? { fresh: true } : {} })
        .then((result) => {
          if (!alive) return null;
          heroRef.current = result || null;
          setHero(result || null);
          return result || null;
        })
        .catch(() => {
          /* 다음 폴링에서 다시 시도 — 이미 보여 주던 카드는 그대로 둔다 */
          return null;
        });
    reloadRef.current = load;
    load(true);
    const poll = setInterval(() => load(false), 15000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const onFocus = () => load(true);
    const onVisible = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") load(true);
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("pageshow", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      reloadRef.current = null;
      clearInterval(poll);
      clearInterval(tick);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pageshow", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [user?.email]);

  const targetMs = hero?.timing?.target ? Date.parse(hero.timing.target) : NaN;
  const hasTarget = Number.isFinite(targetMs) && targetMs > 0;
  const remain = hasTarget ? targetMs - now : NaN;
  const countdown = hasTarget && remain > 0 ? clockCountdownLabel(targetMs, now) : "";

  // 2026-12-25 (추가 지시): 대기 카운트다운이 00:00:00 이 되면 자동으로 1회 fresh 재조회.
  //   — 사용자가 새로고침을 누르지 않아도 바로 [🎮 게임 참여 →] 버튼으로 바뀐다.
  useEffect(() => {
    if (!hero?.wait || !hasTarget) return;
    if (remain > 0) return;
    if (autoRef.current === targetMs) return;
    autoRef.current = targetMs;
    reloadRef.current?.(true);
  }, [hero, hasTarget, remain, targetMs]);

  if (!hero || !hero.steps?.length) return null;

  const wait = hero.wait || null;
  const waitStartHHMM = wait?.startAt ? kstHHMM(wait.startAt) : "";
  const refreshingNow = refreshing;
  const onRefresh = async () => {
    if (refreshingNow) return;
    setRefreshing(true);
    try {
      await (reloadRef.current?.(true) || Promise.resolve());
    } finally {
      setRefreshing(false);
      setNow(Date.now());
    }
  };
  return (
    <section
      data-testid="mypage-tournament-hero"
      data-phase={hero.phase}
      data-tournament-id={hero.tournamentId}
      className="relative overflow-hidden rounded-2xl border-2 border-emerald-300/55 bg-[#071224] p-3.5 shadow-[0_0_44px_-14px_rgba(52,211,153,0.85)] sm:p-5"
    >
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-emerald-400/[0.12] via-transparent to-transparent" />
      <div className="relative">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <p className="eyebrow flex items-center gap-1.5">
            <Trophy className="h-3 w-3" /> {t("내 대회 · 지금 할 일")}
          </p>
          <span className="max-w-[62%] truncate text-[11px] font-semibold text-slate-300" data-no-i18n>
            {hero.tournamentName}
          </span>
        </div>

        {/* 단계 불빛 막대 — 완료 ✅ · 지금 단계 딱 하나만 금빛 발광 · 나머지 회색 대기 */}
        <ol
          data-testid="hero-step-bar"
          className="mt-3 grid gap-0.5"
          style={{ gridTemplateColumns: `repeat(${hero.steps.length}, minmax(0, 1fr))` }}
          aria-label={t("내 대회 진행 단계")}
        >
          {hero.steps.map((step, index) => (
            <HeroStep key={step.key} step={step} index={index} t={t} />
          ))}
        </ol>

        {/* 지금 할 일 — 한 줄 배지 */}
        <div
          data-testid="hero-banner"
          className={`mt-3 rounded-xl border px-3 py-2.5 ${TONE[hero.tone] || TONE.cyan}`}
        >
          <p
            data-testid="hero-banner-title"
            className="break-keep font-display text-[17px] font-black leading-tight sm:text-xl"
          >
            {t(hero.title)}
          </p>
          {(hero.sub || (countdown && !wait)) && (
            <p data-testid="hero-banner-sub" className="mt-0.5 break-keep text-[12px] leading-snug opacity-85 sm:text-[13px]">
              <span data-no-i18n>{hero.sub}</span>
              {countdown && !wait ? (
                <span data-testid="hero-countdown" className="font-display font-bold tabular-nums text-white">
                  {" "}
                  · {t("시작까지")} {countdown}
                </span>
              ) : null}
            </p>
          )}
        </div>

        {/* 2026-12-25 (추가 지시): 다음 게임 대기 — 시작 시각 + 실시간 카운트다운 +
            "게임 시간이 되면 새로고침 후 [게임 참여] 버튼을 눌러 주세요!" 안내 + 큰 [🔄 새로고침] 버튼.
            게임/예선을 마친 뒤 다음 라운드를 기다리는 모든 상태(1:1·2:2·3:3)에 보인다. */}
        {wait && (
          <div
            data-testid="hero-wait-guide"
            className="mt-3 rounded-xl border border-amber-300/45 bg-amber-300/10 px-3 py-2.5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <p data-testid="hero-next-game" className="font-display text-[14px] font-black text-white sm:text-[15.5px]">
                {wait.nextLabel ? t(wait.nextLabel) : t("다음 게임")}{waitStartHHMM ? ` ${waitStartHHMM} ${t("시작")}` : ""}
              </p>
              {hasTarget && !wait.instant && (
                <p
                  data-testid="hero-wait-countdown"
                  data-reached={remain <= 0 ? "1" : "0"}
                  className={`font-display text-[15px] font-black tabular-nums sm:text-[17px] ${remain <= 0 ? "text-emerald-300" : "text-amber-200"}`}
                >
                  {t("남은 시간")} {clockCountdownLabel(targetMs, now)}
                </p>
              )}
            </div>
            <p data-testid="hero-wait-tip" className="mt-1.5 break-keep text-[12px] leading-snug text-amber-100/90 sm:text-[13px]">
              {wait.instant
                ? t(wait.note || "곧 바로 시작! 잠시 후 새로고침해 주세요")
                : t("게임 시간이 되면 새로고침 후 [게임 참여] 버튼을 눌러 주세요!")}
            </p>
            <button
              type="button"
              data-testid="hero-refresh"
              onClick={onRefresh}
              disabled={refreshingNow}
              className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-amber-300/70 bg-amber-300/20 px-4 py-3 font-display text-[15px] font-black tracking-[0.01em] text-amber-50 shadow-[0_0_28px_-8px_rgba(251,191,36,0.9)] transition hover:bg-amber-300/30 active:scale-95 disabled:opacity-60 sm:text-[17px]"
            >
              <RefreshCw className={`h-4 w-4 ${refreshingNow ? "animate-spin" : ""}`} />
              {t("새로고침")}
            </button>
          </div>
        )}

        {/* 지금 단계에 딱 맞는 큰 기본 버튼 하나 */}
        {hero.cta && (
          <Link
            to={hero.cta.to}
            params={hero.cta.params}
            search={hero.cta.search}
            data-testid="hero-cta"
            data-cta-kind={hero.cta.to === "/rooms/$code" ? "room" : hero.cta.to === "/team-register" ? "team" : "tournament"}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-400 px-5 py-4 text-center font-display text-[17px] font-black tracking-[0.01em] text-[#04120c] shadow-[0_0_44px_-4px_rgba(52,211,153,0.95)] ring-4 ring-emerald-300/55 transition hover:bg-emerald-300 active:scale-95 sm:text-xl"
          >
            {t(hero.cta.label)}
          </Link>
        )}
        {hero.secondary && !hero.cta && (
          <Link
            to={hero.secondary.to}
            params={hero.secondary.params}
            search={hero.secondary.search}
            data-testid="hero-secondary"
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-cyan-400/45 bg-cyan-400/10 px-4 py-3 text-center font-display text-[13.5px] font-bold text-cyan-100 transition hover:bg-cyan-400/20"
          >
            {t(hero.secondary.label)} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>
    </section>
  );
}
