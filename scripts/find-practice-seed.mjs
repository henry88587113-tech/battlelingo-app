// 연습 모드에서 '읽다 · 현재 · 부정' 문항이 D19(19번째 문)에 오는 시드를 찾는다.
// 실행: node scripts/find-practice-seed.mjs [찾을 문항 prompt 일부]
import { DEFAULT_TIER_COUNTS, buildEscapeMap, attachQuestionsToDoors } from '../src/lib/escapeRoom.js';
import { autoEscapeSelection, escapePoolFor, resolveEscapeQuestionSet } from '../src/lib/escapePool.js';

const needle = process.argv[2] || '읽다 · 현재 · 부정';
const pool = escapePoolFor('ko');
const found = [];
for (let seed = 1000; seed < 4000 && found.length < 5; seed += 1) {
  const counts = DEFAULT_TIER_COUNTS;
  const map = buildEscapeMap(seed, counts);
  const selection = autoEscapeSelection(pool, counts, seed);
  const resolved = resolveEscapeQuestionSet(pool, selection, counts, seed);
  const questions = attachQuestionsToDoors(map, resolved);
  const index = questions.findIndex((q) => q && (q.prompt || '').includes(needle));
  if (index >= 0) found.push({ seed, door: map.doors[index]?.id, doorIndex: index, kind: questions[index].kind, prompt: questions[index].prompt, answer: questions[index].answer });
}
console.log(JSON.stringify(found, null, 2));
