// 방탈출 대회 저장소 — 방(실시간 경주)과 예선 기록전(1회 제출)을 나눠 담는다.
//
// 비용 원칙(Blaze 폭탄 방지):
//  - 방: 문을 열 때만 내 기록을 한 번 쓰고, 순위표는 3초에 한 번만 화면에 반영한다.
//  - 예선 기록전(최대 1,000명+): 참가자는 완주 후 결과 1건만 쓴다. 순위표는 필요할 때
//    직접 읽고(rtdbGet) 30초 자동 새로고침 옵션을 둔다. 1,000명이면 새로고침 1회당
//    문서 1,000건 읽기 ≈ 미화 0.01달러 수준이다.
import { rtdbGet, rtdbRemove, rtdbSet, rtdbSubscribe, rtdbTransaction, rtdbUpdate } from "@/lib/firebase";
import { base44 } from "@/api/base44Client";
import { ESCAPE_DOORS, ESCAPE_TEAM_SIZES, attachQuestionsToDoors, buildEscapeMap, escapeTeamModeOfSize, escapeTeamOf, escapeTeamSizeOfMode, escapeTeamSizeOfRoom, isEscapeTeamMode, normalizeEscapeTeamMode, pickEscapeTeam } from "@/lib/escapeRoom";
import { escapePoolFor, packEscapeSelection, resolveEscapeQuestionSet } from "@/lib/escapePool";
import { teacherEscapeSpecs } from "@/lib/teacherBankCore";
import { escapeCourseOf, ESCAPE_RECORD_COLLECTION } from "@/lib/escapeRanking";

export const ESCAPE_ROOT = "arenaV5/escape";
export const escapeRoomPath = (code) => `${ESCAPE_ROOT}/rooms/${String(code || "").toUpperCase()}`;
export const escapeLobbyPath = (code) => `${ESCAPE_ROOT}/lobby/${String(code || "").toUpperCase()}`;
export const escapeResultsPath = (code) => `${ESCAPE_ROOT}/results/${String(code || "").toUpperCase()}`;

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function normalizeEscapeCode(code) {
  return String(code || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);
}

export function makeEscapeCode(length = 6) {
  let out = "";
  for (let i = 0; i < length; i += 1) out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  return out;
}

export function makeEscapeSeed() {
  return Math.floor(Math.random() * 900000) + 1000;
}

// 방 정원 — 폼·생성·입장이 같은 규칙을 쓴다(입력한 숫자가 그대로 정원이 된다).
// 빈 값·0·글자는 기본값(방 8명, 예선 100명)으로, 넘치면 상한으로 맞춘다.
export const ESCAPE_MAX_ROOM_PLAYERS = 100;
export const ESCAPE_MAX_QUALIFIER_PLAYERS = 2000;
export function normalizeEscapeCapacity(value, { qualifier = false } = {}) {
  const max = qualifier ? ESCAPE_MAX_QUALIFIER_PLAYERS : ESCAPE_MAX_ROOM_PLAYERS;
  const n = Math.round(Number(String(value ?? "").replace(/[^0-9]/g, "")));
  if (!Number.isFinite(n) || n < 1) return qualifier ? 100 : 8;
  return Math.max(1, Math.min(max, n));
}

/* ------------------------------ 참가자 신원 ------------------------------ */

const GUEST_KEY = "bl.escape.guest.v1";
const NAME_KEY = "bl.escape.name.v1";

// 게스트가 대기실에서 정한 닉네임(중계 화면에 그대로 다온다).
export function escapeNameOf() {
  try {
    return String(window.localStorage.getItem(NAME_KEY) || "").trim().slice(0, 16);
  } catch {
    return "";
  }
}

export function rememberEscapeName(name) {
  const value = String(name || "").trim().slice(0, 16);
  try {
    if (value) window.localStorage.setItem(NAME_KEY, value);
    else window.localStorage.removeItem(NAME_KEY);
  } catch {
    /* 저장소를 못 써도 이번 참가는 된다 */
  }
  return value;
}

