// controlBadge.js — 2026-12-30 (R16-1 P2⑥) 관제탑 경기 카드 상태 배지 계산(순수 함수 · 단위 테스트 대상).
//
// 12/30 R16-1: 방이 라이브로 돌아가는 동안(입장 4/4 · 2분 경과)에도 BracketMatch.status 가 "ready" 로 남아
// 카드 배지가 "준비" 로 보였다. 두 겹으로 고친다:
//   ① 서버(startRoomRoundFor) 가 라운드 시작 시 BracketMatch.status = "live" 로 맞춘다.
//   ② 그래도 남는 불일치(옛 경기·동기화 지연)는 관제탑이 방(MatchRoom).status 와 동기화해 "진행중" 으로 표시한다.
//   ③ 봇 자동 경기(자동 정산 · NORMAL)는 "종료 (봇 자동)" 으로 라벨을 나눈다.
export const CONTROL_STATUS_LABEL = {
  pending: "대기",
  scheduled: "예정",
  ready: "준비",
  live: "진행",
  finished: "종료",
  void: "무효",
};

const LIVE_ROOM_STATUS = new Set(["live", "countdown"]);

export function controlMatchBadge({ match, room, botMatch = false } = {}) {
  const status = String(match?.status || "pending");
  const roomStatus = String(room?.status || "");
  if (status === "finished") {
    const botAuto = botMatch && String(match?.decided_by || "") === "auto" && String(match?.result || "") === "NORMAL";
    if (botAuto) return { key: "bot_auto", label: "종료 (봇 자동)", live: false, done: true };
    return { key: "finished", label: "종료", live: false, done: true };
  }
  if (status === "void") return { key: "void", label: "무효", live: false, done: true };
  if (status === "live" || (["pending", "scheduled", "ready"].includes(status) && LIVE_ROOM_STATUS.has(roomStatus))) {
    return { key: "live", label: "진행중", live: true, done: false };
  }
  if (status === "ready") return { key: "ready", label: "준비", live: false, done: false };
  return { key: status, label: CONTROL_STATUS_LABEL[status] || status, live: false, done: false };
}
