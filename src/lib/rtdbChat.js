import { rtdbPush, rtdbUpdate } from "@/lib/firebase";

// arenaV5/chat/{threadId}/messages — replaces the 10s polling for community DMs.

const safeKey = (value) => String(value || "").replace(/[.#$/[\]]/g, "_");

export const chatPath = (threadId) => `arenaV5/chat/${safeKey(threadId)}/messages`;
export const chatIndexPath = (email) => `arenaV5/chatIndex/${safeKey(String(email || "").toLowerCase())}`;

export function pushChat(threadId, message) {
  if (!threadId) return Promise.resolve(null);
  return rtdbPush(chatPath(threadId), message);
}

// A tiny per-user index so open conversation lists refresh without polling.
export function touchChatIndex(email, threadId, preview) {
  if (!email || !threadId) return Promise.resolve(null);
  return rtdbUpdate(chatIndexPath(email), {
    [safeKey(threadId)]: { threadId, preview: String(preview || "").slice(0, 80), at: Date.now() },
  });
}