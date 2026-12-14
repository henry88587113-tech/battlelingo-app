// 방탈출 문항 데이터 점검 — 문마다 "정답이 정말 고를 수 있는 상태인가"를 본다.
// 실행: node scripts/escape-door-data-check.mjs [seeds]
import { escapePoolFor, autoEscapeSelection, resolveEscapeQuestionSet } from "../src/lib/escapePool.js";
import { buildEscapeMap, attachQuestionsToDoors, DEFAULT_TIER_COUNTS } from "../src/lib/escapeRoom.js";
import { normalizeDoorMission, isStepCorrect } from "../src/lib/escapeMissions.js";

const SEEDS = Number(process.argv[2] || 30);
const problems = [];
const stats = { doors: 0, choice: 0, typing: 0, order: 0, boss: 0 };

for (const language of ["ko", "en"]) {
  const pool = escapePoolFor(language);
  for (let seed = 1; seed <= SEEDS; seed += 1) {
    const map = buildEscapeMap(seed * 13 + 5, DEFAULT_TIER_COUNTS);
    const selection = autoEscapeSelection(pool, DEFAULT_TIER_COUNTS, seed);
    const resolved = resolveEscapeQuestionSet(pool, selection, DEFAULT_TIER_COUNTS, seed);
    const questions = attachQuestionsToDoors(map, resolved);
    map.doors.forEach((door, index) => {
      stats.doors += 1;
      const question = questions[index];
      const mission = normalizeDoorMission(question, door.tier);
      if (!mission) {
        problems.push({ language, seed, door: door.id, why: "no mission" });
        return;
      }
      stats[mission.kind === "boss" ? "boss" : mission.steps[0].kind] += 1;
      mission.steps.forEach((step, stepIndex) => {
        if (!step) {
          problems.push({ language, seed, door: door.id, why: `step ${stepIndex} null` });
          return;
        }
        if (step.kind === "choice") {
          if (!step.choices.includes(step.answer)) {
            problems.push({ language, seed, door: door.id, step: stepIndex, why: "choice answer not in choices", answer: step.answer, choices: step.choices });
          }
          if (!isStepCorrect(step, step.answer)) {
            problems.push({ language, seed, door: door.id, step: stepIndex, why: "choice grading fails for its own answer" });
          }
        } else if (step.kind === "order") {
          const tokens = step.tokens || [];
          if (tokens.length < 2) {
            problems.push({ language, seed, door: door.id, step: stepIndex, why: `order tokens ${tokens.length}` });
          }
          if (!isStepCorrect(step, tokens.join(" "))) {
            problems.push({ language, seed, door: door.id, step: stepIndex, why: "order grading fails for token order", tokens, answer: step.answer });
          }
        } else {
          if (!String(step.answer || "").trim()) {
            problems.push({ language, seed, door: door.id, step: stepIndex, why: "typing empty answer" });
          }
          if (!isStepCorrect(step, step.answer)) {
            problems.push({ language, seed, door: door.id, step: stepIndex, why: "typing grading fails for its own answer" });
          }
        }
      });
    });
  }
}
console.log(JSON.stringify({ seeds: SEEDS, stats, problems: problems.length, first: problems.slice(0, 8) }, null, 2));
