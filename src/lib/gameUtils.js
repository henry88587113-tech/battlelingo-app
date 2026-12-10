export const GAME_TYPES = [
  "typing",
  "sentence-order",
  "verb-typing",
  "fill-blank",
  "listening",
  "listening-dictation",
  "image-click",
  "tikkitaka",
  // 📝 TOPIK 실전 모드(시험지형 4지선다). 서버 점수·매치룸 검증에서도 같은 값을 쓴다.
  "topik",
];

export function shuffle(list) {
  const items = [...(list || [])];
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function accuracyOf(correct, total) {
  return total > 0 ? Math.round((correct / total) * 100) : 0;
}

// Every game accepts exactly one answer string. Grading only ignores spacing and
// punctuation: no alternatives, synonyms or partial credit.
const IGNORED = /[\s.,!?~"'`´‘’“”·…:;()\[\]{}\-–—_/\\]/g;

export function normalizeKo(text) {
  return String(text || "")
    .replace(IGNORED, "")
    .toLowerCase();
}

export function isCorrectAnswer(typed, answer) {
  const value = normalizeKo(typed);
  return value.length > 0 && value === normalizeKo(answer);
}