import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, CheckCircle2, Clock3, Loader2, LogIn, Sparkles, Swords, UserPlus, Users } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { getTeamBoard } from "@/lib/team-fns";
import { countdownLabel, kstClock } from "@/lib/matchSchedule";
import { ensureMatchRoom } from "@/lib/tournament-fns";
import { teamSizeOfBoard } from "@/lib/teamMode";
import { startTimeLabel } from "@/lib/tournamentTime";
import { translateUi, useLang } from "@/lib/utils";

// 2026-12-22(화) 23:00 KST 재테스트 — 마이페이지 맨 위 '초등학생도 안 헷갈리는 1-2-3-4 참가 가이드'.
// 읽기 전용(getTeamBoard)만 쓴다 — 점수·동기화·타이머 로직은 건드리지 않는다.
//   1단계 로그인(이메일 확인) → 2단계 오늘 대회 신청/입장 → 3단계 초록불 버튼 1개만 → 4단계 맨 위 문제 풀기
// 이미 오늘 대회 팀에 등록된 계정이면 '내 팀 코드 · 바로 입장하기' 버튼이 바로 보인다.
const STATE_CLASS = {
  done: "border-white/10 bg-white/[0.02]",
  active: "border-amber-400/50 bg-amber-400/[0.07]",
  locked: "border-white/10 bg-white/[0.015] opacity-60",
};

const AMBER_BTN =
  "mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-300 px-3 py-2.5 font-display text-[12.5px] font-black text-[#1a1204] shadow-[0_0_22px_-6px_rgba(251,191,36,0.95)] ring-4 ring-amber-300/40 transition hover:bg-amber-200";
const GREEN_BTN =
  "mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-400 px-3 py-2.5 font-display text-[12.5px] font-black text-[#04120c] shadow-[0_0_22px_-6px_rgba(52,211,153,0.95)] ring-4 ring-emerald-300/50 transition hover:bg-emerald-300 disabled:opacity-60";

function GuideStep({ no, state, title, children, testId }) {
  const done = state === "done";
  const active = state === "active";
  return (
    <li
      data-step={no}
      data-state={state}
      data-testid={testId}
      className={`relative flex flex-col rounded-2xl border px-3 py-3 transition ${STATE_CLASS[state] || STATE_CLASS.locked}`}
    >
      <div className="flex items-center gap-2">
        <span
          className={`grid h-9 w-9 shrink-0 place-items-center rounded-full font-display text-[17px] font-black ${
            done
              ? "bg-white/10 text-emerald-300"
              : active
                ? "bg-amber-300 text-[#1a1204]"
                : "bg-white/5 text-slate-500"
          }`}
        >
          {done ? <CheckCircle2 className="h-4 w-4" /> : no}
        </span>
        <p
          className={`min-w-0 flex-1 break-keep text-[13px] font-bold leading-tight sm:text-[13.5px] ${
            done ? "text-slate-400" : active ? "text-white" : "text-slate-500"
          }`}
        >
          {title}
        </p>
      </div>
      <div className="mt-2 flex flex-1 flex-col">{children}</div>
    </li>
  );
}

