import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, Loader2, Radio, ShieldCheck, Users } from "lucide-react";
import BracketView from "@/components/tournaments/BracketView";
import ChampionBanner from "@/components/tournaments/ChampionBanner";
import EscapeEventLink from "@/components/escape/EscapeEventLink";
import { nickOfUser, showEscapeEventBannerFor } from "@/lib/escapeEvent";
import EntryDialog from "@/components/tournaments/EntryDialog";
import GuideStepper from "@/components/tournaments/GuideStepper";
import GroupTables from "@/components/tournaments/GroupTables";
import MatchBoard, { CalendarAlertButton } from "@/components/tournaments/MatchBoard";
import NextMatchBanner from "@/components/tournaments/NextMatchBanner";
import ParticipantHub from "@/components/tournaments/ParticipantHub";
import PreparedTeamsPanel from "@/components/tournaments/PreparedTeamsPanel";
import PipelineTimeline from "@/components/tournaments/PipelineTimeline";
import ReservationPanel from "@/components/tournaments/ReservationPanel";
import RosterPanel from "@/components/tournaments/RosterPanel";
import TournamentFaq from "@/components/faq/TournamentFaq";
import { matchCalendarFor, tournamentCalendarFor } from "@/lib/matchSchedule";
import { AGE_LABELS, ENTRY_STATUS, STAGE_META, bracketRoundStatus, formatBoth } from "@/lib/tournament";
import { RELAY_LABELS, relayGamesOf, roomDifficultyLabel, questionsPerGameOf, TOURNAMENT_QUESTIONS_PER_GAME } from "@/lib/relay";
import { teamSizeOfTournament } from "@/lib/teamMode";
import { getPublicTournament, getTournament } from "@/lib/tournament-fns";
import { useTournamentScheduler } from "@/hooks/useTournamentScheduler";
import { publishPresence } from "@/lib/rtdbArena";
import { useAuth } from "@/lib/AuthContext";

export const Route = createFileRoute("/_authed/tournaments/$tournamentId")({
  // 2026-12-25: 마이페이지 "▶ 예선 바로 시작하기"가 여는 주소(?qualifier=1).
  // 그 값이 "1"이면 예선 대기실·10초 카운트 없이 예선을 바로 시작한다.
  validateSearch: (search) => ({
    qualifier: ["1", 1, true].includes(search?.qualifier) ? "1" : "",
  }),
  head: () => ({ meta: [{ title: "대회 파이프라인 · BATTLE LINGO" }] }),
  component: TournamentDetail,
});

