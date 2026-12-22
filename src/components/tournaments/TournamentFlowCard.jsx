import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, ChevronRight, Flag, Swords, Trophy, X } from "lucide-react";
import { getTeamBoard } from "@/lib/team-fns";
import { translateUi, useLang } from "@/lib/utils";

// 2026-12-22 — 마이페이지 맨 위 "내 대회 흐름도".
// 1. 신청/승인 → 2. 팀 합류 → 3. 16강 → 4. 8강 → 5. 4강 → 6. 결승/결과
//   · 내 팀의 현재 단계에 딱 하나만 초록 발광(1-glow 원칙)
//   · 끝난 단계는 ✓ + 점수(440:190), 부전승은 "부전승 진출"
//   · 탈락은 빨간 배지로 분명히 — 그 뒤 라운드는 회색 "—"
//   · 지금 열린 경기가 있으면 흐름도 바로 아래 큰 초록 [⚔️ 경기방 입장하기]
const STEP_TONE = {
  done: "border-emerald-400/50 bg-emerald-400/10 text-emerald-100",
  lost: "border-rose-400/60 bg-rose-500/15 text-rose-100",
  skipped: "border-white/10 bg-white/[0.02] text-slate-600 opacity-50",
  current:
    "border-emerald-300 bg-emerald-400/15 text-emerald-50 shadow-[0_0_30px_-4px_rgba(52,211,153,0.95)] ring-2 ring-emerald-300/60 animate-pulse",
  upcoming: "border-white/15 bg-white/[0.03] text-slate-300",
};

function StepIcon({ step }) {
  if (step.outcome === "bye" || step.state === "done") return <Check className="h-3.5 w-3.5" />;
  if (step.state === "lost") return <X className="h-3.5 w-3.5" />;
  if (step.state === "skipped") return <span className="text-[10px]">—</span>;
  if (step.kind === "entry") return <Flag className="h-3.5 w-3.5" />;
  return <span className="font-display text-[10px] font-bold">{step.round || 1}</span>;
}

