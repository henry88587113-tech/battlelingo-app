import { rtdbPush, rtdbSet, rtdbSubscribe } from "@/lib/firebase";

// arenaV5/roomChat/{roomCode}/messages — the in-room chat for players and spectators.
// Only the Realtime Database is used; nothing is persisted in Base44.

export const roomChatPath = (code) =>
  `arenaV5/roomChat/${String(code || "").trim().toUpperCase()}/messages`;

export function subscribeRoomChat(code, onMessages, onError) {
  if (!code) return () => {};
  return rtdbSubscribe(
    roomChatPath(code),
    (value) => {
      const rows = Object.entries(value || {}).map(([id, message]) => ({ id, ...(message || {}) }));
      rows.sort((a, b) => (Number(a.at) || 0) - (Number(b.at) || 0));
      onMessages(rows.slice(-100));
    },
    onError,
  );
}

export function sendRoomChat(code, message) {
  if (!code || !message?.text) return Promise.resolve(null);
  return rtdbPush(roomChatPath(code), message);
}

// Join/leave lines. The key is derived from uid + event + time, so a refresh,
// a re-subscribe or a StrictMode double render writes the same node instead of
// piling up duplicates.
export function sendRoomSystemMessage(code, { uid, event, text, at }) {
  if (!code || !uid || !event || !text) return Promise.resolve(null);
  const when = Number(at) || Date.now();
  const key = `sys-${event}-${uid}-${when}`;
  return rtdbSet(`${roomChatPath(code)}/${key}`, {
    id: key,
    kind: "system",
    event,
    uid,
    text,
    at: when,
  });
}