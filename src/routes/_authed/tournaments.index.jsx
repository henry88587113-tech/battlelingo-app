import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronDown,
  Clock3,
  Crown,
  FlaskConical,
  History,
  Loader2,
  MonitorPlay,
  Play,
  RefreshCw,
  Sparkles,
  Trash2,
  Trophy,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { CountryFlag } from "@/components/profile/CountryFlag";
import CreatePipelineDialog from "@/components/tournaments/CreatePipelineDialog";
import EntryDialog from "@/components/tournaments/EntryDialog";
import PipelineTimeline from "@/components/tournaments/PipelineTimeline";
import WorldCupBracket from "@/components/tournaments/WorldCupBracket";
import MatchResultBoard from "@/components/tournaments/MatchResultBoard";
import { useAuth } from "@/lib/AuthContext";
import { normalizeCountry } from "@/lib/countries";
import {
  SIM_CUT_TOP100,
  SIM_CUT_TOP32,
  SIM_RESERVE_COUNT,
  SIM_RELAY,
  SIM_STAGE_LABEL,
  SIM_STAGE_ORDER,
  STAGE_META,
  buildSimLeague,
  formatKst,
  simCountdownText,
  simNextStageOf,
  simPlayerCount,
} from "@/lib/tournament";
import { listTournaments } from "@/lib/tournament-fns";
import { kstDateParts, startTimeLabel, tournamentPhaseOf } from "@/lib/tournamentTime";
import { getTeamBoard } from "@/lib/team-fns";
import { teamSizeOfTournament } from "@/lib/teamMode";
import { useMyProfile } from "@/hooks/useMyProfile";
import { useTournamentScheduler } from "@/hooks/useTournamentScheduler";
import { localeOf, translateUi, useLang } from "@/lib/utils";

export const Route = createFileRoute("/_authed/tournaments/")({
  validateSearch: (search) => ({
    sim: typeof search?.sim === "string" ? search.sim.trim() : "",
  }),
  head: () => ({
    meta: [
      { title: "토너먼트 · BATTLE LINGO" },
      {
        name: "description",
        content: "참가 신청부터 예선·TOP100·TOP32·조별리그·결승까지 이어지는 대회 파이프라인.",
      },
    ],
  }),
  component: TournamentsRoute,
});

function TournamentsRoute() {
  const { sim } = Route.useSearch();
  if (sim) return <SimLeagueView leagueId={sim} />;
  return <TournamentsPage />;
}

const SIM_STAGE_UI = ["QUALIFIER", "TOP100", "GROUP", "R16", "QF", "SF", "FINAL"];

/* ──────────────────────────────────────────────────────────────
 * 대회 목록 분류 도우미
 *   · 오늘 23:00 실전 테스트처럼 '지금 봐야 하는 대회'는 목록 맨 위에 크게,
 *   · 끝났거나 지난 날짜의 테스트·1,000명 시뮬레이션은 접힌 기록 섹션으로 내린다.
 * 화면 정렬·표시만 다룬다 — 대회 문서는 읽기만 하고 쓰지 않는다.
 * ────────────────────────────────────────────────────────────── */
// 팀 현황(완료 팀 수·남은 자리)은 getTeamBoard(읽기 전용)에서 실시간으로 가져온다.
function teamStatsOf(board, tournament) {
  const total =
    Number(board?.tournament?.max_teams) ||
    Number(board?.capacity) ||
    Number(tournament?.team_capacity) ||
    Number(tournament?.size) ||
    0;
  const teams = board?.teams || [];
  const prepared = board?.preparedTeams || [];
  const completed = teams.filter((team) => {
    const members = team?.members || [];
    return members.length > 0 && members.every((member) => member.joined);
  }).length;
  return {
    total,
    completed,
    left: Math.max(0, total - completed),
    openSeats: prepared.reduce((sum, team) => sum + (Number(team.open_seats) || 0), 0),
  };
}

