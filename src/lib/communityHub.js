import {
  rtdbOnDisconnectRemove,
  rtdbRemove,
  rtdbSet,
  rtdbSubscribe,
  rtdbUpdate,
} from "@/lib/firebase";

// 글로벌 커뮤니티(방·멤버·채팅·게임 초대) RTDB 헬퍼. 실패는 throw 하지 않고
// console.warn 후 null 을 돌려줘 앱 동작에 영향을 주지 않는다.
export const COMMUNITY_ROOT = "arenaV5/community";
export const roomsRoot = `${COMMUNITY_ROOT}/rooms`;
export const roomPath = (id) => `${roomsRoot}/${id}`;
export const membersPath = (id) => `${roomsRoot}/${id}/members`;
export const chatPath = (id) => `${COMMUNITY_ROOT}/chat/${id}/messages`;
export const invitesRoot = `${COMMUNITY_ROOT}/invites`;
export const recentGamesRoot = `${COMMUNITY_ROOT}/recentGames`;

export const ROOM_CATEGORIES = [
  { id: "ALL", ko: "전체" },
  { id: "COUNTRY", ko: "국가별방" },
  { id: "HOBBY", ko: "취미별방" },
  { id: "FRIEND", ko: "친구방" },
  { id: "GAME", ko: "게임방" },
  { id: "OFFICIAL", ko: "공식방" },
];

export const OFFICIAL_COUNTRIES = [
  { code: "KR", ko: "한국", en: "Korea" },
  { code: "US", ko: "미국", en: "USA" },
  { code: "VN", ko: "베트남", en: "Vietnam" },
  { code: "MM", ko: "미얀마", en: "Myanmar" },
  { code: "JP", ko: "일본", en: "Japan" },
  { code: "PH", ko: "필리핀", en: "Philippines" },
];

export const officialRoomId = (code) => `official-${String(code || "").trim().toUpperCase()}`;

const lower = (value) => String(value || "").trim().toLowerCase();
const stamp = () => Date.now();
const rand = () => Math.random().toString(36).slice(2, 8);

function fail(where, error) {
  console.warn(`[community] ${where} failed:`, error?.message || error);
  return null;
}

function toArray(value) {
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).map(([key, item]) => ({ ...(item || {}), id: item?.id || key }));
}

function subscribe(path, map, cb) {
  try {
    return rtdbSubscribe(
      path,
      (value) => cb(map(value)),
      (error) => fail(`subscribe ${path}`, error),
    );
  } catch (error) {
    fail(`subscribe ${path}`, error);
    return () => {};
  }
}

// 한 번만 읽고 구독을 끊는 헬퍼.
function readOnce(path) {
  return new Promise((resolve) => {
    let stop = () => {};
    stop = rtdbSubscribe(
      path,
      (value) => {
        stop();
        resolve(value || null);
      },
      () => {
        stop();
        resolve(null);
      },
    );
  });
}

export function subscribeCommunityRooms(cb) {
  return subscribe(
    roomsRoot,
    (value) => toArray(value).sort((a, b) => (Number(b.lastActive) || 0) - (Number(a.lastActive) || 0)),
    cb,
  );
}

export function subscribeRoomMembers(roomId, cb) {
  if (!roomId) return () => {};
  return subscribe(
    membersPath(roomId),
    (value) => toArray(value).sort((a, b) => (Number(a.joinedAt) || 0) - (Number(b.joinedAt) || 0)),
    cb,
  );
}

export function subscribeRoomChat(roomId, cb) {
  if (!roomId) return () => {};
  return subscribe(
    chatPath(roomId),
    (value) => toArray(value).sort((a, b) => (Number(a.at) || 0) - (Number(b.at) || 0)),
    cb,
  );
}

export function subscribeMyInvites(email, cb) {
  const me = lower(email);
  if (!me) return () => {};
  return subscribe(
    invitesRoot,
    (value) =>
      toArray(value)
        .filter((item) => lower(item.toEmail) === me)
        .sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0)),
    cb,
  );
}

export function subscribeRecentGames(cb) {
  return subscribe(
    recentGamesRoot,
    (value) =>
      toArray(value)
        .sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0))
        .slice(0, 12),
    cb,
  );
}

