import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CalendarDays, Clock, ListOrdered, Trophy, Users } from "lucide-react";
import { STAGE_META, bracketRoundStatus, formatBoth, stageDayLabels } from "@/lib/tournament";
import { RELAY_LABELS, relayGamesOf, questionsPerGameOf, TOURNAMENT_QUESTIONS_PER_GAME } from "@/lib/relay";
import { teamSizeOfTournament } from "@/lib/teamMode";
import { ParticipantLightGuide } from "@/components/tournaments/LightGuide";

function validMs(value) {
  const ms = Date.parse(value || "");
  return Number.isFinite(ms) ? ms : null;
}

function pad(value) {
  return String(Math.max(0, value)).padStart(2, "0");
}

// 남은 시간을 큰 숫자로 보여주기 위한 조각(일/시/분/초).
function countdownParts(target, now) {
  const ms = validMs(target);
  if (ms === null) return null;
  const diff = Math.max(0, ms - now);
  return {
    over: ms - now <= 0,
    days: Math.floor(diff / 86400000),
    hours: Math.floor((diff % 86400000) / 3600000),
    minutes: Math.floor((diff % 3600000) / 60000),
    seconds: Math.floor((diff % 60000) / 1000),
  };
}

function CountdownUnit({ value, label }) {
  return (
    <div className="min-w-[54px] rounded-xl border border-white/10 bg-black/25 px-2 py-1.5 text-center">
      <p className="font-display text-xl font-bold tabular-nums leading-none text-white">{pad(value)}</p>
      <p className="mt-1 text-[8px] uppercase tracking-[0.16em] text-slate-500">{label}</p>
    </div>
  );
}

