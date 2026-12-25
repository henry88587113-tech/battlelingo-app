// bracketPromotion.js — 대진표(BracketMatch) 슬롯(a|b) ↔ 경기방(MatchRoom) 진영(red|blue)
// 이름 기준 매핑과 진출 처리 순수 함수.
//
// 2026-12-25 R16-7(DGWJYL) 사고:
//  · 방 진영(red/blue)과 대진표 슬롯(team_a/team_b)을 항상 같다고 가정한 곳들이 있었다
//    (red === team_a, blue === team_b). 방 라벨이 뒤집혀 있거나(red_label === team_b),
//    늦게 도착한 점수로 승자가 뒤집히면 진출팀이 반대편(패자)으로 올라갔다.
//  · 이제 승자·진출 계산은 "방의 실제 라벨(red_label/blue_label)"과 "대진표의 team_a/team_b"를
//    이름으로 맞춰 결정한다. 이름이 서로 안 맞을 때만 기본값(a=red, b=blue)으로 돌아간다.
//  · 1:1 · 2:2 · 3:3 모두 팀 이름/라벨만으로 같은 규칙을 쓴다.

const norm = (value) => String(value ?? "").trim().toLowerCase();

// 두 이름이 같은 팀인가(공백·대소문자 무시, 빈 이름은 누구와도 같지 않다).
export function sameTeam(a, b) {
  const x = norm(a);
  return Boolean(x) && x === norm(b);
}

// 방의 진영(red|blue) 라벨 — 없으면 빈 문자열.
export function teamNameForRoomSide(room, roomSide) {
  if (roomSide === "red") return String(room?.red_label || "").trim();
  if (roomSide === "blue") return String(room?.blue_label || "").trim();
  return "";
}

// 팀 이름이 방의 어느 진영(red|blue)인지 — 라벨이 안 맞으면 "".
export function roomSideForTeam(room, team) {
  if (!room || !String(team || "").trim()) return "";
  if (sameTeam(room.red_label, team)) return "red";
  if (sameTeam(room.blue_label, team)) return "blue";
  return "";
}

// 대진표 슬롯(a|b)이 방의 어느 진영(red|blue)인지.
//  · team_a/team_b 이름과 red_label/blue_label 을 먼저 이름으로 맞춘다.
//  · 한쪽 라벨이 반대 슬롯과 맞으면 남은 진영으로 고른다(라벨 하나가 비었거나 오래된 경우).
//  · 둘 다 이름으로 안 맞으면 기존 기본값(a=red, b=blue).
export function roomSideForSlot(room, match, slot) {
  const isA = slot !== "b";
  const team = isA ? match?.team_a : match?.team_b;
  const other = isA ? match?.team_b : match?.team_a;
  const red = room?.red_label;
  const blue = room?.blue_label;
  if (sameTeam(red, team)) return "red";
  if (sameTeam(blue, team)) return "blue";
  if (sameTeam(red, other)) return "blue";
  if (sameTeam(blue, other)) return "red";
  return isA ? "red" : "blue";
}

// 방 진영(red|blue)이 대진표의 어느 슬롯(a|b)인지.
export function slotForRoomSide(room, match, roomSide) {
  const label = teamNameForRoomSide(room, roomSide);
  if (sameTeam(label, match?.team_a)) return "a";
  if (sameTeam(label, match?.team_b)) return "b";
  // 라벨이 안 맞으면 반대 진영 라벨로 남은 슬롯을 추정한다.
  const otherLabel = roomSide === "red" ? room?.blue_label : room?.red_label;
  if (sameTeam(otherLabel, match?.team_a)) return "b";
  if (sameTeam(otherLabel, match?.team_b)) return "a";
  return roomSide === "red" ? "a" : "b";
}

// 팀 이름이 대진표의 어느 슬롯(a|b)인지 — 이름이 안 맞으면 "".
export function slotOfTeamName(match, team) {
  if (sameTeam(team, match?.team_a)) return "a";
  if (sameTeam(team, match?.team_b)) return "b";
  return "";
}

// 대진표 슬롯(a|b)의 팀 이름. 방 라벨이 있으면 라벨을 우선한다(방에 실제로 앉은 팀).
export function teamNameForSlotInRoom(room, match, slot) {
  const side = roomSideForSlot(room, match, slot);
  const label = teamNameForRoomSide(room, side);
  if (label) return label;
  return String((slot === "b" ? match?.team_b : match?.team_a) || "").trim();
}

