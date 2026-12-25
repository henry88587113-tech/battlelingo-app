// Shared timing rules for tournament matches: when a room may open, when the
// grace period for a no-show ruling ends, and how the schedule is laid out.
import { relayGamesOf, relayLabelOf } from "@/lib/relay";

export const AUTO_OPEN_MINUTES = 10;
// 경기 시작 +5분까지 양 팀 정원이 모두 입장하지 않으면 인원 부족 팀은 몰수(패배).
export const GRACE_MINUTES = 5;
export const MATCH_GAP_MS = 10 * 60000;
export const ROUND_GAP_MS = 20 * 60000;

export function autoOpenMinutesOf(match) {
  const value = Number(match?.auto_open_minutes);
  return Number.isFinite(value) && value >= 0 ? value : AUTO_OPEN_MINUTES;
}

export function graceMinutesOf(match) {
  const raw = match?.grace_minutes;
  if (raw === undefined || raw === null || raw === "") return GRACE_MINUTES;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : GRACE_MINUTES;
}

// 방이 실제로 열린 시각(ms). 12/19 이전 방은 opened_at 이 없어 created_date 로 대신한다.
export function openedAtOf(room) {
  const value = Date.parse(room?.opened_at || room?.created_date || "");
  return Number.isFinite(value) ? value : 0;
}

// 지각 유예의 기준 시각 = max(경기 예정 시각, 방이 열린 시각).
// 예정보다 일찍 열린 방은 예정 시각부터, 앞 라운드가 늦어 예정 시각 한참 뒤에 열린 방은
// 방이 열린 시각부터 유예(기본 5분)를 센다 — "열리자마자 몰수"가 생기지 않게.
export function graceAnchorOf(match, room) {
  const scheduled = Date.parse(match?.scheduled_at || "");
  const opened = openedAtOf(room);
  return Math.max(Number.isFinite(scheduled) ? scheduled : 0, opened);
}

/**
 * @param {object} match BracketMatch (또는 방 화면에서는 room)
 * @param {number} now
 * @param {object|null} room 열린 MatchRoom (있으면 열린 시각으로 유예 기준 보정)
 */
export function matchTiming(match, now = Date.now(), room = null) {
  const scheduled = Date.parse(match?.scheduled_at || "");
  if (!Number.isFinite(scheduled)) {
    return { valid: false, scheduled: 0, openAt: 0, graceAt: 0, open: false, started: false, gracePassed: false };
  }
  const openAt = scheduled - autoOpenMinutesOf(match) * 60000;
  const anchor = room ? graceAnchorOf(match, room) : scheduled;
  const graceAt = anchor + graceMinutesOf(match) * 60000;
  return {
    valid: true,
    scheduled,
    openAt,
    graceAt,
    graceAnchor: anchor,
    open: now >= openAt,
    started: now >= scheduled,
    gracePassed: now >= graceAt,
  };
}