function useNow(intervalMs = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

const PHASE_TONE = {
  upcoming: "border-amber-400/50 bg-amber-400/15 text-amber-100",
  live: "border-cyan-400/40 bg-cyan-400/15 text-cyan-100",
  finished: "border-slate-500/30 bg-slate-500/10 text-slate-300",
  past: "border-slate-500/30 bg-slate-500/10 text-slate-300",
};

const PHASE_LABEL = { upcoming: "진행 예정", live: "진행 중", finished: "종료", past: "종료" };

/* ── 맨 위 강조 카드 (오늘 23:00 실전 테스트 등 '지금 봐야 할 대회') ── */
function FeaturedTournamentCard({ tournament, phase, board, now }) {
  const [lang] = useLang();
  const t = (text) => translateUi(text, lang);
  const teamSize = teamSizeOfTournament(tournament);
  const stats = board ? teamStatsOf(board, tournament) : null;
  const total = stats?.total || Number(tournament.team_capacity) || Number(tournament.size) || 0;
  const isTeam = tournament.pipeline !== "open";
  const percent = stats && total ? Math.min(100, Math.round((stats.completed / total) * 100)) : 0;

  // 2026-12-22 재테스트: '사람 빈 자리 몇 개 + 봇 자동 채움' 대회인지 판별한다(읽기 전용).
  //   봇 팀원 이메일(@bot.battlelingo.local)이 있는 팀 = 봇 팀, 없으면 사람 팀.
  //   → 사람 좌석(2팀 × 2명 = 4자리)만 빈자리로 열리고, 봇 14팀은 자동 채움 완료로 보여 준다.
  const boardTeams = board?.teams || [];
  const isBotMember = (member) => String(member?.email || "").toLowerCase().endsWith("@bot.battlelingo.local");
  const botTeams = boardTeams.filter((team) => (team.members || []).some(isBotMember));
  const humanTeams = boardTeams.filter((team) => !(team.members || []).some(isBotMember));
  const humanJoin = isTeam && boardTeams.length > 0 && botTeams.length > 0 && humanTeams.length > 0;
  const humanSlots = humanTeams.length * teamSize;
  const humanOpen = humanTeams.reduce((sum, team) => sum + (Number(team.open_seats) || 0), 0);
  const preparedTeams = board?.preparedTeams || [];
  const hhmm = kstDateParts(tournament.starts_at)?.hhmm || "23:00";
  const openPct = humanSlots ? Math.min(100, Math.round(((humanSlots - humanOpen) / humanSlots) * 100)) : 0;

  if (humanJoin) {
    return (
      <section
        data-testid="tournament-featured"
        className="relative overflow-hidden rounded-2xl border-2 border-amber-400/60 bg-gradient-to-br from-amber-400/[0.16] via-rose-500/[0.07] to-cyan-400/[0.08] p-3.5 shadow-[0_0_38px_-14px_rgba(251,191,36,0.65)] sm:p-5"
      >
        <div className="pointer-events-none absolute -right-16 -top-20 h-44 w-44 rounded-full bg-amber-400/15 blur-3xl" />
        <div className="relative">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 font-display text-[9.5px] font-bold uppercase tracking-[0.2em] text-amber-200">
              <Trophy className="h-3.5 w-3.5 shrink-0" /> FEATURED TOURNAMENT
            </p>
            <span
              className={`shrink-0 rounded-full border px-2.5 py-0.5 font-display text-[10px] font-bold tracking-[0.04em] ${PHASE_TONE[phase] || PHASE_TONE.upcoming}`}
            >
              {t(PHASE_LABEL[phase] || "진행 예정")}
            </span>
          </div>
          <Link to="/tournaments/$tournamentId" params={{ tournamentId: tournament.id }} className="mt-1.5 block">
            <h2
              data-testid="featured-title"
              className="break-keep text-[16px] font-extrabold leading-snug text-white transition hover:text-amber-100 sm:text-2xl"
            >
              {t(`오늘 밤 ${hhmm} 대회 신청하기 (${humanSlots}명 한정 · ${teamSize}:${teamSize})`)}
            </h2>
          </Link>
          <p className="mt-1 break-keep text-[11px] leading-snug text-slate-300 sm:text-xs">{t(tournament.name)}</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-400/15 px-2 py-1 font-display text-[11.5px] font-bold text-amber-100 sm:text-xs">
              <Clock3 className="h-3.5 w-3.5 shrink-0" /> {t(startTimeLabel(tournament.starts_at, now))}
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2 py-1 font-display text-[11.5px] font-semibold text-cyan-100 sm:text-xs">
              <Users className="h-3.5 w-3.5 shrink-0" /> {t(`${teamSize}:${teamSize} · ${teamSize}명 1팀`)}
            </span>
          </div>

          <div className="mt-2.5 rounded-xl border border-white/10 bg-black/25 px-3 py-2">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <p data-testid="featured-human-spots" className="text-[13px] font-extrabold text-white sm:text-sm">
                {t(`남은 자리: ${humanOpen}/${humanSlots}명`)}
              </p>
              <span
                data-testid="featured-bots"
                className="rounded-full border border-emerald-400/50 bg-emerald-400/15 px-2 py-0.5 font-display text-[10px] font-bold text-emerald-200"
              >
                {t(`🤖 봇 ${botTeams.length}팀 자동 채움 완료`)}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all"
                style={{ width: `${openPct}%` }}
              />
            </div>
            {preparedTeams.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5" data-testid="featured-open-teams">
                {preparedTeams.map((team) => (
                  <span
                    key={team.code}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10.5px] text-slate-200"
                  >
                    {t(team.team_name_ko || team.team_name)}
                    <span className="font-display tracking-[0.14em] text-cyan-200">{team.code}</span>
                    <span className="text-slate-500">·</span>
                    {t("빈자리")} {t(`${team.open_seats}명 남음`)}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="mt-3 flex items-stretch gap-2">
            {humanOpen > 0 ? (
              <Link
                to="/team-register"
                search={{ tournament: tournament.id, join: 1 }}
                data-testid="featured-join"
                className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2.5 font-display text-[12.5px] font-extrabold text-[#1a1204] shadow-[0_8px_24px_-10px_rgba(251,191,36,0.95)] transition hover:bg-amber-300 sm:text-[14px]"
              >
                <UserPlus className="h-4 w-4 shrink-0" /> {t(`오늘 ${hhmm} 대회 신청하기`)}
              </Link>
            ) : (
              <span
                data-testid="featured-join"
                className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 font-display text-[12.5px] font-bold text-slate-400 sm:text-[14px]"
              >
                {t("팀 자리 마감")}
              </span>
            )}
            <Link
              to="/tournaments/$tournamentId"
              params={{ tournamentId: tournament.id }}
              data-testid="featured-bracket"
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-3 py-2.5 font-display text-[12px] font-semibold text-cyan-100 transition hover:bg-cyan-400/20 sm:text-[13px]"
            >
              <MonitorPlay className="h-4 w-4 shrink-0" /> {t("대진표 / 중계")}
            </Link>
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-slate-300">
            {t("버튼을 한 번 누르면 빈 자리 팀(한국어 1팀 · 한국어 2팀) 합류 화면으로 바로 이동해요.")}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section
      data-testid="tournament-featured"
      className="relative overflow-hidden rounded-2xl border-2 border-amber-400/60 bg-gradient-to-br from-amber-400/[0.16] via-rose-500/[0.07] to-cyan-400/[0.08] p-3.5 shadow-[0_0_38px_-14px_rgba(251,191,36,0.65)] sm:p-5"
    >
      <div className="pointer-events-none absolute -right-16 -top-20 h-44 w-44 rounded-full bg-amber-400/15 blur-3xl" />
      <div className="relative">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 font-display text-[9.5px] font-bold uppercase tracking-[0.2em] text-amber-200">
            <Trophy className="h-3.5 w-3.5 shrink-0" /> FEATURED TOURNAMENT
          </p>
          <span
            className={`shrink-0 rounded-full border px-2.5 py-0.5 font-display text-[10px] font-bold tracking-[0.04em] ${PHASE_TONE[phase] || PHASE_TONE.upcoming}`}
          >
            {t(PHASE_LABEL[phase] || "진행 예정")}
          </span>
        </div>
        <Link to="/tournaments/$tournamentId" params={{ tournamentId: tournament.id }} className="mt-1.5 block">
          <h2 className="break-keep text-[15px] font-extrabold leading-snug text-white transition hover:text-amber-100 sm:text-xl">
            {tournament.name}
          </h2>
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-400/15 px-2 py-1 font-display text-[11.5px] font-bold text-amber-100 sm:text-xs">
            <Clock3 className="h-3.5 w-3.5 shrink-0" /> {t(startTimeLabel(tournament.starts_at, now))}
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2 py-1 font-display text-[11.5px] font-semibold text-cyan-100 sm:text-xs">
            <Users className="h-3.5 w-3.5 shrink-0" /> {t(`${teamSize}:${teamSize} · ${teamSize}명 1팀`)}
          </span>
        </div>

        {stats && (
          <div className="mt-2.5 rounded-xl border border-white/10 bg-black/25 px-3 py-2">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <p data-testid="featured-team-stat" className="text-[11.5px] font-semibold text-white sm:text-xs">
                {t(`현재 ${stats.completed}/${total}팀 완료 (빈자리 실시간 반영)`)}
              </p>
              {stats.left > 0 && (
                <span className="rounded-full border border-emerald-400/50 bg-emerald-400/15 px-2 py-0.5 font-display text-[10px] font-bold text-emerald-200">
                  {t(`남은 자리 ${stats.left}팀`)}
                </span>
              )}
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all"
                style={{ width: `${percent}%` }}
              />
            </div>
          </div>
        )}

        <div className="mt-3 flex items-stretch gap-2">
          {isTeam ? (
            <Link
              to="/team-register"
              search={{ tournament: tournament.id, join: 1 }}
              data-testid="featured-join"
              className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2.5 font-display text-[12px] font-extrabold text-[#1a1204] shadow-[0_8px_24px_-10px_rgba(251,191,36,0.95)] transition hover:bg-amber-300 sm:text-[13px]"
            >
              <UserPlus className="h-4 w-4 shrink-0" /> {t("참가 신청 · 팀 합류")}
            </Link>
          ) : (
            <Link
              to="/tournaments/$tournamentId"
              params={{ tournamentId: tournament.id }}
              className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2.5 font-display text-[12px] font-extrabold text-[#1a1204] transition hover:bg-amber-300 sm:text-[13px]"
            >
              <UserPlus className="h-4 w-4 shrink-0" /> {t("참가 신청")}
            </Link>
          )}
          <Link
            to="/tournaments/$tournamentId"
            params={{ tournamentId: tournament.id }}
            data-testid="featured-bracket"
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-3 py-2.5 font-display text-[12px] font-semibold text-cyan-100 transition hover:bg-cyan-400/20 sm:text-[13px]"
          >
            <MonitorPlay className="h-4 w-4 shrink-0" /> {t("대진표 / 중계")}
          </Link>
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-slate-300">
          {t("팀 코드 없이도 카드에서 팀을 고르면 바로 합류돼요.")}
        </p>
      </div>
    </section>
  );
}

/* ── 일반/기록 대회 카드 ── */
function TournamentRowCard({ tournament, phase, now, muted = false, onReload }) {
  const [lang] = useLang();
  const { user } = useAuth();
  const t = (text) => translateUi(text, lang);
  const phaseKey = PHASE_TONE[phase] ? phase : "finished";
  const stage = STAGE_META[tournament.stageKey] || STAGE_META.ENTRY;
  const capacity = Number(tournament.team_capacity) || Number(tournament.size) || 0;
  const joined = Number(tournament.teamCount ?? (tournament.teams || []).length ?? tournament.approved) || 0;
  const teamSize = teamSizeOfTournament(tournament);
  const isTeam = tournament.pipeline !== "open";
  const startValue = tournament.starts_at || tournament.stageRows?.[0]?.open_at;

  return (
    <div className={`panel p-4 ${muted ? "bg-white/[0.02]" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <Link to="/tournaments/$tournamentId" params={{ tournamentId: tournament.id }} className="min-w-0 flex-1">
          <p className="font-display text-[9px] uppercase tracking-[0.18em] text-slate-500">
            {t(tournament.pipeline === "open" ? "오픈 챔피언십" : "팀 브래킷")} · {tournament.mode} ·{" "}
            {t(tournament.format === "relay5" ? "5판 릴레이" : "단판")}
          </p>
          <h2 className="mt-1 break-keep text-sm font-semibold leading-snug text-white transition hover:text-cyan-200">
            {tournament.name}
          </h2>
        </Link>
        <span
          className={`shrink-0 rounded-full border px-2 py-0.5 font-display text-[9px] tracking-[0.1em] ${PHASE_TONE[phaseKey]}`}
        >
          {t(PHASE_LABEL[phaseKey])}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-500">
        <span>
          {t("일시")} {t(startTimeLabel(startValue, now))}
        </span>
        <span>{t(`정원 ${capacity}팀`)}</span>
        <span>{t(`참가 ${joined}팀`)}</span>
        {!muted && capacity > 0 && joined < capacity && <span>{t(`남은 자리 ${capacity - joined}팀`)}</span>}
        <span className="text-cyan-300">
          {t("현재")} {t(stage.ko)}
        </span>
        {tournament.matchCount > 0 && (
          <span>
            {t("매치")} {tournament.matchCount}
          </span>
        )}
      </div>
      <div className="mt-2.5">
        <PipelineTimeline stages={tournament.stageRows} dense />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
        {tournament.champion ? (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-[11px] text-amber-200">
            <Crown className="h-3 w-3" /> {t("우승")} {tournament.champion}
          </span>
        ) : (
          <span className="font-display text-[10px] text-slate-500">
            {t(`${teamSize}:${teamSize} · ${teamSize}명 1팀`)}
          </span>
        )}
        <div className="flex flex-wrap items-center gap-1.5">
          {!muted &&
            (isTeam ? (
              <Link
                to="/team-register"
                search={{ tournament: tournament.id, join: 1 }}
                className="rounded-xl border border-amber-400/40 bg-amber-400/15 px-3 py-1.5 font-display text-[11px] font-semibold text-amber-100 transition hover:bg-amber-400/25"
              >
                {t("참가 신청 · 팀 합류")}
              </Link>
            ) : user ? (
              <EntryDialog tournamentId={tournament.id} teams={tournament.teams || []} onDone={onReload} label="참가 신청" />
            ) : (
              <Link
                to="/login"
                className="rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 font-display text-[11px] font-semibold text-cyan-100 transition hover:bg-cyan-400/20"
              >
                {t("로그인 후 신청")}
              </Link>
            ))}
          <Link
            to="/tournaments/$tournamentId"
            params={{ tournamentId: tournament.id }}
            className="rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 font-display text-[11px] font-semibold text-cyan-100 transition hover:bg-cyan-400/20"
          >
            {t("대진표 / 중계")}
          </Link>
        </div>
      </div>
    </div>
  );
}

function TournamentsPage() {
  const { user } = useAuth();
  const { name: myName, profile } = useMyProfile();
  const navigate = useNavigate();
  const [lang] = useLang();
  const t = (text) => translateUi(text, lang);
  const [rows, setRows] = useState([]);
  const [sims, setSims] = useState([]);
  const [boards, setBoards] = useState({});
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState("");
  const now = useNow(30000);
  const rowsRef = useRef([]);

  const load = useCallback(async () => {
    try {
      const [data, simPage] = await Promise.all([
        listTournaments(),
        base44.entities.Tournament.filter({ pipeline: "sim" }, { sort: "-created_date", limit: 12 }).catch(() => ({ items: [] })),
      ]);
      setRows(data || []);
      setSims(simPage.items || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // 팀 대회의 '완료 팀 수 / 빈자리'를 15초마다 다시 읽는다(읽기 전용 · 대회 문서는 쓰지 않음).
  const loadBoards = useCallback(async (list) => {
    const targets = (list || []).filter((row) => row.pipeline === "team_bracket").slice(0, 6);
    if (!targets.length) return;
    const entries = await Promise.all(
      targets.map(async (row) => {
        try {
          const board = await getTeamBoard({ data: { tournamentId: row.id } });
          return [row.id, board];
        } catch {
          return [row.id, null];
        }
      }),
    );
    setBoards((prev) => {
      const next = { ...prev };
      for (const [id, board] of entries) if (board) next[id] = board;
      return next;
    });
  }, []);

  useEffect(() => {
    rowsRef.current = rows;
    if (loading || !rows.length) return undefined;
    loadBoards(rows);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") loadBoards(rowsRef.current);
    }, 15000);
    return () => clearInterval(timer);
  }, [loading, rows, loadBoards]);

  useTournamentScheduler("", load);

  const createSim = async (mode) => {
    if (creating) return;
    setCreating(mode);
    try {
      const teamMode = mode === "team3";
      const record = await base44.entities.Tournament.create({
        name: teamMode ? "🌍 BATTLE LINGO 월드컵 · 3:3 팀전 1,002명 시뮬레이션" : "🌍 BATTLE LINGO 월드컵 · 개인전 1,000명 시뮬레이션",
        description: "1,000명 다국적 참가자 1차 예선 → TOP100 → 2차 선발 32강 → A~H조 조별리그 → 16강 교차 → 결승. 공식 랭킹·전적과 분리된 시뮬레이션 대회입니다.",
        size: teamMode ? 1002 : 1000,
        status: "live",
        pipeline: "sim",
        mode: teamMode ? "3v3" : "1v1",
        format: "relay5",
        language: "ko",
        relay_games: SIM_RELAY,
        host_email: user?.email || "",
        host_name: myName || user?.full_name || "BATTLE LINGO 운영팀",
        champion: "",
        target_players: teamMode ? 1002 : 1000,
        sim_seed: Math.floor(Math.random() * 2000000000),
        sim_stage: "QUALIFIER",
        sim_stage_times: { QUALIFIER: new Date().toISOString() },
        sim_players: teamMode ? 1002 : 1000,
        sim_owner_name: myName || user?.full_name || "",
        sim_owner_email: user?.email || "",
        sim_owner_country: normalizeCountry(profile?.country),
      });
      toast.success(`${simPlayerCount(record).toLocaleString("en-US")}명 다국적 대회를 만들었습니다!`);
      navigate({ to: "/tournaments", search: { sim: record.id } });
    } catch (error) {
      toast.error(error?.message || "시뮬레이션 대회를 만들지 못했습니다.");
    } finally {
      setCreating("");
    }
  };

  // 지금 봐야 할 대회(진행 중·예정)를 최상단으로 — 시작 시각이 가까운 순.
  // 끝났거나 지난 날짜의 테스트 대회는 '종료·시뮬레이션 기록' 접힘 섹션으로.
  const { active, records } = useMemo(() => {
    const live = [];
    const past = [];
    for (const tournament of rows) {
      const phase = tournamentPhaseOf(tournament, now);
      if (phase === "upcoming" || phase === "live") live.push({ tournament, phase });
      else past.push({ tournament, phase });
    }
    const startMs = (tournament) => {
      const ms = Date.parse(tournament?.starts_at || "");
      return Number.isFinite(ms) ? ms : Number.MAX_SAFE_INTEGER;
    };
    live.sort((a, b) => {
      if (a.phase !== b.phase) return a.phase === "live" ? -1 : 1;
      return startMs(a.tournament) - startMs(b.tournament);
    });
    past.sort((a, b) => startMs(b.tournament) - startMs(a.tournament));
    return { active: live, records: past };
  }, [rows, now]);

  const recordsCount = records.length + sims.length;

  return (
    <div className="space-y-4 pb-16">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Tournament</p>
          <h1 className="mt-1 text-xl font-bold text-white sm:text-3xl">{t("대회 파이프라인")}</h1>
          <p className="mt-1 text-[11px] text-slate-400 sm:text-sm">{t("참가 신청 → 예선 → 16강 → 8강 → 4강 → 결승")}</p>
        </div>
        {user?.role === "admin" && <CreatePipelineDialog />}
      </header>

      {loading ? (
        <div className="panel flex items-center justify-center gap-2 px-5 py-12 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> {t("대회를 불러오는 중…")}
        </div>
      ) : (
        <>
          <section className="space-y-2.5">
            {active.length === 0 ? (
              <div className="panel flex flex-col items-center gap-3 px-5 py-10 text-center">
                <Trophy className="h-6 w-6 text-slate-600" />
                <p className="text-sm text-slate-400">{t("예정된 대회가 없습니다.")}</p>
              </div>
            ) : (
              <>
                <h2 className="flex items-center gap-1.5 font-display text-[10px] font-bold uppercase tracking-[0.16em] text-cyan-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-cyan-300" /> {t("지금 진행·예정 대회")}
                </h2>
                {active.map(({ tournament, phase }, index) =>
                  index === 0 ? (
                    <FeaturedTournamentCard
                      key={tournament.id}
                      tournament={tournament}
                      phase={phase}
                      board={boards[tournament.id] || null}
                      now={now}
                    />
                  ) : (
                    <TournamentRowCard
                      key={tournament.id}
                      tournament={tournament}
                      phase={phase}
                      now={now}
                      onReload={load}
                    />
                  ),
                )}
              </>
            )}
          </section>

          {/* 종료된 지난 테스트·1,000명 시뮬레이션은 접힌 기록 섹션으로 내린다 (문서 삭제 없음) */}
          <details className="group panel overflow-hidden p-0" data-testid="tournament-records">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 transition hover:bg-white/[0.03] [&::-webkit-details-marker]:hidden">
              <span className="flex min-w-0 items-center gap-2">
                <History className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="min-w-0">
                  <span className="block text-[12.5px] font-semibold text-slate-200">
                    {t(`종료·시뮬레이션 기록 (${recordsCount})`)}
                  </span>
                  <span className="block text-[10px] leading-relaxed text-slate-500">
                    {t("지난 테스트·종료된 대회와 1,000명 시뮬레이션 기록입니다. 누르면 펼쳐집니다.")}
                  </span>
                </span>
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition group-open:rotate-180" />
            </summary>
            <div className="space-y-3 border-t border-white/10 p-3">
              {records.length > 0 && (
                <div className="grid gap-3 lg:grid-cols-2">
                  {records.map(({ tournament, phase }) => (
                    <TournamentRowCard
                      key={tournament.id}
                      tournament={tournament}
                      phase={phase}
                      now={now}
                      muted
                      onReload={load}
                    />
                  ))}
                </div>
              )}

              <section className="relative overflow-hidden rounded-xl border border-violet-400/25 bg-white/[0.02] p-3.5">
                <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-violet-500/15 blur-3xl" />
                <div className="relative flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-violet-300">
                      <FlaskConical className="h-3.5 w-3.5" /> 1,000명 다국적 대회 시뮬레이션
                    </p>
                    <h2 className="mt-1 text-base font-bold text-white">예선 → 32강 조별 자동 배정 → 결승까지 한 번에</h2>
                    <p className="mt-1 max-w-2xl text-[11.5px] leading-relaxed text-slate-400">
                      1,000명 다국적 참가자(국기·닉네임)가 1차 예선 5종목을 치러 상위 100명이 2차 선발에 오르고, 2차 선발 상위
                      32명(팀)이 A~H조 8개 조에 자동 배정됩니다. 조별 1·2위가 16강에 올라 교차 배정 후 결승까지, 대진표 초 단위
                      카운트다운과 중계화면·승패 점수판·팡파레까지 이어집니다. 공식 랭킹·전적은 오염되지 않습니다.
                    </p>
                  </div>
                  {user?.role === "admin" ? (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => createSim("solo")}
                        disabled={Boolean(creating)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/40 bg-violet-500/15 px-3 py-2 font-display text-[11px] font-semibold text-violet-100 transition hover:bg-violet-500/25 disabled:opacity-60"
                      >
                        {creating === "solo" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />} 개인전 1,000명
                      </button>
                      <button
                        type="button"
                        onClick={() => createSim("team3")}
                        disabled={Boolean(creating)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/40 bg-violet-500/15 px-3 py-2 font-display text-[11px] font-semibold text-violet-100 transition hover:bg-violet-500/25 disabled:opacity-60"
                      >
                        {creating === "team3" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Users className="h-3.5 w-3.5" />} 3:3 팀전 1,002명
                      </button>
                    </div>
                  ) : (
                    <span className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[10.5px] text-slate-400">
                      시뮬레이션 대회는 누구나 관전할 수 있습니다.
                    </span>
                  )}
                </div>
                {sims.length > 0 && (
                  <div className="relative mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                    {sims.map((item) => {
                      const finished = item.status === "finished" || item.sim_stage === "DONE";
                      return (
                        <Link
                          key={item.id}
                          to="/tournaments"
                          search={{ sim: item.id }}
                          className="group flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 transition hover:border-violet-400/40 hover:bg-violet-500/10"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-[12px] font-semibold text-white">{item.name}</span>
                            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[9.5px] text-slate-500">
                              <span>{translateUi(item.mode === "3v3" ? "3:3 팀전" : "개인전 1v1", lang)}</span>
                              <span>·</span>
                              <span>{simPlayerCount(item).toLocaleString("en-US")}명</span>
                              <span>·</span>
                              <span className={finished ? "text-amber-300" : "text-cyan-300"}>
                                {finished
                                  ? translateUi(`종료${item.champion ? ` · 우승 ${item.champion}` : ""}`, lang)
                                  : translateUi(SIM_STAGE_LABEL[item.sim_stage] || "예선", lang)}
                              </span>
                            </span>
                          </span>
                          <span className="shrink-0 rounded-lg border border-white/10 px-2 py-1 font-display text-[9px] text-slate-300 group-hover:border-violet-400/40 group-hover:text-violet-200">
                            {translateUi("대진표", lang)}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </details>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- 시뮬레이션 대회 화면
function msLabel(ms) {
  const value = Math.max(0, Number(ms) || 0);
  const total = Math.round(value / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function LiveCountdown({ target, prefix = "경기 시작까지", compact = false }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const label = simCountdownText(target, now);
  if (!label) return null;
  const over = Date.parse(target) - now <= 0;
  return (
    <span className={`inline-flex items-center gap-1 font-display tabular-nums ${over ? "text-rose-300" : "text-cyan-200"}`}>
      {!compact && <span className="text-[9px] text-slate-500">{prefix}</span>}
      <span className={compact ? "text-[10px]" : "text-[11px]"}>{label}</span>
    </span>
  );
}

function SimMatchRow({ match, leagueId, played, canWatch = false, onResult }) {
  const sides = [
    { entrant: match.a, score: match.totalA, winner: played && match.winnerSide === "a", label: match.aLabel },
    { entrant: match.b, score: match.totalB, winner: played && match.winnerSide === "b", label: match.bLabel },
  ];
  return (
    <div className="rounded-lg border border-white/10 bg-white/[0.025] px-2 py-1.5">
      <div className="flex items-center justify-between gap-1">
        <span className="truncate font-display text-[8px] uppercase tracking-[0.14em] text-slate-500">{match.label}</span>
        {match.walkover ? (
          <span className="shrink-0 rounded bg-violet-500/20 px-1 font-display text-[7.5px] text-violet-200">
            부전승 · {match.absentName} 불참
          </span>
        ) : played ? (
          <span className="shrink-0 font-display text-[8px] text-emerald-300">종료</span>
        ) : match.scheduledAt ? (
          <LiveCountdown target={match.scheduledAt} compact />
        ) : (
          <span className="shrink-0 font-display text-[8px] text-slate-600">예정</span>
        )}
      </div>
      {sides.map((row, index) => (
        <div key={index} className={`mt-0.5 flex items-center justify-between gap-2 ${row.winner ? "text-amber-100" : "text-slate-300"}`}>
          <span className="flex min-w-0 items-center gap-1">
            {row.entrant?.country ? <CountryFlag code={row.entrant.country} className="h-2.5 w-3.5" /> : null}
            <span className={`truncate text-[10.5px] ${row.winner ? "font-bold" : ""}`}>{row.entrant?.nickname || row.label}</span>
            {played && row.entrant && row.entrant.id && (
              <span
                className={`shrink-0 rounded px-1 font-display text-[7px] font-bold ${
                  row.winner ? "bg-emerald-400/20 text-emerald-200" : "bg-rose-500/15 text-rose-300/90"
                }`}
              >
                {row.winner ? "WIN" : "LOSE"}
              </span>
            )}
          </span>
          {played && <span className={`shrink-0 font-display text-[10px] tabular-nums ${row.winner ? "text-amber-200" : "text-slate-400"}`}>{Number(row.score || 0).toLocaleString("en-US")}</span>}
        </div>
      ))}
      <div className="mt-1 flex items-center gap-1">
        {canWatch && match.a && match.b && (
          <Link
            to="/broadcast"
            search={{ sim: leagueId, match: match.key }}
            className="flex flex-1 items-center justify-center gap-1 rounded border border-rose-400/30 bg-rose-500/10 py-0.5 font-display text-[8.5px] text-rose-200 transition hover:bg-rose-500/20"
          >
            <MonitorPlay className="h-2.5 w-2.5" /> 중계
          </Link>
        )}
        {played && onResult && (
          <button
            type="button"
            onClick={() => onResult(match)}
            className="flex flex-1 items-center justify-center gap-1 rounded border border-amber-400/30 bg-amber-400/10 py-0.5 font-display text-[8.5px] text-amber-200 transition hover:bg-amber-400/20"
          >
            <Trophy className="h-2.5 w-2.5" /> 승패 점수판
          </button>
        )}
      </div>
    </div>
  );
}

function SimLeagueView({ leagueId }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(50);
  const [resultMatch, setResultMatch] = useState(null);
  const [soundOn, setSoundOn] = useState(true);
  const isAdmin = user?.role === "admin";

  const load = useCallback(async () => {
    try {
      const row = await base44.entities.Tournament.get(leagueId).catch(() => null);
      setRecord(row && row.pipeline === "sim" ? row : null);
    } finally {
      setLoading(false);
    }
  }, [leagueId]);

  useEffect(() => {
    load();
    const unsubscribe = base44.entities.Tournament.subscribe(() => load());
    return unsubscribe;
  }, [load]);

  const sim = useMemo(() => (record ? buildSimLeague(record) : null), [record]);

  const advance = async () => {
    if (!sim || !record) return;
    const next = simNextStageOf(sim.stage);
    setBusy("advance");
    try {
      if (next === "DONE") {
        const finalMatch = sim.knockoutByStage.FINAL ? sim.knockoutByStage.FINAL[0] : null;
        await base44.entities.Tournament.update(record.id, {
          sim_stage: "DONE",
          status: "finished",
          champion: finalMatch ? finalMatch.winner || "" : "",
        });
        toast.success(`🏆 우승자 확정: ${finalMatch ? finalMatch.winner || "-" : "-"}`);
      } else {
        await base44.entities.Tournament.update(record.id, {
          sim_stage: next,
          status: "live",
          sim_stage_times: { ...(record.sim_stage_times || {}), [next]: new Date().toISOString() },
        });
        toast.success(
          next === "TOP100"
            ? "1차 예선 집계 완료 · TOP100 발표!"
            : next === "GROUP"
              ? "2차 선발 집계 완료 · 32강 조별 자동 배정!"
              : `${SIM_STAGE_LABEL[next]} 대진 확정 · 다음 경기 일정이 열렸습니다!`,
        );
      }
      await load();
    } catch (error) {
      toast.error(error?.message || "진행하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const reschedule = async () => {
    if (!sim || !record) return;
    setBusy("schedule");
    try {
      await base44.entities.Tournament.update(record.id, {
        sim_stage_times: { ...(record.sim_stage_times || {}), [sim.stage]: new Date().toISOString() },
      });
      toast.success("지금부터 다시 카운트다운을 시작합니다.");
      await load();
    } catch (error) {
      toast.error(error?.message || "일정을 다시 잡지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const remove = async () => {
    if (!record) return;
    if (!window.confirm("이 시뮬레이션 대회를 삭제할까요? 공식 랭킹·전적과는 무관합니다.")) return;
    setBusy("delete");
    try {
      await base44.entities.Tournament.delete(record.id);
      navigate({ to: "/tournaments" });
    } catch (error) {
      toast.error(error?.message || "삭제하지 못했습니다.");
      setBusy("");
    }
  };

  if (loading) {
    return (
      <div className="panel flex items-center justify-center gap-2 px-5 py-14 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" /> 시뮬레이션 대회를 불러오는 중…
      </div>
    );
  }
  if (!record || !sim) {
    return (
      <div className="panel px-5 py-14 text-center">
        <p className="text-sm text-slate-400">시뮬레이션 대회를 찾을 수 없습니다.</p>
        <Link to="/tournaments" className="mt-4 inline-flex items-center gap-1.5 text-xs text-cyan-300">
          <ArrowLeft className="h-3.5 w-3.5" /> 대회 목록으로
        </Link>
      </div>
    );
  }

  const owner = sim.entrants.find((entrant) => entrant.owner);
  const ownerSecond = owner ? sim.secondStandings.find((entrant) => entrant.id === owner.id) : null;
  const nextStage = simNextStageOf(sim.stage);
  const nextLabel =
    sim.stage === "QUALIFIER"
      ? "1차 예선 집계 · TOP100 발표"
      : sim.stage === "TOP100"
        ? "2차 선발 집계 · 32강 자동 배정"
        : nextStage === "DONE"
          ? "결승 진행 · 우승자 확정"
          : `${SIM_STAGE_LABEL[sim.stage]} 진행 → ${SIM_STAGE_LABEL[nextStage]}`;
  const nextMatch = sim.nextMatch;
  const needle = search.trim().toLowerCase();
  const standings = needle
    ? sim.entrants.filter((entrant) => `${entrant.nickname} ${entrant.country}`.toLowerCase().includes(needle))
    : sim.entrants;
  const shownStandings = standings.slice(0, limit);

  return (
    <div className="space-y-4 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to="/tournaments" className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> 대회 목록
        </Link>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full border border-violet-400/40 bg-violet-400/10 px-2.5 py-1 font-display text-[9px] text-violet-200">🧪 SIMULATION</span>
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 font-display text-[9px] text-slate-300">
            {sim.teamMode ? "3:3 팀전" : "개인전 1v1"} · {sim.totalPlayers.toLocaleString("en-US")}명{sim.teamMode ? ` · ${sim.teamCount}팀` : ""}
          </span>
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 font-display text-[9px] text-slate-300">{sim.countryCount}개국</span>
        </div>
      </div>

      <header className="panel relative overflow-hidden p-4">
        <div className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-violet-500/15 blur-3xl" />
        <p className="eyebrow">1,000 Players · Multi-National</p>
        <h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">{record.name}</h1>
        <p className="mt-1.5 max-w-3xl text-[12px] leading-relaxed text-slate-400">
          {sim.totalPlayers.toLocaleString("en-US")}명의 다국적 참가자가 1차 예선 5종목을 치러 상위 100명이 2차 선발에 오르고, 2차 선발 상위 32명(팀)이 A~H조 32강 조별리그에 자동 배정됩니다. 각 조 1·2위가 16강에 오른 뒤 A조 1위 vs B조 2위 식으로 교차 배정되어 결승까지 이어집니다. 모든 경기 점수는 5게임 합산입니다.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {owner && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-[10.5px] text-amber-100">
              <Users className="h-3 w-3" /> 내 참가자: {owner.nickname} · 예선 {owner.rank}위{owner.rank <= SIM_CUT_TOP100 ? " · 100명 진출" : ""}
              {ownerSecond?.secondRank <= SIM_CUT_TOP32 ? ` · 2차 ${ownerSecond.secondRank}위 · 32강 🎉` : ownerSecond?.secondRank ? ` · 2차 ${ownerSecond.secondRank}위` : ""}
            </span>
          )}
          <span className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 font-display text-[10px] text-slate-300">현재 단계 · {SIM_STAGE_LABEL[sim.stage] || sim.stage}</span>
          <span className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 font-display text-[10px] text-slate-400">공식 랭킹·전적과 분리</span>
        </div>
      </header>

      {isAdmin && (
        <section className="panel flex flex-wrap items-center gap-2 p-3">
          <button type="button" onClick={advance} disabled={Boolean(busy) || sim.stage === "DONE"} className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-300 px-3.5 py-2 font-display text-[11.5px] font-bold text-[#1a1204] disabled:opacity-50">
            {busy === "advance" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            {sim.stage === "DONE" ? `우승 ${sim.champion}` : nextLabel}
          </button>
          <button type="button" onClick={reschedule} disabled={Boolean(busy) || sim.stage === "DONE"} className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 font-display text-[10.5px] text-slate-200 disabled:opacity-50">
            <RefreshCw className="h-3.5 w-3.5" /> 일정 다시 잡기
          </button>
          <button type="button" onClick={remove} disabled={Boolean(busy)} className="ml-auto inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] text-slate-500 hover:text-rose-300">
            <Trash2 className="h-3 w-3" /> 삭제
          </button>
        </section>
      )}

      <section className="panel p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {SIM_STAGE_UI.map((key, index) => {
            const state = sim.done || sim.stageIndex > index ? "done" : sim.stage === key ? "now" : "wait";
            const tone =
              state === "done"
                ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"
                : state === "now"
                  ? "border-amber-400/50 bg-amber-400/15 text-amber-100"
                  : "border-white/10 bg-white/[0.03] text-slate-500";
            return (
              <span key={key} className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 font-display text-[10px] ${tone}`}>
                {state === "done" ? "✓" : state === "now" ? "●" : "○"} {SIM_STAGE_LABEL[key]}
              </span>
            );
          })}
          {sim.stage === "DONE" && <span className="rounded-lg border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 font-display text-[10px] text-amber-200">🏆 종료</span>}
        </div>
      </section>

      {sim.champion && (
        <div className="relative overflow-hidden rounded-2xl border border-amber-400/40 bg-gradient-to-r from-amber-400/20 via-amber-300/5 to-transparent px-5 py-4">
          <p className="font-display text-[10px] uppercase tracking-[0.24em] text-amber-300">Champion</p>
          <p className="mt-1 truncate text-lg font-bold text-white">{sim.champion}</p>
          {sim.runnerUp && <p className="text-[11px] text-slate-400">준우승 {sim.runnerUp}</p>}
        </div>
      )}

      {nextMatch && nextMatch.a && nextMatch.b && (
        <section className="panel flex flex-wrap items-center justify-between gap-3 border-amber-400/30 bg-amber-400/[0.06] p-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-amber-400/30 bg-amber-400/10">
              <Sparkles className="h-4 w-4 text-amber-200" />
            </span>
            <div className="min-w-0">
              <p className="font-display text-[9px] uppercase tracking-[0.2em] text-amber-200/80">Next Match</p>
              <p className="mt-0.5 truncate text-sm font-semibold text-white">
                {nextMatch.label} · {nextMatch.a.nickname} <span className="text-slate-500">vs</span> {nextMatch.b.nickname}
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
                <span>{new Date(nextMatch.scheduledAt).toLocaleTimeString(localeOf(), { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false })} KST</span>
                <LiveCountdown target={nextMatch.scheduledAt} />
              </div>
            </div>
          </div>
          {isAdmin && (
            <Link to="/broadcast" search={{ sim: record.id, match: nextMatch.key }} className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-3.5 py-2 font-display text-[11px] font-bold text-white">
              <MonitorPlay className="h-3.5 w-3.5" /> 이 경기 중계 보기
            </Link>
          )}
        </section>
      )}

      <section className="panel p-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="eyebrow">Qualifier Standing</p>
            <h2 className="mt-1 text-sm font-semibold text-white">
              1차 예선 전체 순위 · {sim.totalPlayers.toLocaleString("en-US")}명{sim.teamMode ? ` (${sim.teamCount}팀)` : ""}
            </h2>
            <p className="mt-0.5 text-[10.5px] text-slate-500">5종목 합산 → 점수 우선 · 소요 시간이 빠른 순 · 상위 {SIM_CUT_TOP100}명이 2차 선발 진출</p>
          </div>
          <span className="rounded-full border border-emerald-400/40 bg-emerald-400/10 px-2.5 py-1 font-display text-[9px] tracking-[0.12em] text-emerald-200">TOP100 커트라인 · {sim.countryCount}개국</span>
        </div>
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="닉네임 · 국가 코드 검색"
          className="mt-3 w-full rounded-lg border border-white/10 bg-black/25 px-2.5 py-1.5 text-[11px] text-white outline-none placeholder:text-slate-600"
        />
        <div className="mt-2 max-h-[380px] overflow-y-auto rounded-xl border border-white/10">
          <table className="w-full min-w-[380px] text-left text-[11px]">
            <thead className="sticky top-0 z-10 bg-[#0a1228] text-[9px] uppercase tracking-[0.12em] text-slate-500">
              <tr>
                <th className="px-2 py-1.5">#</th>
                <th className="px-2 py-1.5">참가자</th>
                <th className="px-2 py-1.5">국가</th>
                <th className="px-2 py-1.5 text-right">총점</th>
                <th className="hidden px-2 py-1.5 text-right sm:table-cell">정확도</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {shownStandings.map((entrant) => {
                const qualified = entrant.rank <= SIM_CUT_TOP100;
                return (
                  <tr key={entrant.id} className={`${qualified ? "bg-emerald-400/[0.05]" : ""} ${entrant.rank === SIM_CUT_TOP100 + 1 ? "border-t-2 border-emerald-400/50" : ""}`}>
                    <td className="px-2 py-1.5 font-display tabular-nums text-slate-400">{entrant.rank}</td>
                    <td className="px-2 py-1.5">
                      <span className="flex items-center gap-1.5">
                        <CountryFlag code={entrant.country} className="h-3 w-4" />
                        <span className={`truncate ${qualified ? "font-semibold text-white" : "text-slate-300"}`}>{entrant.nickname}</span>
                        {entrant.owner && <span className="rounded bg-amber-400/20 px-1 text-[8px] text-amber-200">나</span>}
                        {qualified && <span className="rounded bg-emerald-400/20 px-1 text-[8px] text-emerald-200">TOP100</span>}
                      </span>
                      {entrant.players && entrant.players.length > 0 && (
                        <span className="mt-0.5 block truncate text-[8.5px] text-slate-500">{entrant.players.map((player) => player.nickname).join(" · ")}</span>
                      )}
                    </td>
                    <td className="px-2 py-1.5 font-display text-[10px] text-slate-500">{entrant.country}</td>
                    <td className="px-2 py-1.5 text-right font-display tabular-nums text-cyan-200">{entrant.total.toLocaleString("en-US")}</td>
                    <td className="hidden px-2 py-1.5 text-right tabular-nums text-slate-400 sm:table-cell">{entrant.accuracy}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-2 flex items-center justify-between text-[10px] text-slate-500">
          <span>
            {standings.length.toLocaleString("en-US")}명 중 {Math.min(limit, standings.length)}명 표시
          </span>
          {limit < standings.length && (
            <button type="button" onClick={() => setLimit((value) => value + 50)} className="rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1 font-display text-[10px] text-slate-200">
              +50명 더 보기
            </button>
          )}
        </div>
      </section>

      {sim.stageIndex >= SIM_STAGE_ORDER.indexOf("TOP100") && (
        <section className="panel p-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="eyebrow">Second Round · TOP 100</p>
              <h2 className="mt-1 text-sm font-semibold text-white">2차 선발 · {sim.secondStandings.length}명 → {SIM_CUT_TOP32}명</h2>
              <p className="mt-0.5 text-[10.5px] text-slate-500">
                1차 예선 상위 {SIM_CUT_TOP100}명이 5종목을 한 번 더 치르고, 점수 우선 · 소요 시간이 빠른 순으로 32강을 가립니다.
              </p>
            </div>
            <span className={`rounded-full border px-2.5 py-1 font-display text-[9px] ${sim.stage === "TOP100" ? "border-amber-400/40 bg-amber-400/10 text-amber-200" : "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"}`}>
              {sim.stage === "TOP100" ? "2차 선발 진행 중" : "32강 확정"}
            </span>
          </div>

          {sim.promotions.length > 0 && sim.stageIndex >= SIM_STAGE_ORDER.indexOf("GROUP") && (
            <div className="mt-2 space-y-1 rounded-xl border border-violet-400/30 bg-violet-500/[0.08] px-3 py-2">
              <p className="font-display text-[9px] uppercase tracking-[0.16em] text-violet-200">불참 → 차순위 승계</p>
              {sim.promotions.map((promotion) => (
                <p key={promotion.out.id} className="text-[10.5px] text-slate-300">
                  <span className="text-rose-300">{promotion.out.nickname}</span> <span className="text-slate-500">(2차 {promotion.out.rank}위) 불참</span>
                  <span className="mx-1 text-slate-600">→</span>
                  <span className="font-semibold text-emerald-200">{promotion.in.nickname}</span> <span className="text-slate-500">({promotion.in.rank}위) 32강 승계</span>
                </p>
              ))}
            </div>
          )}

          <div className="mt-2 max-h-[420px] overflow-y-auto rounded-xl border border-white/10">
            <table className="w-full min-w-[440px] text-left text-[11px]">
              <thead className="sticky top-0 z-10 bg-[#0a1228] text-[9px] uppercase tracking-[0.12em] text-slate-500">
                <tr>
                  <th className="px-2 py-1.5">#</th>
                  <th className="px-2 py-1.5">참가자</th>
                  <th className="px-2 py-1.5 text-right">1차</th>
                  <th className="px-2 py-1.5 text-right">2차 점수</th>
                  <th className="px-2 py-1.5 text-right">소요</th>
                  <th className="px-2 py-1.5 text-center">결과</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {sim.secondStandings.map((entrant) => {
                  const advanced = entrant.rank <= SIM_CUT_TOP32;
                  return (
                    <tr key={entrant.id} className={`${advanced ? "bg-emerald-400/[0.05]" : ""} ${entrant.rank === SIM_CUT_TOP32 + 1 ? "border-t-2 border-emerald-400/50" : ""}`}>
                      <td className="px-2 py-1.5 font-display tabular-nums text-slate-400">{entrant.rank}</td>
                      <td className="px-2 py-1.5">
                        <span className="flex items-center gap-1.5">
                          <CountryFlag code={entrant.country} className="h-3 w-4" />
                          <span className={`truncate ${advanced ? "font-semibold text-white" : "text-slate-300"}`}>{entrant.nickname}</span>
                          {entrant.owner && <span className="rounded bg-amber-400/20 px-1 text-[8px] text-amber-200">나</span>}
                        </span>
                      </td>
                      <td className="px-2 py-1.5 text-right font-display tabular-nums text-slate-500">{entrant.total}</td>
                      <td className="px-2 py-1.5 text-right font-display tabular-nums text-cyan-200">{entrant.secondTotal}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums text-slate-400">{msLabel(entrant.secondDurationMs)}</td>
                      <td className="px-2 py-1.5 text-center">
                        {advanced ? (
                          <span className="rounded bg-emerald-400/20 px-1.5 py-0.5 text-[8.5px] text-emerald-200">32강</span>
                        ) : entrant.rank <= SIM_CUT_TOP32 + SIM_RESERVE_COUNT ? (
                          <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[8.5px] text-violet-200">차순위</span>
                        ) : (
                          <span className="text-[8.5px] text-slate-600">탈락</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {sim.promotions.length > 0 && sim.stageIndex >= SIM_STAGE_ORDER.indexOf("GROUP") && (
            <p className="mt-1.5 text-[10px] text-slate-500">
              불참자 자리는 차순위({sim.reserves.map((row) => `${row.nickname} ${row.rank}위`).slice(0, sim.promotions.length).join(", ")})가 승계해 32강 전원이 채워집니다.
            </p>
          )}
        </section>
      )}

      {sim.stageIndex >= SIM_STAGE_ORDER.indexOf("GROUP") && (
        <section className="panel p-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="eyebrow">32강 Group Stage</p>
              <h2 className="mt-1 text-sm font-semibold text-white">32강 조별리그 · A~H조 4명씩</h2>
              <p className="mt-0.5 text-[10.5px] text-slate-500">2차 선발 순위로 Pot 1~4 스네이크 자동 배정 · 조별 6경기 풀리그 · 승 3점 · 각 조 1·2위 16강</p>
            </div>
            <span className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-1 font-display text-[9px] text-cyan-200">{sim.stage === "GROUP" ? "32강 진행 중" : "32강 종료"}</span>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {sim.groups.map((group) => (
              <div key={group.letter} className="rounded-xl border border-white/10 bg-white/[0.03]">
                <p className="flex items-center justify-between border-b border-white/10 px-2.5 py-1.5 font-display text-[10px] uppercase tracking-[0.18em] text-cyan-200">
                  <span>GROUP {group.letter}</span>
                  <span className="text-[7.5px] tracking-[0.1em] text-slate-500">승/패 · 승점 · 득실</span>
                </p>
                <div className="divide-y divide-white/5">
                  {group.rows.map((row, index) => (
                    <div key={row.entrant.id} className={`px-2.5 py-1.5 ${index < 2 ? "bg-emerald-400/[0.05]" : ""}`}>
                      <div className="flex items-center justify-between gap-1">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className={`grid h-4 w-4 shrink-0 place-items-center rounded-full font-display text-[8px] font-bold ${index < 2 ? "bg-emerald-400/20 text-emerald-200" : "bg-white/5 text-slate-500"}`}>{index + 1}</span>
                          <CountryFlag code={row.entrant.country} className="h-2.5 w-3.5" />
                          <span className="truncate text-[10.5px] text-slate-200">{row.entrant.nickname}</span>
                          {row.entrant.promoted && <span className="rounded bg-violet-500/20 px-1 text-[7px] text-violet-200">승계</span>}
                        </span>
                        <span className="shrink-0 font-display text-[9px] tabular-nums text-slate-400">
                          {row.revealed ? `${row.wins}승 ${row.losses}패` : `2차 ${row.entrant.rank}위`}
                        </span>
                      </div>
                      {row.revealed && (
                        <div className="mt-0.5 flex items-center justify-end gap-2 font-display text-[8.5px] tabular-nums text-slate-500">
                          <span>승점 <span className="text-cyan-200">{row.points}</span></span>
                          <span>득실 <span className={row.diff >= 0 ? "text-emerald-300" : "text-rose-300"}>{row.diff > 0 ? "+" : ""}{row.diff}</span></span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                <div className="max-h-[188px] space-y-1 overflow-y-auto border-t border-white/10 p-1.5">
                  {sim.groupMatches
                    .filter((match) => match.group === group.letter)
                    .map((match) => (
                      <SimMatchRow key={match.key} match={match} leagueId={record.id} played={Boolean(match.finished)} canWatch={isAdmin} onResult={setResultMatch} />
                    ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {sim.stageIndex >= SIM_STAGE_ORDER.indexOf("R16") && (
        <section className="panel p-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="eyebrow">Knockout Bracket</p>
              <h2 className="mt-1 text-sm font-semibold text-white">16강 → 8강 → 4강 → 결승 · 월드컵 대진표</h2>
              <p className="mt-0.5 text-[10.5px] text-slate-500">조별 1·2위 16강 자동 진출 · A조 1위 vs B조 2위 교차 배정 · 승자는 다음 칸으로 자동 이동</p>
            </div>
            <span className="font-display text-[9px] text-slate-500">초 단위 카운트다운 · 승패 점수판</span>
          </div>
          <div className="mt-3">
            <WorldCupBracket sim={sim} leagueId={record.id} canWatch={isAdmin} />
          </div>
        </section>
      )}

      {sim.stageIndex >= SIM_STAGE_ORDER.indexOf("R16") && (
        <section className="panel p-4">
          <p className="eyebrow">Knockout Matches</p>
          <h2 className="mt-1 text-sm font-semibold text-white">16강 ~ 결승 경기 목록</h2>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {["R16", "QF", "SF", "FINAL"].map((key) => (
              <div key={key}>
                <p className="mb-1 font-display text-[9px] uppercase tracking-[0.18em] text-slate-500">{SIM_STAGE_LABEL[key]}</p>
                <div className="space-y-1">
                  {(sim.knockoutByStage[key] || []).map((match) => (
                    <SimMatchRow key={match.key} match={match} leagueId={record.id} played={Boolean(match.finished)} canWatch={isAdmin} onResult={setResultMatch} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {resultMatch && (
        <MatchResultBoard
          title={`${resultMatch.label} · ${resultMatch.a?.nickname || resultMatch.aLabel || "TBD"} vs ${resultMatch.b?.nickname || resultMatch.bLabel || "TBD"}`}
          subtitle={`${SIM_STAGE_LABEL[resultMatch.stage] || resultMatch.stage} · 5게임 합산`}
          aName={resultMatch.a?.nickname || resultMatch.aLabel}
          bName={resultMatch.b?.nickname || resultMatch.bLabel}
          aCountry={resultMatch.a?.country}
          bCountry={resultMatch.b?.country}
          rounds={resultMatch.rounds || []}
          totalA={resultMatch.totalA}
          totalB={resultMatch.totalB}
          winnerSide={resultMatch.winnerSide}
          champion={resultMatch.stage === "FINAL"}
          soundOn={soundOn}
          onToggleSound={() => setSoundOn((value) => !value)}
          onClose={() => setResultMatch(null)}
        />
      )}
    </div>
  );
}