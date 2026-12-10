import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Clock, Crown, Loader2, Swords, Timer } from "lucide-react";
import { toast } from "sonner";
import { countdownLabel, downloadMatchCalendarIcs, kstClock, matchCalendarFor, matchTiming } from "@/lib/matchSchedule";
import { ensureMatchRoom } from "@/lib/tournament-fns";

// 📅 1시간 전 캘린더 알림(.ics) 버튼 — 경기 카드·대회 헤더·공지사항에서 같이 쓴다.
export function CalendarAlertButton({ calendar, language = "ko", label, className = "" }) {
  if (!calendar || !Number.isFinite(Date.parse(calendar.startAt || ""))) return null;
  const ko = language !== "en";
  const onClick = (event) => {
    event.preventDefault();
    event.stopPropagation();
    const saved = downloadMatchCalendarIcs({ ...calendar, language: ko ? "ko" : "en" });
    toast(
      saved
        ? ko
          ? "캘린더 파일이 저장되었어요. 열어서 저장하면 1시간 전에 알림이 울립니다!"
          : "Calendar file saved. Open it and save the event — you'll get a reminder 1 hour before."
        : ko
          ? "일정을 찾지 못해 캘린더 파일을 만들지 못했습니다."
          : "Could not create a calendar file for this schedule.",
    );
  };
  return (
    <button
      type="button"
      onClick={onClick}
      title={ko ? "캘린더(.ics)에 1시간 전 알림을 추가합니다" : "Add a 1-hour reminder to your calendar (.ics)"}
      className={`inline-flex shrink-0 items-center justify-center gap-1 rounded-md border border-white/15 bg-white/[0.03] px-2 py-1 font-display text-[9px] tracking-[0.06em] text-slate-300 transition hover:border-cyan-400/50 hover:bg-cyan-400/10 hover:text-cyan-100 ${className}`}
    >
      {label || (ko ? "📅 1시간 전 알림" : "📅 1-hour reminder")}
    </button>
  );
}

const RESULT_BADGE = {
  FORFEIT: { label: "몰수 FORFEIT", tone: "border-rose-400/40 bg-rose-500/10 text-rose-200" },
  NO_SHOW: { label: "NO_SHOW", tone: "border-rose-400/40 bg-rose-500/10 text-rose-200" },
  BYE_WIN: { label: "부전승 BYE", tone: "border-amber-400/40 bg-amber-400/10 text-amber-200" },
  VOID: { label: "무효 VOID", tone: "border-slate-400/40 bg-slate-500/10 text-slate-300" },
};

const STATUS_TONE = {
  pending: "border-white/10 bg-white/[0.02]",
  scheduled: "border-cyan-400/20 bg-cyan-400/[0.04]",
  ready: "border-cyan-400/30 bg-cyan-400/[0.06]",
  live: "border-amber-400/40 bg-amber-400/[0.07] shadow-[0_0_24px_-12px_rgba(251,191,36,0.8)]",
  finished: "border-white/10 bg-white/[0.02]",
  void: "border-rose-400/30 bg-rose-500/[0.06]",
};

