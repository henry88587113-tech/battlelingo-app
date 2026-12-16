// 방탈출 미션 — 일반 문(4지선다·타이핑·문장 나열)과 보스 문(연속 3~5개 맞추기).
//
// 한 문(door)은 mission 하나를 갖는다.
//   일반 문: steps 1개 (kind: choice | typing | order)
//   보스 문: steps 3~5개 (kind: boss, need: 3~5) — 연속으로 모두 맞혀야 문이 열린다.
// 저장 형태는 방(room) 레코드의 questionSet 이고, 예전에 만들어진 방(문항 1개짜리)도
// normalizeDoorMission 이 그대로 읽을 수 있게 평면 필드(prompt·choices·answer)를 함께 둔다.
import { hash32, seededRandom } from "./escapeRoom.js";

export const MISSION_KINDS = ["choice", "typing", "order"];

// 미션 배지 — 화면(캔버스 문·모달 머리)에서 같은 아이콘을 쓴다.
export const MISSION_BADGES = {
  choice: { icon: "🔒", ko: "4지선다", en: "Multiple choice" },
  typing: { icon: "⌨️", ko: "타이핑", en: "Typing" },
  order: { icon: "🧩", ko: "문장 나열", en: "Sentence order" },
  boss: { icon: "👑", ko: "보스 미션", en: "Boss mission" },
};

// 보스 문은 지름길에 놓인 만큼 한 번에 3~5문제를 연속으로 요구한다(1·2·3번째 보스 문 순서).
export const BOSS_NEEDS = [3, 4, 5];

// 보스 미션 문제 구성 — 타이핑·객관식·문장 나열을 번갈아 섞어 지루하지 않게.
export const BOSS_PATTERNS = {
  3: ["typing", "choice", "order"],
  4: ["typing", "choice", "order", "choice"],
  5: ["typing", "choice", "order", "choice", "typing"],
};

export function bossNeedAt(index) {
  const safe = Math.max(0, Math.round(Number(index) || 0));
  return BOSS_NEEDS[Math.min(safe, BOSS_NEEDS.length - 1)];
}

export function bossPatternFor(need) {
  const value = Math.max(1, Math.round(Number(need) || 1));
  const base = BOSS_PATTERNS[value] || Array.from({ length: value }, (_, i) => MISSION_KINDS[i % MISSION_KINDS.length]);
  return base.slice(0, value);
}

/**
 * 일반 문 한 등급(easy/normal) 안에서 미션 종류를 골고루 배치한다.
 *  - 객관식 위주 + 타이핑 2~3문 + 문장 나열 2~3문(등급 문 수에 따라).
 *  - 결과는 등급 안에서 문 순서대로 쓰인다(가까운 문부터).
 */
export function planTierKinds(count) {
  const total = Math.max(0, Math.round(Number(count) || 0));
  if (!total) return [];
  const kinds = Array(total).fill("choice");
  if (total === 1) return ["typing"];
  const typingCount = Math.min(Math.max(1, Math.round(total * 0.18)), Math.max(1, Math.floor(total / 3)));
  const orderCount = Math.min(Math.max(1, Math.round(total * 0.18)), Math.max(1, Math.floor(total / 3)));

  const place = (kind, n) => {
    const step = total / n;
    for (let i = 0; i < n; i += 1) {
      let index = Math.min(total - 1, Math.floor(i * step + step / 2));
      let guard = 0;
      while (kinds[index] !== "choice" && guard < total) {
        index = (index + 1) % total;
        guard += 1;
      }
      if (kinds[index] === "choice") kinds[index] = kind;
    }
  };
  place("typing", typingCount);
  place("order", orderCount);
  return kinds;
}

/* ------------------------------ 문제 → 미션 ------------------------------ */

export function stepFromItem(item, kind) {
  if (!item) return null;
  const missionKind = MISSION_KINDS.includes(kind) ? kind : MISSION_KINDS.includes(item.kind) ? item.kind : "choice";
  const tokens = Array.isArray(item.tokens) ? item.tokens.map((token) => String(token)) : [];
  return {
    kind: missionKind,
    prompt: String(item.prompt ?? ""),
    prompt_en: String(item.prompt_en ?? ""),
    choices: missionKind === "choice" ? (item.choices || []).map((choice) => String(choice)) : [],
    tokens: missionKind === "order" ? (tokens.length ? tokens : String(item.answer ?? "").split(" ").filter(Boolean)) : [],
    answer: String(item.answer ?? ""),
    // 같은 뜻으로 쓸 수 있는 다른 답(예: '안 읽어요' ↔ '읽지 않아요').
    accepts: Array.isArray(item.accepts) ? item.accepts.map((value) => String(value ?? "")).filter(Boolean) : [],
    explanation: String(item.explanation ?? ""),
    game_type: String(item.game_type ?? ""),
  };
}

