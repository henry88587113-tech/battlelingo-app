import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Check, Clock3, Copy, Loader2, Lock, Sparkles, Swords, UserPlus, Users } from "lucide-react";
import { getTeamBoard } from "@/lib/team-fns";
import { ensureMatchRoom } from "@/lib/tournament-fns";
import { countdownLabel, kstClock } from "@/lib/matchSchedule";
import { teamSizeOfBoard } from "@/lib/teamMode";
import { startTimeLabel } from "@/lib/tournamentTime";
import { translateUi, useLang } from "@/lib/utils";

// 마이페이지 맨 위 — 오늘 밤 23:00 실전 테스트 참가자를 위한 '큰 3단계 순서 불빛 카드'.
//   ① 팀 합류   → 합류 완료면 초록 ✅, 아직이면 황금 불빛 + [팀코드 합류하기] 버튼
//   ② 22:50 방 입장 · 준비 → 팀 합류 후 불빛 + [방 입장하기] (오픈 전엔 카운트다운)
//   ③ 경기 시작 · 결승까지 → 방이 열리면 바로 초록 불빛 점등!
// getTeamBoard 는 읽기 전용이다 — 대회 문서·팀 문서를 쓰지 않는다.
// 2026-12-22 초록불 1개 원칙 — 단계 카드 자체는 빛나지 않는 차분한 안내판.
// 실제로 지금 누를 수 있는 버튼 딱 하나에만 pulse·글로우가 켜진다.
const STATE_CLASS = {
  done: "border-white/10 bg-white/[0.02]",
  active: "border-white/15 bg-white/[0.03]",
  go: "border-white/15 bg-white/[0.03]",
  locked: "border-white/10 bg-white/[0.015] opacity-55",
};

function StepCard({ no, state, title, children }) {
  const isDone = state === "done";
  const isActive = state === "active";
  const isGo = state === "go";
  return (
    <li
      data-step={no}
      data-state={state}
      className={`relative flex min-h-[132px] flex-col rounded-2xl border px-3 py-3 transition ${STATE_CLASS[state] || STATE_CLASS.locked}`}
    >
      <div className="flex items-center gap-2">
        <span
          className={`grid h-9 w-9 shrink-0 place-items-center rounded-full font-display text-[18px] font-black ${
            isDone
              ? "bg-white/10 text-emerald-300"
              : isActive || isGo
                ? "bg-white/10 text-slate-200"
                : "bg-white/5 text-slate-500"
          }`}
        >
          {isDone ? <Check className="h-4 w-4" /> : no}
        </span>
        <p
          className={`min-w-0 flex-1 text-[13.5px] font-bold leading-tight sm:text-[14px] ${
            isDone ? "text-slate-400" : isActive || isGo ? "text-slate-100" : "text-slate-500"
          }`}
        >
          {title}
        </p>
      </div>
      <div className="mt-2 flex flex-1 flex-col">{children}</div>
    </li>
  );
}

