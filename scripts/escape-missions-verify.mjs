// 방탈출 미션(타이핑·문장 나열·보스 미션) 검증 — 실행: node scripts/escape-missions-verify.mjs [seeds]
//
// 확인 항목
//  1) 어떤 seed·난이도 배분에서도 문 25개가 모두 채워지고, 등급별 수량이 맞는다.
//  2) 일반 문에 ⌨️ 타이핑·🧩 문장 나열이 최소 1개씩 섞이고, 나머지는 4지선다.
//  3) 보스 문은 3~5문제 연속 미션이고, 문제 종류가 섞여 있다.
//  4) 채점이 명확하다 — 4지선다는 정답이 보기에 정확히 1개, 문장 나열은 칩을 정답 순서로
//     놓았을 때만 정답, 타이핑은 정답과 같을 때만 정답(한글은 띄어쓰기 허용).
//  5) 한국어 방에는 한국어 문항, 영어 방에는 영어 문항만 나온다.
//  6) 같은 seed면 같은 구성(공정성), 다른 seed면 다른 구성.
import {
  ESCAPE_DOORS,
  buildEscapeMap,
  attachQuestionsToDoors,
  validateEscapeMap,
} from "../src/lib/escapeRoom.js";
import {
  escapePoolFor,
  autoEscapeSelection,
  resolveEscapeQuestionSet,
  hydrateDoorQuestions,
} from "../src/lib/escapePool.js";
import {
  isStepCorrect,
  normalizeDoorMission,
  shuffledTokens,
  bossNeedAt,
} from "../src/lib/escapeMissions.js";

const SEEDS = Number(process.argv[2] || 25);
const PRESETS = [
  { easy: 12, normal: 10, boss: 3 },
  { easy: 15, normal: 8, boss: 2 },
  { easy: 9, normal: 11, boss: 5 },
];

const problems = [];
const stats = {
  runs: 0,
  kinds: { choice: 0, typing: 0, order: 0, boss: 0 },
  bossNeeds: {},
  typingKindsByTier: {},
};

const hasHangul = (text) => /[가-힣]/.test(String(text || ""));
const loose = (text) => String(text ?? "").replace(/\s+/g, " ").trim();

function checkQuestion(question, tier, lang, seed, label) {
  const mission = normalizeDoorMission(question, tier);
  if (!mission) {
    problems.push(`${label}: 미션 없음`);
    return;
  }
  stats.kinds[mission.kind] = (stats.kinds[mission.kind] || 0) + 1;
  if (mission.kind === "boss") stats.bossNeeds[mission.need] = (stats.bossNeeds[mission.need] || 0) + 1;

  for (const [index, step] of mission.steps.entries()) {
    const where = `${label}/${seed}/door${question.doorId || "?"}/${tier}/step${index + 1}/${step.kind}`;
    if (!step.answer) problems.push(`${where}: 정답 없음`);
    if (!step.prompt && step.kind !== "order") problems.push(`${where}: 문제 문장 없음`);
    if (/\s{2,}/.test(step.answer) || step.answer !== step.answer.trim()) problems.push(`${where}: 정답 공백 이상`);

    if (lang === "ko" && step.kind !== "choice" && !hasHangul(step.answer) && !hasHangul(step.prompt)) {
      problems.push(`${where}: 한국어 방에 한국어가 아님(${step.answer})`);
    }
    if (lang === "en" && hasHangul(step.answer)) problems.push(`${where}: 영어 방 정답에 한글(${step.answer})`);
    if (lang === "en" && step.kind !== "choice" && hasHangul(step.prompt)) {
      problems.push(`${where}: 영어 방 문제에 한글(${step.prompt})`);
    }

    if (step.kind === "choice") {
      if (step.choices.length < 3) problems.push(`${where}: 보기 부족`);
      if (new Set(step.choices).size !== step.choices.length) problems.push(`${where}: 보기 중복`);
      const hits = step.choices.filter((choice) => choice === step.answer);
      if (hits.length !== 1) problems.push(`${where}: 정답이 보기에 ${hits.length}개`);
      // 정답만 맞고 오답은 틀려야 한다
      for (const choice of step.choices) {
        const expected = choice === step.answer;
        if (isStepCorrect(step, choice) !== expected) problems.push(`${where}: 채점 오류(${choice})`);
      }
    }

    if (step.kind === "typing") {
      if (!isStepCorrect(step, step.answer)) problems.push(`${where}: 정답 입력이 채점 실패`);
      if (!isStepCorrect(step, ` ${step.answer} `)) problems.push(`${where}: 앞뒤 공백 미허용`);
      if (isStepCorrect(step, `${step.answer}x`)) problems.push(`${where}: 오답이 정답 처리`);
      if (isStepCorrect(step, "")) problems.push(`${where}: 빈 입력이 정답 처리`);
      if (hasHangul(step.answer) && !isStepCorrect(step, step.answer.replace(/ /g, ""))) {
        problems.push(`${where}: 한글 띄어쓰기 미허용`);
      }
    }

    if (step.kind === "order") {
      const tokens = step.tokens || [];
      if (tokens.length < 3) problems.push(`${where}: 칩 부족`);
      if (loose(tokens.join(" ")) !== loose(step.answer)) problems.push(`${where}: 칩 순서≠정답`);
      if (!isStepCorrect(step, tokens.join(" "))) problems.push(`${where}: 정답 조립이 채점 실패`);
      const wrong = [...tokens];
      [wrong[0], wrong[1]] = [wrong[1], wrong[0]];
      if (loose(wrong.join(" ")) !== loose(tokens.join(" ")) && isStepCorrect(step, wrong.join(" "))) {
        problems.push(`${where}: 순서가 틀렸는데 정답 처리`);
      }
      const chips = shuffledTokens(step);
      if (chips.length !== tokens.length) problems.push(`${where}: 칩 개수 불일치`);
      if (chips.join("|") === tokens.join("|")) problems.push(`${where}: 칩이 정답 순서 그대로`);
      if (chips.slice().sort().join("|") !== tokens.slice().sort().join("|")) problems.push(`${where}: 칩 구성 불일치`);
    }
  }
}

