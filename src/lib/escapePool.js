// 방탈출 25문항 풀 — 한국어·영어 문제은행에서 "4지선다형" 문항만 골라 쓴다.
//
// 문항 객체는 기존 문제은행(game_type·prompt·answer·choices·difficulty)을 그대로 쓰고,
// 방탈출에 필요한 등급(easy/normal/boss ↔ beginner/intermediate/advanced)만 붙인다.
// 방·예선 대회 레코드에는 선택한 25문항의 key가 저장되고, 실제 문항 본문은 이 파일이
// 같은 규칙으로 다시 찾아낸다(레코드가 가볍고, 참가자 전원이 같은 문항을 받는다).
import { QUESTION_BANK } from "./questionBank.js";
import { ENGLISH_BANK } from "./englishBank.js";
import { ENGLISH_BEGINNER_BANK } from "./englishBeginnerBank.js";
import { ESCAPE_TIERS, ESCAPE_TIER_ORDER, DEFAULT_TIER_COUNTS, normalizeTierCounts, hash32, seededRandom } from "./escapeRoom.js";

// 방탈출에 쓰는 종목: 문장을 읽고 4개 보기에서 고르는 유형만(듣기 TTS·그림 카드는 제외).
const ESCAPE_GAME_TYPES = new Set(["fill-blank", "tikkitaka"]);

export const ESCAPE_TIER_OF_DIFFICULTY = {
  beginner: "easy",
  intermediate: "normal",
  advanced: "boss",
};

function cleanQuestion(raw) {
  const choices = (raw.choices || []).map((choice) => String(choice ?? "").trim()).filter(Boolean);
  const answer = String(raw.answer ?? "").trim();
  if (choices.length < 3 || choices.length > 6) return null;
  if (!answer || !choices.includes(answer)) return null;
  if (new Set(choices).size !== choices.length) return null;
  const prompt = String(raw.prompt ?? "").trim();
  if (!prompt || prompt.length > 140) return null;
  if (raw.passage && String(raw.passage).length >= 40) return null;
  return { choices, answer, prompt };
}

const cache = new Map();

/** 언어별 방탈출 문항 풀. 항목: { key, game_type, difficulty, tier, prompt, prompt_en, choices, answer, explanation } */
export function escapePoolFor(language = "ko") {
  const lang = language === "en" ? "en" : "ko";
  if (cache.has(lang)) return cache.get(lang);
  const bank = lang === "en" ? [...ENGLISH_BANK, ...ENGLISH_BEGINNER_BANK] : QUESTION_BANK;
  const seen = new Set();
  const items = [];
  for (const raw of bank) {
    if (!ESCAPE_GAME_TYPES.has(raw.game_type)) continue;
    const cleaned = cleanQuestion(raw);
    if (!cleaned) continue;
    const difficulty = ESCAPE_TIER_OF_DIFFICULTY[raw.difficulty] ? raw.difficulty : "intermediate";
    const signature = `${raw.game_type}|${difficulty}|${cleaned.prompt}|${cleaned.answer}`.replace(/\s+/g, " ").toLowerCase();
    if (seen.has(signature)) continue;
    seen.add(signature);
    items.push({
      key: `${raw.game_type}:${hash32(signature).toString(36)}`,
      game_type: raw.game_type,
      difficulty,
      tier: ESCAPE_TIER_OF_DIFFICULTY[difficulty],
      prompt: cleaned.prompt,
      prompt_en: String(raw.prompt_en || raw.hint || "").trim(),
      choices: cleaned.choices,
      answer: cleaned.answer,
      explanation: String(raw.explanation || "").trim(),
    });
  }
  cache.set(lang, items);
  return items;
}

export function escapePoolStats(language, tierCounts = DEFAULT_TIER_COUNTS) {
  const pool = escapePoolFor(language);
  const { counts } = normalizeTierCounts(tierCounts);
  return ESCAPE_TIER_ORDER.reduce((acc, tier) => {
    const available = pool.filter((item) => item.tier === tier).length;
    acc[tier] = { available, needed: counts[tier], ok: available >= counts[tier] };
    return acc;
  }, {});
}

export function escapeQuestionByKey(pool, key) {
  return (pool || []).find((item) => item.key === key) || null;
}

