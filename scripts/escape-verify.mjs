// 25문항 방탈출 엔진 검증 — 미로·문 배치·문항 배분·순위.
// 실행: node scripts/escape-verify.mjs [seeds]
import {
  ESCAPE_DOORS,
  DEFAULT_TIER_COUNTS,
  buildEscapeMap,
  validateEscapeMap,
  escapeMapSignature,
  rankEscapePlayers,
  formatEscapeTime,
  normalizeTierCounts,
} from "../src/lib/escapeRoom.js";
import {
  escapePoolFor,
  escapePoolStats,
  autoEscapeSelection,
  escapeSelectionStatus,
  resolveEscapeQuestionSet,
  packEscapeSelection,
  unpackEscapeSelection,
} from "../src/lib/escapePool.js";

const SEEDS = Number(process.argv[2] || 120);
const failures = [];
let doorTotal = 0;
const tierTotals = { easy: 0, normal: 0, boss: 0 };
const savingByTier = { easy: [], normal: [], boss: [] };

for (let seed = 1; seed <= SEEDS; seed += 1) {
  const map = buildEscapeMap(seed, DEFAULT_TIER_COUNTS);
  const check = validateEscapeMap(map);
  if (!check.ok) failures.push({ seed, errors: check.errors.slice(0, 4) });
  doorTotal += map.doors.length;
  for (const door of map.doors) {
    tierTotals[door.tier] += 1;
    savingByTier[door.tier].push(door.saving);
  }
}

const avg = (list) => (list.length ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10 : 0);
console.log(
  JSON.stringify(
    {
      seeds: SEEDS,
      failures: failures.length,
      firstFailures: failures.slice(0, 5),
      avgDoors: Math.round((doorTotal / SEEDS) * 10) / 10,
      tiers: tierTotals,
      avgSaving: Object.fromEntries(Object.entries(savingByTier).map(([k, v]) => [k, avg(v)])),
    },
    null,
    2,
  ),
);

// 같은 seed → 같은 미로(공정성)
const a = buildEscapeMap(7);
const b = buildEscapeMap(7);
const c = buildEscapeMap(8);
console.log("sameSeedSameMap", escapeMapSignature(a) === escapeMapSignature(b), "diffSeedDiffMap", escapeMapSignature(a) !== escapeMapSignature(c));

// 문항 풀
for (const language of ["ko", "en"]) {
  const pool = escapePoolFor(language);
  const stats = escapePoolStats(language);
  const selection = autoEscapeSelection(pool, DEFAULT_TIER_COUNTS, 7);
  const status = escapeSelectionStatus(pool, selection);
  const packed = packEscapeSelection(selection);
  const unpacked = unpackEscapeSelection(packed);
  const questionSet = resolveEscapeQuestionSet(pool, unpacked);
  const answerInChoices = questionSet.every((q) => q.choices.includes(q.answer));
  const unique = new Set(questionSet.map((q) => q.key)).size === questionSet.length;
  console.log(
    JSON.stringify({
      language,
      pool: pool.length,
      stats,
      autoComplete: status.complete,
      picked: status.picked,
      resolved: questionSet.length,
      answerInChoices,
      unique,
      sample: questionSet[0] && { tier: questionSet[0].tier, prompt: questionSet[0].prompt, answer: questionSet[0].answer },
    }),
  );
}

// 순위 규칙
const ranked = rankEscapePlayers({
  u1: { name: "가", doors: 25, escapedMs: 125000, penalties: 2 },
  u2: { name: "나", doors: 25, escapedMs: 121400, penalties: 0 },
  u3: { name: "다", doors: 18, penalties: 1 },
  u4: { name: "라", doors: 20, penalties: 0 },
});
console.log(
  "ranking",
  ranked.map((p) => `${p.rank}:${p.name}:${p.doors}:${p.escaped ? formatEscapeTime(p.escapedMs) : "-"}`).join(" "),
);
console.log("tierCountsCheck", JSON.stringify(normalizeTierCounts({ easy: 12, normal: 10, boss: 3 })));
console.log("doorCount", ESCAPE_DOORS);
