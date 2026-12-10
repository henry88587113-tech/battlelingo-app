export const POST_CATEGORIES = [
  { id: "free", ko: "자유", en: "Free", tone: "border-cyan-400/40 bg-cyan-400/10 text-cyan-100" },
  { id: "guide", ko: "공략", en: "Guide", tone: "border-emerald-400/40 bg-emerald-400/10 text-emerald-100" },
  { id: "question", ko: "질문", en: "Q&A", tone: "border-amber-400/40 bg-amber-400/10 text-amber-100" },
  { id: "review", ko: "후기", en: "Review", tone: "border-violet-400/40 bg-violet-500/10 text-violet-100" },
];

export const CATEGORY_MAP = POST_CATEGORIES.reduce((acc, item) => ({ ...acc, [item.id]: item }), {});

export const BOARD_PAGE_SIZE = 8;

export function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" });
}

export function formatTime(value) {
  if (!value) return "";
  return new Date(value).toLocaleTimeString("ko-KR", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function dmThreadId(a, b) {
  return `dm:${[String(a || "").toLowerCase(), String(b || "").toLowerCase()].sort().join("|")}`;
}

export function threadParticipants(threadId) {
  return String(threadId || "").startsWith("dm:") ? String(threadId).slice(3).split("|") : [];
}

export function daysLeft(endsAt) {
  if (!endsAt) return null;
  return Math.ceil((new Date(endsAt).getTime() - Date.now()) / 86400000);
}