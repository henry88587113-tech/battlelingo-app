import { demoEscapePlayers } from "./escapeDemo";
import { rankEscapePlayers } from "./escapeRoom";

// ================================================================
// 방탈출 중계 인원·상태의 단일 계산처 — 2026-12-17 (테스크 ①-4)
// ----------------------------------------------------------------
// 중계 화면의 상단 상태 바, 메인 보드, 보드 아래 참가 바가
// 서로 다른 인원/상태를 적어 내지 않도록 한 곳에서만 계산한다.
//  · 가상 주자(30명 데모) 방도 실제 참가자와 같은 규칙으로 센다.
//  · 상태는 보드와 같은 규칙(카운트다운이 지나면 LIVE)으로 판정한다.
// ================================================================

export const DEMO_PLAYER_COUNT = 30;

const ESCAPE_STATUS_KEYS = ["waiting", "countdown", "live", "closed"];

/** 방 상태 → 중계 표기용 상태 키(waiting·countdown·live·closed). */
export function escapeRoomStatus(room, now = Date.now()) {
  const raw = String(room?.status || "waiting");
  if (raw === "countdown" && Number(room?.startedAt) && now >= Number(room.startedAt)) return "live";
  if (raw === "completed" || raw === "finished") return "closed";
  return ESCAPE_STATUS_KEYS.includes(raw) ? raw : "waiting";
}

/** 이 방을 지금 달리는 선수 명단 — 실제 참가자, 없으면 30명 가상 주자(데모 방). */
export function escapeRosterRows({ room, players = [], map, now = Date.now() } = {}) {
  const startedAt = Number(room?.startedAt) || 0;
  // 데모 방은 방장 1명이 자동 입장해 있어도(players.length 1) 30명 가상 주자가 달리는 것으로 센다.
  if (room?.demo && players.length <= 1 && map) {
    return rankEscapePlayers(
      demoEscapePlayers({
        map,
        count: DEMO_PLAYER_COUNT,
        startedAt: startedAt || now,
        now,
        seed: room.mapSeed || 1,
      }),
    ).map((row, index) => ({ ...row, rank: index + 1 }));
  }
  const byUid = {};
  players.forEach((player, index) => {
    byUid[player.uid || `p${index}`] = player;
  });
  return rankEscapePlayers(byUid).map((row, index) => ({ ...row, rank: index + 1 }));
}

/** 명단 요약 — 전체·완주·달리는 중. 화면 어디서든 이 숫자만 쓴다. */
export function escapeRosterSummary(rows = []) {
  const total = rows.length;
  const escaped = rows.filter((row) => row.escaped || row.escapedMs != null).length;
  return { total, escaped, running: Math.max(0, total - escaped) };
}

/** 예: "전체 30명 · 달리는 중 30명 · 완주 0명" (짧게 쓰는 곳은 parts 로 고른다) */
export function rosterText(summary, { demo = false, compact = false } = {}) {
  const { total, escaped, running } = summary;
  const suffix = demo ? " · 가상 주자" : "";
  if (compact) return `전체 ${total}명 · 달리는 중 ${running}명${suffix}`;
  return `전체 ${total}명 · 달리는 중 ${running}명 · 완주 ${escaped}명${suffix}`;
}
