import { DEFAULT_TIER_COUNTS, buildEscapeMap, attachQuestionsToDoors } from '../src/lib/escapeRoom.js';
import { autoEscapeSelection, escapePoolFor, resolveEscapeQuestionSet } from '../src/lib/escapePool.js';
const pool = escapePoolFor('ko');
const out = [];
for (let seed = 1000; seed < 30000 && out.length < 3; seed += 1) {
  const map = buildEscapeMap(seed, DEFAULT_TIER_COUNTS);
  const selection = autoEscapeSelection(pool, DEFAULT_TIER_COUNTS, seed);
  const resolved = resolveEscapeQuestionSet(pool, selection, DEFAULT_TIER_COUNTS, seed);
  const questions = attachQuestionsToDoors(map, resolved);
  const index = questions.findIndex((q) => q && (q.prompt || '').includes('읽다 · 현재 · 부정'));
  if (index === 18) out.push({ seed, door: map.doors[index]?.id, kind: questions[index].kind, answer: questions[index].answer });
}
console.log(JSON.stringify(out));
