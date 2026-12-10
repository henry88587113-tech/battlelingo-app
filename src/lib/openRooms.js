export const OPEN_STATUSES = ["waiting", "countdown", "live"];
export const OPEN_FRESH_MS = 3 * 60 * 1000;
// RTDB 로비를 아예 읽지 못할 때 DB 기록으로 인정하는 최대 나이.
export const OPEN_FALLBACK_MS = 3 * 60 * 1000;

const STATUS_ALIASES = { "대기": "waiting", "대기 중": "waiting", "대기중": "waiting", "진행": "live", "진행 중": "live", "진행중": "live", "라이브": "live", "카운트다운": "countdown", "종료": "finished", "종료됨": "finished", "완료": "finished" };

export function normalizeRoomStatus(status) {
  const raw = String(status || "").trim().toLowerCase();
  if (!raw) return "waiting";
  if (raw === "completed") return "finished";
  return STATUS_ALIASES[raw] || raw;
}

export function isOpenStatus(status) {
  return OPEN_STATUSES.includes(normalizeRoomStatus(status));
}

const createdMs = (room) => {
  const parsed = Date.parse(room?.created_date || room?.createdAt || "");
  return Number.isFinite(parsed) ? parsed : 0;
};

function freshLobby(entry, now) {
  const seen = Number(entry?.updatedAt) || 0;
  return seen > 0 && now - seen <= OPEN_FRESH_MS;
}

// 로비에 지금 살아 있는(3분 이내 생존 신호 + 접속자 1명 이상) 오픈 방만.
// 접속자 0명이 된 방은 "이력"으로 목록에 남기지 않는다.
export function liveLobbyEntries(lobbyEntries, now = Date.now()) {
  return (lobbyEntries || []).filter(
    (entry) =>
      entry &&
      entry.code &&
      isOpenStatus(entry.status) &&
      freshLobby(entry, now) &&
      Number(entry.playersCount || 0) > 0,
  );
}

// rooms: MatchRoom 목록, lobbyEntries: useRtdbLobby().entries, lobbySynced: RTDB 로비 구독이 값을 받았는지
export function openRoomsOf(rooms, lobbyEntries, lobbySynced, now = Date.now()) {
  const lobbyByCode = new Map(
    liveLobbyEntries(lobbyEntries, now).map((entry) => [String(entry.code || "").trim().toUpperCase(), entry]),
  );
  const list = [];
  (rooms || []).forEach((room) => {
    const code = String(room?.code || "").trim().toUpperCase();
    if (!code) return;
    const dbStatus = normalizeRoomStatus(room.status);
    if (!OPEN_STATUSES.includes(dbStatus)) return;
    const live = lobbyByCode.get(code) || null;
    if (lobbySynced) {
      if (!live) return;
      const liveStatus = normalizeRoomStatus(live.status || dbStatus);
      if (!OPEN_STATUSES.includes(liveStatus)) return;
      // 접속자가 0명인 방은 목록에 내보내지 않는다.
      if (Number(live.playersCount || 0) <= 0) return;
      list.push({ ...room, code, liveStatus });
      return;
    }
    const created = createdMs(room);
    if (!created || now - created > OPEN_FALLBACK_MS) return;
    list.push({ ...room, code, liveStatus: dbStatus });
  });
  const rank = (room) => (room.liveStatus === "live" ? 0 : room.liveStatus === "countdown" ? 1 : 2);
  return list.sort((a, b) => {
    const diff = rank(a) - rank(b);
    if (diff !== 0) return diff;
    return createdMs(b) - createdMs(a);
  });
}