export async function createCommunityRoom({ name, topic, category, country, language, visibility } = {}, me = {}) {
  try {
    const id = `c_${stamp().toString(36)}${rand().slice(0, 4)}`;
    const at = stamp();
    const room = {
      id,
      name: String(name || "").trim() || "새 커뮤니티 방",
      topic: String(topic || "").trim(),
      category: category || "FRIEND",
      country: String(country || "").trim().toUpperCase() || "",
      language: language === "en" ? "en" : "ko",
      visibility: visibility === "PRIVATE" ? "PRIVATE" : "PUBLIC",
      official: false,
      hostUid: me?.uid || "",
      hostEmail: me?.email || "",
      hostName: me?.name || me?.email || "",
      createdAt: at,
      lastActive: at,
      notice: null,
    };
    await rtdbSet(roomPath(id), room);
    await joinCommunityRoom(id, me);
    return room;
  } catch (error) {
    return fail("createCommunityRoom", error);
  }
}

export async function joinCommunityRoom(roomId, me = {}) {
  if (!roomId || !me?.uid) return null;
  try {
    const member = {
      uid: me.uid,
      name: me.name || me.email || "",
      email: me.email || "",
      country: String(me.country || "").trim().toUpperCase() || "",
      photo: me.photo || "",
      joinedAt: stamp(),
    };
    await rtdbSet(`${membersPath(roomId)}/${me.uid}`, member);
    await rtdbOnDisconnectRemove(`${membersPath(roomId)}/${me.uid}`);
    await touchRoom(roomId);
    return member;
  } catch (error) {
    return fail("joinCommunityRoom", error);
  }
}

// 방은 절대 지우지 않는다. 멤버 노드만 제거하고, 방 삭제는 deleteCommunityRoom(방장/관리자)에서만.
// 마지막 사람이 나가면 비공식 방은 정리한다(게임 같이하기처럼 화면만 옮길 때는 keepRoom으로 방 유지).
export async function leaveCommunityRoom(roomId, uid, options = {}) {
  if (!roomId || !uid) return null;
  try {
    await rtdbRemove(`${membersPath(roomId)}/${uid}`);
    const room = await readOnce(roomPath(roomId));
    if (!room) return { deleted: false, remaining: 0 };
    const remaining = Object.keys(room.members || {}).length;
    const official = Boolean(room.official) || room.category === "OFFICIAL";
    if (remaining === 0 && !official && !options.keepRoom) {
      await rtdbRemove(roomPath(roomId));
      await rtdbRemove(chatPath(roomId)).catch(() => null);
      return { deleted: true, remaining: 0 };
    }
    if (remaining > 0) await touchRoom(roomId);
    return { deleted: false, remaining };
  } catch (error) {
    return fail("leaveCommunityRoom", error);
  }
}

export async function ensureOfficialRoom(country, me = {}) {
  const code = String(country || "").trim().toUpperCase();
  if (!code) return null;
  try {
    const id = officialRoomId(code);
    const existing = await readOnce(roomPath(id));
    if (existing) {
      await touchRoom(id);
      return { ...existing, id };
    }
    const label = OFFICIAL_COUNTRIES.find((item) => item.code === code);
    const at = stamp();
    const room = {
      id,
      name: `${label?.ko || code} 공식방`,
      topic: label ? `${label.ko} · ${label.en}` : "",
      category: "OFFICIAL",
      country: code,
      language: "ko",
      visibility: "PUBLIC",
      official: true,
      hostUid: me?.uid || "",
      hostEmail: me?.email || "",
      hostName: "BATTLELINGO",
      createdAt: at,
      lastActive: at,
      notice: null,
    };
    await rtdbSet(roomPath(id), room);
    return room;
  } catch (error) {
    return fail("ensureOfficialRoom", error);
  }
}

export async function updateCommunityRoom(roomId, patch = {}) {
  if (!roomId) return null;
  try {
    const next = { ...patch, lastActive: stamp() };
    await rtdbUpdate(roomPath(roomId), next);
    return next;
  } catch (error) {
    return fail("updateCommunityRoom", error);
  }
}

export async function deleteCommunityRoom(roomId) {
  if (!roomId) return null;
  try {
    await rtdbRemove(roomPath(roomId));
    return { deleted: true };
  } catch (error) {
    return fail("deleteCommunityRoom", error);
  }
}

export async function setCommunityNotice(roomId, text, me = {}) {
  if (!roomId) return null;
  try {
    const body = String(text || "").trim().slice(0, 200);
    const notice = body ? { text: body, byName: me?.name || me?.email || "", at: stamp() } : null;
    await rtdbUpdate(roomPath(roomId), { notice, lastActive: stamp() });
    return notice;
  } catch (error) {
    return fail("setCommunityNotice", error);
  }
}