export default function ParticipantHub({ tournament, stages = [], matches = [], myEntry, myTeam, teamStandings = [] }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const dayLabelOf = useMemo(() => stageDayLabels(stages), [stages]);
  // C-1: 예선 건너뛰기(skip_qualifier) 대회는 '16강 카운트다운'으로 보여 준다.
  const skipQualifier = tournament?.skip_qualifier === true;
  const firstBracketStage = stages.find((stage) => ["R64", "R32", "R16", "QF", "SF", "FINAL"].includes(stage.key)) || null;
  const qualifier = skipQualifier ? firstBracketStage || stages.find((stage) => stage.key === "QUALIFIER") : stages.find((stage) => stage.key === "QUALIFIER");
  const focusStageKey = skipQualifier ? qualifier?.key || "R16" : "QUALIFIER";
  const focusLabel = STAGE_META[focusStageKey]?.ko || "예선";
  const en = tournament?.language === "en";
  // 한 팀 정원: 2v2 → 2명 · 1v1 → 1명 · 3v3 → 3명 (2026-12-21 2:2 테스트에서 "3명" 고정 문구 제거)
  const teamSize = teamSizeOfTournament(tournament);
  const startHHMM = tournament?.starts_at
    ? new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false }).format(
        new Date(tournament.starts_at),
      )
    : "";
  const myLabel = String(myTeam?.team_name || myEntry?.team_label || "").trim();
  const members = myTeam?.members || [];
  const myMatches = matches
    .filter((match) => myLabel && (match.team_a === myLabel || match.team_b === myLabel))
    .sort((a, b) => (validMs(a.scheduled_at) || 0) - (validMs(b.scheduled_at) || 0) || (a.round || 0) - (b.round || 0));
  const finished = myMatches.filter((match) => match.status === "finished" && match.result !== "BYE");
  const wins = finished.filter((match) => match.winner === myLabel).length;
  const losses = finished.filter((match) => match.winner && match.winner !== myLabel).length;
  const myStanding = teamStandings.find((row) => row.label === myLabel);
  const qualifyTeams = Number(tournament?.qualify_teams) || 0;
  const games = relayGamesOf(tournament);
  const perGame = questionsPerGameOf(tournament) || TOURNAMENT_QUESTIONS_PER_GAME;

  // 큰 카운트다운: 예선(또는 16강 직행 대회는 본선 1라운드) 시작 전이면 시작 시각까지, 진행 중이면 마감 시각까지.
  // 12/21: 대진표가 미리 만들어지면 단계 행이 바로 IN_PROGRESS 로 파생돼 시작 전에도 "마감까지"를 세는 문제를 고쳤다.
  //        시작 시각(open_at) 전에는 상태와 관계없이 "시작까지"를 센다.
  const stageOpenMs = validMs(qualifier?.open_at);
  const stageBeforeStart = Boolean(qualifier && qualifier.status !== "CONFIRMED" && stageOpenMs !== null && stageOpenMs > now);
  // 2026-12-25 (N7): 라운드 상태는 시각 추정이 아니라 실제 BracketMatch.status 로.
  const roundStatus = bracketRoundStatus(matches, stages);
  let countdownTitle = "";
  let countdownTarget = null;
  let countdownNote = "";
  let pillLabel = STAGE_META[qualifier?.key || focusStageKey]?.ko || focusLabel;
  let pillState = qualifier?.status === "CONFIRMED" ? "확정" : stageBeforeStart ? "시작 전" : qualifier?.status === "IN_PROGRESS" ? "진행 중" : "대기";
  if (skipQualifier && roundStatus) {
    pillLabel = roundStatus.label;
    pillState =
      roundStatus.state === "done" ? "종료" : roundStatus.state === "running" ? "진행 중" : "시작 전";
    if (roundStatus.state === "done") {
      countdownTitle = tournament?.champion ? "대회 종료" : "본선 종료";
      countdownNote = tournament?.champion ? `우승 · ${tournament.champion}` : "모든 경기가 끝났습니다.";
    } else if (roundStatus.state === "running") {
      countdownTitle = `${roundStatus.label} 진행 중 (${roundStatus.done}/${roundStatus.total} 경기 완료)`;
      countdownNote = "대진표에서 내 경기를 확인하고 경기 방으로 들어가 주세요.";
    } else {
      countdownTitle = `${roundStatus.label} 시작까지`;
      countdownTarget = qualifier?.open_at || tournament?.starts_at || "";
      countdownNote = countdownTarget
        ? `${formatBoth(countdownTarget)} 시작 · 10분 전 방 열림`
        : `${roundStatus.label} 시각은 운영진이 공지합니다.`;
    }
  } else if (stageBeforeStart) {
    countdownTitle = `${focusLabel} 시작까지`;
    countdownTarget = qualifier.open_at;
    countdownNote = `${formatBoth(qualifier.open_at)} 시작 · 10분 전 방 열림`;
  } else if (qualifier?.status === "IN_PROGRESS") {
    countdownTitle = skipQualifier ? `${focusLabel} 진행 중` : "예선 진행 중";
    countdownTarget = qualifier.close_at || "";
    countdownNote = qualifier.close_at
      ? skipQualifier ? `${focusLabel} 마감까지` : "예선 마감까지"
      : "운영진이 마감 시각을 입력하면 남은 시간이 표시됩니다.";
  } else if (qualifier?.status === "CONFIRMED" || qualifier?.status === "PROVISIONAL") {
    countdownTitle = skipQualifier ? `${focusLabel} 시작!` : "예선 종료";
    countdownNote = skipQualifier
      ? "대진표에서 내 경기를 확인하고 경기 방으로 들어가 주세요."
      : qualifyTeams
        ? `상위 ${qualifyTeams}팀이 본선에 진출합니다.`
        : "본선 진출 팀이 정해졌습니다.";
  } else {
    const startMs = validMs(qualifier?.open_at);
    countdownTitle = startMs && startMs > now ? `${focusLabel} 시작까지` : `${focusLabel} 시작 대기`;
    countdownTarget = qualifier?.open_at || (skipQualifier ? tournament?.starts_at || "" : "");
    countdownNote = startMs
      ? formatBoth(qualifier.open_at)
      : tournament?.starts_at
        ? `대회 시작 ${formatBoth(tournament.starts_at)} · 세부 시각은 운영진이 공지합니다.`
        : `${focusLabel} 시각은 운영진이 공지합니다.`;
  }
  const countdown = countdownParts(countdownTarget, now);
  const countdownFallback = roundStatus
    ? roundStatus.state === "running"
      ? `${roundStatus.label} ${roundStatus.done}/${roundStatus.total} 경기 완료`
      : roundStatus.state === "done"
        ? "대회 종료"
        : `${roundStatus.label} 시각 미정`
    : `${focusLabel} 시각 미정`;

  // 참가자 3단계 불빛 가이드 상태 (내 경기 일정 기준)
  const myNext = myMatches.find((match) => !["finished", "void"].includes(match.status));
  let guideStep = 2;
  let guideNote = "";
  if (myNext) {
    if (myNext.status === "live") guideStep = 3;
    else if (myNext.room_code) {
      guideStep = 1;
      guideNote = en
        ? `Open room ${myNext.room_code} and press Ready.`
        : `경기 방 ${myNext.room_code}에 들어가 [준비] 버튼을 누르세요.`;
    } else {
      guideStep = 2;
      const runningNow = roundStatus && roundStatus.state !== "upcoming";
      guideNote = myNext.scheduled_at
        ? runningNow
          ? `경기 방이 열리면 [준비]를 눌러 주세요 · ${formatBoth(myNext.scheduled_at)} 예정`
          : `${formatBoth(myNext.scheduled_at)} 경기 · 시간이 되면 방이 열려요.`
        : "경기 시간이 정해지면 방이 열려요.";
    }
  } else {
    guideNote = skipQualifier
      ? "본선 대진이 만들어지면 내 경기가 여기에 표시돼요."
      : "예선이 끝나고 본선 대진이 만들어지면 내 경기가 여기에 표시돼요.";
  }

  return (
    <div className="space-y-3">
      <ParticipantLightGuide
        language={tournament?.language}
        step={guideStep}
        present={0}
        required={0}
        note={guideNote}
      />
      <section className="panel overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-cyan-500/15 via-violet-500/10 to-transparent px-4 py-3">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-cyan-300" />
            <div>
              <p className="font-display text-[9px] uppercase tracking-[0.2em] text-cyan-300">{countdownTitle}</p>
              <p className="mt-0.5 text-sm font-semibold text-white">
                {myLabel ? `${myLabel} · ${tournament.mode} 팀전` : `${tournament.mode} 팀전`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {dayLabelOf(qualifier) && (
              <span className="rounded-full border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 font-display text-[10px] text-amber-200">
                {dayLabelOf(qualifier)}
              </span>
            )}
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 font-display text-[10px] text-slate-300">
              {pillLabel} · {pillState}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          {countdown ? (
            <div className="flex items-end gap-1.5">
              {countdown.days > 0 && <CountdownUnit value={countdown.days} label="일" />}
              <CountdownUnit value={countdown.hours} label="시간" />
              <CountdownUnit value={countdown.minutes} label="분" />
              <CountdownUnit value={countdown.seconds} label="초" />
              {countdown.over && <span className="ml-1 text-[11px] font-semibold text-rose-200">시간이 지났습니다</span>}
            </div>
          ) : (
            <p className="text-[12px] text-slate-300">{countdownFallback}</p>
          )}
          <p className="max-w-[46ch] text-[10px] leading-relaxed text-slate-400">{countdownNote}</p>
        </div>
      </section>

      <div className="grid gap-3 lg:grid-cols-3">
        <section className="panel p-3.5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <p className="eyebrow flex items-center gap-1.5">
              <Users className="h-3 w-3" /> My Team
            </p>
            {myTeam?.code && (
              <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-display text-[10px] tracking-[0.18em] text-cyan-200">
                팀 코드 {myTeam.code}
              </span>
            )}
          </div>
          {myLabel ? (
            <>
              <h3 className="mt-1 text-base font-bold text-white">{myLabel}</h3>
              <div className="mt-2 grid gap-1 sm:grid-cols-3">
                {(members.length ? members : (tournament?.team_rosters || []).find((row) => row.label === myLabel)?.members || []).map((member, index) => (
                  <div key={`${member.email || member.name}-${index}`} className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5">
                    <p className="truncate text-[11px] font-semibold text-slate-100">{member.name || member.email}</p>
                    <p className="text-[9px] text-slate-500">
                      {member.joined === false ? "합류 대기" : member.joined ? "합류 완료" : "명단 등록"}
                    </p>
                  </div>
                ))}
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[10px]">
                <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-emerald-200">
                  전적 {wins}승 {losses}패
                </span>
                <span className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2 py-0.5 text-cyan-200">
                  예선 {myStanding?.rank ? `${myStanding.rank}위` : "미응시"}
                  {myStanding?.total ? ` · ${Number(myStanding.total).toLocaleString("en-US")}점` : ""}
                </span>
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-slate-300">
                  {qualifyTeams ? `본선 진출 ${qualifyTeams}팀` : "본선 진출 팀 미정"}
                </span>
                <Link
                  to="/team-register"
                  search={{ tournament: tournament?.id || "", join: 1 }}
                  className="ml-auto text-[10px] text-cyan-300 hover:text-cyan-200"
                >
                  내 팀 관리 →
                </Link>
              </div>
            </>
          ) : (
            <div className="mt-2 rounded-xl border border-amber-400/30 bg-amber-400/[0.06] px-3 py-3">
              <p className="text-[12px] text-slate-300">
                아직 팀이 없습니다. 팀 코드가 있으면 '팀원 합류'로 바로 들어오세요. 팀장은 팀을 만들고 팀원을 등록하면 팀 코드가 발급됩니다.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Link
                  to="/team-register"
                  search={{ tournament: tournament?.id || "", join: 1 }}
                  className="inline-flex rounded-lg bg-cyan-400 px-3 py-1.5 font-display text-[11px] font-semibold text-[#04101a] hover:bg-cyan-300"
                >
                  팀원 합류 · 팀 코드 입력
                </Link>
                <Link
                  to="/team-register"
                  search={{ tournament: tournament?.id || "" }}
                  className="inline-flex rounded-lg border border-white/15 px-3 py-1.5 font-display text-[11px] text-slate-200 hover:bg-white/5"
                >
                  팀 참가 신청
                </Link>
              </div>
            </div>
          )}
        </section>

        <section className="panel p-3.5">
          <p className="eyebrow flex items-center gap-1.5">
            <ListOrdered className="h-3 w-3" /> 내 경기 일정
          </p>
          {myMatches.length ? (
            <ul className="mt-1.5 space-y-1.5">
              {myMatches.slice(0, 6).map((match) => {
                const isDone = match.status === "finished";
                const won = isDone && match.winner === myLabel;
                return (
                  <li key={match.id} className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-[9px] uppercase tracking-[0.14em] text-slate-500">
                        {match.round_label || match.stage_key} · {match.match_key}
                      </span>
                      <span className={`text-[9px] ${won ? "text-emerald-300" : isDone ? "text-rose-200" : match.status === "live" ? "text-amber-200" : "text-slate-500"}`}>
                        {won ? "승리" : isDone ? "패배" : match.status === "live" ? "진행 중" : "예정"}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-200">
                      {match.team_a || "TBD"} <span className="text-slate-600">vs</span> {match.team_b || "TBD"}
                      {isDone && (
                        <span className="ml-1 tabular-nums text-slate-400">
                          {match.team_score_a || 0} : {match.team_score_b || 0}
                        </span>
                      )}
                    </p>
                    <p className="text-[9px] tabular-nums text-slate-500">{match.scheduled_at ? formatBoth(match.scheduled_at) : "시각 미정"}</p>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
              아직 배정된 경기가 없습니다. 예선이 끝나고 본선 대진이 만들어지면 여기에 표시됩니다.
            </p>
          )}
        </section>
      </div>

      <section className="panel p-3.5">
        <p className="eyebrow flex items-center gap-1.5">
          <CalendarDays className="h-3 w-3" /> 대회 진행 안내
        </p>
        <div className="mt-1.5 grid gap-2 text-[11px] leading-relaxed text-slate-300 sm:grid-cols-3">
          <div className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2">
            <p className="font-display text-[9px] uppercase tracking-[0.16em] text-cyan-300">진행 순서</p>
            <p className="mt-1">
              팀 신청 → 팀원 합류 → 예선(5게임 기록) → {games.length ? "본선" : "대진"} → 8강 → 4강 → 3·4위전 → 결승
            </p>
            {qualifyTeams > 0 && <p className="mt-1 text-slate-500">예선 상위 {qualifyTeams}팀이 본선에 오릅니다.</p>}
          </div>
          <div className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2">
            <p className="font-display text-[9px] uppercase tracking-[0.16em] text-cyan-300">한 경기 구성</p>
            <p className="mt-1">
              {games.map((id) => RELAY_LABELS[id] || id).join(" → ")} · 게임당 {perGame}문제
            </p>
            <p className="mt-1 text-slate-500">5게임 합산 점수로 승부, {teamSize}명 점수를 모두 더합니다.</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2">
            <p className="font-display text-[9px] uppercase tracking-[0.16em] text-cyan-300">경기 규칙</p>
            <p className="mt-1">게임이 끝나면 상대를 기다리지 않고 바로 다음 게임으로 진행합니다.</p>
            <p className="mt-1 text-slate-500">
              한 팀이 5게임을 먼저 마치면 상대에게 60초가 주어지고, 60초 뒤 그 시점 점수로 마감합니다. 소요 시간은 한 경기 약 {perGame <= 5 ? "2~3분" : "8~12분"}입니다.
            </p>
          </div>
        </div>
        <div className="mt-2 grid gap-2 rounded-lg border border-amber-400/25 bg-amber-400/[0.06] px-3 py-2 text-[11px] leading-relaxed text-amber-100 sm:grid-cols-2">
          <p className="font-display text-[9px] uppercase tracking-[0.16em] text-amber-200">준비물 · 접속 안내</p>
          <p>
            대회 당일 <strong>시작 10분 전{startHHMM ? `(${startHHMM})` : ""}</strong>까지 접속 · <strong>{teamSize}명 전원</strong> 입장 필수 ·
            시작 후 5분이 지나면 인원 부족 팀은 몰수 처리됩니다.
          </p>
          <p className="text-amber-100/80 sm:col-span-2">
            경기 중에는 이 화면을 켜 두세요. 한 팀이 5게임을 먼저 마치면 60초 뒤 점수로 확정됩니다.
          </p>
        </div>
        {tournament?.champion && (
          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-amber-200">
            <Trophy className="h-3 w-3" /> 우승 {tournament.champion}
          </p>
        )}
      </section>
    </div>
  );
}
