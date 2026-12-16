// 방탈출 타이핑 채점 — 뜻이 같은 다른 표현(동의 표현)도 정답으로 인정하는지 검사.
// 실행: node scripts/escape-answer-accepts.mjs
//
// 뮤즈 재검수 2회차 FAIL: 연습 D19 타이핑에서 '읽지 않아요'를 입력하면 오답 처리됐다
//  (문제: '읽다 · 현재 · 부정' → '안 읽어요'만 정답으로 인정).
import { QUESTION_BANK } from '../src/lib/questionBank.js';
import { isStepCorrect, normalizeDoorMission, stepFromItem } from '../src/lib/escapeMissions.js';

const checks = [];
const check = (name, ok, detail = '') => {
  checks.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} · ${name}${detail ? ` · ${detail}` : ''}`);
};

const item = QUESTION_BANK.find((row) => row.game_type === 'verb-typing' && row.prompt === '읽다 · 현재 · 부정');
check('문제은행에 D19 문항(읽다 · 현재 · 부정)이 있다', Boolean(item), item ? `answer=${item.answer}` : '');

if (item) {
  const mission = normalizeDoorMission({ ...stepFromItem(item, 'typing'), tier: 'normal' }, 'normal');
  const step = mission.steps[0];
  const cases = [
    ['안 읽어요', true],
    ['읽지 않아요', true],
    ['읽지않아요', true],
    ['읽지 않습니다', true],
    ['안 읽습니다', true], // 문제에 말투(해요체/습니다체)가 없어 둘 다 인정
    ['읽어요', false],
    ['안 읽었어요', false],
  ];
  for (const [input, want] of cases) {
    const got = isStepCorrect(step, input);
    check(`'${input}' → ${want ? '정답' : '오답'}`, got === want, `got=${got}`);
  }
}

// 같은 규칙을 쓰는 다른 부정 문항들도 확인한다.
const negatives = [
  ['마시다 · 현재 · 부정(지 않다)', '안 마셔요', true],
  ['앉다 · 현재 · 부정(지 않다)', '안 앉아요', true],
  ['하다 · 과거 · 부정(지 않다)', '안 했어요', true],
  ['하다 · 과거 · 부정(지 않다)', '하지 않았습니다', true],
  ['살다 · 현재 · 부정(지 않다)', '안 살아요', true],
  ['살다 · 현재 · 부정(지 않다)', '살았어요', false],
];
for (const [prompt, input, want] of negatives) {
  const row = QUESTION_BANK.find((entry) => entry.game_type === 'verb-typing' && entry.prompt === prompt);
  if (!row) {
    check(`문항 존재: ${prompt}`, false);
    continue;
  }
  const step = normalizeDoorMission({ ...stepFromItem(row, 'typing'), tier: 'normal' }, 'normal').steps[0];
  const got = isStepCorrect(step, input);
  check(`${prompt} · '${input}' → ${want ? '정답' : '오답'}`, got === want, `got=${got}`);
}

// 4지선다는 그대로 하나만 인정해야 한다(정답이 여러 개로 번지지 않게).
const choiceRow = QUESTION_BANK.find((row) => row.game_type === 'fill-blank');
if (choiceRow) {
  const step = normalizeDoorMission({ ...stepFromItem(choiceRow, 'choice'), tier: 'easy' }, 'easy').steps[0];
  check('4지선다는 정답 하나만 인정', isStepCorrect(step, step.answer) && !isStepCorrect(step, step.choices.find((c) => c !== step.answer)));
}

const failed = checks.filter((row) => !row.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} PASS`);
if (failed.length) process.exit(1);