// 예전 저장본(평면 문항)도 같은 모양으로 읽는다.
export function normalizeStep(raw) {
  if (!raw) return null;
  const tokens = Array.isArray(raw.tokens) ? raw.tokens.map((token) => String(token)) : [];
  const choices = Array.isArray(raw.choices) ? raw.choices.map((choice) => String(choice)) : [];
  const answer = String(raw.answer ?? "");
  const kind = MISSION_KINDS.includes(raw.kind)
    ? raw.kind
    : tokens.length
      ? "order"
      : choices.length >= 2
        ? "choice"
        : "typing";
  return {
    kind,
    prompt: String(raw.prompt ?? ""),
    prompt_en: String(raw.prompt_en ?? raw.hint ?? ""),
    choices,
    tokens: kind === "order" ? (tokens.length ? tokens : answer.split(" ").filter(Boolean)) : [],
    answer,
    accepts: Array.isArray(raw.accepts) ? raw.accepts.map((value) => String(value ?? "")).filter(Boolean) : [],
    explanation: String(raw.explanation ?? raw.hint ?? ""),
    game_type: String(raw.game_type ?? ""),
  };
}

/** 문 하나의 미션 — 일반 문이면 steps 1개, 보스 문이면 need 개. */
export function normalizeDoorMission(question, tier = "") {
  if (!question) return null;
  const stepList = Array.isArray(question.steps) && question.steps.length
    ? question.steps.map(normalizeStep).filter(Boolean)
    : [normalizeStep(question)].filter(Boolean);
  if (!stepList.length) return null;
  const isBoss = question.kind === "boss" || tier === "boss" || question.tier === "boss";
  if (!isBoss) {
    return { kind: stepList[0].kind, need: 1, steps: stepList.slice(0, 1) };
  }
  const need = Math.max(1, Math.min(stepList.length, Math.round(Number(question.need) || stepList.length)));
  return { kind: "boss", need, steps: stepList.slice(0, need) };
}

export function missionKindOf(question, tier = "") {
  const mission = normalizeDoorMission(question, tier);
  return mission ? mission.kind : "choice";
}

/** HUD·설정 화면에 보여 줄 미션 구성 요약(남은 문 기준). */
export function missionSummary(entries) {
  const out = { choice: 0, typing: 0, order: 0, boss: 0 };
  for (const entry of entries || []) {
    const kind = entry?.kind || "choice";
    if (kind in out) out[kind] += 1;
    else out.choice += 1;
  }
  return out;
}

/* ------------------------------ 채점 ------------------------------ */

// 비교용 정규화: 앞뒤 공백·연속 공백·마지막 문장부호·대소문자를 무시한다.
export function normalizeTyped(text) {
  return String(text ?? "")
    .normalize("NFC")
    .replace(/\u00a0/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[.!?。！？]+$/g, "")
    .toLowerCase();
}

const squeeze = (text) => text.replace(/\s+/g, "");

/**
 * 미션 문제 하나를 채점한다.
 * - choice: 고른 보기가 정답과 같은지
 * - typing: 정답과 같은지(한글은 띄어쓰기 실수 허용, 영문은 단어 경계 유지)
 * - order: 단어 칩을 정답 순서대로 조립했는지
 */
export function isStepCorrect(step, input) {
  if (!step) return false;
  if (step.kind === "choice") return String(input ?? "") === String(step.answer ?? "");
  const given = normalizeTyped(input);
  if (!given) return false;
  // 정답 하나만 인정하지 않는다 — 뜻이 같은 다른 표현(동의 표현)도 함께 본다.
  //   예) '읽다 · 현재 · 부정' → '안 읽어요' / '읽지 않아요'
  const expected = step.kind === "order"
    ? [step.answer || (step.tokens || []).join(" "), ...(step.accepts || [])]
    : [step.answer, ...(step.accepts || [])];
  for (const candidate of expected) {
    const answer = normalizeTyped(candidate);
    if (!answer) continue;
    if (given === answer) return true;
    // 한글 답은 띄어쓰기를 달리 써도 정답으로 인정한다(모바일 입력 배려).
    if (/[가-힣]/.test(answer) && squeeze(given) === squeeze(answer)) return true;
  }
  return false;
}

/** 문장 나열 칩 — 같은 문제는 항상 같은 순서로 섞는다(참가자 공정성). */
export function shuffledTokens(step) {
  const tokens = (step?.tokens || []).filter((token) => String(token).length);
  if (tokens.length < 2) return [...tokens];
  const rng = seededRandom(hash32(`escape-order:${step.answer || tokens.join(" ")}`));
  const out = [...tokens];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  // 이미 정답 순서면 한 칸 돌려 섞는다.
  if (out.every((token, index) => token === tokens[index])) {
    out.push(out.shift());
  }
  return out;
}

/** 타이핑 미션에서 "그대로 입력" 대상과 "안내문"을 구분한다. */
export function typingIsCopy(step) {
  if (!step) return false;
  return Boolean(step.prompt) && normalizeTyped(step.prompt) === normalizeTyped(step.answer);
}

export function missionLabel(kind, ko = true) {
  const meta = MISSION_BADGES[kind] || MISSION_BADGES.choice;
  return `${meta.icon} ${ko ? meta.ko : meta.en}`;
}
