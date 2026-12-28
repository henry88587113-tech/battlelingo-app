import { DIFFICULTIES } from "@/lib/categories";

export const RELAY_DEFAULT = ["typing", "sentence-order", "fill-blank", "verb-typing", "listening"];

export const RELAY_SIZE = 5;

// 릴레이 마감 규칙: 한쪽이 5게임을 먼저 끝내면 상대에게 주는 마지막 60초.
export const RELAY_FINISH_GRACE_MS = 60 * 1000;

// 팀 예선 본선 진출 팀 수: 전체 팀 수보다 작은 가장 큰 2의 거듭제곱.
// 8팀 → 4팀, 10팀 → 8팀, 16팀 → 8팀.
export function qualifyCountFor(teamCount) {
  const n = Math.max(2, Math.round(Number(teamCount) || 2));
  let q = 2;
  while (q * 2 < n) q *= 2;
  return Math.min(q, n);
}

// 대회 기본 종목: 듣기(TTS)는 체육관 소음 때문에 뺀다(성헌님 확정).
export const TOURNAMENT_RELAY_DEFAULT = ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"];

// 예선/본선 문항 세트 분리: 같은 대회에서 예선에 나온 문항이 본선에 다시 나오지 않게
// 문항 id 와 대회 id 로 0/1 두 세트로 나눈다(예선 0, 본선 1).
function questionHash(value) {
  let hash = 0;
  const text = String(value || "");
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) | 0;
  }
  return Math.abs(hash);
}

export function questionPhaseOf(question, salt = "") {
  const key = question?.id || `${question?.game_type || ""}|${question?.prompt || question?.answer || ""}`;
  return questionHash(`${key}|${salt}`) % 2;
}

export function splitQuestionSet(questions, salt, phase) {
  const list = questions || [];
  if (!salt) return list;
  const wanted = phase ? "final" : "prelim";
  return list.filter((question) => {
    // 문항에 예선/본선 구분(round)이 있으면 그것을 우선한다.
    // (영어 초보자 은행 300문항은 round: "prelim" | "final" 로 미리 나뉘어 있다)
    if (question?.round) return question.round === wanted;
    return questionPhaseOf(question, salt) === phase;
  });
}

export const RELAY_LABELS = {
  typing: "타자",
  "sentence-order": "문장배열",
  "verb-typing": "동사활용",
  "fill-blank": "빈칸",
  listening: "듣기",
  "listening-dictation": "받아쓰기",
  "image-click": "이미지",
  tikkitaka: "티키타카",
  "word-defense": "단어막기",
  "tidy-speed": "싹정리",
};

export const RELAY_LABELS_EN = {
  typing: "Typing",
  "sentence-order": "Order",
  "verb-typing": "Verbs",
  "fill-blank": "Blank",
  listening: "Listening",
  "listening-dictation": "Dictation",
  "image-click": "Image",
  tikkitaka: "Tikkitaka",
  "word-defense": "Defense",
  "tidy-speed": "Tidy-Up",
};

export function relayLabelOf(id, language = "ko") {
  const map = language === "en" ? RELAY_LABELS_EN : RELAY_LABELS;
  return map[id] || id;
}

export function relayGamesOf(source) {
  const picked = (source?.relay_games || []).filter(Boolean);
  if (picked.length === RELAY_SIZE) return picked;
  const merged = [...picked];
  RELAY_DEFAULT.forEach((id) => {
    if (merged.length < RELAY_SIZE && !merged.includes(id)) merged.push(id);
  });
  return merged.slice(0, RELAY_SIZE);
}

/* ==========================================================================
 * 🎚️ 방 만들기·대회 개최의 난이도 / 문제 수
 * 호스트가 고른 난이도와 게임당 문제 수를 방·대회에 저장하고, 실제 출제
 * (RoomArena → 게임 컴포넌트)에서 그대로 지킨다. 문제·정답 원문은 그대로 둔다.
 * ========================================================================== */

// 전체 혼합 + 초급/중급/고급. 방·대회 개최 화면에서만 쓰는 목록이다.
export const ROOM_DIFFICULTIES = [
  { id: "all", ko: "전체 혼합", en: "Mixed" },
  ...DIFFICULTIES,
];

