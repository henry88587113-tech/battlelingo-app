import { GAME_MAP } from "@/lib/games";
import { isBotEmail } from "@/lib/bots";

// The room state machine: waiting → countdown → live → finished.
// Everything is derived from absolute timestamps so a reload resumes the same clock.

export const COUNTDOWN_MS = 3000;
export const START_FLASH_MS = 600;
// A "live" room whose round timer expired this long ago is a stale round (old
// auto-start leftovers), never an active game.
export const ROUND_GRACE_MS = 10 * 60 * 1000;

export const STATUS_UI = {
  waiting: { text: "대기 중", tone: "border-amber-400/30 bg-amber-400/10 text-amber-200" },
  countdown: { text: "카운트다운", tone: "border-cyan-400/40 bg-cyan-400/10 text-cyan-200 animate-pulse" },
  live: { text: "진행 중", tone: "border-cyan-400/30 bg-cyan-400/10 text-cyan-200" },
  finished: { text: "종료", tone: "border-slate-500/30 bg-slate-500/10 text-slate-300" },
};

export function requiredPlayersOf(room) {
  const full = Math.max(2, (Number(room?.team_size) || 1) * 2);
  // 2026-12-23: 대회 방에 봇 팀(로스터 이메일 @bot.battlelingo.local)이 있으면 봇 자리는
  // 준비/입장 정원에서 뺀다 — 봇 점수는 서버 스케줄러가 기록하므로 사람만 준비하면 시작된다.
  // (사람만 있는 방은 예전과 똑같이 팀 정원 = team_size × 2 명이 필요하다.)
  const roster = [...(room?.red_emails || []), ...(room?.blue_emails || [])].filter(Boolean);
  if (!roster.length) return full;
  const humans = roster.filter((email) => !isBotEmail(email)).length;
  if (humans < roster.length) return Math.max(1, humans);
  return full;
}

// 12/19 확정: 정상 경로는 정원(3v3=6명) 전원 준비가 필요하다.
// 단, **경기 예정 시각 + 유예(walkover_grace_minutes, 기본 5분)가 지난 뒤**에는
// 양 팀 입장 인원이 같고 그 인원이 모두 준비되어 있으면 시작을 허용한다
// (2v2=4명, 1v1=2명). 3v2·2v1처럼 인원이 다르면 이 경로로 시작하지 않고
// 서버가 유예 후 몰수로 판정한다.
// 유예 전에 2:2로 먼저 시작해 정상 3:3 경기가 반쪽나는 일을 막는 것이 핵심이다.
export function balancedStartOf(players = [], room, now = Date.now()) {
  const required = requiredPlayersOf(room);
  const graceMinutes = Math.max(1, Number(room?.walkover_grace_minutes) || 5);
  const scheduled = Date.parse(room?.scheduled_at || "");
  // 12/19 C-4: 유예 기준은 max(예정 시각, 방이 열린 시각) — 서버(matchTiming)와 같은 식.
  const opened = Date.parse(room?.opened_at || room?.created_date || "");
  const anchor = Math.max(Number.isFinite(scheduled) ? scheduled : 0, Number.isFinite(opened) ? opened : 0);
  const gracePassed = anchor > 0 && now >= anchor + graceMinutes * 60000;
  const sideOf = (player) => {
    const email = String(player?.email || "").toLowerCase();
    if ((room?.red_emails || []).some((value) => String(value).toLowerCase() === email)) return "red";
    if ((room?.blue_emails || []).some((value) => String(value).toLowerCase() === email)) return "blue";
    return player?.team === "red" || player?.team === "blue" ? player.team : "";
  };
  const joined = (players || []).filter((player) => player && sideOf(player));
  const ready = joined.filter((player) => player?.ready);
  const readyRed = ready.filter((player) => sideOf(player) === "red").length;
  const readyBlue = ready.filter((player) => sideOf(player) === "blue").length;
  const presentRed = joined.filter((player) => sideOf(player) === "red").length;
  const presentBlue = joined.filter((player) => sideOf(player) === "blue").length;
  // 서버 몰수 판정(입장 인원 비교)과 같은 순간에 같은 결론만 낸다:
  // 입장 인원이 양 팀 같고(2v2·1v1) 그 전원이 준비됐을 때만 시작 허용.
  // 입장 인원이 다르면(3v2·2v1) 시작하지 않고 서버의 유예 후 몰수 판정을 기다린다.
  const allowed = Boolean(
    gracePassed &&
      presentRed > 0 &&
      presentRed === presentBlue &&
      readyRed === presentRed &&
      readyBlue === presentBlue &&
      presentRed + presentBlue >= 2 &&
      presentRed + presentBlue < required,
  );
  return {
    allowed,
    gracePassed,
    red: readyRed,
    blue: readyBlue,
    presentRed,
    presentBlue,
    required: readyRed + readyBlue,
  };
}

export function readyStatsOf(players = [], room, now = Date.now()) {
  const required = requiredPlayersOf(room);
  const readyCount = players.filter((player) => player.ready).length;
  const balanced = balancedStartOf(players, room, now);
  return {
    required,
    readyCount,
    present: players.length,
    allReady: (players.length >= required && readyCount >= required) || balanced.allowed,
    balanced: balanced.allowed,
    balancedRequired: balanced.required,
  };
}

export function resolveRoomStatus(room, now) {
  // 2026-12-21 KHUN92: 종료(finished)는 어느 쪽(DB·RTDB)에서 왔든 항상 이긴다.
  // 종료 뒤 RTDB 에 남은 live/waiting 값이 방을 다시 살려 재시작시키는 일을 막는다.
  if (room?.db_status === "finished" || room?.status === "finished") return "finished";
  const status = room?.status || "waiting";
  if (status === "countdown") return now < (Number(room.countdown_ends_at) || 0) ? "countdown" : "live";
  if (status === "live") {
    const endsAt = Number(room.timer_ends_at) || 0;
    // 타이머가 아직 없거나(0) 아직 안 지났으면 live 를 유지한다.
    // live + timerEndsAt 0 을 waiting 으로 내려 자동 시작이 다시 도는 것을 막는다.
    if (!endsAt) return "live";
    return now - endsAt < ROUND_GRACE_MS ? "live" : "waiting";
  }
  return "waiting";
}

export function countdownSeconds(room, now) {
  const endsAt = Number(room.countdown_ends_at) || 0;
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

export function gameDurationMs(gameId) {
  return (GAME_MAP[gameId]?.duration || 60) * 1000;
}

// Host, admin, or — for tournament auto-rooms with no real host — the earliest
// joined participant.
export function isRoomHost(room, user) {
  if (!user) return false;
  // Only the host_email the server recorded when creating the room makes a host.
  // Tournament auto-rooms have no real host: the first joined player hosts.
  const autoHost = /auto host/i.test(room?.host_name || "");
  const host = String(room?.host_email || "").trim();
  if (!autoHost) {
    if (host && host === user.email) return true;
    if (host) return false;
  }
  const first = (room?.live_players || [])[0];
  if (first) return first.email === user.email || first.uid === user.id;
  return (room?.red_emails || [])[0] === user.email || (room?.blue_emails || [])[0] === user.email;
}