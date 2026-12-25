// 🎮 경기 결과 화면 → 3:3 방탈출 팀전 원클릭 연계.
// 결과 화면에서 닉네임·팀을 그대로 들고 방탈출(/escape)로 넘어가,
// 로그인·닉네임 재입력 없이 바로 대기실(또는 방 만들기)로 이어지게 한다.
//
// 주소 규칙
//   /escape?nick=민지&team=blue&from=match     → 입구(열린 3:3 방이 있으면 바로 입장)
//   /escape/room/ABC123?nick=민지&team=red      → 대기실 닉네임 자동 입력 + 팀 자동 배정
import { appPath } from "@/lib/basePath";
import { teamSizeOfTournament } from "@/lib/teamMode";

export const ESCAPE_EVENT_TEAMS = ["blue", "red"];
export const ESCAPE_EVENT_TEAM_LABEL = { blue: "🔵 블루", red: "🔴 레드" };
// 스페셜 이벤트 기본 방 규칙 — 3:3 팀전(블루 3 vs 레드 3)
export const ESCAPE_EVENT_TEAM_MODE = "team3v3";
export const ESCAPE_EVENT_TEAM_SIZE = 3;
export const ESCAPE_EVENT_ROOM_PLAYERS = 6;
export const ESCAPE_EVENT_LABEL = "👉 [스페셜 이벤트] 신규 3:3 방탈출 팀전 바로 입장하기";

// 2026-12-25: 대회 상세 페이지의 노란 "3:3 방탈출 팀전" 배너는 3:3 대회에서만 보여 준다.
// 1:1·2:2 대회에서 팀전 배너가 뜨면 참가자가 다른 대회인 줄 알 수 있다.
// (팀 정원은 대회 모드 1v1/2v2/3v3 → team_size → 기본 3:3 순으로 해석한다)
export function showEscapeEventBannerFor(tournament) {
  if (!tournament) return false;
  return teamSizeOfTournament(tournament) === 3;
}

export function normalizeEscapeEventTeam(team) {
  const value = String(team || "").trim().toLowerCase();
  if (value === "blue" || value === "b" || value === "블루") return "blue";
  if (value === "red" || value === "r" || value === "레드") return "red";
  return "";
}

export function normalizeEscapeEventNick(nick) {
  return String(nick || "").trim().replace(/\s+/g, " ").slice(0, 16);
}

// 경기 결과 화면에서 쓰는 닉네임 — 방탈출 대기실과 같은 규칙(닉네임 → 이름 → 메일 앞부분).
export function nickOfUser(user, fallback = "") {
  if (!user) return normalizeEscapeEventNick(fallback);
  const nickname = user.nickname || user.display_name || user.full_name || "";
  if (nickname) return normalizeEscapeEventNick(nickname);
  const email = String(user.email || "");
  return normalizeEscapeEventNick(email.includes("@") ? email.split("@")[0] : email || fallback);
}

export function escapeEventPath({ nick = "", team = "", from = "match", code = "" } = {}) {
  const params = new URLSearchParams();
  const cleanNick = normalizeEscapeEventNick(nick);
  const cleanTeam = normalizeEscapeEventTeam(team);
  if (cleanNick) params.set("nick", cleanNick);
  if (cleanTeam) params.set("team", cleanTeam);
  if (from) params.set("from", String(from).slice(0, 24));
  const query = params.toString();
  const base = code ? `/escape/room/${encodeURIComponent(String(code).toUpperCase())}` : "/escape";
  return `${base}${query ? `?${query}` : ""}`;
}

// 하위 경로(/battlelingo-app/)를 붙인 실제 주소 — 다른 앱(Base44 battlelingo.com)에서도 같은 주소를 쓴다.
export function escapeEventUrl(options) {
  return appPath(escapeEventPath(options));
}

// 지금 주소창의 연계 파라미터를 읽는다(전체 페이지로 넘어오므로 첫 렌더에서 한 번만 읽으면 된다).
export function readEscapeEventQuery(search) {
  const source =
    typeof search === "string" ? search : typeof window !== "undefined" ? window.location.search : "";
  let params;
  try {
    params = new URLSearchParams(source || "");
  } catch {
    params = new URLSearchParams();
  }
  return {
    nick: normalizeEscapeEventNick(params.get("nick")),
    team: normalizeEscapeEventTeam(params.get("team")),
    from: String(params.get("from") || "").slice(0, 24),
  };
}
