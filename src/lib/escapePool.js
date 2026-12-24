// 방탈출 25문항 풀 — 한국어·영어 문제은행에서 문항을 골라 문(door) 미션으로 만든다.
//
// 미션 종류
//  - choice : 4지선다(빈칸 채우기·티키타카) — 예전과 같은 방식
//  - typing : 문장/단어 타이핑(타자·동사 활용)
//  - order  : 문장 순서 나열(단어 칩을 순서대로 조립)
//  - boss   : 보스 문 — 위 세 종류를 섞어 3~5문제 연속으로 맞혀야 열린다.
//
// 방·예선 레코드에는 25문항의 key만 저장하고, 실제 문항 본문은 이 파일이 같은 규칙으로
// 다시 찾아낸다(레코드가 가볍고, 참가자 전원이 같은 문항을 받는다).
// 미션 배치(kind·보스 문제 수)는 seed로 결정되므로 새로고침해도 같은 구성이 나온다.
import { QUESTION_BANK } from "./questionBank.js";
import { ENGLISH_BANK } from "./englishBank.js";
import { ENGLISH_BEGINNER_BANK } from "./englishBeginnerBank.js";
import {
  ESCAPE_TIERS,
  ESCAPE_TIER_ORDER,
  DEFAULT_TIER_COUNTS,
  normalizeTierCounts,
  hash32,
  seededRandom,
} from "./escapeRoom.js";
import {
  bossNeedAt,
  bossPatternFor,
  planTierKinds,
  stepFromItem,
  normalizeStep,
  normalizeDoorMission,
  MISSION_KINDS,
} from "./escapeMissions.js";

// 문제은행 game_type → 방탈출 미션 종류(듣기 TTS·그림 카드는 제외).
const KIND_OF_GAME_TYPE = {
  "fill-blank": "choice",
  tikkitaka: "choice",
  typing: "typing",
  "verb-typing": "typing",
  "sentence-order": "order",
};

export const ESCAPE_TIER_OF_DIFFICULTY = {
  beginner: "easy",
  intermediate: "normal",
  advanced: "boss",
};

const normalizeText = (text) => String(text ?? "").trim().replace(/\s+/g, " ");