export async function touchRoom(roomId) {
  if (!roomId) return null;
  try {
    const at = stamp();
    await rtdbUpdate(roomPath(roomId), { lastActive: at });
    return at;
  } catch (error) {
    return fail("touchRoom", error);
  }
}

export async function sendCommunityMessage(roomId, me = {}, text) {
  if (!roomId || !me?.uid) return null;
  const body = String(text || "").trim().slice(0, 500);
  if (!body) return null;
  try {
    const message = {
      id: `m_${stamp()}_${rand()}`,
      kind: "text",
      text: body,
      uid: me.uid,
      name: me.name || me.email || "",
      country: String(me.country || "").trim().toUpperCase() || "",
      photo: me.photo || "",
      at: stamp(),
    };
    await rtdbSet(`${chatPath(roomId)}/${message.id}`, message);
    await touchRoom(roomId);
    return message;
  } catch (error) {
    return fail("sendCommunityMessage", error);
  }
}

export async function sendCommunitySystemMessage(roomId, text, eventKey) {
  if (!roomId) return null;
  try {
    const message = {
      id: `sys_${String(eventKey || stamp())}`,
      kind: "system",
      text: String(text || "").slice(0, 500),
      uid: "system",
      name: "",
      country: "",
      photo: "",
      at: stamp(),
    };
    await rtdbSet(`${chatPath(roomId)}/${message.id}`, message);
    return message;
  } catch (error) {
    return fail("sendCommunitySystemMessage", error);
  }
}

export async function sendGameInviteToRoom(roomId, me = {}, invite = {}) {
  if (!roomId || !me?.uid) return null;
  try {
    const at = stamp();
    const id = `inv_${at}_${rand()}`;
    const status = "PENDING";
    const roomName = invite.roomName || (await readOnce(roomPath(roomId)))?.name || "";
    const record = {
      id,
      roomId,
      roomName,
      fromUid: me.uid,
      fromName: me.name || me.email || "",
      fromEmail: me.email || "",
      toUid: invite.toUid || "",
      toEmail: invite.toEmail || "",
      toName: invite.toName || "",
      code: invite.code || "",
      gameId: invite.gameId || "",
      mode: invite.mode || "",
      format: invite.format || "",
      language: invite.language === "en" ? "en" : "ko",
      title: invite.title || "",
      status,
      at,
    };
    const message = {
      id,
      kind: "invite",
      text: record.title || "게임 초대",
      uid: me.uid,
      name: record.fromName,
      country: String(me.country || "").trim().toUpperCase() || "",
      photo: me.photo || "",
      at,
      invite: {
        id,
        roomId,
        roomName,
        code: record.code,
        gameId: record.gameId,
        mode: record.mode,
        format: record.format,
        language: record.language,
        title: record.title,
        hostName: record.fromName,
        status,
      },
    };
    await rtdbSet(`${invitesRoot}/${id}`, record);
    await rtdbSet(`${chatPath(roomId)}/${id}`, message);
    await touchRoom(roomId);
    return record;
  } catch (error) {
    return fail("sendGameInviteToRoom", error);
  }
}

export async function respondCommunityInvite(inviteId, roomId, status) {
  if (!inviteId || !status) return null;
  try {
    await rtdbUpdate(`${invitesRoot}/${inviteId}`, { status });
    if (roomId) await rtdbUpdate(`${chatPath(roomId)}/${inviteId}/invite`, { status });
    return { id: inviteId, status };
  } catch (error) {
    return fail("respondCommunityInvite", error);
  }
}

export async function addRecentCommunityGame(entry = {}) {
  const code = String(entry.code || "").trim().toUpperCase();
  if (!code) return null;
  try {
    const record = {
      code,
      title: entry.title || "",
      gameId: entry.gameId || "",
      mode: entry.mode || "",
      format: entry.format || "",
      language: entry.language === "en" ? "en" : "ko",
      hostName: entry.hostName || "",
      roomId: entry.roomId || "",
      roomName:
        entry.roomName || (entry.roomId ? (await readOnce(roomPath(entry.roomId)))?.name || "" : ""),
      members: Array.isArray(entry.members) ? entry.members.filter(Boolean).slice(0, 6) : [],
      at: stamp(),
    };
    await rtdbSet(`${recentGamesRoot}/${code}`, record);
    return record;
  } catch (error) {
    return fail("addRecentCommunityGame", error);
  }
}