// D-0 00:09:12 (days only grow when the match is more than a day away).
export function countdownLabel(target, now = Date.now()) {
  const diff = Number(target) - now;
  if (!Number.isFinite(diff)) return "";
  const total = Math.max(0, Math.floor(diff / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return `D-${days} ${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

// 2026-12-25 (추가 지시): 마이페이지 다음 게임 대기 카운트다운 — "남은 시간 00:08:45".
//   하루 이상 남았을 때만 D-1 을 앞에 붙인다(오늘 경기는 HH:MM:SS).
export function clockCountdownLabel(target, now = Date.now()) {
  const diff = Number(target) - now;
  if (!Number.isFinite(diff)) return "";
  const total = Math.max(0, Math.floor(diff / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const clock = `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  return days > 0 ? `D-${days} ${clock}` : clock;
}

export function kstClock(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

// <input type="datetime-local"> helpers (local wall clock <-> ISO).
export function toLocalInput(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (number) => String(number).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}`;
}

export function fromLocalInput(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

// Round 1 starts at the tournament start (or 10 minutes from now when that is
// missing or past).
export function scheduleBaseFor(tournament, now = Date.now()) {
  const starts = Date.parse(tournament?.starts_at || "");
  return Number.isFinite(starts) && starts > now ? starts : now + MATCH_GAP_MS;
}

// ── 캘린더(.ics) 알림 ─────────────────────────────────────────────────────────
// 경기/대회 시작 시각을 표준 iCalendar 파일로 내려받는다. 파일 안의 VALARM이
// 정확히 1시간 전(TRIGGER:-PT60M)에 기기 캘린더 알림을 울린다.
const ICS_ALARM_TEXT = {
  ko: "1시간 뒤 배틀링고 경기가 시작됩니다.",
  en: "Your BATTLE LINGO match starts in 1 hour.",
};

const ICS_PREFIX = { ko: "[배틀링고]", en: "[BATTLE LINGO]" };

// 2026-12-06T20:00:00+09:00 → 20261206T110000Z (iCalendar UTC 기본 형식)
export function icsStamp(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (number) => String(number).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

function icsEscape(text) {
  return String(text ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

// RFC 5545는 한 줄을 75옥타브 이하로 제한하고, 이어지는 줄은 공백으로 시작한다.
function icsFold(line) {
  if (typeof TextEncoder === "undefined") return line;
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const parts = [];
  let current = "";
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > 74) {
      parts.push(current);
      current = " ";
      bytes = 1;
    }
    current += char;
    bytes += size;
  }
  parts.push(current);
  return parts.join("\r\n");
}

function icsFileName(title, start) {
  const day = icsStamp(start).slice(0, 8) || "schedule";
  const base = String(title || "battlelingo")
    .replace(/[\\/:*?"<>|\r\n]+/g, " ")
    .replace(/\s+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `${base || "battlelingo"}-${day}.ics`;
}

export function buildMatchCalendarIcs({
  title,
  description = "",
  url = "",
  startAt,
  durationMinutes = 30,
  alarmMinutes = 60,
  language = "ko",
} = {}) {
  const start = new Date(startAt);
  if (Number.isNaN(start.getTime())) return "";
  const minutes = Number(durationMinutes) > 0 ? Number(durationMinutes) : 30;
  const end = new Date(start.getTime() + minutes * 60000);
  const lang = language === "en" ? "en" : "ko";
  const stamp = icsStamp(new Date());
  const alarm = Math.max(1, Math.round(Number(alarmMinutes) || 60));
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//BATTLE LINGO//Match Calendar//${lang.toUpperCase()}`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${icsStamp(start)}-${Math.abs(
      String(title || "").split("").reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) | 0, 7),
    )}@battle-lingo`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${icsStamp(start)}`,
    `DTEND:${icsStamp(end)}`,
    `SUMMARY:${icsEscape(`${ICS_PREFIX[lang]} ${String(title || "").trim()}`)}`,
    `DESCRIPTION:${icsEscape(description)}`,
    url ? `URL:${icsEscape(url)}` : null,
    "STATUS:CONFIRMED",
    "TRANSP:OPAQUE",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `TRIGGER:-PT${alarm}M`,
    `DESCRIPTION:${icsEscape(ICS_ALARM_TEXT[lang])}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter((line) => line !== null);
  return `${lines.map(icsFold).join("\r\n")}\r\n`;
}

function pageOrigin() {
  return typeof window !== "undefined" && window.location ? window.location.origin : "";
}

// 경기 하나의 캘린더 항목(예정 시각이 없거나 이미 지났으면 null).
export function matchCalendarFor(match, tournament, now = Date.now()) {
  const start = Date.parse(match?.scheduled_at || "");
  if (!Number.isFinite(start) || start <= now) return null;
  if (["finished", "void"].includes(match?.status) || match?.result === "VOID") return null;
  const language = tournament?.language === "en" ? "en" : "ko";
  const ko = language === "ko";
  const games =
    tournament?.format === "relay5"
      ? relayGamesOf(tournament)
          .map((id) => relayLabelOf(id, language))
          .join(" → ")
      : relayLabelOf((tournament?.relay_games || [])[0] || "typing", language);
  const path = `/tournaments/${tournament?.id || ""}`;
  const teams = `${match?.team_a || "TBD"} vs ${match?.team_b || "TBD"}`;
  const lines = [
    `${ko ? "대회" : "Tournament"}: ${tournament?.name || "BATTLE LINGO"}`,
    `${ko ? "경기" : "Match"}: ${match?.round_label || ""} ${match?.match_key || ""}`.trim(),
    `${ko ? "대진" : "Lineup"}: ${teams}`,
    games ? `${ko ? "종목" : "Games"}: ${games}` : "",
    match?.room_code ? `${ko ? "매치룸" : "Room"}: ${match.room_code}` : "",
    `${ko ? "접속" : "Join"}: ${pageOrigin()}${path}`,
  ].filter(Boolean);
  return {
    title: `${tournament?.name || "BATTLE LINGO"} · ${match?.round_label || ""} ${match?.match_key || ""}`.trim(),
    description: lines.join("\n"),
    url: `${pageOrigin()}${path}`,
    startAt: match.scheduled_at,
    durationMinutes: 30,
    language,
  };
}

// 대회 전체 일정의 캘린더 항목(시작 시각이 없거나 이미 지났으면 null).
export function tournamentCalendarFor(tournament, now = Date.now()) {
  const start = Date.parse(tournament?.starts_at || "");
  if (!Number.isFinite(start) || start <= now) return null;
  const ends = Date.parse(tournament?.ends_at || "");
  const span = Number.isFinite(ends) && ends > start ? Math.round((ends - start) / 60000) : 60;
  const language = tournament?.language === "en" ? "en" : "ko";
  const ko = language === "ko";
  const path = `/tournaments/${tournament?.id || ""}`;
  const games =
    tournament?.format === "relay5"
      ? relayGamesOf(tournament)
          .map((id) => relayLabelOf(id, language))
          .join(" → ")
      : relayLabelOf((tournament?.relay_games || [])[0] || "typing", language);
  const lines = [
    `${ko ? "대회" : "Tournament"}: ${tournament?.name || "BATTLE LINGO"}`,
    `${ko ? "형식" : "Format"}: ${tournament?.size || ""}${ko ? "팀" : " teams"} · ${tournament?.mode || ""} · ${
      tournament?.format === "relay5" ? (ko ? "5게임 릴레이" : "5-game relay") : ko ? "단판" : "single match"
    }`,
    games ? `${ko ? "종목" : "Games"}: ${games}` : "",
    tournament?.prize ? `${ko ? "상금" : "Prize"}: ${tournament.prize}` : "",
    `${ko ? "대회 페이지" : "Tournament page"}: ${pageOrigin()}${path}`,
  ].filter(Boolean);
  return {
    title: tournament?.name || "BATTLE LINGO",
    description: lines.join("\n"),
    url: `${pageOrigin()}${path}`,
    startAt: tournament.starts_at,
    durationMinutes: Math.min(8 * 60, Math.max(30, span)),
    language,
  };
}

// 클릭 즉시 .ics 파일을 저장한다. 성공하면 true.
export function downloadMatchCalendarIcs({
  title,
  description = "",
  url = "",
  startAt,
  durationMinutes = 30,
  alarmMinutes = 60,
  language = "ko",
  filename,
} = {}) {
  if (typeof document === "undefined") return false;
  const ics = buildMatchCalendarIcs({
    title,
    description,
    url,
    startAt,
    durationMinutes,
    alarmMinutes,
    language,
  });
  if (!ics) return false;
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = filename || icsFileName(title, startAt);
  link.rel = "noopener";
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 5000);
  return true;
}