function shuffled(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * 난이도 자동 배분: 쉬움/보통/보스 수량만큼 서로 다른 문항을 뽑는다.
 * seed가 같으면 결과가 같다(대회 공정성).
 */
export function autoEscapeSelection(pool, tierCounts = DEFAULT_TIER_COUNTS, seed = 1) {
  const { counts } = normalizeTierCounts(tierCounts);
  const rng = seededRandom(hash32(`escape-questions:${seed}`));
  const selection = [];
  for (const tier of ESCAPE_TIER_ORDER) {
    const candidates = shuffled(
      (pool || []).filter((item) => item.tier === tier),
      rng,
    );
    for (const item of candidates.slice(0, counts[tier])) selection.push({ key: item.key, tier });
  }
  return selection;
}

/**
 * 선택 검증: 25개이고 등급별 수량이 맞는지. 부족분은 auto로 채우는 옵션도 제공.
 */
export function escapeSelectionStatus(pool, selection, tierCounts = DEFAULT_TIER_COUNTS) {
  const { counts } = normalizeTierCounts(tierCounts);
  const byKey = new Map((pool || []).map((item) => [item.key, item]));
  const picked = { easy: 0, normal: 0, boss: 0 };
  let valid = 0;
  for (const item of selection || []) {
    const question = byKey.get(item.key);
    if (!question) continue;
    valid += 1;
    picked[item.tier] += 1;
  }
  const total = (selection || []).length;
  return {
    total,
    valid,
    picked,
    counts,
    complete:
      total === 25 &&
      valid === 25 &&
      ESCAPE_TIER_ORDER.every((tier) => picked[tier] === counts[tier]),
    tiersOk: ESCAPE_TIER_ORDER.every((tier) => picked[tier] === counts[tier]),
  };
}

/** 비어 있는 등급 칸을 자동으로 채운다(주최자가 일부만 골랐을 때). */
export function fillEscapeSelection(pool, selection, tierCounts = DEFAULT_TIER_COUNTS, seed = 1) {
  const { counts } = normalizeTierCounts(tierCounts);
  const rng = seededRandom(hash32(`escape-fill:${seed}`));
  const used = new Set((selection || []).map((item) => item.key));
  const picked = { easy: 0, normal: 0, boss: 0 };
  for (const item of selection || []) {
    if (ESCAPE_TIERS[item.tier]) picked[item.tier] += 1;
  }
  const out = [...(selection || [])];
  for (const tier of ESCAPE_TIER_ORDER) {
    const need = Math.max(0, counts[tier] - picked[tier]);
    if (!need) continue;
    const candidates = shuffled(
      (pool || []).filter((item) => item.tier === tier && !used.has(item.key)),
      rng,
    );
    for (const item of candidates.slice(0, need)) {
      out.push({ key: item.key, tier });
      used.add(item.key);
    }
  }
  return out;
}

/** 선택된 key들을 방·대회 레코드에 저장할 최소 형태로(문항 본문 제외). */
export function packEscapeSelection(selection) {
  return (selection || []).map((item) => ({ key: item.key, t: item.tier }));
}

export function unpackEscapeSelection(packed) {
  return (packed || [])
    .filter((item) => item && item.key)
    .map((item) => ({ key: item.key, tier: ESCAPE_TIERS[item.t] ? item.t : "normal" }));
}

/** 저장된 선택을 실제 문항(정답 포함) 25개로 편다. 방 화면이 이 값을 그대로 쓴다. */
export function resolveEscapeQuestionSet(pool, selection, tierCounts = DEFAULT_TIER_COUNTS) {
  const byKey = new Map((pool || []).map((item) => [item.key, item]));
  const buckets = { easy: [], normal: [], boss: [] };
  for (const item of selection || []) {
    const question = byKey.get(item.key);
    if (!question) continue;
    buckets[item.tier]?.push({ ...question, tier: item.tier });
  }
  const { counts } = normalizeTierCounts(tierCounts);
  const out = [];
  for (const tier of ESCAPE_TIER_ORDER) {
    for (const question of buckets[tier].slice(0, counts[tier])) out.push(question);
  }
  return out;
}
