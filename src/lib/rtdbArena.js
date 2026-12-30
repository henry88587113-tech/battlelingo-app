import {
  rtdbGet,
  rtdbOnDisconnectCancel,
  rtdbOnDisconnectRemove,
  rtdbRemove,
  rtdbSet,
  rtdbTransaction,
  rtdbUpdate,
} from "@/lib/firebase";
import { broadcastPath } from "@/lib/rtdbBroadcast";
import { liveRoomPath } from "@/lib/rtdbLiveScores";
import { normalizeCountry } from "@/lib/countries";
import { serverNow } from "@/lib/serverClock";

// Mirrors the Base44 MatchRoom fields into arenaV5/rooms + arenaV5/lobby.

export const LOBBY_ROOT = "arenaV5/lobby";
export const ROOMS_ROOT = "arenaV5/rooms";
export const CHAT_ROOT = "arenaV5/roomChat";
export const PRESENCE_ROOT = "arenaV5/presence";

const upper = (code) => String(code || "").trim().toUpperCase();
export const roomPath = (code) => `${ROOMS_ROOT}/${upper(code)}`;
export const lobbyPath = (code) => `${LOBBY_ROOT}/${upper(code)}`;

export function removePlayer(code, uid) {
  return rtdbRemove(`${roomPath(code)}/players/${uid}`);
}

export function publishLobbyCount(code, count, room) {
  if (!code) return Promise.resolve(null);
  const playersCount = Math.max(0, Math.round(Number(count) || 0));
  const patch = { playersCount, updatedAt: Date.now() };
  if (room) Object.assign(patch, lobbyEntry(room), { playersCount, updatedAt: Date.now() });
  return rtdbUpdate(lobbyPath(code), patch);
}

// M-2: lobby.playersCount 는 '실제로 방에 입장해 있는 선수(players 노드)' 수다.
// 로스터 인원(red_names+blue_names = 3+3)을 넣으면 "6명 입장"처럼 보여 사고를 만든다.
export async function syncLobbyPlayersCount(code) {
  if (!code) return null;
  try {
    const players = await rtdbGet(`${roomPath(code)}/players`);
    const count = players && typeof players === "object" ? Object.keys(players).length : 0;
    return await rtdbUpdate(lobbyPath(code), { playersCount: count, updatedAt: Date.now() });
  } catch {
    return null;
  }
}

export function publishLobbyHeartbeat(room, count) {
  if (!room?.code) return Promise.resolve(null);
  return rtdbSet(lobbyPath(room.code), {
    ...lobbyEntry(room),
    // 호출자가 실제 입장자 수를 넘기면 그것을, 없으면 0(로스터 수를 쓰지 않는다).
    playersCount: Math.max(0, Math.round(Number(count) || 0)),
    updatedAt: Date.now(),
  });
}

export function armLobbyAutoCleanup(code) {
  if (!code) return Promise.resolve(null);
  return rtdbOnDisconnectRemove(lobbyPath(code));
}

export function cancelLobbyAutoCleanup(code) {
  if (!code) return Promise.resolve(null);
  return rtdbOnDisconnectCancel(lobbyPath(code));
}

export function publishLiveScores(code, red, blue) {
  return rtdbUpdate(roomPath(code), {
    redScore: Math.max(0, Math.round(red) || 0),
    blueScore: Math.max(0, Math.round(blue) || 0),
    updatedAt: Date.now(),
  });
}

export function teamSizeOf(room) {
  return room?.team_size || 1;
}

export function maxPlayersOf(room) {
  return teamSizeOf(room) * 2;
}

export function playerCountOf(room) {
  return (room?.red_names || []).length + (room?.blue_names || []).length;
}

export function sideOf(room, email) {
  if (!email) return null;
  if ((room?.red_emails || []).includes(email)) return "red";
  if ((room?.blue_emails || []).includes(email)) return "blue";
  return null;
}

function createdAtOf(room) {
  const parsed = Date.parse(room?.created_date || "");
  return Number.isFinite(parsed) ? parsed : Date.now();
}

export function roomEntry(room) {
  return {
    code: upper(room.code),
    title: room.title || "",
    language: room.language === "en" ? "en" : "ko",
    gameId: room.game_type || "",
    mode: room.mode || "3v3",
    teamSize: teamSizeOf(room),
    maxPlayers: maxPlayersOf(room),
    status: room.status || "waiting",
    currentRound: room.round_index || 1,
    currentQuestionIndex: 0,
    phase: room.status === "live" ? "playing" : "waiting",
    timerEndsAt: 0,
    countdownEndsAt: 0,
    pendingGameId: "",
    startedAt: 0,
    startedBy: "",
    redScore: room.red_score || 0,
    blueScore: room.blue_score || 0,
    submittedCount: 0,
    createdAt: createdAtOf(room),
    updatedAt: Date.now(),
  };
}