function TournamentDetail() {
  const { tournamentId } = Route.useParams();
  const search = Route.useSearch();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const result = await getTournament({ data: { tournamentId } });
      setData(result);
    } catch (authError) {
      // 비로그인 게스트: 대진표·순위·일정만 읽기 전용으로 보여 준다.
      try {
        const result = await getPublicTournament({ data: { tournamentId } });
        setData({ ...result, roster: { list: [], applied: 0, approved: 0, pending: 0, countries: 0 }, myEntry: null, myTeam: null, myReservations: [], reservations: [], groups: [], standings: result?.standings || [], guide: null, canManage: false, entries: [] });
      } catch (publicError) {
        console.error("[tournament] public view failed", authError?.message, publicError?.message, publicError);
        setData(null);
      }
    } finally {
      setLoading(false);
    }
  }, [tournamentId]);

  useEffect(() => {
    load();
  }, [load]);

  // H-4: 참가자 화면이 "Qualifier 예선 / 00:00:00" 에 고정되지 않도록 15초마다 다시 읽는다.
  // (관리자 확정·브래킷 생성·방 공개·단계 변경이 즉시 반영)
  useEffect(() => {
    const timer = setInterval(() => load().catch(() => {}), 15000);
    const onFocus = () => load().catch(() => {});
    // 탭 복귀(visibilitychange·pageshow·focus) 시 즉시 다시 읽는다 — 늦게 열거나 배경 탭에서 돌아와도 새로고침 없이 최신 대진·방 상태.
    const onVisible = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      load().catch(() => {});
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("pageshow", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pageshow", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  // M-1: 대회 화면에 있는 동안 30초마다 접속 하트비트(컨트롤 타워 초록불)
  useEffect(() => {
    if (!user?.id) return undefined;
    const beat = () => publishPresence(user, { tournamentId }).catch(() => {});
    beat();
    const timer = setInterval(beat, 30000);
    return () => clearInterval(timer);
  }, [user?.id, user?.email, user?.full_name, tournamentId]);

  // Rooms open 10 minutes before their slot and no-shows are ruled automatically
  // while this screen is open.
  useTournamentScheduler(tournamentId, load);

  if (loading) {
    return (
      <div className="panel flex items-center justify-center gap-2 px-5 py-14 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" /> 대회 정보를 불러오는 중…
      </div>
    );
  }

  if (!data) {
    return (
      <div className="panel px-5 py-14 text-center">
        <p className="text-sm text-slate-400">대회를 찾을 수 없습니다.</p>
        <Link to="/tournaments" className="mt-4 inline-flex items-center gap-1.5 text-xs text-cyan-300">
          <ArrowLeft className="h-3.5 w-3.5" /> 목록으로
        </Link>
      </div>
    );
  }

  const { tournament, stages, roster, myEntry, myTeam, standings, groups, matches, rooms, guide } = data;
  // 대회 모드 정원: 2v2 → 2명 · 1v1 → 1명 · 3v3 → 3명
  const teamSize = teamSizeOfTournament(tournament);
  const myNames = [myEntry?.nickname, user?.full_name, user?.email].filter(Boolean);
  const myKeys = myNames.map((name) => String(name).trim().toLowerCase());
  const nextMatch = matches.find((match) => {
    if (["finished", "void"].includes(match.status)) return false;
    return [match.team_a, match.team_b, ...(match.players_a || []), ...(match.players_b || [])]
      .map((name) => String(name || "").trim().toLowerCase())
      .some((name) => name && myKeys.includes(name));
  });
  const qualifier = stages.find((stage) => stage.key === "QUALIFIER");
  const entryStatus = myEntry ? ENTRY_STATUS[myEntry.status] : null;
  // 정원(team_capacity)과 현재 확정 팀(size)을 한 줄에 같이 적어 16팀/14팀 혼용을 없앤다.
  const teamCapacity = Number(tournament.team_capacity) || Number(tournament.size) || 0;
  const teamCount = Number(tournament.size) || 0;
  const capacityLabel =
    teamCapacity > teamCount && teamCount > 0 ? `정원 ${teamCapacity}팀 · 참가 ${teamCount}팀` : `정원 ${teamCapacity}팀`;
  const games = relayGamesOf(tournament);
  const perGame = questionsPerGameOf(tournament) || TOURNAMENT_QUESTIONS_PER_GAME;
  const showGuide = tournament.pipeline === "open" || Boolean(myEntry);
  const activeStage =
    stages.find((stage) => stage.status === "IN_PROGRESS") || stages.find((stage) => stage.status === "OPEN");
  // 시작 시각 전에는 대진표가 미리 있어도 "진행 중"이 아니라 "시작 전"으로 보여 준다.
  const activeStageOpenMs = Date.parse(activeStage?.open_at || "");
  const activeStageBeforeStart =
    activeStage?.status === "IN_PROGRESS" && Number.isFinite(activeStageOpenMs) && activeStageOpenMs > Date.now();
  // 2026-12-25 (N7): 라운드 상태 문구는 시각 추정(open_at 이 미래라 "시작 전") 말고
  // 실제 BracketMatch.status 로 정한다 — QF-1 을 막 마친 23:15 에 "8강 시작 전"으로 보이던 문제.
  const roundStatus = bracketRoundStatus(matches, stages);
  const bracketState = tournament.champion
    ? "종료"
    : roundStatus
      ? roundStatus.text
      : activeStage
        ? `${STAGE_META[activeStage.key]?.ko || activeStage.key} 대기`
        : "대기";
  const language = tournament.language === "en" ? "en" : "ko";
  const tournamentCalendar = tournamentCalendarFor(tournament);
  const nextCalendar = nextMatch ? matchCalendarFor(nextMatch, tournament) : null;

  return (
    <div className="space-y-4 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/tournaments" className="inline-flex items-center gap-1.5 text-xs text-slate-400 transition hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> 대회 목록
        </Link>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-display text-[9px] uppercase tracking-[0.16em] text-slate-400">
            {tournament.pipeline === "open"
              ? `오픈 챔피언십 · ${capacityLabel} · ${tournament.mode}`
              : `${capacityLabel} · ${bracketState} · ${tournament.mode}`}
          </span>
          {tournament.pipeline !== "open" && (
            <>
              {!myTeam && (
                <Link
                  to="/team-register"
                  search={{ tournament: tournament.id, join: 1 }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-400/15 px-3 py-1.5 font-display text-[11px] font-semibold text-amber-100 transition hover:bg-amber-400/25"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> 팀 코드로 합류
                </Link>
              )}
              <Link
                to="/team-register"
                search={{ tournament: tournament.id }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 font-display text-[11px] font-semibold text-cyan-200 transition hover:bg-cyan-400/20"
              >
                <Users className="h-3.5 w-3.5" /> 팀 참가 신청
              </Link>
            </>
          )}
          <Link
            to="/broadcast"
            search={{ channel: "tournament", tournament: tournament.id }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 font-display text-[11px] font-semibold text-rose-200 transition hover:bg-rose-500/20"
          >
            <Radio className="h-3.5 w-3.5" /> 전체 경기 중계
          </Link>
        </div>
      </div>

      <header>
        <p className="eyebrow">Tournament Pipeline</p>
        <h1 className="mt-1.5 text-2xl font-bold text-white sm:text-3xl">{tournament.name}</h1>
        {tournament.description && <p className="mt-2 max-w-3xl text-sm text-slate-400">{tournament.description}</p>}
        {tournamentCalendar && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <CalendarAlertButton
              calendar={tournamentCalendar}
              language={language}
              label={language === "ko" ? "📅 대회 일정 알림" : "📅 Tournament reminder"}
              className="px-3 py-1.5 text-[10px]"
            />
            <span className="text-[10px] text-slate-500">
              {language === "ko"
                ? "캘린더에 저장하면 대회 시작 1시간 전에 알림이 울립니다."
                : "Save it to your calendar and get a reminder 1 hour before the tournament."}
            </span>
          </div>
        )}
      </header>

      {tournament.pipeline !== "open" && <PreparedTeamsPanel tournamentId={tournament.id} myTeam={myTeam} />}

      {tournament.pipeline !== "open" && (
        <ParticipantHub
          tournament={tournament}
          stages={stages}
          matches={matches}
          myEntry={myEntry}
          myTeam={myTeam}
          teamStandings={data.teamStandings || []}
        />
      )}

      <NextMatchBanner match={nextMatch} myNames={myNames} onChanged={load} calendar={nextCalendar} />

      <ChampionBanner champion={tournament.champion} prize={tournament.prize} />

      {/* 🎮 스페셜 이벤트 — 경기(예선·본선)를 마친 참가자를 3:3 방탈출 팀전으로 한 번에 이어 준다.
          2026-12-25: 3:3 대회에서만 보여 준다(1:1·2:2 대회에서는 숨김 — 다른 팀전 배너로 혼란 방지). */}
      {showEscapeEventBannerFor(tournament) && (
        <EscapeEventLink variant="panel" nick={nickOfUser(user)} from="1219" />
      )}

      <section className="panel p-3">
        <div className="mb-2 flex items-center justify-between">
          <p className="font-display text-[9px] uppercase tracking-[0.2em] text-slate-500">Stage Pipeline</p>
          <p className="text-[10px] text-slate-500">확정은 관리자만 가능합니다 · 이전 단계가 끝나면 다음 단계가 열려요</p>
        </div>
        <PipelineTimeline stages={stages} thirdPlace={matches.some((match) => String(match.match_key || "").startsWith("SF3"))} />
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* min-w-0: 그리드 열의 min-content 가 안쪽 팀 순위 표(overflow-x-auto) 폭까지 늘려
            모바일 390px에서 페이지가 가로로 넘치던 문제 방지 — 표는 안에서 가로 스크롤된다. */}
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <section className="panel flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/[0.04]">
                <ShieldCheck className="h-4 w-4 text-cyan-300" />
              </span>
              <div>
                <p className="font-display text-[9px] uppercase tracking-[0.18em] text-slate-500">My Entry</p>
                {myEntry ? (
                  <p className="mt-0.5 text-sm font-semibold text-white">
                    {myEntry.nickname}
                    {entryStatus && (
                      <span className={`ml-2 rounded-full border px-2 py-0.5 text-[9px] ${entryStatus.tone}`}>{entryStatus.label}</span>
                    )}
                  </p>
                ) : (
                  <p className="mt-0.5 text-sm text-slate-300">
                    {tournament.pipeline === "open" ? "아직 참가 신청하지 않았습니다" : "아직 팀에 합류하지 않았습니다"}
                  </p>
                )}
                <p className="mt-0.5 text-[10px] text-slate-500">
                  {myEntry
                    ? `${myEntry.country} · ${AGE_LABELS[myEntry.age_band] || "-"}${myEntry.rank ? ` · 종합 ${myEntry.rank}위` : ""}${myEntry.group_label ? ` · ${myEntry.group_label}조` : ""}`
                    : tournament.pipeline === "open"
                      ? "닉네임 · 국가 · 연령대 입력 후 이메일 인증"
                      : "팀 코드를 받았다면 '팀 코드로 합류'를 누르세요 · 팀이 없으면 '팀 참가 신청'에서 새 팀 만들기"}
                </p>
              </div>
            </div>
            {tournament.pipeline === "open" && (!myEntry || myEntry.status === "PENDING") && (
              <EntryDialog
                tournamentId={tournament.id}
                entry={myEntry}
                teams={tournament.teams || []}
                onDone={load}
                label={myEntry ? "이메일 인증" : "참가 신청"}
              />
            )}
            {tournament.pipeline !== "open" && !myTeam && (
              <Link
                to="/team-register"
                search={{ tournament: tournament.id, join: 1 }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-3.5 py-2 font-display text-[11px] font-semibold text-[#04101a] transition hover:bg-cyan-300"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> 팀 코드로 합류
              </Link>
            )}
          </section>

          <RosterPanel roster={roster} />

          {showGuide && <GuideStepper guide={guide} onAction={() => document.getElementById("reservation")?.scrollIntoView({ behavior: "smooth", block: "center" })} />}

          <div id="reservation">
            <ReservationPanel pipeline={data} onChanged={load} autoStart={search?.qualifier === "1"} />
          </div>

          {data.teamStandings?.length > 0 && tournament.pipeline !== "open" && (
            <section className="panel p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="eyebrow">Team Qualifier</p>
                  <h2 className="mt-1 text-sm font-semibold text-white">
                    팀 예선 순위 · 상위 {tournament.qualify_teams || data.teamStandings.filter((row) => row.qualified).length}팀 본선
                  </h2>
                </div>
                <span className="rounded-full border border-violet-400/40 bg-violet-400/10 px-2.5 py-1 text-[9px] text-violet-200">
                  {teamSize}명 합산 점수
                </span>
              </div>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-left text-[11px]">
                  <thead className="text-[9px] uppercase tracking-[0.14em] text-slate-500">
                    <tr>
                      <th className="px-2 py-1.5">#</th>
                      <th className="px-2 py-1.5">팀</th>
                      <th className="px-2 py-1.5">팀원</th>
                      <th className="px-2 py-1.5 text-right">합산</th>
                      <th className="px-2 py-1.5 text-right">본선</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {data.teamStandings.map((row) => (
                      <tr key={row.label} className={row.qualified ? "bg-emerald-400/[0.05]" : ""}>
                        <td className="px-2 py-1.5 font-display tabular-nums text-slate-500">{row.rank || "-"}</td>
                        <td className="px-2 py-1.5 text-slate-100">{row.label}</td>
                        <td className="px-2 py-1.5 text-[10px] text-slate-500">
                          {(row.members || []).map((member) => `${member.nickname} ${member.total_score || 0}`).join(" · ")}
                        </td>
                        <td className="px-2 py-1.5 text-right font-display tabular-nums text-cyan-200">
                          {(row.total || 0).toLocaleString("en-US")}
                        </td>
                        <td className="px-2 py-1.5 text-right">
                          {row.qualified ? (
                            <span className="rounded-full border border-emerald-400/40 bg-emerald-400/10 px-2 py-0.5 text-[9px] text-emerald-200">진출</span>
                          ) : (
                            <span className="text-[9px] text-slate-600">-</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {standings.length > 0 && tournament.pipeline === "open" && (
            <section className="panel p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="eyebrow">Qualifier Standing</p>
                  <h2 className="mt-1 text-sm font-semibold text-white">예선 · TOP100 순위</h2>
                </div>
                <span
                  className={`rounded-full border px-2.5 py-1 text-[9px] ${
                    qualifier?.status === "CONFIRMED"
                      ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"
                      : "border-violet-400/40 bg-violet-400/10 text-violet-200"
                  }`}
                >
                  {qualifier?.status === "CONFIRMED" ? "확정" : "가결과 (PROVISIONAL)"}
                </span>
              </div>
              <div className="mt-2 max-h-[320px] overflow-y-auto">
                <table className="w-full text-left text-[11px]">
                  <thead className="sticky top-0 bg-[#0a1228] text-[9px] uppercase tracking-[0.14em] text-slate-500">
                    <tr>
                      <th className="px-2 py-1.5">#</th>
                      <th className="px-2 py-1.5">참가자</th>
                      <th className="px-2 py-1.5">국가</th>
                      <th className="px-2 py-1.5 text-right">총점</th>
                      <th className="px-2 py-1.5 text-right">정확도</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {standings.map((row) => (
                      <tr key={row.rank} className={row.rank <= 32 ? "bg-emerald-400/[0.04]" : ""}>
                        <td className="px-2 py-1.5 font-display tabular-nums text-slate-500">{row.rank}</td>
                        <td className="px-2 py-1.5 text-slate-200">{row.nickname}</td>
                        <td className="px-2 py-1.5 text-slate-500">{row.country || "-"}</td>
                        <td className="px-2 py-1.5 text-right font-display tabular-nums text-cyan-200">
                          {(row.total_score || 0).toLocaleString("en-US")}
                        </td>
                        <td className="px-2 py-1.5 text-right tabular-nums text-slate-400">{row.accuracy || 0}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-[10px] text-slate-500">
                동점 처리 순서: 총점 → 정확도 → 완료시간 → 핵심게임 → 재경기. 부정행위 의심 기록은 검토 후 확정됩니다.
              </p>
            </section>
          )}

          <GroupTables groups={groups} />

          <section className="panel p-4">
            <div className="mb-2 flex items-center justify-between">
              <div>
                <p className="eyebrow">Knockout Bracket</p>
                <h2 className="mt-1 text-sm font-semibold text-white">
                  {matches.length
                    ? `${matches[0]?.round_label || "본선"} ~ ${matches.find((match) => match.stage_key === "FINAL")?.round_label || "결승"}`
                    : "본선 대진"}
                </h2>
              </div>
              <span className="text-[10px] text-slate-500">
                예정 10분 전 자동 개설 · 정원 미달 시 유예 후 자동 몰수/무효
              </span>
            </div>
            <MatchBoard matches={matches} myNames={myNames} onChanged={load} tournament={tournament} />
          </section>

          {tournament.bracket?.length > 0 && (
            <section className="panel p-4">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-300">등록된 팀 브래킷</h2>
                <span className="text-[10px] text-slate-500">기존 8팀 데모 브래킷</span>
              </div>
              <BracketView bracket={tournament.bracket} />
            </section>
          )}

          {rooms.length > 0 && (
            <section className="panel p-4">
              <h2 className="mb-2 text-sm font-semibold text-slate-300">대회 매치룸</h2>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {rooms.map((room) => (
                  <Link
                    key={room.id}
                    to="/rooms/$code"
                    params={{ code: room.code }}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 transition hover:border-cyan-400/40"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[11px] text-slate-200">
                        {room.red_label || "RED"} <span className="text-slate-600">vs</span> {room.blue_label || "BLUE"}
                      </span>
                      <span className="text-[9px] text-slate-500">
                        {room.round_label || "MATCH"} · {room.status === "finished" ? "종료" : room.status === "live" ? "진행 중" : "대기"}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-md border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 font-display text-[9px] tracking-[0.14em] text-cyan-200">
                      {room.code}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="min-w-0 space-y-3">
          <section className="panel p-4">
            <p className="eyebrow">Tournament Info</p>
            <dl className="mt-2 space-y-2 text-[11px]">
              <Row label="기간">
                {formatBoth(tournament.starts_at)} ~ {formatBoth(tournament.ends_at)}
              </Row>
              <Row label="신청 마감">{formatBoth(tournament.registration_close_at)}</Row>
              <Row label="상금">{tournament.prize || "-"}</Row>
              <Row label="참가 자격">{tournament.eligibility || "-"}</Row>
              <Row label="참가국">{tournament.country_note || "제한 없음"}</Row>
              <Row label="운영 시간">{tournament.ops_hours || "-"}</Row>
              <Row label="예약 슬롯">
                {tournament.slots || 0}개 (예상 {tournament.target_players || 0}명 / 동접 {tournament.max_concurrent || 0})
              </Row>
              <Row label="종목">{games.map((id) => RELAY_LABELS[id] || id).join(" → ")}</Row>
              <Row label="난이도">{roomDifficultyLabel(tournament.difficulty)}</Row>
              <Row label="문제 수">
                게임당 {perGame}문제 · 5게임 {perGame * games.length}문제
              </Row>
            </dl>
            {tournament.rules && (
              <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                <p className="text-[9px] uppercase tracking-[0.16em] text-slate-500">규칙</p>
                <p className="mt-1 whitespace-pre-line text-[11px] leading-relaxed text-slate-300">{tournament.rules}</p>
              </div>
            )}
          </section>

          <section className="panel p-4">
            <p className="eyebrow flex items-center gap-1.5">
              <Users className="h-3 w-3" /> Operations
            </p>
            <ol className="mt-2 space-y-1 text-[10px] leading-relaxed text-slate-400">
              <li>① 시작 시각까지 미입장 시 몰수패 (시각 기록)</li>
              <li>② 지각 허용 5분, 이후 No-show 처리</li>
              <li>③ 재접속 시 마지막 저장 지점·남은 시간 복구</li>
              <li>④ 서버 장애 재경기는 관리자 등록 + 사유 기록</li>
              <li>⑤ 동점: 총점 → 정확도 → 완료시간 → 핵심게임 → 재경기</li>
              <li>⑥ 부정행위 의심 기록은 REVIEW로 분리, 확정 전 비공개</li>
              <li>⑦ 이의제기는 결과 공개 후 24시간 이내</li>
              <li>⑧ 예약 변경은 1회만 가능</li>
              <li>⑨ 모든 일정은 KST와 사용자 현지시간을 함께 표기</li>
              <li>⑩ 이전 단계가 끝나야 다음 단계가 열려요 (쉬운 말: 단계 잠금)</li>
            </ol>
          </section>
        </aside>
      </div>

      {/* 이 대회 데이터(문제 수·팀 정원·사진 필수·형식·난이도·일정)를 그대로 읽어 만드는 맞춤 FAQ */}
      <TournamentFaq tournament={tournament} className="panel p-4 sm:p-5" />
    </div>
  );
}

function Row({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-white/5 pb-1.5 last:border-0">
      <dt className="shrink-0 text-[10px] uppercase tracking-[0.12em] text-slate-500">{label}</dt>
      <dd className="text-right text-[11px] text-slate-200">{children}</dd>
    </div>
  );
}