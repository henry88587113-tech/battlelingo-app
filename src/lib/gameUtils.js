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

// 문장 배열처럼 토큰 순서가 조금 달라도 뜻과 문법이 자연스러운 문장이면 정답으로 인정한다.
// (예: ‘저는 매운 음식을 잘 못 먹어요’ ↔ ‘매운 음식을 저는 잘 못 먹어요’)
// 문제 은행의 accepts 와 함께, DB 에 옛 문항이 남아 accepts 가 없을 때를 위한 기본 목록도 본다.
const EXTRA_ACCEPTS = {
  "저는 매운 음식을 잘 못 먹어요": ["매운 음식을 저는 잘 못 먹어요"],
};

export function isCorrectChoice(typed, question) {
  const answer = String(question?.answer || "").trim();
  const list = [
    answer,
    ...(Array.isArray(question?.accepts) ? question.accepts : []),
    ...(EXTRA_ACCEPTS[answer] || []),
  ].filter(Boolean);
  return list.some((candidate) => isCorrectAnswer(typed, candidate));
}
// English rounds show their hint line in English only. The question banks keep
// the Korean meaning in prompt_en, so English mode builds a short English hint
// from the item itself (length / first letter) instead of showing Korean
// (2026-12-14, 재검수 반영).
export function englishHintFor(question) {
  const q = question || {};
  const type = q.game_type || "";
  const answer = String(q.answer || q.prompt || "").trim();
  if (!answer || type === "tikkitaka") return "";
  const words = answer.split(/\s+/).filter(Boolean).length;
  const letters = answer.replace(/[^A-Za-z]/g, "").length;
  const first = answer.replace(/[^A-Za-z]/g, "").charAt(0).toLowerCase();
  if (type === "fill-blank" || type === "verb-typing" || type === "image-click") {
    if (!letters) return "";
    return `Hint · ${letters} ${letters === 1 ? "letter" : "letters"}${first ? ` · starts with “${first}”` : ""}`;
  }
  if (!letters) return "";
  return `Hint · ${words} ${words === 1 ? "word" : "words"} · ${letters} letters`;
}

// Same hint slot for both languages: Korean keeps the bank's meaning hint,
// English gets the generated English hint.
export function hintFor(question, en) {
  return en ? englishHintFor(question) : question?.prompt_en || "";
}