function TeamRow({ name, players = [], scores = [], total, winner, absent, eliminated }) {
  return (
    <div className={`mt-1 rounded-lg px-1.5 py-1 ${winner ? "bg-amber-400/10" : ""} ${absent ? "opacity-50" : ""}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1">
          {winner && <Crown className="h-2.5 w-2.5 shrink-0 text-amber-300" />}
          <span className={`truncate text-[11px] font-semibold ${eliminated ? "text-slate-500 line-through" : name ? "text-slate-100" : "text-slate-600"}`}>{name || "TBD"}</span>
          {eliminated && <span className="shrink-0 rounded bg-slate-500/20 px-1 text-[8px] text-slate-400">탈락</span>}
          {absent && <span className="shrink-0 text-[8px] text-rose-300">미입장</span>}
        </span>
        <span className={`shrink-0 font-display text-[11px] tabular-nums ${winner ? "text-amber-200" : "text-slate-400"}`}>
          {(total || 0).toLocaleString("en-US")}
        </span>
      </div>
      {players.length > 0 && (
        <div
          className={`mt-0.5 line-clamp-2 leading-tight ${winner ? "text-amber-200/80" : "text-slate-500"}`}
          title={`${name || "TBD"} · ${players.join(" · ")}`}
        >
          {players.map((player, index) => (
            <span key={`${player}-${index}`} className="text-[9px]">
              {player}
              {scores[index] ? <span className="ml-0.5 tabular-nums text-slate-400">{scores[index]}</span> : null}
              {index < players.length - 1 ? <span className="text-slate-600"> · </span> : null}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function MatchCard({ match, now, mine, busy, onEnter, calendar, eliminated = new Set(), teamName = (label) => label }) {
  const timing = matchTiming(match, now);
  const done = match.status === "finished";
  const voided = match.status === "void";
  const closed = done || voided;
  const both = Boolean(match.team_a && match.team_b);
  const live = match.status === "live";
  const open = !closed && both && timing.valid && timing.open;
  const late = timing.valid && !closed && both && timing.started;
  const badge = RESULT_BADGE[match.result];

  return (
    <div
      className={`rounded-xl border p-2 ${STATUS_TONE[match.status] || STATUS_TONE.pending} ${
        mine ? "ring-1 ring-amber-400/50" : ""
      } ${!closed && !live ? "opacity-55" : ""}`}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="font-display text-[8px] uppercase tracking-[0.16em] text-slate-500">{match.match_key}</span>
        <span className="inline-flex items-center gap-1 text-[8px] uppercase tracking-[0.14em] text-slate-500">
          {mine && <span className="rounded bg-amber-400/15 px-1 text-amber-200">내 경기</span>}
          {live && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-300" />}
          {done ? "확정" : voided ? "무효" : live ? "진행" : match.room_code ? "대기" : open ? "곧 시작" : "예정"}
        </span>
      </div>

      {timing.valid ? (
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[9px] tabular-nums text-slate-400">
            <Clock className="h-2.5 w-2.5" /> {kstClock(match.scheduled_at)} KST
          </span>
          {!closed && (
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 font-display text-[8px] tabular-nums tracking-[0.1em] ${
                late
                  ? "border-rose-400/40 bg-rose-500/10 text-rose-200"
                  : open
                    ? "border-amber-400/40 bg-amber-400/10 text-amber-200"
                    : "border-cyan-400/30 bg-cyan-400/10 text-cyan-200"
              }`}
            >
              <Timer className="h-2.5 w-2.5" />
              {late && !match.room_code ? "시작 시간 경과" : countdownLabel(timing.scheduled, now)}
            </span>
          )}
        </div>
      ) : (
        <p className="mt-1 text-[9px] text-slate-600">일정 미정</p>
      )}

      {calendar && <CalendarAlertButton calendar={calendar} language={calendar.language} className="mt-1 w-full" />}

      <TeamRow
        name={teamName(match.team_a)}
        players={match.players_a}
        scores={match.scores_a}
        total={match.team_score_a}
        winner={Boolean(match.winner) && match.winner === match.team_a}
        absent={match.absent_side === "a" || match.absent_side === "both"}
        eliminated={eliminated.has(match.team_a)}
      />
      <TeamRow
        name={teamName(match.team_b)}
        players={match.players_b}
        scores={match.scores_b}
        total={match.team_score_b}
        winner={Boolean(match.winner) && match.winner === match.team_b}
        absent={match.absent_side === "b" || match.absent_side === "both"}
        eliminated={eliminated.has(match.team_b)}
      />

      {badge && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1">
          <span className={`rounded border px-1.5 py-0.5 font-display text-[8px] tracking-[0.12em] ${badge.tone}`}>
            {badge.label}
          </span>
          {match.result === "NO_SHOW" && (
            <span className="rounded border border-amber-400/40 bg-amber-400/10 px-1.5 py-0.5 font-display text-[8px] tracking-[0.12em] text-amber-200">
              부전승 BYE
            </span>
          )}
          {match.decided_by === "auto" && (
            <span className="rounded border border-white/10 px-1.5 py-0.5 font-display text-[8px] tracking-[0.12em] text-slate-400">
              AUTO
            </span>
          )}
        </div>
      )}

      {match.room_code ? (
        <Link
          to="/rooms/$code"
          params={{ code: match.room_code }}
          className="mt-1.5 flex items-center justify-center gap-1 rounded-md border border-cyan-400/30 bg-cyan-400/10 py-1 font-display text-[9px] tracking-[0.14em] text-cyan-200 transition hover:bg-cyan-400/20"
        >
          <Swords className="h-2.5 w-2.5" /> ROOM {match.room_code}
        </Link>
      ) : closed || !both ? (
        <p className="mt-1.5 text-center font-display text-[9px] tracking-[0.14em] text-slate-600">
          {closed ? "종료" : "ROOM 대기"}
        </p>
      ) : open ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => onEnter(match)}
          className="mt-1.5 flex w-full items-center justify-center gap-1 rounded-md bg-amber-400 py-1 font-display text-[9px] font-semibold tracking-[0.14em] text-[#1a1204] transition hover:bg-amber-300 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <Swords className="h-2.5 w-2.5" />} 입장하기
        </button>
      ) : (
        <p className="mt-1.5 rounded-md border border-white/10 py-1 text-center font-display text-[9px] tracking-[0.14em] text-slate-600">
          10분 전 오픈
        </p>
      )}
    </div>
  );
}