export function lobbyEntry(room) {
  return {
    code: upper(room.code),
    title: room.title || "",
    language: room.language === "en" ? "en" : "ko",
    gameId: room.game_type || "",
    gameType: room.game_type || "",
    format: room.format || "single",
    difficulty: room.difficulty || "",
    questionsPerGame: Number(room.questions_per_game) || 0,
    relayGames: Array.isArray(room.relay_games) ? room.relay_games : [],
    mode: room.mode || "3v3",
    teamSize: teamSizeOf(room),
    maxPlayers: maxPlayersOf(room),
    playersCount: playerCountOf(room),
    status: room.status || "waiting",
    hostName: room.host_name || "",
    hostEmail: String(room.host_email || "").toLowerCase(),
    createdAt: createdAtOf(room),
    updatedAt: Date.now(),
  };
}

export function playerRecord(user, team) {
  return {
    // 마이페이지에서 저장한 닉네임이 항상 최우선이다.
    name: user?.nickname || user?.display_name || user?.full_name || user?.email || "PLAYER",
    email: user?.email || "",
    country: normalizeCountry(user?.country),
    team,
    score: 0,
    combo: 0,
    accuracy: 0,
    status: "waiting",
    ready: false,
    elapsedMs: 0,
    // M-5: 기기 시계(Date.now)가 2분 넘게 틀린 폰(나이지리아 Sulli)이 방 생성 전에
    // 입장한 것처럼 보이던 문제 — 보정된 서버 시각으로 기록한다.
    joinedAt: serverNow(),
    lastSeen: serverNow(),
  };
}

// submittedCount is bumped inside a transaction so simultaneous submits never
// overwrite each other.
export function bumpSubmitted(code) {
  if (!code) return Promise.resolve(null);
  return rtdbTransaction(`${roomPath(code)}/submittedCount`, (value) => (Number(value) || 0) + 1);
}

export async function publishRoom(room) {
  if (!room?.code) return;
  await Promise.all([
    rtdbSet(roomPath(room.code), { ...roomEntry(room), players: {} }),
    rtdbSet(lobbyPath(room.code), lobbyEntry(room)),
  ]);
}

export async function publishJoin(room, user, teamOverride = "") {
  const team = teamOverride || sideOf(room, user?.email);
  if (!room?.code || !user?.id || !team) return;
  await rtdbTransaction(`${roomPath(room.code)}/players/${user.id}`, (current) => {
    const base = playerRecord(user, team);
    if (!current) return base;
    return {
      ...base,
      ...current,
      name: current.name || base.name,
      email: current.email || base.email,
      team: current.team || base.team,
      // 2026-12-30 (R16-1 P1③): 프로필 국가가 있으면 항상 최신 프로필 값으로 맞춘다 —
      // 예전 기본값 "KR" 로 굳은 노드도 프로필과 다르면 갱신된다. 프로필 국가가 비면 기존 값 유지.
      country: base.country || current.country || "",
      joinedAt: current.joinedAt || base.joinedAt,
      lastSeen: serverNow(),
    };
  });
  // Joining never touches the room status: a countdown or live round stays put.
  // 입장자 수는 실제 players 노드 수로 맞춘다(M-2).
  await syncLobbyPlayersCount(room.code);
}

// The status written is the caller's explicit patch status first, so a join or a
// score write can never drag the live room back to the Base44 record's status.
export async function publishState(room, patch = {}, lobbyPatch = {}) {
  if (!room?.code) return;
  const status = patch.status || room.status || "waiting";
  await Promise.all([
    rtdbUpdate(roomPath(room.code), {
      status,
      currentRound: room.round_index || 1,
      redScore: room.red_score || 0,
      blueScore: room.blue_score || 0,
      updatedAt: Date.now(),
      ...patch,
    }),
    rtdbUpdate(lobbyPath(room.code), {
      status,
      ...lobbyPatch,
    }),
  ]);
  // playersCount 는 실제 입장자 수로 별도 동기화(로스터 수로 덮어쓰지 않는다).
  syncLobbyPlayersCount(room.code).catch(() => {});
}