export default function TournamentFlowCard() {
  const [lang] = useLang();
  const t = (text) => translateUi(text, lang);
  const [board, setBoard] = useState(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      getTeamBoard({ data: {} })
        .then((result) => {
          if (alive) setBoard(result);
        })
        .catch(() => {});
    load();
    const timer = setInterval(load, 20000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  const flow = board?.flow;
  const myTeam = board?.myTeam;
  if (!flow || !myTeam) return null;

  const outcome = flow.outcome || { type: "registered" };
  const roundLabel = (step) => t(step.label);
  const detailText = (step) => {
    if (!step) return "";
    if (step.outcome === "bye") return t("부전승 진출");
    if (step.outcome === "forfeit") return t("기권/미접속 종료");
    if (step.outcome === "double_forfeit") return t("양 팀 미입장 · 무효");
    if (step.outcome === "won" || step.outcome === "lost") return step.scoreText || "";
    if (step.state === "skipped") return "—";
    if (step.state === "current" && step.outcome === "live") return t("지금 경기 중!");
    if (step.time) return step.time;
    if (board?.tournament?.status === "finished") return t("종료");
    return "";
  };

  const lastRoundLabel = (() => {
    const rounds = (flow.steps || []).filter((step) => step.kind === "round");
    return rounds.length ? rounds[rounds.length - 1].label : "결승";
  })();

  let banner = null;
  if (outcome.type === "champion") {
    banner = {
      tone: "border-amber-300/60 bg-amber-300/15 text-amber-100",
      text: `🏆 ${t("우승 확정!")}`,
      sub: t("대회 우승을 축하해요!"),
      subName: myTeam.team_name,
    };
  } else if (outcome.type === "eliminated") {
    banner = {
      tone: "border-rose-400/60 bg-rose-500/15 text-rose-100",
      text: `${t(outcome.roundLabel)} ${t("탈락")} (${outcome.scoreText}) · ${t("수고하셨습니다!")}`,
      sub: outcome.opponent ? t("상대") : "",
      subName: outcome.opponent || "",
    };
  } else if (outcome.type === "forfeit") {
    banner = {
      tone: "border-amber-400/60 bg-amber-400/15 text-amber-100",
      text: `${t(outcome.roundLabel)} ${t("기권/미접속 종료")} · ${t("수고하셨습니다!")}`,
      sub: outcome.opponent ? t("상대") : "",
      subName: outcome.opponent || "",
    };
  } else if (outcome.type === "double_forfeit") {
    banner = {
      tone: "border-slate-400/50 bg-slate-500/15 text-slate-200",
      text: `${t(outcome.roundLabel)} ${t("양 팀 미입장 · 무효")}`,
      sub: "",
      subName: "",
    };
  } else if (outcome.type === "active") {
    banner = {
      tone: outcome.live
        ? "border-emerald-300/70 bg-emerald-400/15 text-emerald-50"
        : "border-cyan-400/50 bg-cyan-400/10 text-cyan-100",
      text: `${t(outcome.roundLabel)} ${outcome.live ? t("지금 경기 중!") : t("진행 중")}`,
      sub: outcome.time ? `${outcome.time} KST` : "",
      subName: outcome.opponent ? `${myTeam.team_name} vs ${outcome.opponent}` : myTeam.team_name,
    };
  } else {
    banner = {
      tone: "border-cyan-400/40 bg-cyan-400/10 text-cyan-100",
      text: t("다음 경기를 기다리는 중"),
      sub: "",
      subName: myTeam.team_name,
    };
  }

  const roomCode = outcome.active ? outcome.roomCode || flow.activeRoomCode || "" : "";
  const steps = flow.steps || [];

  return (
    <section
      className="panel overflow-hidden rounded-2xl border border-cyan-400/30 bg-cyan-400/[0.04] p-4"
      data-testid="mypage-tournament-flow"
      data-outcome={outcome.type}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="eyebrow flex items-center gap-1.5">
          <Trophy className="h-3 w-3" /> {t("내 대회 흐름도")}
        </p>
        <span className="truncate text-[11px] font-semibold text-slate-300" data-no-i18n>
          {myTeam.team_name}
        </span>
      </div>

      {/* 결과 배지 — 탈락·기권·부전승·우승·진행 중을 분명하게 */}
      <div
        className={`mt-2 rounded-xl border px-3 py-2.5 ${banner.tone}`}
        data-testid="tournament-flow-outcome"
        data-outcome-type={outcome.type}
      >
        <p className="font-display text-[15px] font-black leading-tight sm:text-base">{banner.text}</p>
        {(banner.sub || banner.subName) && (
          <p className="mt-0.5 truncate text-[11px] opacity-80">
            {banner.sub}
            {banner.sub && banner.subName ? " · " : ""}
            {banner.subName ? <span data-no-i18n>{banner.subName}</span> : null}
          </p>
        )}
      </div>

      {/* 단계 흐름 — 모바일 2열 그리드(가로 넘침 없음), 데스크톱 한 줄 */}
      <ol className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex lg:items-stretch lg:gap-0" data-testid="tournament-flow-steps">
        {steps.map((step, index) => {
          const tone = STEP_TONE[step.state] || STEP_TONE.upcoming;
          const detail = detailText(step);
          const roundText = step.kind === "round" ? roundLabel(step) : t(step.label);
          return (
            <li key={step.key} className="min-w-0 lg:flex lg:flex-1 lg:items-center">
              <div
                className={`min-w-0 flex-1 rounded-xl border px-2.5 py-2 lg:flex lg:flex-col lg:items-center lg:text-center ${tone}`}
                data-testid={`flow-step-${step.kind}-${step.key}`}
                data-state={step.state}
                data-current={step.current ? "1" : "0"}
                data-outcome={step.outcome || ""}
              >
                <span className="flex items-center gap-1.5 lg:flex-col lg:gap-1">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-current/30 bg-black/25">
                    <StepIcon step={step} />
                  </span>
                  <span className="truncate text-[11.5px] font-bold leading-tight">{roundText}</span>
                </span>
                {detail && (
                  <span className="mt-1 block truncate font-display text-[10.5px] leading-tight opacity-90">
                    {step.outcome === "lost" ? `(${detail})` : detail}
                  </span>
                )}
                {step.state === "done" && step.outcome === "won" && (
                  <span className="sr-only">{t("승리")}</span>
                )}
              </div>
              {index < steps.length - 1 && (
                <ChevronRight className="mx-0.5 hidden h-3.5 w-3.5 shrink-0 text-slate-600 lg:block" aria-hidden="true" />
              )}
            </li>
          );
        })}
      </ol>

      {/* 지금 열린/진행 중 경기가 있으면 큰 초록 CTA 하나 */}
      {outcome.active && roomCode && (
        <Link
          to="/rooms/$code"
          params={{ code: String(roomCode).toUpperCase() }}
          data-testid="tournament-flow-enter-room"
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-400 px-6 py-4 font-display text-base font-black tracking-[0.02em] text-[#04120c] shadow-[0_0_40px_-4px_rgba(52,211,153,0.95)] ring-4 ring-emerald-300/55 transition hover:bg-emerald-300 active:scale-95"
        >
          <Swords className="h-5 w-5" /> ⚔️ {t("경기방 입장하기")}
          <span className="rounded-md bg-black/15 px-1.5 py-0.5 font-display text-[11px] tracking-[0.16em]">{String(roomCode).toUpperCase()}</span>
        </Link>
      )}
      {outcome.active && !roomCode && (
        <p className="mt-3 rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-2.5 text-center text-[11.5px] text-cyan-100">
          {outcome.time ? `${outcome.time} KST · ` : ""}
          {t("방이 열리면 여기에 [경기방 입장하기] 버튼이 나타납니다.")}
        </p>
      )}
      {outcome.type === "champion" && (
        <p className="mt-2 text-center text-[11px] text-amber-200/80">
          {t("최종 라운드")}: {t(lastRoundLabel)}
        </p>
      )}
    </section>
  );
}