export default function TestNightStepsCard() {
  const [lang] = useLang();
  const t = useCallback((text) => translateUi(text, lang), [lang]);
  const navigate = useNavigate();
  const [board, setBoard] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let alive = true;
    getTeamBoard({ data: {} })
      .then((result) => {
        if (!alive) return;
        setBoard(result);
        setLoaded(true);
      })
      .catch(() => {
        if (alive) setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, [tick]);

  // 15초마다 다시 읽어 팀 합류·방 코드·일정 변경을 반영한다(읽기 전용).
  useEffect(() => {
    const timer = setInterval(() => setTick((value) => value + 1), 15000);
    return () => clearInterval(timer);
  }, []);

  if (!loaded) return null;
  const tournament = board?.tournament;
  if (!tournament) return null;
  const champion = Boolean(tournament.champion) || tournament.status === "finished";
  const endsMs = Date.parse(tournament.ends_at || "");
  if (champion || (Number.isFinite(endsMs) && now > endsMs)) return null;

  const teamSize = teamSizeOfBoard(board, 3);
  const myTeam = board?.myTeam || null;
  const members = myTeam?.members || [];
  const joinedCount = members.filter((member) => member.joined).length;
  const teamJoined = Boolean(myTeam) && members.length > 0 && joinedCount >= members.length;
  const pendingNames = members
    .filter((member) => !member.joined)
    .map((member) => member.name)
    .filter(Boolean);
  const prepared = board?.preparedTeams || [];
  const joinCodes = prepared.map((team) => team.code).filter(Boolean);
  const joinButtonLabel = joinCodes.length
    ? t(`${joinCodes.join("·")} 합류하기`)
    : t("팀 합류하기");

  const nextMatch = board?.nextMatch || null;
  const scheduledMs = Date.parse(nextMatch?.scheduled_at || tournament.starts_at || "");
  const hasSched = Number.isFinite(scheduledMs);
  const openAtMs = hasSched ? scheduledMs - 10 * 60 * 1000 : NaN;
  const roomOpen = Boolean(nextMatch?.room_code) || (Number.isFinite(openAtMs) && now >= openAtMs);
  const started = (hasSched && now >= scheduledMs) || nextMatch?.status === "live";
  const openHHMM = Number.isFinite(openAtMs) ? kstClock(openAtMs) : "";

  const step1State = teamJoined ? "done" : "active";
  // 2026-12-22: 방이 열렸을 때 ②·③ 두 카드가 동시에 초록불이 켜지던 문제 수정.
  //   ② 방 입장하기(방 열림~) 만 불이 켜지고, ③ 경기 시작은 경기가 실제로 시작됐을 때만 상태 표시.
  const step2State = !teamJoined ? "locked" : roomOpen ? "go" : "active";
  const step3State = !roomOpen ? "locked" : started ? "go" : "locked";

  const copyCode = async () => {
    if (!myTeam?.code) return;
    try {
      await navigator.clipboard.writeText(myTeam.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  const enterRoom = async () => {
    if (busy || !nextMatch?.id) return;
    setBusy(true);
    setError("");
    try {
      const room = await ensureMatchRoom({ data: { matchId: nextMatch.id } });
      if (room?.room_code) navigate({ to: "/rooms/$code", params: { code: room.room_code } });
      else setTick((value) => value + 1);
    } catch (err) {
      setError(err?.message || t("입장하지 못했습니다."));
    } finally {
      setBusy(false);
    }
  };

  // 2026-12-22 초록불 1개 원칙: 지금 눌러야 할 [방 입장하기] 버튼 하나에만 초록불이 켜진다.
  const enterButtonClass =
    "mt-2 inline-flex w-full animate-pulse items-center justify-center gap-1.5 rounded-xl bg-emerald-400 px-3 py-2.5 font-display text-[12.5px] font-black text-[#04120c] shadow-[0_0_22px_-6px_rgba(52,211,153,0.95)] ring-4 ring-emerald-300/50 transition hover:bg-emerald-300 disabled:opacity-60";

  return (
    <section
      data-testid="test-night-steps"
      className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#070c1c]/80 p-3.5 sm:p-5"
    >
      <div className="relative">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 font-display text-[10px] font-bold uppercase tracking-[0.2em] text-amber-200">
              <Sparkles className="h-3.5 w-3.5 shrink-0" /> TONIGHT&apos;S TOURNAMENT
            </p>
            <h2 className="mt-1 break-keep text-lg font-extrabold leading-snug text-white sm:text-2xl">
              {tournament.name}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-400/15 px-2 py-0.5 font-display text-[11px] font-bold text-amber-100">
                <Clock3 className="h-3.5 w-3.5 shrink-0" /> {t(startTimeLabel(tournament.starts_at, now))}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2 py-0.5 font-display text-[11px] font-semibold text-cyan-100">
                <Users className="h-3.5 w-3.5 shrink-0" /> {t(`${teamSize}:${teamSize} · ${teamSize}명 1팀`)}
              </span>
            </div>
          </div>
        </div>

        <p data-testid="steps-help" className="mt-2 text-[11.5px] leading-relaxed text-slate-300">
          {t("불이 켜진 단계부터 순서대로 누르면 돼요! 초등학생도 1분이면 따라 할 수 있어요.")}
        </p>

        <ol className="mt-3 grid gap-2 sm:grid-cols-3">
          {/* ① 팀 합류 */}
          <StepCard no={1} state={step1State} title={t("팀 합류")}>
            {step1State === "done" ? (
              <>
                <p className="text-[11.5px] font-semibold text-emerald-300">✅ {t("팀 합류 완료")}</p>
                <p className="mt-1 break-keep text-[11px] leading-snug text-slate-200">
                  <span className="font-semibold">{t(myTeam.team_name_ko || myTeam.team_name)}</span>
                  {myTeam.code ? ` · ${myTeam.code}` : ""}
                </p>
                <p className="mt-0.5 text-[10.5px] text-slate-400">
                  {t("팀원")} {joinedCount}/{members.length}
                </p>
              </>
            ) : (
              <>
                <p className="text-[11.5px] font-semibold text-slate-300">👉 {t("지금 여기!")}</p>
                {myTeam ? (
                  <>
                    <p className="mt-0.5 text-[11px] leading-snug text-amber-100/85">
                      {t(`팀원 합류 대기: ${pendingNames.join(", ")}`)}
                    </p>
                    <p className="mt-1 text-[10.5px] text-amber-100/80">
                      {t("팀 코드")} <span className="font-display tracking-[0.18em] text-cyan-200">{myTeam.code}</span>
                    </p>
                    <button
                      type="button"
                      onClick={copyCode}
                      data-testid="steps-copy"
                      className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 font-display text-[12px] font-semibold text-slate-200 hover:bg-white/[0.08]"
                    >
                      <Copy className="h-3.5 w-3.5" /> {copied ? t("복사됨!") : t("팀 코드 복사")}
                    </button>
                  </>
                ) : (
                  <>
                    <p className="mt-0.5 text-[11px] leading-snug text-amber-100/85">
                      {t("아직 팀에 합류하지 않았어요. 아래 버튼을 누르면 바로 합류!")}
                    </p>
                    <Link
                      to="/team-register"
                      search={{ tournament: tournament.id, join: 1 }}
                      data-testid="steps-join"
                      className="mt-2 inline-flex w-full animate-pulse items-center justify-center gap-1.5 rounded-xl bg-amber-300 px-3 py-2.5 font-display text-[12.5px] font-black text-[#1a1204] shadow-[0_0_22px_-6px_rgba(251,191,36,0.95)] ring-4 ring-amber-300/40 transition hover:bg-amber-200"
                    >
                      <UserPlus className="h-4 w-4 shrink-0" /> {joinButtonLabel}
                    </Link>
                  </>
                )}
              </>
            )}
          </StepCard>

          {/* ② 22:50 방 입장 · 준비 */}
          <StepCard
            no={2}
            state={step2State}
            title={openHHMM ? t(`${openHHMM} 방 입장 · 준비`) : t("방 입장 · 준비")}
          >
            {step2State === "locked" && (
              <p className="inline-flex items-center gap-1 text-[10.5px] text-slate-500">
                <Lock className="h-3 w-3 shrink-0" /> {t("이전 단계 끝나면 불 켜져요")}
              </p>
            )}
            {step2State === "active" && (
              <>
                <p className="text-[11.5px] font-semibold text-slate-300">👉 {t("지금 여기!")}</p>
                {hasSched ? (
                  <>
                    <p className="mt-0.5 text-[11px] leading-snug text-amber-100/85">
                      {t(`${openHHMM}에 방이 열려요. 카운트다운을 보고 기다려 주세요!`)}
                    </p>
                    <p data-testid="steps-enter-countdown" className="mt-1.5 font-display text-[11.5px] font-bold tabular-nums text-cyan-200">
                      {t("방 열림까지")} {countdownLabel(openAtMs, now)}
                    </p>
                  </>
                ) : (
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                    {t("대회 시작 시각이 정해지면 방이 열려요.")}
                  </p>
                )}
                <button
                  type="button"
                  disabled
                  data-testid="steps-enter"
                  className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3 py-2.5 font-display text-[12.5px] font-black text-slate-400"
                >
                  <Lock className="h-4 w-4 shrink-0" /> {t("방 입장하기")}
                </button>
              </>
            )}
            {step2State === "go" && (
              <>
                <p className="text-[11.5px] font-semibold text-slate-300">👉 {t("지금 여기!")}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                  {started ? t("경기 시작! 방에 들어가 [준비]를 누르세요!") : t("방이 열렸어요! 지금 입장하세요.")}
                </p>
                {nextMatch?.room_code ? (
                  <Link
                    to="/rooms/$code"
                    params={{ code: nextMatch.room_code }}
                    data-testid="steps-enter"
                    className={enterButtonClass}
                  >
                    <Swords className="h-4 w-4 shrink-0" /> {t("방 입장하기")} · {nextMatch.room_code}
                  </Link>
                ) : nextMatch?.id ? (
                  <button type="button" onClick={enterRoom} disabled={busy} data-testid="steps-enter" className={enterButtonClass}>
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Swords className="h-4 w-4 shrink-0" />}{" "}
                    {t("방 입장하기")}
                  </button>
                ) : (
                  <Link
                    to="/tournaments/$tournamentId"
                    params={{ tournamentId: tournament.id }}
                    data-testid="steps-enter"
                    className={enterButtonClass}
                  >
                    <Swords className="h-4 w-4 shrink-0" /> {t("방 입장하기")}
                  </Link>
                )}
              </>
            )}
          </StepCard>

          {/* ③ 경기 시작 · 결승까지 */}
          <StepCard no={3} state={step3State} title={t("경기 시작 · 결승까지")}>
            {step3State === "locked" ? (
              <p className="inline-flex items-center gap-1 text-[10.5px] text-slate-500">
                <Lock className="h-3 w-3 shrink-0" /> {t("방이 열리면 불이 켜져요")}
              </p>
            ) : (
              <>
                <p className="text-[11.5px] font-semibold text-slate-300">👉 {t("지금 여기!")}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                  {started ? t("경기 시작! 결승까지 화이팅!") : t("방이 열렸어요! 경기 시작을 기다려 주세요!")}
                </p>
                {nextMatch && (
                  <p className="mt-1 text-[10.5px] leading-snug text-slate-300">
                    {t(nextMatch.round_label || "")} {nextMatch.match_key} · <span className="text-slate-500">vs</span>{" "}
                    {t(nextMatch.opponent || "TBD")}
                  </p>
                )}
                <Link
                  to="/tournaments/$tournamentId"
                  params={{ tournamentId: tournament.id }}
                  data-testid="steps-bracket"
                  className="mt-2 inline-flex items-center justify-center gap-1 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 font-display text-[11.5px] font-semibold text-slate-200 hover:bg-white/[0.08]"
                >
                  {t("대진표 보기")} <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )}
          </StepCard>
        </ol>

        {error && (
          <p className="mt-2 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-[11px] text-rose-200">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