// 2026-12-22: 선수 노드는 항상 "한 문서 스냅샷(rev 단조 증가)"으로 쓴다.
// 예전처럼 필드를 병렬 문서로 쪼개 쓰면 느린 망에서 세대가 섞여
// 카드 헤더의 누적 점수와 미니 화면의 점수(0 vs 40)가 서로 다른 시점을 보였다.
// base(신원) 없이 부분 패치만 오는 하트비트도 트랜잭션으로 기존 값을 합쳐 쓴다.
export async function publishPlayer(code, uid, patch, base = null) {
  if (!code || !uid) return;
  const path = `${roomPath(code)}/players/${uid}`;
  await rtdbTransaction(path, (current) => {
    const now = Date.now();
    const cur = current && typeof current === "object" ? current : null;
    if (!cur && !base) return { ...(patch || {}), updatedAt: now, rev: 1 };
    const identity = base || {};
    const mergedCur = cur || {};
    const out = { ...identity, ...mergedCur, ...(patch || {}) };
    for (const [key, value] of Object.entries(patch || {})) {
      if (value === null || value === undefined) delete out[key];
    }
    out.name = patch?.name || mergedCur.name || identity.name || out.name || "";
    out.email = patch?.email || mergedCur.email || identity.email || out.email || "";
    out.team = patch?.team || mergedCur.team || identity.team || out.team || "";
    out.joinedAt = mergedCur.joinedAt ?? identity.joinedAt ?? out.joinedAt;
    out.updatedAt = now;
    out.rev = Math.max(Number(mergedCur.rev) || 0, Number(identity.rev) || 0) + 1;
    return out;
  });
}

// 2026-12-25(⚡ fastscore): 진행 표시용 가벼운 플레이어 갱신.
// publishPlayer 의 rtdbTransaction 은 (firestoreRead + tx.get + tx.set = 3왕복×재시도) 라
// 문제를 풀며 1초마다 부르기엔 무겁다. 진행 표시(score·liveView·questionIndex…)는
// 단순 머지(rtdbUpdate → 문서 필드 병렬 setDoc, 1왕복)로 충분하다.
// 최종 완료(handleComplete)는 기존 publishPlayer(rev 스냅샷 트랜잭션)를 그대로 쓴다.
export function publishPlayerLight(code, uid, patch) {
  if (!code || !uid) return Promise.resolve(null);
  const path = `${roomPath(code)}/players/${uid}`;
  const now = Date.now();
  const clean = {};
  for (const [key, value] of Object.entries(patch || {})) {
    if (value !== undefined) clean[key] = value;
  }
  return rtdbUpdate(path, { ...clean, updatedAt: now });
}

// A player leaving: drop their live record and refresh the lobby head count.
// Scores already written stay untouched.
export async function publishLeave(code, room, uid) {
  if (!code) return;
  await Promise.all([
    uid ? rtdbRemove(`${roomPath(code)}/players/${uid}`) : Promise.resolve(null),
    room ? Promise.resolve(null) : Promise.resolve(null),
  ]);
  await syncLobbyPlayersCount(code);
}

// M-1: 실시간 접속 표시 — 30초마다 arenaV5/presence/<uid> 에 lastSeen 을 남긴다.
// 컨트롤 타워가 이 값(90초 이내)으로 초록불(온라인)/미접속 인원을 보여 준다.
export function publishPresence(user, context = {}) {
  if (!user?.id) return Promise.resolve(null);
  const path = `${PRESENCE_ROOT}/${user.id}`;
  return rtdbUpdate(path, {
    email: String(user.email || "").toLowerCase(),
    name: user.nickname || user.display_name || user.full_name || user.email || "",
    lastSeen: serverNow(),
    roomCode: context.roomCode ? String(context.roomCode).toUpperCase() : "",
    tournamentId: context.tournamentId || "",
  });
}

export function removePresence(userId) {
  if (!userId) return Promise.resolve(null);
  return rtdbRemove(`${PRESENCE_ROOT}/${userId}`);
}

// M-4: 경기가 확정(몰수·무효·자동 종료)된 순간 RTDB 방을 'finished' 로 밀어 준다.
// 클라이언트가 계속 게임을 풀거나 점수를 제출하는 일을 막는다.
export async function pushRoomFinished(code, extra = {}) {
  if (!code) return;
  const now = Date.now();
  await Promise.all([
    rtdbUpdate(roomPath(code), {
      status: "finished",
      phase: "finished",
      timerEndsAt: 0,
      countdownEndsAt: 0,
      finishDeadlineAt: 0,
      updatedAt: now,
      ...extra,
    }),
    rtdbUpdate(lobbyPath(code), { status: "finished", updatedAt: now }),
    rtdbUpdate(broadcastPath(code), { status: "finished", updatedAt: now }).catch(() => null),
  ]).catch(() => null);
}

// A deleted room leaves nothing behind: room state, lobby entry and chat.
export function removeRoomNodes(code) {
  if (!code) return Promise.resolve(null);
  return Promise.all([
    rtdbRemove(roomPath(code)),
    rtdbRemove(lobbyPath(code)),
    rtdbRemove(`${CHAT_ROOT}/${upper(code)}`),
    rtdbRemove(broadcastPath(code)),
    rtdbRemove(liveRoomPath(code)),
  ]);
}

// RTDB room over the Base44 record. (순수 함수는 roomMerge.js 로 분리 — 단위 테스트용)
export { mergeLiveRoom } from "@/lib/roomMerge";