for (const lang of ["ko", "en"]) {
  const pool = escapePoolFor(lang);
  for (const counts of PRESETS) {
    for (let seed = 1; seed <= SEEDS; seed += 1) {
      stats.runs += 1;
      const map = buildEscapeMap(seed * 7919 + (lang === "en" ? 13 : 3), counts);
      const check = validateEscapeMap(map);
      if (!check.ok) problems.push(`map/${seed}/${JSON.stringify(counts)}: ${check.errors[0]}`);
      const selection = autoEscapeSelection(pool, counts, seed * 7919 + (lang === "en" ? 13 : 3));
      const resolved = resolveEscapeQuestionSet(pool, selection, counts, seed * 7919 + (lang === "en" ? 13 : 3));
      const doors = attachQuestionsToDoors(map, resolved);
      const filled = doors.filter(Boolean);
      if (filled.length !== ESCAPE_DOORS) problems.push(`doors/${lang}/${seed}: ${filled.length}/${ESCAPE_DOORS}`);

      const byTier = { easy: 0, normal: 0, boss: 0 };
      const kinds = { choice: 0, typing: 0, order: 0, boss: 0 };
      const keys = new Set();
      filled.forEach((question, index) => {
        byTier[question.tier] += 1;
        checkQuestion(question, question.tier, lang, seed, `${lang}/${JSON.stringify(counts)}`);
        const mission = normalizeDoorMission(question, question.tier);
        kinds[mission.kind] += 1;
        if (question.key) {
          if (keys.has(question.key)) problems.push(`${lang}/${seed}: 같은 문항 중복 ${question.key}`);
          keys.add(question.key);
        }
        // 보스 문 순서(3→4→5) 확인
        if (question.tier === "boss") {
          const bossRank = filled.slice(0, index + 1).filter((entry) => entry.tier === "boss").length - 1;
          if (mission.need !== bossNeedAt(bossRank)) {
            problems.push(`${lang}/${seed}: 보스 미션 문제 수 ${mission.need} ≠ ${bossNeedAt(bossRank)}`);
          }
        }
      });
      for (const tier of ["easy", "normal", "boss"]) {
        if (byTier[tier] !== counts[tier]) problems.push(`${lang}/${seed}: ${tier} 수량 ${byTier[tier]}≠${counts[tier]}`);
      }
      if (kinds.typing < 1) problems.push(`${lang}/${seed}: 타이핑 문 없음`);
      if (kinds.order < 1) problems.push(`${lang}/${seed}: 문장 나열 문 없음`);
      if (kinds.boss !== counts.boss) problems.push(`${lang}/${seed}: 보스 문 ${kinds.boss}≠${counts.boss}`);
      if (kinds.choice < 1) problems.push(`${lang}/${seed}: 4지선다 문 없음`);
      // 보스 미션은 종류가 섞여야 한다
      for (const question of filled.filter((entry) => entry.tier === "boss")) {
        const mission = normalizeDoorMission(question, "boss");
        const stepKinds = new Set(mission.steps.map((step) => step.kind));
        if (mission.need >= 3 && stepKinds.size < 3) problems.push(`${lang}/${seed}: 보스 미션 종류 빈약 ${[...stepKinds]}`);
      }
    }
  }
}

// 같은 seed → 같은 구성(공정성)
const poolKo = escapePoolFor("ko");
const build = (seed) => {
  const map = buildEscapeMap(seed, { easy: 12, normal: 10, boss: 3 });
  const selection = autoEscapeSelection(poolKo, { easy: 12, normal: 10, boss: 3 }, seed);
  return attachQuestionsToDoors(map, resolveEscapeQuestionSet(poolKo, selection, { easy: 12, normal: 10, boss: 3 }, seed));
};
const signature = (doors) =>
  doors
    .map((question) => `${question.kind}:${(question.steps || []).map((step) => step.answer).join(">")}`)
    .join("|");
const sameA = build(4242);
const sameB = build(4242);
const other = build(4243);
const sameSeedSameRun = signature(sameA) === signature(sameB);
const diffSeedDiffRun = signature(sameA) !== signature(other);

// 예전 방(문항 1개짜리 저장본)을 새 미션 형식으로 올리기
const legacyDoors = sameA.map((question) => ({
  doorId: question.doorId,
  tier: question.tier,
  prompt: question.prompt,
  prompt_en: question.prompt_en,
  choices: question.choices,
  answer: question.answer,
}));
const hydrated = hydrateDoorQuestions(legacyDoors, { seed: 4242, language: "ko" });
const hydratedBoss = hydrated.filter((question) => question.tier === "boss").map((question) => question.need);
const legacyNormalUntouched = hydrated.filter((question) => question.tier !== "boss").every((question) => question.answer);
if (hydratedBoss.join("/") !== "3/4/5") problems.push(`legacy hydrate boss: ${hydratedBoss.join("/")}`);

console.log(
  JSON.stringify(
    {
      runs: stats.runs,
      problems: problems.length,
      firstProblems: problems.slice(0, 12),
      kinds: stats.kinds,
      bossNeeds: stats.bossNeeds,
      sameSeedSameRun,
      diffSeedDiffRun,
      legacyHydrateBossNeeds: hydratedBoss.join("/"),
      legacyNormalUntouched,
    },
    null,
    2,
  ),
);
if (problems.length || !sameSeedSameRun || !diffSeedDiffRun) process.exitCode = 1;