export function roomDifficultyOf(value) {
  return ROOM_DIFFICULTIES.some((item) => item.id === value) ? value : "all";
}

export function roomDifficultyLabel(value, language = "ko") {
  const found = ROOM_DIFFICULTIES.find((item) => item.id === roomDifficultyOf(value)) || ROOM_DIFFICULTIES[0];
  return language === "en" ? found.en : found.ko;
}

// 문제 수: 4·8·10·12·16 빠른 선택 + 직접 입력(1~30).
export const QUESTIONS_PER_GAME_PRESETS = [4, 8, 10, 12, 16];
export const DEFAULT_QUESTIONS_PER_GAME = 8;
export const TOURNAMENT_QUESTIONS_PER_GAME = 10;
export const MIN_QUESTIONS_PER_GAME = 1;
export const MAX_QUESTIONS_PER_GAME = 30;

export function normalizeQuestionsPerGame(value, fallback = DEFAULT_QUESTIONS_PER_GAME) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return fallback;
  return Math.min(MAX_QUESTIONS_PER_GAME, Math.max(MIN_QUESTIONS_PER_GAME, Math.round(number)));
}

// 방에 저장된 값. 저장된 값이 없으면 0 → 게임별 기본 문제 수를 그대로 쓴다.
export function questionsPerGameOf(room) {
  const value = Number(room?.questions_per_game ?? room?.questionsPerGame);
  if (!Number.isFinite(value) || value <= 0) return 0;
  return normalizeQuestionsPerGame(value);
}

// 2026-12-22: 타자 배틀 제한 시간 — 문제 수에 비례한다(문제당 18초, 최소 60초).
// 예전에는 문제 수와 무관하게 60초 고정이라, 느린 망·한글 타자에 익숙하지 않은 선수는
// 5문제 중 2문제만 풀고 라운드가 끝났다.
export const TYPING_SECONDS_PER_QUESTION = 18;
export const TYPING_MIN_SECONDS = 60;
export function typingSecondsFor(count) {
  const number = Math.max(0, Math.round(Number(count) || 0));
  if (!number) return TYPING_MIN_SECONDS;
  return Math.max(TYPING_MIN_SECONDS, TYPING_SECONDS_PER_QUESTION * number);
}

const DIFFICULTY_FALLBACK = {
  beginner: ["intermediate", "advanced"],
  intermediate: ["beginner", "advanced"],
  advanced: ["intermediate", "beginner"],
};

const questionKeyOf = (question, index = 0) =>
  String(question?.id || [question?.game_type || "", question?.prompt || question?.answer || index].join("|"));

// 방에 저장된 난이도·문제 수대로 한 라운드(한 게임)의 출제 목록을 만든다.
// 1) 고른 난이도 문항을 중복 없이 먼저 채운다.
// 2) 모자라면 인접 난이도(beginner↔intermediate↔advanced)에서 채운다.
// 3) 그래도 모자라면 난이도 표기가 없는 문항으로 채운다.
// '전체 혼합'이면 그 게임의 모든 문항을 돌려주고, 섞기·자르기는 게임 화면이 한다.
export function pickRoomQuestions(questions, gameId, difficulty, count) {
  const all = (questions || []).filter((question) => question.game_type === gameId);
  const level = roomDifficultyOf(difficulty);
  const want = Math.max(0, Math.round(Number(count) || 0));
  if (level === "all") return all;

  const picked = all.filter((question) => question.difficulty === level);
  if (!want || picked.length >= want) return want ? picked.slice(0, want) : picked;

  const used = new Set(picked.map((question, index) => questionKeyOf(question, index)));
  const extra = [];
  const take = (question, index) => {
    if (picked.length + extra.length >= want) return;
    const key = questionKeyOf(question, index);
    if (used.has(key)) return;
    used.add(key);
    extra.push(question);
  };
  (DIFFICULTY_FALLBACK[level] || []).forEach((near) => {
    all.filter((question) => question.difficulty === near).forEach(take);
  });
  all.forEach(take);
  return [...picked, ...extra];
}