// 승자 팀 이름을 하나로 확정한다.
//  우선순위: ① 대진표 팀 이름과 직접 일치하는 이름 → ② 방 진영(red/blue) 라벨 → 그 진영의 슬롯
//  → ③ 슬롯(a/b) → ④ 들어온 이름 그대로. (대진표의 team_a/team_b 가 최종 기준)
export function resolveWinnerTeam({ match, room = null, winnerTeam = "", winnerSlot = "", winnerRoomSide = "" } = {}) {
  const named = String(winnerTeam || "").trim();
  if (named) {
    if (sameTeam(named, match?.team_a)) return match.team_a;
    if (sameTeam(named, match?.team_b)) return match.team_b;
  }
  if (winnerRoomSide === "red" || winnerRoomSide === "blue") {
    const label = teamNameForRoomSide(room, winnerRoomSide);
    if (sameTeam(label, match?.team_a)) return match.team_a;
    if (sameTeam(label, match?.team_b)) return match.team_b;
    const slot = slotForRoomSide(room, match, winnerRoomSide);
    const team = slot === "a" ? match?.team_a : match?.team_b;
    if (team) return team;
    if (label) return label;
  }
  if (winnerSlot === "a" || winnerSlot === "b") {
    const team = winnerSlot === "a" ? match?.team_a : match?.team_b;
    if (team) return team;
  }
  return named;
}

function playersForSlot(match, slot) {
  return ((slot === "b" ? match?.players_b : match?.players_a) || []).slice();
}

/**
 * 승자가 확정된 경기(match)가 다음 라운드(nextMatch)의 제 슬롯에 올릴 patch 를 계산한다.
 *  · 빈 슬롯            → 승자를 채운다.
 *  · 패자가 잘못 올라가 있음 → 승자로 바꾼다(늦은 점수로 승자가 뒤집힌 경우의 복구).
 *  · 이미 승자가 있음 / 낯선 팀이 있음 → 손대지 않는다(null).
 */
export function promotionPatch({ match, nextMatch, winnerTeam, loserTeam = "" } = {}) {
  if (!match || !nextMatch) return null;
  if (["finished", "void"].includes(String(nextMatch.status || ""))) return null;
  const winner = String(winnerTeam || "").trim();
  if (!winner) return null;
  const slot = match.next_slot === "a" ? "a" : "b";
  const occupant = String((slot === "a" ? nextMatch.team_a : nextMatch.team_b) || "").trim();
  if (sameTeam(occupant, winner)) return null;
  if (occupant && !sameTeam(occupant, loserTeam)) return null;
  const players = playersForSlot(match, slotOfTeamName(match, winner) || (sameTeam(winner, match.team_a) ? "a" : "b"));
  const patch =
    slot === "a" ? { team_a: winner, players_a: players } : { team_b: winner, players_b: players };
  const mergedA = slot === "a" ? winner : nextMatch.team_a;
  const mergedB = slot === "b" ? winner : nextMatch.team_b;
  if (mergedA && mergedB && ["", "pending"].includes(String(nextMatch.status || ""))) patch.status = "scheduled";
  return { slot, patch };
}

/**
 * 4강(SF-1·SF-2) 패자를 3·4위전(SF3-1) 제 슬롯에 앉히는 patch.
 *  · 비어 있음            → 패자를 채운다.
 *  · 이전 패자(지금은 승자)가 잘못 앉아 있음 → 새 패자로 바꾼다.
 *  · 이미 새 패자 / 낯선 팀 → null.
 */
export function thirdPlacePatch({ match, thirdMatch, winnerTeam, loserTeam } = {}) {
  if (!match || !thirdMatch) return null;
  if (!/^SF-\d+$/.test(String(match.match_key || ""))) return null;
  if (["finished", "void"].includes(String(thirdMatch.status || ""))) return null;
  const loser = String(loserTeam || "").trim();
  if (!loser) return null;
  const index = Number(String(match.match_key).split("-")[1] || 1);
  const slot = index === 1 ? "a" : "b";
  const occupant = String((slot === "a" ? thirdMatch.team_a : thirdMatch.team_b) || "").trim();
  if (sameTeam(occupant, loser)) return null;
  // 이전 패자(= 지금 뒤집힌 승자)만 교체한다. 낯선 팀이 앉아 있으면 운영진 수동 배정으로 보고 건드리지 않는다.
  if (occupant && !sameTeam(occupant, winnerTeam)) return null;
  const players = playersForSlot(match, slotOfTeamName(match, loser) || (sameTeam(loser, match.team_a) ? "a" : "b"));
  const patch =
    slot === "a" ? { team_a: loser, players_a: players } : { team_b: loser, players_b: players };
  const mergedA = slot === "a" ? loser : thirdMatch.team_a;
  const mergedB = slot === "b" ? loser : thirdMatch.team_b;
  if (mergedA && mergedB && ["", "pending"].includes(String(thirdMatch.status || ""))) patch.status = "scheduled";
  return { slot, patch };
}