export default function TonightGuideCard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [lang] = useLang();
  const t = (text) => translateUi(text, lang);
  const [board, setBoard] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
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

  const teamSize = teamSizeOfBoard(board, 2);
  const myTeam = board?.myTeam || null;
  const members = myTeam?.members || [];
  const joinedCount = members.filter((member) => member.joined).length;
  const nextMatch = board?.nextMatch || null;
  const startMs = Date.parse(tournament.starts_at || "");
  const hhmm = Number.isFinite(startMs) ? kstClock(startMs) : "23:00";
  const scheduledMs = Date.parse(nextMatch?.scheduled_at || tournament.starts_at || "");
  const hasSched = Number.isFinite(scheduledMs);
  const openAtMs = hasSched ? scheduledMs - 10 * 60 * 1000 : NaN;
  const roomOpen = Boolean(nextMatch?.room_code) || (Number.isFinite(openAtMs) && now >= openAtMs);
  const started = (hasSched && now >= scheduledMs) || nextMatch?.status === "live";
  const openHHMM = Number.isFinite(openAtMs) ? kstClock(openAtMs) : "";
  const inTeam = Boolean(myTeam);

  // 지금 눌러야 할 단계 딱 하나만 불이 켜진다(초록/황금 불빛 1개 원칙).
  const current = !user ? 1 : !inTeam ? 2 : started ? 4 : 3;
  const stateOf = (no) => (no < current ? "done" : no === current ? "active" : "locked");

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

  const enterHref = nextMatch?.room_code
    ? { to: "/rooms/$code", params: { code: nextMatch.room_code } }
    : { to: "/tournaments/$tournamentId", params: { tournamentId: tournament.id } };

  return (
    <section
      data-testid="tonight-guide"
      className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#070c1c]/80 p-3.5 sm:p-5"
    >
      <div className="relative">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 font-display text-[10px] font-bold uppercase tracking-[0.2em] text-amber-200">
              <Sparkles className="h-3.5 w-3.5 shrink-0" /> {t("🎯 초간단 참가 가이드")}
            </p>
            <h2 className="mt-1 break-keep text-lg font-extrabold leading-snug text-white sm:text-2xl">
              {t(`오늘 ${hhmm} 대회 참가 가이드`)}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-400/15 px-2 py-0.5 font-display text-[11px] font-bold text-amber-100">
                <Clock3 className="h-3.5 w-3.5 shrink-0" /> {t(startTimeLabel(tournament.starts_at, now))}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2 py-0.5 font-display text-[11px] font-semibold text-cyan-100">
                <Users className="h-3.5 w-3.5 shrink-0" /> {t(`${teamSize}:${teamSize} · ${teamSize}명 1팀`)}
              </span>
            </div>
            <p className="mt-1 break-keep text-[11px] text-slate-400">{t(tournament.name)}</p>
          </div>
        </div>

        <p data-testid="guide-help" className="mt-2 text-[11.5px] leading-relaxed text-slate-300">
          {t("불이 켜진 단계부터 순서대로 누르면 돼요! 초등학생도 1분이면 따라 할 수 있어요.")}
        </p>

        <ol className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {/* 1단계: 로그인 (이메일 확인) */}
          <GuideStep no={1} state={stateOf(1)} title={t("1단계: 로그인")} testId="guide-step-1">
            {user ? (
              <>
                <p className="text-[11.5px] font-semibold text-emerald-300">{t("✅ 로그인 완료!")}</p>
                <p data-no-i18n className="mt-1 break-all text-[11px] text-slate-200">
                  {user.email}
                </p>
                <p className="mt-0.5 text-[10.5px] leading-snug text-slate-500">
                  {t("내 이메일로 로그인했는지 확인해요.")}
                </p>
              </>
            ) : (
              <>
                <p className="text-[11px] leading-snug text-slate-300">{t("내 이메일로 로그인했는지 확인해요.")}</p>
                <Link to="/login" data-testid="guide-login" className={AMBER_BTN}>
                  <LogIn className="h-4 w-4 shrink-0" /> {t("로그인하기")}
                </Link>
              </>
            )}
          </GuideStep>

          {/* 2단계: 오늘 23:00 대회 신청 / 입장 */}
          <GuideStep no={2} state={stateOf(2)} title={t(`2단계: 오늘 ${hhmm} 대회 신청 / 입장`)} testId="guide-step-2">
            {inTeam ? (
              <>
                <p className="break-keep text-[11.5px] font-semibold text-emerald-300">
                  {t("✅ 내 팀:")} {t(myTeam.team_name_ko || myTeam.team_name)}
                  <span className="mx-1 text-slate-500">·</span>
                  <span className="font-display tracking-[0.14em] text-cyan-200">{myTeam.code}</span>
                </p>
                <p className="mt-0.5 text-[10.5px] text-slate-400">
                  {t(`팀원 ${joinedCount}/${members.length}명 합류`)}
                </p>
                <Link to={enterHref.to} params={enterHref.params} data-testid="guide-team-enter" className={GREEN_BTN}>
                  <Swords className="h-4 w-4 shrink-0" /> {t(`내 팀 코드 ${myTeam.code} · 바로 입장하기`)}
                </Link>
              </>
            ) : (
              <>
                <p className="text-[11px] leading-snug text-slate-300">
                  {t("아래 큰 버튼을 한 번만 누르면 돼요!")}
                </p>
                <Link
                  to="/team-register"
                  search={{ tournament: tournament.id, join: 1 }}
                  data-testid="guide-join"
                  className={AMBER_BTN}
                >
                  <UserPlus className="h-4 w-4 shrink-0" /> {t(`오늘 ${hhmm} 대회 신청하기`)}
                </Link>
                <p className="mt-1 text-[10px] leading-snug text-slate-500">
                  {t("한국어 1팀 · 한국어 2팀 빈 자리에 바로 합류돼요.")}
                </p>
              </>
            )}
          </GuideStep>

          {/* 3단계: 초록불 켜진 버튼 1개만 누르기 */}
          <GuideStep no={3} state={stateOf(3)} title={t("3단계: 초록불 켜진 버튼 1개만 누르기")} testId="guide-step-3">
            <p className="text-[11px] leading-snug text-slate-300">
              {t("[준비하기] 버튼 하나만 누르면 자동으로 시작돼요!")}
            </p>
            {inTeam && !roomOpen && hasSched && (
              <p
                data-testid="guide-room-countdown"
                className="mt-1 font-display text-[11px] font-bold tabular-nums text-cyan-200"
              >
                {t(`${openHHMM}에 방이 열려요 · 방 열림까지 ${countdownLabel(openAtMs, now)}`)}
              </p>
            )}
            {inTeam && roomOpen && nextMatch?.room_code && (
              <Link
                to="/rooms/$code"
                params={{ code: nextMatch.room_code }}
                data-testid="guide-room-enter"
                className={GREEN_BTN}
              >
                <Swords className="h-4 w-4 shrink-0" /> {t("방 입장하기")} · {nextMatch.room_code}
              </Link>
            )}
            {inTeam && roomOpen && !nextMatch?.room_code && nextMatch?.id && (
              <button type="button" onClick={enterRoom} disabled={busy} data-testid="guide-room-enter" className={GREEN_BTN}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Swords className="h-4 w-4 shrink-0" />}{" "}
                {t("방 입장하기")}
              </button>
            )}
            {started && <p className="mt-1 text-[10.5px] font-semibold text-emerald-300">{t("자동 시작! 이제 문제만 풀면 돼요.")}</p>}
            {stateOf(3) === "locked" && <p className="mt-1 text-[10.5px] text-slate-500">{t("이전 단계 끝나면 불 켜져요")}</p>}
          </GuideStep>

          {/* 4단계: 화면 맨 위 문제 풀기 */}
          <GuideStep no={4} state={stateOf(4)} title={t("4단계: 화면 맨 위 문제 풀기")} testId="guide-step-4">
            <p className="text-[11px] leading-snug text-slate-300">
              {t("문제가 화면 맨 위에 크게 나와요. 보기에서 정답을 고르면 점수가 쌓여요!")}
            </p>
            {stateOf(4) === "active" && (
              <p className="mt-1 text-[10.5px] font-semibold text-emerald-300">{t("지금 여기!")}</p>
            )}
            <Link
              to="/tournaments/$tournamentId"
              params={{ tournamentId: tournament.id }}
              className="mt-2 inline-flex items-center justify-center gap-1 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 font-display text-[11.5px] font-semibold text-slate-200 hover:bg-white/[0.08]"
            >
              {t("대진표 보기")} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </GuideStep>
        </ol>

        {error && (
          <p className="mt-2 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-[11px] text-rose-200">{error}</p>
        )}
      </div>
    </section>
  );
}