// 게스트(비로그인) 참가자 uid — 브라우저에 남겨 새로고침·새 탭에서도 같은 사람으로 이어진다.
// (세션 저장소를 쓰면 탭을 닫거나 링크를 새 탭으로 열 때마다 다른 사람이 되어,
//  명단에 유령 참가자가 늘고 방장 권한도 잃는다 → 로컬 저장소로 옮겼다.)
function guestUid() {
  const make = () => `guest-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
  try {
    const stored = window.localStorage.getItem(GUEST_KEY) || window.sessionStorage.getItem(GUEST_KEY) || "";
    if (stored) {
      window.localStorage.setItem(GUEST_KEY, stored);
      return stored;
    }
    const fresh = make();
    window.localStorage.setItem(GUEST_KEY, fresh);
    window.sessionStorage.setItem(GUEST_KEY, fresh);
    return fresh;
  } catch {
    return make();
  }
}

// 로그인 사용자는 계정 uid, 비로그인은 브라우저에 남는 게스트 uid를 쓴다.
export function escapePlayerOf(user) {
  if (user?.id) {
    return {
      uid: String(user.id),
      name: user.nickname || user.display_name || user.full_name || user.email || "PLAYER",
      email: user.email || "",
      guest: false,
    };
  }
  return { uid: guestUid(), name: escapeNameOf() || `게스트${guestUid().slice(-2).toUpperCase()}`, email: "", guest: true };
}

/* ------------------------------ 방장 열쇠 ------------------------------ */
// 방을 만든 브라우저에만 남는 열쇠 — 참가자 uid가 바뀌어도(기기 변경·저장소 초기화)
// 방장이 자기 방을 다시 열 수 있게 한다. 새 방부터 적용되고, 예전 방은 uid로 판별한다.
const HOST_KEY_PREFIX = "bl.escape.host.";

export function makeHostKey() {
  return `h-${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 6)}`;
}

// 🔒 잠금 방 열쇠 — 초대 링크(?invite=열쇠)에 들어가는 값. 링크를 받은 사람만 비밀번호 없이 입장한다.
export function makeEscapeInviteKey() {
  return `k-${Math.random().toString(36).slice(2, 12)}`;
}

export function rememberEscapeHost(code, hostKey) {
  if (!code || !hostKey) return;
  try {
    window.localStorage.setItem(`${HOST_KEY_PREFIX}${normalizeEscapeCode(code)}`, hostKey);
  } catch {
    /* 저장소를 못 쓰면 uid로만 판별한다 */
  }
}

export function escapeHostKeyOf(code) {
  if (!code) return "";
  try {
    return window.localStorage.getItem(`${HOST_KEY_PREFIX}${normalizeEscapeCode(code)}`) || "";
  } catch {
    return "";
  }
}

// 이 방의 방장인가 — ① uid 일치 ② 방을 만든 브라우저의 열쇠 ③ 방장 기록이 없거나 명단에 없으면 첫 참가자
// (원래 예전 코드는 ①만 봤다. 방장이 새 탭에서 열거나 저장소가 비면 시작 버튼이 사라졌다.)
export function resolveEscapeHost(room, player) {
  if (!room || !player?.uid) return { isHost: false, reason: "" };
  if (room.hostUid && room.hostUid === player.uid) return { isHost: true, reason: "uid" };
  const key = escapeHostKeyOf(room.code);
  if (room.hostKey && key && key === room.hostKey) return { isHost: true, reason: "key" };
  const players = Object.entries(room.players || {});
  const hostPresent = Boolean(room.hostUid) && players.some(([uid]) => uid === room.hostUid);
  // 방장이 '선수로 안 뛰고 관전·진행만' 하기로 한 상태(hostWatching) — 명단에 없어도
  // 방장 자리를 비줘 둔다. 첫 참가자에게 방장 권한이 넘어가면 학생이 시작·방 닫기를 하게 된다.
  if (room.hostUid && room.hostWatching) return { isHost: false, reason: "" };
  if (!hostPresent && players.length) {
    const earliest = players
      .map(([uid, value]) => ({ uid, joinedAt: Number(value?.joinedAt) || 0 }))
      .sort((a, b) => a.joinedAt - b.joinedAt)[0];
    if (earliest?.uid === player.uid) return { isHost: true, reason: "takeover" };
  }
  if (!room.hostUid && !players.length) return { isHost: false, reason: "" };
  return { isHost: false, reason: "" };
}

/* ------------------------------ 방(실시간) ------------------------------ */

// 방 정원 — 팀전 방은 블루 N + 레드 N(2:2는 4명, 3:3은 6명) 고정이다.
export function escapeRoomCapacity(room) {
  const teamSize = escapeTeamSizeOfRoom(room);
  if (teamSize) return teamSize * 2;
  return normalizeEscapeCapacity(room?.maxPlayers);
}

export function newEscapeRoomRecord({ code, title, language, maxPlayers, host, mapSeed, tierCounts, questionSet, eventId, hostKey, teamMode, teamSize, questionSource, teacherSetCode, teacherSetTitle, locked, roomPassword, inviteKey }) {
  const now = Date.now();
  // teamSize(2/3)를 직접 받으면 그쪽을 우선한다 — 폼이 고른 "2:2 / 3:3"이 그대로 방에 남는다.
  const wanted = Math.round(Number(teamSize) || 0);
  const mode = ESCAPE_TEAM_SIZES.includes(wanted) && !isEscapeTeamMode(teamMode)
    ? escapeTeamModeOfSize(wanted)
    : normalizeEscapeTeamMode(teamMode);
  const size = escapeTeamSizeOfMode(mode);
  return {
    kind: "room",
    code,
    title: title || "25문항 방탈출 대회",
    language: language === "en" ? "en" : "ko",
    teamMode: mode,
    teamSize: size,
    maxPlayers: size ? size * 2 : normalizeEscapeCapacity(maxPlayers),
    hostUid: host?.uid || "",
    hostName: host?.name || "",
    hostEmail: host?.email || "",
    hostKey: hostKey || "",
    // 🔒 잠금 방(학원·학교 전용) — 비밀번호를 알거나 초대 링크(?invite=열쇠)로 들어와야 입장한다.
    //    공개 방(기본)은 누구나 입장한다.
    locked: Boolean(locked),
    roomPassword: locked ? String(roomPassword || "").trim().slice(0, 24) : "",
    inviteKey: locked ? inviteKey || makeEscapeInviteKey() : "",
    status: "waiting",
    mapSeed: Number(mapSeed) || 1,
    tierCounts: tierCounts || null,
    questionSet: questionSet || [],
    // 출제 출처 — "bank"(기본 문제은행) 또는 "teacher"(선생님이 올린 세트).
    // 교사 세트는 코드·제목을 함께 남겨 대기실·중계 화면에서 어느 세트인지 보이게 한다.
    questionSource: questionSource === "teacher" ? "teacher" : "bank",
    teacherSetCode: teacherSetCode || "",
    teacherSetTitle: teacherSetTitle || "",
    eventId: eventId || "",
    playerCount: 0,
    // 방장이 '선수로 안 뛰고 관전·진행만' 하기로 했는지 — true 면 방장이 명단에 없어도
    // 다른 참가자에게 방장 권한이 넘어가지 않는다(resolveEscapeHost).
    hostWatching: false,
    countdownEndsAt: 0,
    startedAt: 0,
    createdAt: now,
    updatedAt: now,
    players: {},
  };
}

export async function createEscapeRoom(record) {
  const code = normalizeEscapeCode(record.code) || makeEscapeCode();
  const room = { ...record, code };
  await rtdbSet(escapeRoomPath(code), room);
  await rtdbSet(escapeLobbyPath(code), lobbySummaryOf(room));
  return room;
}

export function lobbySummaryOf(room) {
  const players = Object.keys(room?.players || {}).length;
  return {
    code: room.code,
    title: room.title,
    language: room.language,
    teamMode: normalizeEscapeTeamMode(room.teamMode),
    teamSize: escapeTeamSizeOfRoom(room),
    maxPlayers: escapeRoomCapacity(room),
    // 인원은 방 문서의 실제 명단 수를 기준으로 한다 — playerCount 값이 오래됐어도 방과 어긋나지 않게.
    playerCount: Math.max(0, players || Number(room.playerCount) || 0),
    status: room.status || "waiting",
    hostName: room.hostName || "",
    // 같은 방장이 새 방을 만들었을 때 이전 대기 방을 정리하는 데 쓴다(열쇠·비밀번호는 넣지 않는다).
    hostUid: room.hostUid || "",
    // 대기실 목록에 🔒 표시를 하기 위한 값(비밀번호·열쇠는 로비에 쓰지 않는다)
    locked: Boolean(room.locked),
    tierCounts: room.tierCounts || null,
    demo: Boolean(room.demo),
    updatedAt: Date.now(),
    createdAt: room.createdAt || Date.now(),
  };
}

/* ------------------------------ 목록 만료 규칙 ------------------------------ */
// 오래된 테스트 대기 방이 입구·매치룸·중계 목록에 계속 쌓이지 않게, 세 화면이 같은 기준을 쓴다.
//  · 대기(waiting) 방은 30분 넘게 갱신이 없으면 만료 — 방장 화면이 20초마다 로비를 다시 쓰므로
//    30분 동안 신호가 없다는 건 방장이 창을 닫고 아무도 없는 방이라는 뜻이다.
//  · 방을 만든 지 60초가 지나도 참가자가 0명인 대기 방은 빈 방으로 뺀다.
export const ESCAPE_WAITING_STALE_MS = 30 * 60 * 1000;
export const ESCAPE_EMPTY_GRACE_MS = 60 * 1000;

export function isEscapeLobbyRoomOpen(row, now = Date.now()) {
  if (!row?.code) return false;
  const status = String(row.status || "waiting");
  if (status === "closed" || status === "completed" || status === "finished") return false;
  const updatedAt = Number(row.updatedAt) || 0;
  const createdAt = Number(row.createdAt) || updatedAt;
  if (status === "waiting") {
    if (updatedAt && now - updatedAt >= ESCAPE_WAITING_STALE_MS) return false;
    if (!updatedAt && createdAt && now - createdAt >= ESCAPE_WAITING_STALE_MS) return false;
    if (Number(row.playerCount) === 0 && createdAt && now - createdAt > ESCAPE_EMPTY_GRACE_MS) return false;
  }
  return true;
}

/**
 * 같은 방장(hostUid)이 새 방을 만들었을 때 이전 대기 방(waiting)을 정리한다.
 * 진행 중(live)·카운트다운·종료된 방과 다른 사람의 방은 건드리지 않는다.
 */
export async function removePreviousEscapeWaitingRooms(hostUid, keepCode = "") {
  const host = String(hostUid || "");
  if (!host) return 0;
  let lobby = null;
  try {
    lobby = await rtdbGet(`${ESCAPE_ROOT}/lobby`);
  } catch {
    lobby = null;
  }
  let removed = 0;
  for (const [rawCode, row] of Object.entries(lobby || {})) {
    const roomCode = normalizeEscapeCode(rawCode);
    if (!roomCode || roomCode === normalizeEscapeCode(keepCode)) continue;
    if (!row || String(row.status || "waiting") !== "waiting") continue;
    if (row.demo) continue;
    let owner = String(row.hostUid || "");
    if (!owner) {
      // 이 필드가 생기기 전에 만든 방은 로비 요약에 hostUid 가 없어 방 기록에서 확인한다.
      try {
        owner = String((await rtdbGet(escapeRoomPath(roomCode)))?.hostUid || "");
      } catch {
        owner = "";
      }
    }
    if (owner && owner === host) {
      try {
        await removeEscapeRoom(roomCode);
        removed += 1;
      } catch {
        /* 한 방을 못 지워도 새 방 만들기는 계속한다 */
      }
    }
  }
  return removed;
}

/**
 * 로비 요약(중계 목록 카드의 "2/6명")을 방 기록과 한 번에 맞춘다.
 * 예전에는 playerCount 만 부분 갱신(rtdbUpdate)했는데, 방을 만든 직후의 요약본(playerCount 0)과
 * 부분 갱신 값이 따로 저장돼 목록이 "0/6명"으로 남는 일이 있었다.
 * 요약 전체를 방 기록에서 다시 써서 어느 쪽을 읽어도 같은 인원이 보이게 한다.
 */
export async function syncEscapeLobby(code, knownRoom = null) {
  const normalized = normalizeEscapeCode(code);
  if (!normalized) return null;
  const room = knownRoom && knownRoom.code ? knownRoom : await rtdbGet(escapeRoomPath(normalized));
  if (!room || !room.code) return null;
  // 방이 이미 지워졌으면 로비 카드도 남기지 않는다(빈 방이 목록에 뜨는 일 방지).
  if (!Object.keys(room.players || {}).length && room.status === "closed") {
    await rtdbRemove(escapeLobbyPath(normalized));
    return null;
  }
  const summary = lobbySummaryOf(room);
  await rtdbSet(escapeLobbyPath(normalized), summary);
  return summary;
}

export async function getEscapeRoom(code) {
  return rtdbGet(escapeRoomPath(code));
}

// 컨트롤 타워의 "30명 방탈출 테스트" — 실제 참가자 없이도 중계에서 30명이
// 한 미로를 달리는 모습을 점검할 수 있게 방을 데모(가상 주자)로 표시한다.
export async function markEscapeDemo(code) {
  if (!code) return null;
  await rtdbUpdate(escapeRoomPath(code), {
    demo: true,
    status: "live",
    startedAt: Date.now(),
    updatedAt: Date.now(),
  });
  const room = await getEscapeRoom(code);
  if (room) await rtdbSet(escapeLobbyPath(code), lobbySummaryOf(room));
  return room;
}

export function subscribeEscapeRoom(code, callback) {
  return rtdbSubscribe(escapeRoomPath(code), callback, () => {});
}

export function subscribeEscapeLobby(callback) {
  return rtdbSubscribe(`${ESCAPE_ROOT}/lobby`, (value) => {
    const rows = Object.entries(value || {})
      .map(([code, entry]) => ({ code, ...entry }))
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    callback(rows);
  });
}

// 같은 사람의 join 이 동시에 두 번 나가면 Firestore 트랜잭션이 충돌(409)한다 → 진행 중이면 하나만 보낸다.
const joinInFlight = new Map();

export async function joinEscapeRoom(code, player) {
  if (!code || !player?.uid) return null;
  const key = `${normalizeEscapeCode(code)}:${player.uid}`;
  // 앞선 join 이 끝난 뒤에 실행되도록 순서를 잇는다(닉네임 변경이 묻히지 않게).
  const prev = joinInFlight.get(key) || Promise.resolve();
  const job = prev.catch(() => {}).then(async () => {
  // 정원 확인 — 새로 들어오는 사람은 정원을 넘을 수 없다(이미 들어온 사람은 닉네임 변경 등 그대로 통과).
  const snapshot = await rtdbGet(escapeRoomPath(code));
  const teamSize = escapeTeamSizeOfRoom(snapshot);
  const teamMode = teamSize > 0;
  if (snapshot) {
    const uids = Object.keys(snapshot.players || {});
    const max = teamMode ? teamSize * 2 : normalizeEscapeCapacity(snapshot.maxPlayers);
    if (!uids.includes(player.uid) && uids.length >= max) {
      throw new Error(`방이 가득 찼습니다(정원 ${max}명).`);
    }
  }
  // 팀전 — 인원이 적은 팀(블루 우선)으로 배정한다. 두 팀이 다 차면 들어갈 자리가 없다.
  let team = "";
  if (teamMode) {
    team = pickEscapeTeam(snapshot?.players, player.uid, teamSize);
    const already = Object.keys(snapshot?.players || {}).includes(player.uid);
    if (!team && !already) throw new Error(`팀이 가득 찼습니다(블루 ${teamSize} · 레드 ${teamSize}).`);
  }
  const path = `${escapeRoomPath(code)}/players/${player.uid}`;
  const base = {
    name: player.name || "PLAYER",
    email: player.email || "",
    guest: Boolean(player.guest),
    team,
    doors: 0,
    penalties: 0,
    opened: [],
    escapedMs: null,
    pos: null,
    activeDoor: "",
    activeKind: "",
    lockedUntil: 0,
    lastDoorId: "",
    lastDoorKind: "",
    lastDoorAt: 0,
    draft: null,
    lastResult: null,
    finishedAt: 0,
    joinedAt: Date.now(),
    updatedAt: Date.now(),
  };
  const result = await rtdbTransaction(path, (current) => {
    if (!current) return base;
    // 이미 들어온 선수는 팀을 그대로 둔다(닉네임 변경만 반영).
    return { ...current, name: base.name, team: escapeTeamOf(current) || base.team, updatedAt: Date.now() };
  });
  const room = await rtdbGet(escapeRoomPath(code));
  const count = Object.keys(room?.players || {}).length;
  await rtdbUpdate(escapeRoomPath(code), { playerCount: count, updatedAt: Date.now() });
  // 로비 카드 인원도 방 기록과 함께 맞춘다(요약 전체를 다시 쓴다).
  if (room) await syncEscapeLobby(code, { ...room, playerCount: count });
  return result;
  });
  joinInFlight.set(key, job);
  try {
    return await job;
  } finally {
    if (joinInFlight.get(key) === job) joinInFlight.delete(key);
  }
}

// 문을 열었을 때만 호출 — 참가자당 최대 25회 쓰기.
// lastDoor* 는 중계 화면의 "최근 푼 문제" 표시·해설 티커에 쓰인다.
export async function publishEscapeDoor(code, uid, { doors, penalties, opened, lastDoorId, lastDoorKind, lastDoorAt }) {
  if (!code || !uid) return;
  await rtdbUpdate(`${escapeRoomPath(code)}/players/${uid}`, {
    doors: Math.max(0, Math.min(ESCAPE_DOORS, Number(doors) || 0)),
    penalties: Math.max(0, Number(penalties) || 0),
    opened: Array.isArray(opened) ? opened : [],
    lastDoorId: lastDoorId || "",
    lastDoorKind: lastDoorKind || "",
    lastDoorAt: Number(lastDoorAt) || Date.now(),
    activeDoor: "",
    activeKind: "",
    updatedAt: Date.now(),
  });
}

// 중계용 위치·상태 스냅샷 — 실시간 방에서만, 참가자당 1.2초에 한 번(문 앞·오답 순간에는 즉시).
//  activeDoor  : 지금 풀고 있는 문 id (D07)
//  activeKind  : 그 문의 미션 종류(choice·typing·order·boss)
//  lockedUntil : 오답으로 문이 잠긴 만료 시각(ms). 0이면 잠금 없음.
export async function publishEscapePresence(code, uid, { pos, activeDoor, activeKind, activeStepIndex, missionNeed, lockedUntil, doors, penalties }) {
  if (!code || !uid) return;
  await rtdbUpdate(`${escapeRoomPath(code)}/players/${uid}`, {
    pos: pos ? { x: Math.round(pos.x), y: Math.round(pos.y) } : null,
    activeDoor: activeDoor || "",
    activeKind: activeKind || "",
    activeStepIndex: Math.max(0, Number(activeStepIndex) || 0),
    missionNeed: Math.max(0, Number(missionNeed) || 0),
    lockedUntil: Math.max(0, Number(lockedUntil) || 0),
    doors: Math.max(0, Math.min(ESCAPE_DOORS, Number(doors) || 0)),
    penalties: Math.max(0, Number(penalties) || 0),
    seenAt: Date.now(),
  });
}

// 중계 화면 실시간 입력 표시 — 선수가 입력 중인 타이핑 글자·단어 칩 선택·4지선다 선택을
// 250~350ms 디바운스로 올린다. 선수 문서의 draft 한 칸만 쓰는 가벼운 업데이트다.
//   draft: { doorId, stepIndex, kind, text, picks, choice } — kind 가 비면 들어 있던 입력을 비운다.
//   (정답 문장은 올리지 않는다 — 선수가 실제로 친/고른 내용만 올린다)
export async function publishEscapeDraft(code, uid, draft) {
  if (!code || !uid) return;
  const kind = ["typing", "order", "choice"].includes(draft?.kind) ? draft.kind : "";
  const next = kind
    ? {
        doorId: String(draft.doorId || ""),
        stepIndex: Math.max(0, Number(draft.stepIndex) || 0),
        kind,
        text: String(draft.text || "").slice(0, 120),
        picks: Array.isArray(draft.picks) ? draft.picks.slice(0, 24).map((n) => Math.max(0, Number(n) || 0)) : [],
        choice: Number.isFinite(Number(draft.choice)) ? Number(draft.choice) : -1,
      }
    : { doorId: "", stepIndex: 0, kind: "", text: "", picks: [], choice: -1 };
  await rtdbUpdate(`${escapeRoomPath(code)}/players/${uid}`, { draft: next });
}

// 제출 결과(정답/오답) — 중계 화면의 초록/빨강 강조에 쓴다.
//   정답 텍스트(정해진 답)는 넣지 않고, 선수가 실제로 낸 입력(text·picks·choice)과 맞음 여부만 올린다.
export async function publishEscapeResult(code, uid, result) {
  if (!code || !uid || !result) return;
  await rtdbUpdate(`${escapeRoomPath(code)}/players/${uid}`, {
    lastResult: {
      doorId: String(result.doorId || ""),
      stepIndex: Math.max(0, Number(result.stepIndex) || 0),
      kind: ["typing", "order", "choice"].includes(result.kind) ? result.kind : "choice",
      correct: Boolean(result.correct),
      text: String(result.text || "").slice(0, 120),
      picks: Array.isArray(result.picks) ? result.picks.slice(0, 24).map((n) => Math.max(0, Number(n) || 0)) : [],
      choice: Number.isFinite(Number(result.choice)) ? Number(result.choice) : -1,
      at: Number(result.at) || Date.now(),
    },
  });
}

// 완주했을 때 한 번 — 탈출 기록은 덮어쓰지 않는다(먼저 기록이 최종).
export async function publishEscapeFinish(code, uid, { escapedMs, doors, penalties, opened, score }) {
  if (!code || !uid) return;
  await rtdbTransaction(`${escapeRoomPath(code)}/players/${uid}`, (current) => {
    if (!current) return current;
    if (current.escapedMs != null) return current;
    return {
      ...current,
      escapedMs: Math.max(0, Math.round(Number(escapedMs) || 0)),
      doors: Math.max(0, Math.min(ESCAPE_DOORS, Number(doors) || ESCAPE_DOORS)),
      penalties: Math.max(0, Number(penalties) || 0),
      score: Number(score) || 0,
      opened: Array.isArray(opened) ? opened : current.opened || [],
      activeDoor: "",
      finishedAt: Date.now(),
      updatedAt: Date.now(),
    };
  });
}

// 🎉 1등 완주(최초 탈출) — 방마다 딱 한 번만 기록된다. 먼저 탈출한 선수가 있으면 덮어쓰지 않는다.
//   { uid, name, team, escapedMs, at } → 방 안(참가자·관전자)과 중계 화면의 1등 축하 팡파레에 쓴다.
//   동시에 두 명이 들어와도 트랜잭션이 한 명만 남긴다.
export async function claimEscapeFirstFinish(code, { uid, name, team, escapedMs }) {
  if (!code || !uid) return null;
  const result = await rtdbTransaction(`${escapeRoomPath(code)}/firstFinish`, (current) => {
    if (current && current.uid) return current;
    return {
      uid: String(uid),
      name: String(name || "PLAYER").slice(0, 24),
      team: team === "red" || team === "blue" ? team : "",
      escapedMs: Math.max(0, Math.round(Number(escapedMs) || 0)),
      at: Date.now(),
    };
  });
  return result || null;
}

// 대기실에서 팀 바꾸기 — 옮기려는 팀에 자리(2:2는 2명, 3:3은 3명)가 있어야 한다. 경기가 시작된 뒤에는 바꿀 수 없다.
export async function switchEscapeTeam(code, uid, team) {
  if (!code || !uid) return null;
  const next = team === "red" ? "red" : "blue";
  const room = await rtdbGet(escapeRoomPath(code));
  const teamSize = escapeTeamSizeOfRoom(room);
  if (!room || !teamSize) return null;
  if (String(room.status || "waiting") !== "waiting") return null;
  const counts = { blue: 0, red: 0 };
  for (const [key, value] of Object.entries(room.players || {})) {
    if (key === uid) continue;
    const current = escapeTeamOf(value);
    if (current) counts[current] += 1;
  }
  if (counts[next] >= teamSize) {
    throw new Error(`${next === "red" ? "레드팀" : "블루팀"}이 가득 찼습니다.`);
  }
  await rtdbUpdate(`${escapeRoomPath(code)}/players/${uid}`, { team: next, updatedAt: Date.now() });
  return next;
}

// 방장이 '선수로 안 뛰고 관전·진행만' 할 때의 표시 — 방 문서에 남겨 새로고침해도 유지되고,
// 방장이 명단에 없어도 다른 참가자에게 방장 권한이 넘어가지 않게 한다.
export async function setEscapeHostWatching(code, watching) {
  if (!code) return;
  await rtdbUpdate(escapeRoomPath(code), { hostWatching: Boolean(watching), updatedAt: Date.now() });
  await syncEscapeLobby(code);
}

// leaveOptions.keepRoom: 마지막 선수가 빠져도 방을 지우지 않는다(방장이 관전·진행만 하기로 명단에서 빠질 때).
export async function leaveEscapeRoom(code, uid, { keepRoom = false } = {}) {
  if (!code || !uid) return;
  await rtdbRemove(`${escapeRoomPath(code)}/players/${uid}`);
  const room = await rtdbGet(escapeRoomPath(code));
  const count = Object.keys(room?.players || {}).length;
  // 마지막 참가자가 나갔다(방장이 혼자 있다가 나간 경우 포함) — 빈 방이 목록에 남지 않게 방·대기실 기록을 지운다.
  // 단, 방장이 '관전·진행만' 으로 선수 명단에서 빠지는 경우(keepRoom)는 방을 그대로 둔다.
  if (!room || (count === 0 && !keepRoom)) {
    await removeEscapeRoom(code);
    return;
  }
  await rtdbUpdate(escapeRoomPath(code), { playerCount: count, updatedAt: Date.now() });
  await syncEscapeLobby(code, { ...room, playerCount: count });
}

// 방장 시작: 전원이 같은 절대 시각(countdownEndsAt)으로 출발한다.
export async function startEscapeRoom(code, leadMs = 3200) {
  const now = Date.now();
  const countdownEndsAt = now + leadMs;
  await rtdbUpdate(escapeRoomPath(code), {
    status: "countdown",
    countdownEndsAt,
    startedAt: countdownEndsAt,
    updatedAt: now,
  });
  await syncEscapeLobby(code);
  return countdownEndsAt;
}

// 출발 시각이 지나면 방장 화면이 상태를 live로 바꾼다(참가자 전원이 같은 상태를 본다).
export async function markEscapeRoomLive(code) {
  await rtdbUpdate(escapeRoomPath(code), { status: "live", updatedAt: Date.now() });
  await syncEscapeLobby(code);
}

export async function closeEscapeRoom(code) {
  await rtdbUpdate(escapeRoomPath(code), { status: "closed", closedAt: Date.now(), updatedAt: Date.now() });
  await syncEscapeLobby(code);
}

export async function removeEscapeRoom(code) {
  await Promise.all([rtdbRemove(escapeRoomPath(code)), rtdbRemove(escapeLobbyPath(code))]);
}

/* ------------------------------ 예선 기록전 ------------------------------ */

export async function getEscapeResult(code, uid) {
  if (!code || !uid) return null;
  return rtdbGet(`${escapeResultsPath(code)}/${uid}`);
}

export function subscribeEscapeResults(code, callback) {
  return rtdbSubscribe(escapeResultsPath(code), callback, () => {});
}

export async function fetchEscapeResults(code) {
  const value = await rtdbGet(escapeResultsPath(code));
  return Object.entries(value || {}).map(([uid, result]) => ({ uid, ...result }));
}

// 1회만 제출 — 이미 있으면 덮어쓰지 않고 기존 기록을 돌려준다.
export async function submitEscapeResult(code, player, result) {
  const path = `${escapeResultsPath(code)}/${player.uid}`;
  const existing = await rtdbGet(path);
  if (existing) return { ok: false, duplicate: true, result: existing };
  const payload = {
    name: player.name || "PLAYER",
    email: player.email || "",
    guest: Boolean(player.guest),
    doors: Math.max(0, Math.min(ESCAPE_DOORS, Number(result.doors) || 0)),
    escapedMs: result.escapedMs == null ? null : Math.max(0, Math.round(Number(result.escapedMs) || 0)),
    penalties: Math.max(0, Number(result.penalties) || 0),
    score: Math.max(0, Number(result.score) || 0),
    correct: Math.max(0, Number(result.correct) || Number(result.doors) || 0),
    submittedAt: Date.now(),
  };
  await rtdbSet(path, payload);
  return { ok: true, result: payload };
}

/* ------------------------------ 방탈랭킹(방탈출 전용 완주 기록) ------------------------------ */
// 로그인 사용자가 방탈출을 완주했을 때 EscapeRecord 컬렉션에 1건 남긴다.
// 일반 게임 누적 랭킹(GameScore)과는 완전히 분리된 컬렉션이며, 🔑 방탈랭킹 탭에서만 집계된다.
// 같은 판(새로고침 등)이 두 번 저장되지 않도록 브라우저에 저장한 runKey를 확인한다.
const RANK_SAVED_KEY = "bl.escape.ranked.v1";

function readRankSaved() {
  try {
    const raw = window.localStorage.getItem(RANK_SAVED_KEY);
    const value = raw ? JSON.parse(raw) : {};
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}

function writeRankSaved(map) {
  try {
    // 오래된 항목은 200개까지만 남긴다(저장소 용량 보호).
    const entries = Object.entries(map || {}).slice(-200);
    window.localStorage.setItem(RANK_SAVED_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    /* 저장소를 못 써도 이번 저장 결과는 그대로 돌려준다 */
  }
}

/**
 * 방탈출 완주 기록 저장 — 로그인 사용자만.
 * @returns {Promise<{state: "guest"|"saved"|"error", duplicate?: boolean, record?: object, message?: string}>}
 */
export async function saveEscapeRanking({ user, runKey, mode = "practice", teamMode = "solo", code = "", language = "ko", map, payload, name = "" }) {
  if (!user?.email) return { state: "guest" };
  const escapedMs = Math.max(0, Math.round(Number(payload?.escapedMs) || 0));
  if (!escapedMs) return { state: "error", message: "기록 시간이 없습니다." };
  const key = String(runKey || `${mode}:${code || map?.seed || 0}:${escapedMs}`);
  const saved = readRankSaved();
  if (saved[key]) return { state: "saved", duplicate: true };
  const tierCounts = map?.tierCounts || payload?.byTier || null;
  const recordMode = ["practice", "solo", "team", "qualifier"].includes(mode) ? mode : "practice";
  // 연습 모드의 화면 표시 이름("나"/"Me")과 게스트 이름은 랭킹에 쓰지 않고 계정 이름을 쓴다.
  const rawName = String(name || "").trim();
  const genericName = !rawName || rawName === "나" || rawName.toLowerCase() === "me" || rawName.startsWith("게스트");
  const displayName = genericName
    ? String(user.nickname || user.full_name || String(user.email).split("@")[0] || "PLAYER").trim()
    : rawName;
  const record = {
    user_id: String(user.id || ""),
    email: String(user.email || "").toLowerCase(),
    name: displayName.slice(0, 40),
    mode: recordMode,
    team_mode: teamMode || "solo",
    course: escapeCourseOf(tierCounts),
    tier_counts: tierCounts || null,
    language: language === "en" ? "en" : "ko",
    escaped_ms: escapedMs,
    score: Math.max(0, Math.round(Number(payload?.score) || 0)),
    max_score: Math.max(0, Math.round(Number(payload?.maxScore) || 0)),
    penalties: Math.max(0, Number(payload?.penalties) || 0),
    doors: Math.max(0, Number(payload?.doors) || 0),
    map_seed: Number(map?.seed) || 0,
    record_code: String(code || ""),
    run_key: key,
  };
  try {
    const created = await base44.entities[ESCAPE_RECORD_COLLECTION].create(record);
    saved[key] = created?.id || true;
    writeRankSaved(saved);
    return { state: "saved", record: created || record };
  } catch (error) {
    console.warn("[escape] 방탈랭킹 저장 실패:", error?.message || error);
    return { state: "error", message: error?.message || "" };
  }
}

/* ------------------------------ 예선/대회 레코드(EscapeEvent) ------------------------------ */

export async function createEscapeEvent(payload) {
  return base44.entities.EscapeEvent.create(payload);
}

export async function listEscapeEvents(limit = 50) {
  const page = await base44.entities.EscapeEvent.list({ sort: "-created_date", limit });
  return page.items || [];
}

export async function getEscapeEvent(id) {
  return base44.entities.EscapeEvent.get(id);
}

export async function findEscapeEventByCode(code) {
  const normalized = normalizeEscapeCode(code);
  if (!normalized) return null;
  const page = await base44.entities.EscapeEvent.filter({ code: normalized }, { limit: 1 });
  return (page.items || [])[0] || null;
}

export async function updateEscapeEvent(id, patch) {
  return base44.entities.EscapeEvent.update(id, patch);
}

/* ------------------------------ 생성 도우미 ------------------------------ */

// 미로 seed와 25문항을 확정해 방을 연다(참가자 전원이 같은 미로·같은 문항).
// source:"teacher" 이면 기본 문제온행 대신 선생님이 올린 세트 문항을 25문에 순환해 채운다.
export async function openEscapeRoomFor({ name, language, capacity, tierCounts, selection, eventId, host, code, teamMode, teamSize, source, teacherSet, locked, roomPassword }) {
  const mapSeed = makeEscapeSeed();
  const map = buildEscapeMap(mapSeed, tierCounts);
  const teacherQuestions = source === "teacher" ? teacherSet?.questions || [] : [];
  let questionSet;
  if (teacherQuestions.length) {
    // 교사 세트 — 3문항짜리 세트도 문 25개를 채우도록 순환 출제한다.
    const specs = teacherEscapeSpecs(teacherQuestions, tierCounts, mapSeed);
    questionSet = attachQuestionsToDoors(map, specs).filter(Boolean);
  } else {
    const pool = escapePoolFor(language);
    // 미션 배치(타이핑·문장 나열·보스 미션 문제 수)도 seed로 정해져 참가자 전원이 같은 구성을 받는다.
    const resolved = resolveEscapeQuestionSet(pool, selection, tierCounts, mapSeed);
    questionSet = attachQuestionsToDoors(map, resolved).filter(Boolean);
  }
  const hostKey = makeHostKey();
  const record = newEscapeRoomRecord({
    code: code || makeEscapeCode(),
    title: name,
    language,
    maxPlayers: normalizeEscapeCapacity(capacity),
    host,
    mapSeed,
    tierCounts,
    questionSet,
    eventId,
    hostKey,
    teamMode,
    teamSize,
    questionSource: teacherQuestions.length ? "teacher" : "bank",
    teacherSetCode: teacherQuestions.length ? teacherSet?.code || "" : "",
    teacherSetTitle: teacherQuestions.length ? teacherSet?.title || "" : "",
    locked,
    roomPassword,
  });
  const created = await createEscapeRoom(record);
  rememberEscapeHost(created.code, hostKey);
  // 같은 방장이 새 방을 만들면 이전 대기 방은 정리한다 — 지난 테스트 대기 방이 목록에 계속 쌓이지 않게.
  await removePreviousEscapeWaitingRooms(host?.uid, created.code);
  // 방을 만든 방장을 처음부터 명단에 넣는다 — 대기실이 잠깐 "0/6명"으로 보였다가 늦게 1/6이 되던 지연을 없앤다.
  // (실패해도 방 화면이 다시 합류를 시도하므로 방 생성은 성공으로 둔다.)
  if (host?.uid) {
    try {
      await joinEscapeRoom(created.code, host);
    } catch {
      /* 합류는 방 화면에서 다시 시도된다 */
    }
  }
  return created;
}

// 예선/대회 레코드(EscapeEvent) — 기본 문제온행은 문항 key만 저장하고 방을 열 때 다시 편다.
// 교사 세트는 코드만 남기면 나중에 지워질 수 있으므로, 만들 때 편 25문(door 미션)을 그대로 저장한다.
export async function createEscapeEventFor(payload, host) {
  const code = normalizeEscapeCode(payload.code) || makeEscapeCode();
  const tierCounts = payload.tierCounts;
  const mapSeed = Number(payload.mapSeed) || makeEscapeSeed();
  const teacherQuestions = payload.source === "teacher" ? payload.teacherSet?.questions || [] : [];
  const teacherSpecs = teacherQuestions.length ? teacherEscapeSpecs(teacherQuestions, tierCounts, mapSeed) : [];
  return base44.entities.EscapeEvent.create({
    code,
    name: payload.name,
    mode: payload.mode === "qualifier" ? "qualifier" : "room",
    language: payload.language === "en" ? "en" : "ko",
    capacity: Math.max(1, Math.min(2000, Number(payload.capacity) || 100)),
    starts_at: payload.startsAt ? new Date(payload.startsAt).toISOString() : "",
    status: "open",
    map_seed: mapSeed,
    tier_counts: tierCounts,
    selection: packEscapeSelection(payload.selection),
    selection_mode: payload.questionMode || "auto",
    question_count: ESCAPE_DOORS,
    question_source: teacherQuestions.length ? "teacher" : "bank",
    teacher_set_code: teacherQuestions.length ? payload.teacherSet?.code || "" : "",
    teacher_set_title: teacherQuestions.length ? payload.teacherSet?.title || "" : "",
    teacher_questions: teacherSpecs,
    host_email: String(host?.email || "").toLowerCase(),
    host_name: host?.name || "",
    qualified: [],
    qualified_count: 0,
    main_tournament_id: "",
  });
}

// 예선 순위표에서 상위 N명을 확정 저장(주최자 승인 동작).
export async function qualifyEscapeEvent(event, qualified) {
  const list = (qualified || []).map((row, index) => ({
    rank: index + 1,
    uid: row.uid || "",
    name: row.name || "",
    doors: Number(row.doors) || 0,
    escaped_ms: row.escapedMs == null ? null : Number(row.escapedMs),
    penalties: Number(row.penalties) || 0,
    score: Number(row.score) || 0,
    correct: Number(row.correct) || Number(row.doors) || 0,
  }));
  return updateEscapeEvent(event.id, {
    qualified: list,
    qualified_count: list.length,
    status: list.length ? "qualified" : event.status,
    qualified_at: new Date().toISOString(),
  });
}

// 본선 대진표 — arena.server.js의 buildBracket과 같은 모양(id·next_match_id)을 클라이언트에서 만든다.
// (서버 모듈을 브라우저로 끌어오지 않도록 순수 함수로 둔다.)
export function buildEscapeBracket(size) {
  const matches = [];
  let teams = size;
  let round = 1;
  const label = (n) => (n <= 2 ? "결승" : `${n}강`);
  while (teams >= 2) {
    const count = teams / 2;
    for (let i = 0; i < count; i += 1) {
      const isFinal = teams === 2;
      matches.push({
        id: `R${round}-${i + 1}`,
        round,
        round_label: label(teams),
        slot: i + 1,
        team_a: "",
        team_b: "",
        score_a: 0,
        score_b: 0,
        winner: "",
        status: "pending",
        room_id: "",
        room_code: "",
        next_match_id: isFinal ? "" : `R${round + 1}-${Math.floor(i / 2) + 1}`,
        next_slot: i % 2 === 0 ? "a" : "b",
      });
    }
    teams /= 2;
    round += 1;
  }
  return matches;
}

// 선발된 N명으로 본선 토너먼트(Tournament)를 만든다. 8/16/32명만 대진표가 바로 선다.
export async function createEscapeMainTournament(event, qualified, host) {
  const teams = (qualified || []).map((row) => String(row.name || "플레이어").slice(0, 40));
  const size = teams.length;
  if (![8, 16, 32].includes(size)) {
    throw Object.assign(new Error("본선 대회는 8명·16명·32명 선발에서만 만들 수 있습니다."), { status: 400 });
  }
  const { RELAY_DEFAULT } = await import("@/lib/relay");
  return base44.entities.Tournament.create({
    name: `${event.name} 본선`,
    description: `방탈출 예선 상위 ${size}명 · 본선 5게임 릴레이`,
    size,
    status: "draft",
    host_email: String(host?.email || "").toLowerCase(),
    host_name: host?.name || "",
    mode: "1v1",
    format: "relay5",
    difficulty: "intermediate",
    questions_per_game: 10,
    language: event.language === "en" ? "en" : "ko",
    relay_games: RELAY_DEFAULT,
    teams,
    bracket: buildEscapeBracket(size),
    current_round: 0,
    champion: "",
    escape_event_id: event.id,
  });
}

export async function deleteEscapeEvent(id) {
  return base44.entities.EscapeEvent.delete(id);
}