function cleanChoice(raw) {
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

function cleanTyping(raw) {
  const prompt = String(raw.prompt ?? "").trim();
  const answer = String(raw.answer ?? "").trim();
  if (!prompt || !answer) return null;
  if (prompt.length > 90 || answer.length > 90) return null;
  return { choices: [], answer, prompt };
}

function cleanOrder(raw) {
  const answer = String(raw.answer ?? "").trim();
  const tokens = (raw.tokens || []).map((token) => String(token ?? "").trim()).filter(Boolean);
  const prompt = String(raw.prompt ?? "").trim() || answer;
  if (!answer || tokens.length < 3) return null;
  if (tokens.length > 9) return null;
  // 칩을 정답 순서로 놓았을 때 answer와 같아야 한다(정답이 하나로 명확해진다).
  if (normalizeText(tokens.join(" ")).toLowerCase() !== normalizeText(answer).toLowerCase()) return null;
  return { choices: [], answer, prompt, tokens };
}

const CLEANERS = {
  choice: cleanChoice,
  typing: cleanTyping,
  order: cleanOrder,
};

const cache = new Map();

/**
 * 언어별 방탈출 문항 풀.
 * 항목: { key, kind, game_type, difficulty, tier, prompt, prompt_en, choices, tokens, answer, explanation }
 */
export function escapePoolFor(language = "ko") {
  const lang = language === "en" ? "en" : "ko";
  if (cache.has(lang)) return cache.get(lang);
  const bank = lang === "en" ? [...ENGLISH_BANK, ...ENGLISH_BEGINNER_BANK] : QUESTION_BANK;
  const seen = new Set();
  const items = [];
  for (const raw of bank) {
    const kind = KIND_OF_GAME_TYPE[raw.game_type];
    if (!kind) continue;
    const cleaned = CLEANERS[kind](raw);
    if (!cleaned) continue;
    const difficulty = ESCAPE_TIER_OF_DIFFICULTY[raw.difficulty] ? raw.difficulty : "intermediate";
    const signature = `${raw.game_type}|${difficulty}|${cleaned.prompt}|${cleaned.answer}`.replace(/\s+/g, " ").toLowerCase();
    if (seen.has(signature)) continue;
    seen.add(signature);
    items.push({
      key: `${raw.game_type}:${hash32(signature).toString(36)}`,
      kind,
      game_type: raw.game_type,
      difficulty,
      tier: ESCAPE_TIER_OF_DIFFICULTY[difficulty],
      prompt: cleaned.prompt,
      prompt_en: String(raw.prompt_en || raw.hint || "").trim(),
      choices: cleaned.choices,
      tokens: cleaned.tokens || [],
      answer: cleaned.answer,
      accepts: Array.isArray(raw.accepts) ? raw.accepts.map((value) => String(value ?? "").trim()).filter(Boolean) : [],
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

/** 등급·종류별 후보 중 seed로 정해지는 하나(같은 seed → 같은 문항). */
function pickFromPool(pool, { tier, kind, used, seed, salt }) {
  const candidates = (pool || []).filter((item) => item.tier === tier && item.kind === kind && !used.has(item.key));
  if (!candidates.length) return null;
  const ranked = candidates
    .map((item) => ({ item, score: hash32(`${seed}:${salt}:${item.key}`) }))
    .sort((a, b) => a.score - b.score);
  const picked = ranked[0].item;
  used.add(picked.key);
  return picked;
}

/**
 * 난이도 자동 배분: 등급별 문항을 미션 종류까지 골고루 뽑는다.
 * seed가 같으면 결과가 같다(대회 공정성).
 */
export function autoEscapeSelection(pool, tierCounts = DEFAULT_TIER_COUNTS, seed = 1) {
  const { counts } = normalizeTierCounts(tierCounts);
  const rng = seededRandom(hash32(`escape-questions:${seed}`));
  const used = new Set();
  const out = [];

  const pickFromSelectionPool = (tier, kind) => {
    const candidates = shuffled(
      (pool || []).filter((item) => item.tier === tier && item.kind === kind && !used.has(item.key)),
      rng,
    );
    const item = candidates[0];
    if (!item) return null;
    used.add(item.key);
    return { key: item.key, tier, kind };
  };

  const pickAny = (tier, preferred = []) => {
    for (const kind of [...preferred, ...MISSION_KINDS]) {
      const picked = pickFromSelectionPool(tier, kind);
      if (picked) return picked;
    }
    return null;
  };

  for (const tier of ["easy", "normal"]) {
    const kinds = planTierKinds(counts[tier], tier === "normal" ? 1 : 0);
    for (let i = 0; i < counts[tier]; i += 1) {
      const kind = kinds[i] || "choice";
      const picked = pickFromSelectionPool(tier, kind) || pickAny(tier, [kind]);
      if (picked) out.push(picked);
    }
  }

  for (let i = 0; i < counts.boss; i += 1) {
    const pattern = bossPatternFor(bossNeedAt(i));
    const picked = pickFromSelectionPool("boss", pattern[0]) || pickAny("boss", [pattern[0]]);
    if (picked) out.push({ ...picked, tier: "boss" });
  }

  return out;
}

/**
 * 선택 검증: 25개이고 등급별 수량이 맞는지.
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

/* ───────────── 4지선다 보기 순서 셔플 + 정답 위치 균형 (2026-12-24 5개 사이트 감사 CRITICAL #1) ─────────────
 * 문제은행의 choices 는 정답이 거의 늘 맨 앞(①)에 있었다(ko 97.9% · en 100%).
 *  · 문항마다 시드 고정 Fisher–Yates 로 보기를 섞고,
 *  · 정답 위치는 ①~④에 고르게(max-min ≤ 1 · 같은 번호 4연속 이하) 배치한다.
 *  · 같은 seed → 같은 순서라 선수 화면(EscapeQuiz)과 16:9 중계(EscapeQuestionStage)가 같은 보기 순서를 본다.
 *  · 채점은 문자열(step.answer) 비교 그대로 — 순서만 바꾼다.
 *  · "위 모두", "all of the above" 처럼 위치를 가리키는 보기가 있는 문항은 순서를 고정한다.
 */
const POSITIONAL_CHOICE_RE = /^(위\s*(의\s*)?모두|모두\s*(맞|옳|해당|정답|고르)|앞의\s*(모두|것)|보기\s*모두|전부\s*(맞|옳|해당)|①|②|③|④|ㄱ|ㄴ|ㄷ|ㄹ)\s*.{0,12}(모두|맞|옳)|^(all|none)\s+of\s+the\s+above|^both\s+.{1,16}\s+and\s+.{1,16}$|^위\s*모두$/i;

export function isPositionalChoice(choice) {
  return POSITIONAL_CHOICE_RE.test(String(choice ?? "").trim());
}

/** Fisher–Yates 셔플(원본 불변) */
export function shuffleEscapeChoices(list, rng = Math.random) {
  const out = [...(list || [])];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function runExceeds(seq, maxRun) {
  let run = 1;
  for (let i = 1; i < seq.length; i += 1) {
    if (seq[i] === seq[i - 1]) {
      run += 1;
      if (run > maxRun) return true;
    } else run = 1;
  }
  return false;
}

/** 정답 위치 목록 — ①~④ 횟수를 최대한 같게(max-min ≤ 1) 나누고 같은 번호가 maxRun 연속을 넘지 않게 섞는다. */
export function balancedChoicePositions(count, slotCount = 4, rng = Math.random, maxRun = 4) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (n <= 0) return [];
  const k = Math.max(2, Math.min(4, Math.floor(Number(slotCount) || 4)));
  const base = Math.floor(n / k);
  const rem = n % k;
  const make = () => {
    const counts = Array(k).fill(base);
    const pick = shuffleEscapeChoices([...Array(k).keys()], rng);
    pick.slice(0, rem).forEach((i) => { counts[i] += 1; });
    const bag = [];
    counts.forEach((c, i) => { for (let j = 0; j < c; j += 1) bag.push(i); });
    return shuffleEscapeChoices(bag, rng);
  };
  let seq = make();
  for (let tries = 0; tries < 80 && runExceeds(seq, maxRun); tries += 1) seq = make();
  if (runExceeds(seq, maxRun)) {
    for (let i = 1; i < seq.length; i += 1) {
      if (seq[i] === seq[i - 1]) {
        const j = seq.findIndex((v, x) => x > i && v !== seq[i]);
        if (j > i) [seq[i], seq[j]] = [seq[j], seq[i]];
      }
    }
  }
  return seq;
}

/**
 * 문 세트(25문)의 모든 4지선다 step 보기를 시드 고정으로 섞고 정답 위치를 균등 배치한다.
 * 반환: 새 객체 배열(원본 불변). 평면 문항(옛 저장본, steps 없음)도 choices만 바꿔 돌려준다.
 */
export function spreadEscapeQuestionSet(questionSet, seed = 1) {
  const list = Array.isArray(questionSet) ? questionSet : [];
  if (!list.length) return list;
  const out = list.map((q) => {
    if (!q || typeof q !== "object") return q;
    if (Array.isArray(q.steps) && q.steps.length) {
      return { ...q, steps: q.steps.map((step) => (step ? { ...step, choices: [...(step.choices || [])] } : step)) };
    }
    return { ...q, choices: Array.isArray(q.choices) ? [...q.choices] : q.choices };
  });
  const targets = [];
  out.forEach((q) => {
    if (!q || typeof q !== "object") return;
    const stepArr = Array.isArray(q.steps) && q.steps.length ? q.steps : [q];
    stepArr.forEach((step) => {
      if (!step || (step.kind && step.kind !== "choice")) return;
      const choices = Array.isArray(step.choices) ? step.choices : [];
      if (choices.length < 2) return;
      if (choices.some(isPositionalChoice)) return; // 위치 참조형 보기는 고정
      if (!choices.includes(String(step.answer ?? ""))) return;
      targets.push({ step, choices });
    });
  });
  if (!targets.length) return out;
  const rng = seededRandom(hash32(`escape-choice-spread:${seed}`));
  const maxSlots = Math.min(4, Math.max(...targets.map((t) => t.choices.length)));
  const positions = balancedChoicePositions(targets.length, maxSlots, rng, 4);
  targets.forEach(({ step, choices }, n) => {
    const answer = String(step.answer ?? "");
    const shuffled = shuffleEscapeChoices(choices, rng);
    const target = Math.min(positions[n], shuffled.length - 1);
    const ai = shuffled.indexOf(answer);
    if (ai >= 0 && ai !== target) [shuffled[ai], shuffled[target]] = [shuffled[target], shuffled[ai]];
    step.choices = shuffled;
  });
  out.forEach((q) => {
    if (!q || typeof q !== "object") return;
    if (Array.isArray(q.steps) && q.steps.length) q.choices = q.steps[0]?.choices || q.choices || [];
  });
  return out;
}

/** 저장된 선택을 실제 문항(정답 포함) 25개로 편다 — 미션 하나씩. */
export function resolveEscapeQuestionSet(pool, selection, tierCounts = DEFAULT_TIER_COUNTS, seed = 1) {
  const { counts } = normalizeTierCounts(tierCounts);
  const byKey = new Map((pool || []).map((item) => [item.key, item]));
  const buckets = { easy: [], normal: [], boss: [] };
  for (const item of selection || []) {
    const question = byKey.get(item.key);
    if (!question) continue;
    buckets[item.tier]?.push(question);
  }

  const used = new Set();
  // 1) 주최자가 고른 문항 중 같은 종류 → 2) 문제은행에서 seed로 정한 같은 종류 → 3) 고른 문항 아무거나 → 4) 문제은행 아무거나
  const take = (tier, kind, salt) => {
    const bucket = buckets[tier] || [];
    const bucketIndex = bucket.findIndex((item) => !used.has(item.key) && item.kind === kind);
    if (bucketIndex >= 0) {
      const [item] = bucket.splice(bucketIndex, 1);
      used.add(item.key);
      return { item, kind };
    }
    const fromPool = pickFromPool(pool, { tier, kind, used, seed, salt });
    if (fromPool) return { item: fromPool, kind };
    const fallbackIndex = bucket.findIndex((item) => !used.has(item.key));
    if (fallbackIndex >= 0) {
      const [item] = bucket.splice(fallbackIndex, 1);
      used.add(item.key);
      return { item, kind: item.kind || kind };
    }
    for (const other of MISSION_KINDS) {
      const any = pickFromPool(pool, { tier, kind: other, used, seed, salt });
      if (any) return { item: any, kind: other };
    }
    return null;
  };

  const specOf = (item, kind, tier) => {
    const step = stepFromItem(item, kind);
    return {
      key: item.key,
      tier,
      kind: step.kind,
      need: 1,
      steps: [step],
      prompt: step.prompt,
      prompt_en: step.prompt_en,
      choices: step.choices,
      tokens: step.tokens,
      answer: step.answer,
      game_type: step.game_type,
      explanation: step.explanation,
    };
  };

  const out = [];

  // 일반 문 — 등급 안에서 객관식·타이핑·문장 나열을 골고루.
  for (const tier of ["easy", "normal"]) {
    const kinds = planTierKinds(counts[tier], tier === "normal" ? 1 : 0);
    for (let i = 0; i < counts[tier]; i += 1) {
      const kind = kinds[i] || "choice";
      const taken = take(tier, kind, `${tier}:${i}`);
      if (taken) out.push(specOf(taken.item, taken.kind, tier));
    }
  }

  // 보스 문 — 3~5문제 연속 미션. 첫 보스 문이 3문제, 마지막이 5문제.
  for (let i = 0; i < counts.boss; i += 1) {
    const need = bossNeedAt(i);
    const pattern = bossPatternFor(need);
    const steps = [];
    for (let s = 0; s < need; s += 1) {
      const kind = pattern[s] || "choice";
      const taken = take("boss", kind, `boss:${i}:${s}`);
      if (taken) steps.push(stepFromItem(taken.item, taken.kind));
    }
    if (!steps.length) continue;
    const first = steps[0];
    out.push({
      tier: "boss",
      kind: "boss",
      need: steps.length,
      steps,
      prompt: first.prompt,
      prompt_en: first.prompt_en,
      choices: first.choices,
      tokens: first.tokens,
      answer: first.answer,
      game_type: first.game_type,
      explanation: first.explanation,
    });
  }

  // 보기 순서 셔플 + 정답 위치 균등 배치(시드 고정 → 선수·중계 같은 순서).
  return spreadEscapeQuestionSet(out, seed);
}

/**
 * 예전에 만들어진 방(문당 문항 1개)을 새 미션 형식으로 올린다.
 * 보스 문에는 같은 seed로 뽑은 추가 문제를 붙여 "연속 3~5문제"로 만든다.
 * 새 형식(steps 있음)은 그대로 돌려준다.
 */
export function hydrateDoorQuestions(questions, { pool = [], seed = 1, language = "ko" } = {}) {
  // 문 순서와 배열 위치가 1:1로 맞아야 하므로 null 자리도 그대로 둔다(문과 문항 정렬 유지).
  const list = Array.isArray(questions) ? questions : [];
  if (!list.length) return [];
  // 이미 steps 가 있어도 예전에 저장된 방(보기 순서가 문제은행 그대로 = 정답 ① 쏠림)을 위해
  // 같은 seed 로 보기 순서를 다시 맞춘다 — 선수 화면·중계가 같은 함수를 쓰므로 순서가 일치한다.
  if (list.some((question) => Array.isArray(question?.steps) && question.steps.length)) {
    return spreadEscapeQuestionSet(list, seed);
  }
  const sourcePool = pool?.length ? pool : escapePoolFor(language);
  const used = new Set(list.map((question) => question?.key).filter(Boolean));
  let bossIndex = 0;
  const hydrated = list.map((question) => {
    if (!question || question.tier !== "boss") return question;
    const need = bossNeedAt(bossIndex);
    const pattern = bossPatternFor(need);
    const steps = [normalizeStep(question)].filter(Boolean);
    // 이미 쓴 종류는 뒤로 밀어, 예전 문항이 객관식이어도 타이핑·나열이 섞이도록 한다.
    const usedKinds = new Set(steps.map((step) => step.kind));
    const extraKinds = [...pattern.filter((kind) => !usedKinds.has(kind)), ...pattern];
    for (let s = steps.length; s < need; s += 1) {
      const kind = extraKinds[s - 1] || pattern[s] || "choice";
      const item =
        pickFromPool(sourcePool, { tier: "boss", kind, used, seed, salt: `hydrate:${bossIndex}:${s}` }) ||
        pickFromPool(sourcePool, { tier: "boss", kind: "choice", used, seed, salt: `hydrate:${bossIndex}:${s}` });
      if (!item) break;
      steps.push(stepFromItem(item, kind));
    }
    bossIndex += 1;
    const first = steps[0];
    return {
      ...question,
      kind: "boss",
      need: steps.length,
      steps,
      prompt: first?.prompt ?? question.prompt,
      prompt_en: first?.prompt_en ?? question.prompt_en,
      choices: first?.choices ?? question.choices ?? [],
      answer: first?.answer ?? question.answer,
      tokens: first?.tokens ?? [],
    };
  });
  return spreadEscapeQuestionSet(hydrated, seed);
}

/* ───────────── 대회 모드: 오답 뒤 '다른 새 문제' ─────────────
 * 대결방·팀전·예선에서는 오답 뒤 같은 문제가 다시 나오면 안 된다.
 * (정답을 안 보여 줘도, 같은 문제를 반복하면 외워서 통과할 수 있다)
 * 그래서 오답이 나면 그 문의 미션을 아직 안 쓴 새 문제로 바꾼다.
 * 등급(tier) · 종류(choice/typing/order) · 보스 문제 수는 그대로 유지한다.
 * 대체 문제를 찾지 못하면 null (호출부는 그대로 둔다).
 */

export function stepSignature(step) {
  return `${String(step?.prompt ?? "").trim()}::${String(step?.answer ?? "").trim()}`;
}

export function missionSignature(question) {
  if (!question) return "";
  const steps = Array.isArray(question.steps) && question.steps.length ? question.steps : [question];
  return steps.map((step) => stepSignature(step)).join("|");
}

function pickPoolItem(pool, used, rng, filterFn) {
  const candidates = pool.filter((item) => !used.has(stepSignature(item)) && filterFn(item));
  if (!candidates.length) return null;
  const picked = candidates[Math.floor((typeof rng === "function" ? rng() : Math.random()) * candidates.length)];
  if (!picked) return null;
  used.add(stepSignature(picked));
  return picked;
}

/**
 * 오답이 난 문의 미션을 '다른 새 문제'로 바꿈 — 같은 등급·같은 종류(보스는 같은 문제 수).
 * @param {object[]} pool escapePoolFor(language)
 * @param {{ tier?: string, currentQuestion: object, usedSignatures?: Set<string>, rng?: () => number }} options
 * @returns {object|null} 새 미션 질문 (resolveEscapeQuestionSet 이 만든 문항과 같은 모양)
 */
export function buildReplacementQuestion(pool, { tier = "", currentQuestion, usedSignatures = new Set(), rng = Math.random } = {}) {
  const list = Array.isArray(pool) ? pool : [];
  const current = normalizeDoorMission(currentQuestion, tier);
  if (!list.length || !current) return null;
  const targetTier = tier || currentQuestion?.tier || "normal";
  const currentSigs = new Set(current.steps.map((step) => stepSignature(step)));
  const blocked = new Set(usedSignatures || []);
  for (const sig of currentSigs) blocked.add(sig);

  if (current.kind === "boss") {
    const need = Math.max(1, current.need || current.steps.length);
    const pattern = current.steps.map((step) => step.kind);
    const buildSteps = (used, allowAnyKind) => {
      const steps = [];
      for (let s = 0; s < need; s += 1) {
        const kind = pattern[s] || "choice";
        let item = pickPoolItem(list, used, rng, (it) => it.tier === targetTier && it.kind === kind);
        if (!item && allowAnyKind) item = pickPoolItem(list, used, rng, (it) => it.tier === targetTier);
        if (!item) break;
        steps.push(stepFromItem(item, MISSION_KINDS.includes(kind) ? kind : item.kind));
      }
      return steps;
    };
    // 1) 이번 판에서 아직 안 쓴 문제만 → 부족하면 2) 지금 문의 문제만 빼고 재사용(같은 문제는 절대 안 나오게)
    let steps = buildSteps(new Set(blocked), true);
    if (steps.length < need) {
      steps = buildSteps(new Set(currentSigs), false);
      if (steps.length < need) steps = buildSteps(new Set(currentSigs), true);
    }
    if (!steps.length) return null;
    const first = steps[0];
    const bossQuestion = {
      tier: targetTier,
      kind: "boss",
      need: steps.length,
      steps,
      prompt: first.prompt,
      prompt_en: first.prompt_en,
      choices: first.choices,
      tokens: first.tokens,
      answer: first.answer,
      game_type: first.game_type,
      explanation: first.explanation,
    };
    return spreadEscapeQuestionSet([bossQuestion], hash32(`replacement:${missionSignature(bossQuestion)}`))[0];
  }

  const kind = current.steps[0]?.kind || current.kind || "choice";
  let item = pickPoolItem(list, new Set(blocked), rng, (it) => it.tier === targetTier && it.kind === kind);
  if (!item) item = pickPoolItem(list, new Set(blocked), rng, (it) => it.tier === targetTier);
  if (!item) item = pickPoolItem(list, new Set(currentSigs), rng, (it) => it.tier === targetTier && it.kind === kind);
  if (!item) item = pickPoolItem(list, new Set(currentSigs), rng, (it) => it.tier === targetTier);
  if (!item) return null;
  const step = stepFromItem(item, kind);
  const nextQuestion = {
    key: item.key,
    tier: targetTier,
    kind: step.kind,
    need: 1,
    steps: [step],
    prompt: step.prompt,
    prompt_en: step.prompt_en,
    choices: step.choices,
    tokens: step.tokens,
    answer: step.answer,
    game_type: step.game_type,
    explanation: step.explanation,
  };
  return spreadEscapeQuestionSet([nextQuestion], hash32(`replacement:${missionSignature(nextQuestion)}`))[0];
}
