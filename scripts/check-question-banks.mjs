// 문항 은행 전수 검증: 8종 게임 × 한국어/영어 문항이 게임이 요구하는 필드를 갖췄는지 확인한다.
import { QUESTION_BANK, TOPIK_BANK } from "../src/lib/questionBank.js";
import { ENGLISH_BANK } from "../src/lib/englishBank.js";
import { ENGLISH_BEGINNER_BANK } from "../src/lib/englishBeginnerBank.js";

const GAMES = [
  "typing",
  "sentence-order",
  "verb-typing",
  "fill-blank",
  "listening",
  "listening-dictation",
  "image-click",
  "tikkitaka",
];

const problems = [];
const stats = {};

function check(bank, label) {
  const seen = new Set();
  for (const [index, q] of bank.entries()) {
    const where = `${label}[${index}] ${q.game_type} "${String(q.prompt).slice(0, 24)}"`;
    if (!GAMES.includes(q.game_type) && q.game_type !== "topik") problems.push(`${where}: 알 수 없는 game_type`);
    if (!q.prompt) problems.push(`${where}: prompt 없음`);
    if (!q.answer) problems.push(`${where}: answer 없음`);
    if (!["beginner", "intermediate", "advanced"].includes(q.difficulty)) problems.push(`${where}: difficulty ${q.difficulty}`);
    const key = `${q.game_type}|${q.language || "ko"}|${String(q.prompt).trim()}|${String(q.answer).trim()}`;
    if (seen.has(key)) problems.push(`${where}: 중복 문항`);
    seen.add(key);
    const bucket = `${label}/${q.game_type}/${q.difficulty}`;
    stats[bucket] = (stats[bucket] || 0) + 1;

    if (["fill-blank", "listening", "tikkitaka"].includes(q.game_type)) {
      if (!Array.isArray(q.choices) || q.choices.length !== 4) problems.push(`${where}: 보기 4개 아님(${q.choices?.length})`);
      else if (!q.choices.includes(q.answer)) problems.push(`${where}: 정답이 보기에 없음`);
      if (new Set(q.choices || []).size !== (q.choices || []).length) problems.push(`${where}: 보기 중복`);
    }
    if (q.game_type === "sentence-order") {
      if (!Array.isArray(q.tokens) || q.tokens.length < 2) problems.push(`${where}: tokens 부족`);
      else if (q.tokens.join(" ").replace(/\s+/g, "") !== String(q.answer).replace(/\s+/g, "")) {
        problems.push(`${where}: tokens 조합이 정답과 다름`);
      }
    }
    if (q.game_type === "image-click") {
      if (Array.isArray(q.cards) && q.cards.length) {
        const labels = q.cards.map((card) => card?.label);
        if (!labels.includes(q.answer)) problems.push(`${where}: 정답 카드 없음`);
        if (q.cards.some((card) => !card?.emoji || !card?.label)) problems.push(`${where}: 카드 이모지/라벨 누락`);
      } else if (q.image) {
        if (!Array.isArray(q.choices) || q.choices.length !== 4) problems.push(`${where}: 그림 보기 4개 아님`);
        else if (!q.choices.includes(q.answer)) problems.push(`${where}: 그림 정답이 보기에 없음`);
      } else {
        problems.push(`${where}: cards/image 둘 다 없음`);
      }
    }
    if (q.game_type === "topik") {
      if (!Array.isArray(q.choices) || q.choices.length !== 4) problems.push(`${where}: TOPIK 보기 4개 아님`);
      if (!q.choices?.includes(q.answer)) problems.push(`${where}: TOPIK 정답이 보기에 없음`);
    }
    if (q.language === "en" && !q.prompt) problems.push(`${where}: 영어 prompt 없음`);
  }
  return seen;
}

const koSeen = check(QUESTION_BANK, "ko");
const enSeen = check(ENGLISH_BANK, "en");
const enBeginnerSeen = check(ENGLISH_BEGINNER_BANK, "en-beginner");
check(TOPIK_BANK, "ko-topik");

console.log("한국어 은행:", QUESTION_BANK.length, "문항");
console.log("영어 은행:", ENGLISH_BANK.length, "문항");
console.log("영어 초보자 은행:", ENGLISH_BEGINNER_BANK.length, "문항");
console.log("TOPIK 은행:", TOPIK_BANK.length, "문항");
console.log("\n게임별 문항 수(한국어):");
for (const game of GAMES) {
  const rows = QUESTION_BANK.filter((q) => q.game_type === game);
  const byLevel = ["beginner", "intermediate", "advanced"].map((level) => `${level[0].toUpperCase()}${level.slice(1)} ${rows.filter((q) => q.difficulty === level).length}`);
  console.log(`  ${game.padEnd(20)} ${String(rows.length).padStart(4)}  (${byLevel.join(" / ")})`);
}
console.log("\n게임별 문항 수(영어 합계):");
for (const game of GAMES) {
  const rows = ENGLISH_BANK.filter((q) => q.game_type === game);
  const beginner = ENGLISH_BEGINNER_BANK.filter((q) => q.game_type === game);
  console.log(`  ${game.padEnd(20)} ${String(rows.length + beginner.length).padStart(4)}  (기본 ${rows.length} + 초보자 ${beginner.length})`);
}
console.log("\n문제:", problems.length);
problems.slice(0, 30).forEach((row) => console.log("  -", row));