export default function MatchBoard({ matches = [], myNames = [], onChanged, tournament }) {
  const [now, setNow] = useState(() => Date.now());
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [roundFilter, setRoundFilter] = useState("");
  const [showByes, setShowByes] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const names = myNames.map((name) => String(name || "").trim().toLowerCase()).filter(Boolean);
  // 한글 팀명(등록 폼에서 선택 입력)이 있으면 대진표에도 한글로 보여 준다.
  const teamName = (label) => {
    const wanted = String(label || "").trim();
    if (!wanted) return label;
    const row = (tournament?.team_rosters || []).find((item) => String(item?.label || "").trim() === wanted);
    return row?.ko || label;
  };
  const isMine = (match) => {
    const list = [match.team_a, match.team_b, ...(match.players_a || []), ...(match.players_b || [])]
      .map((name) => String(name || "").trim().toLowerCase())
      .filter(Boolean);
    return list.some((name) => names.includes(name));
  };

  const enter = async (match) => {
    setBusyId(match.id);
    setError("");
    try {
      const room = await ensureMatchRoom({ data: { matchId: match.id } });
      if (room?.room_code) {
        navigate({ to: "/rooms/$code", params: { code: room.room_code } });
      } else {
        onChanged?.();
      }
    } catch (err) {
      setError(err?.message || "입장하지 못했습니다.");
    } finally {
      setBusyId("");
    }
  };

  // 패한 팀은 대진표에 남되 "탈락"으로 표시한다(3·4위전 패자는 제외).
  const eliminated = new Set(
    matches
      .filter((match) => match.status === "finished" && match.winner && !String(match.match_key || "").startsWith("SF3"))
      .map((match) => (match.winner === match.team_a ? match.team_b : match.team_a))
      .filter(Boolean),
  );

  const rounds = [...new Set(matches.map((match) => match.round))].sort((a, b) => a - b);
  if (!rounds.length) {
    return (
      <div className="panel px-5 py-10 text-center text-sm text-slate-500">
        아직 브래킷이 생성되지 않았습니다.
      </div>
    );
  }

  const labelOfRound = (round) => matches.find((match) => match.round === round)?.round_label || `ROUND ${round}`;
  const visibleRounds = roundFilter ? rounds.filter((round) => String(round) === String(roundFilter)) : rounds;
  const byeCount = matches.filter((match) => match.result === "BYE").length;
  const cardsOfRound = (round) =>
    matches.filter((match) => match.round === round && (showByes || match.result !== "BYE"));

  return (
    <div className="space-y-2">
      {error && (
        <p className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-[11px] text-rose-200">{error}</p>
      )}
      {/* 64강은 라운도가 6개 · 카드가 32장이라 모바일에서 가로 스크롤만으로는 읽기 어렵다.
          라운도 탭으로 한 라운도만 크게 보거나, 전체 라운도를 가로로 넘겨 본다. */}
      <div className="no-scrollbar flex gap-1 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setRoundFilter("")}
          className={`shrink-0 rounded-lg border px-2.5 py-1 font-display text-[10px] transition ${
            roundFilter === "" ? "border-cyan-400/70 bg-cyan-400/15 text-cyan-100" : "border-white/10 bg-white/[0.03] text-slate-400"
          }`}
        >
          전체 라운드
        </button>
        {rounds.map((round) => {
          const rows = matches.filter((match) => match.round === round);
          const live = rows.some((match) => match.status === "live" || match.status === "ready");
          return (
            <button
              key={round}
              type="button"
              onClick={() => setRoundFilter(String(round))}
              className={`shrink-0 rounded-lg border px-2.5 py-1 font-display text-[10px] transition ${
                String(roundFilter) === String(round)
                  ? "border-cyan-400/70 bg-cyan-400/15 text-cyan-100"
                  : live
                    ? "border-amber-400/50 bg-amber-400/10 text-amber-100"
                    : "border-white/10 bg-white/[0.03] text-slate-400"
              }`}
            >
              {labelOfRound(round)} <span className="opacity-60">{rows.filter((row) => row.result !== "BYE").length}</span>
            </button>
          );
        })}
        {byeCount > 0 && (
          <button
            type="button"
            onClick={() => setShowByes((value) => !value)}
            className={`ml-auto shrink-0 rounded-lg border px-2.5 py-1 font-display text-[10px] transition ${
              showByes ? "border-amber-400/60 bg-amber-400/15 text-amber-100" : "border-white/10 bg-white/[0.03] text-slate-500"
            }`}
          >
            부전승 {byeCount}팀 {showByes ? "숨기기" : "보기"}
          </button>
        )}
      </div>
      <div className="overflow-x-auto pb-2">
        <div className="flex min-w-max gap-3">
          {visibleRounds.map((round) => {
            const rows = cardsOfRound(round);
            return (
              <div key={round} className={`shrink-0 ${roundFilter ? "w-[min(92vw,420px)]" : "w-[228px]"}`}>
                <p className="mb-2 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">
                  {rows[0]?.round_label || `ROUND ${round}`}
                </p>
                <div className="flex flex-col gap-2">
                  {rows.map((match) => (
                    <MatchCard
                      key={match.id}
                      match={match}
                      now={now}
                      mine={isMine(match)}
                      busy={busyId === match.id}
                      onEnter={enter}
                      calendar={matchCalendarFor(match, tournament, now)}
                      eliminated={eliminated}
                      teamName={teamName}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}