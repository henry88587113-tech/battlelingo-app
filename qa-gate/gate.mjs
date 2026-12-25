/**
 * gate.mjs — 배틀링고(battlelingo-app) 배포 전 자동 차단기
 *
 *   node qa-gate/gate.mjs
 *   SEEDS=300 node qa-gate/gate.mjs
 *   SKIP_MAZE=1 node qa-gate/gate.mjs
 *
 * 하나라도 ERROR 면 exit 1 → GitHub Actions 가 푸시/배포를 막는다.
 * ※ 12/19 본 대회 문서(6b1656b5a577e5fc7dee2f4e)는 이 검사기가 읽지도 쓰지도 않는다.
 *    (문제은행 파일만 읽는 정적 검사 — 서버·DB 접근 없음)
 */
import {
  makeReporter, scanText, checkChoice, makeUniqueGuard, gateMazeWalls, reportAndExit,
} from './lib-gate.mjs';
import { QUESTION_BANK, TOPIK_BANK } from '../src/lib/questionBank.js';
import { ENGLISH_BANK } from '../src/lib/englishBank.js';
import { ENGLISH_BEGINNER_BANK } from '../src/lib/englishBeginnerBank.js';
import { escapePoolFor, autoEscapeSelection, resolveEscapeQuestionSet, buildReplacementQuestion, missionSignature, stepSignature } from '../src/lib/escapePool.js';
import { normalizeDoorMission } from '../src/lib/escapeMissions.js';
import { DEFAULT_TIER_COUNTS, ESCAPE_DOORS, buildEscapeMap, validateEscapeMap, escapeDoorRegionOf, ESCAPE_DOOR_REGION_COLS, ESCAPE_DOOR_REGION_ROWS } from '../src/lib/escapeRoom.js';
import {
  TEACHER_SAMPLE_CSV,
  parseTeacherText,
  teacherGameQuestions,
  teacherEscapeSpecs,
  teacherEscapeSummary,
  validateTeacherQuestion,
} from '../src/lib/teacherBankCore.js';

// 문 25개가 미로 전체에 골고루 깔렸는지 — 한쪽 구역에 몰리는 회귀를 막는다.
// 사분면(4×4 구역의 2×2)과 구역별 문 수, 문끼리 최소 간격을 본다.
function gateDoorSpread(r, { seeds, buildMap }) {
  const quadOf = (door) => {
    const region = escapeDoorRegionOf(door.x, door.y);
    const rx = region % ESCAPE_DOOR_REGION_COLS;
    const ry = Math.floor(region / ESCAPE_DOOR_REGION_COLS);
    return `${ry < ESCAPE_DOOR_REGION_ROWS / 2 ? 'n' : 's'}${rx < ESCAPE_DOOR_REGION_COLS / 2 ? 'w' : 'e'}`;
  };
  let quadMin = Infinity;
  let quadMax = 0;
  let regionMax = 0;
  let minGap = Infinity;
  for (let seed = 1; seed <= seeds; seed += 1) {
    const map = buildMap(seed);
    const quads = { nw: 0, ne: 0, sw: 0, se: 0 };
    const regions = new Map();
    for (const door of map.doors || []) {
      quads[quadOf(door)] += 1;
      const key = escapeDoorRegionOf(door.x, door.y);
      regions.set(key, (regions.get(key) || 0) + 1);
    }
    const counts = Object.values(quads);
    quadMin = Math.min(quadMin, ...counts);
    quadMax = Math.max(quadMax, ...counts);
    regionMax = Math.max(regionMax, ...regions.values());
    // 한 사분면이 비었거나(0) 절반 가까이 차면 한쪽 몰림.
    if (Math.min(...counts) === 0) r.fail(`분산 seed ${seed}`, `문이 없는 사분면: ${JSON.stringify(quads)}`);
    if (Math.max(...counts) > 12) r.fail(`분산 seed ${seed}`, `한 사분면에 문 ${Math.max(...counts)}개: ${JSON.stringify(quads)}`);
    if (Math.max(...regions.values()) > 6) r.fail(`분산 seed ${seed}`, `한 구역에 문 ${Math.max(...regions.values())}개`);
    let gap = Infinity;
    const doors = map.doors || [];
    for (let i = 0; i < doors.length; i += 1) {
      for (let j = i + 1; j < doors.length; j += 1) {
        gap = Math.min(gap, Math.abs(doors[i].x - doors[j].x) + Math.abs(doors[i].y - doors[j].y));
      }
    }
    minGap = Math.min(minGap, gap);
    if (gap < 2) r.fail(`분산 seed ${seed}`, `문끼리 너무 가까움(맨해튼 ${gap}칸)`);
  }
  return { quadMin, quadMax, regionMax, minGap };
}

const SEEDS = Number(process.env.SEEDS || 120);
const SPREAD_SEEDS = Number(process.env.SPREAD_SEEDS || 60);
const r = makeReporter('배틀링고');
const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

const GAMES = ['typing', 'sentence-order', 'verb-typing', 'fill-blank', 'listening', 'listening-dictation', 'image-click', 'tikkitaka'];
const DIFFS = ['beginner', 'intermediate', 'advanced'];

// 2026-12-25 (N2): 동사 활용 문제의 동사 ↔ 영문 힌트 기본 매핑.
// 문제 "듣다 · 과거 · 해요체" 에 힌트 "help"(돕다)가 붙는 오역을 전수 차단한다.
const KO_VERB_GLOSS = {
  가다: 'go', 가르치다: 'teach', 공부하다: 'study', 기다리다: 'wait', 누르다: 'press',
  돕다: 'help', 듣다: 'listen', 마시다: 'drink', 만나다: 'meet', 만들다: 'make',
  먹다: 'eat', 모르다: 'not know', 바쁘다: 'be busy', 배우다: 'learn', 보다: 'see',
  사다: 'buy', 살다: 'live', 쓰다: 'write', 아니다: 'not be', 앉다: 'sit',
  어렵다: 'be difficult', 오다: 'come', 웃다: 'laugh', 읽다: 'read', 있다: 'be there',
  자다: 'sleep', 크다: 'be big', 팔다: 'sell', 하다: 'do', 흐르다: 'flow',
};

function checkBank(bank, label, guard) {
  for (const q of bank) {
    const where = `${label} ${q.game_type} "${String(q.prompt || '').slice(0, 18)}"`;
    guard.id(`${q.game_type}|${q.language || 'ko'}|${norm(q.prompt)}|${norm(q.answer)}`, where);
    if (!q.game_type || (!GAMES.includes(q.game_type) && q.game_type !== 'topik')) r.fail(where, `알 수 없는 game_type: ${q.game_type}`);
    if (!DIFFS.includes(q.difficulty)) r.fail(where, `difficulty 이상: ${q.difficulty}`);
    if (!q.prompt || !norm(q.prompt)) r.fail(where, '문제 문장 없음');
    else scanText(r, `${where} 문제`, q.prompt);
    if (!q.answer || !norm(q.answer)) r.fail(where, '정답 누락');
    else scanText(r, `${where} 정답`, String(q.answer));
    if (q.explanation) scanText(r, `${where} 해설`, String(q.explanation));

    // TOPIK 듣기 대본·지문도 표기 검사 대상에 넣는다(예전에는 발문·보기·해설만 검사했다).
    if (q.game_type === 'topik') {
      if (q.passage) scanText(r, `${where} 지문`, String(q.passage));
      if (q.audio) scanText(r, `${where} 대본`, String(q.audio));
    }

    if (['fill-blank', 'listening', 'tikkitaka', 'topik'].includes(q.game_type)) {
      checkChoice(r, { where, prompt: null, options: q.choices, answer: q.answer });
    }
    if (q.game_type === 'sentence-order') {
      if (!Array.isArray(q.tokens) || q.tokens.length < 2) r.fail(where, 'tokens 부족');
      else if (norm(q.tokens.join(' ')).replace(/\s/g, '') !== norm(q.answer).replace(/\s/g, '')) {
        r.fail(where, 'tokens 조합이 정답과 다름');
      }
      // 2026-12-25 (N6): 프롬프트가 비어 "단어 칩만" 보이는 문항을 출제 전에 차단한다.
      if (!q.prompt || !norm(q.prompt)) r.fail(where, '문장 배열 프롬프트(prompt) 비어 있음');
      if (!q.prompt_en || !norm(q.prompt_en)) r.fail(where, '문장 배열 영문 힌트(prompt_en) 비어 있음');
      if ((q.tokens || []).some((token) => !String(token || '').trim())) r.fail(where, '문장 배열에 빈 단어 칩 있음');
    }
    // 2026-12-25 (N2): 한국어 동사 활용 문제 — 동사 ↔ 영문 힌트 기본 매핑 전수 대조.
    if (q.game_type === 'verb-typing' && (q.language || 'ko') === 'ko') {
      const verb = String(q.prompt || '').split('·')[0].trim();
      const gloss = String(q.prompt_en || '').split('/')[0].trim().toLowerCase();
      const expected = KO_VERB_GLOSS[verb];
      if (!expected) r.fail(where, `동사 힌트 매핑 사전에 없는 동사: "${verb}"`);
      else if (gloss !== expected) r.fail(where, `영문 힌트 오역: ${verb} → "${gloss}" (기대 "${expected}")`);
      const parts = String(q.prompt || '').split('·').map((part) => part.trim()).filter(Boolean);
      if (parts.length < 3) r.fail(where, `동사 활용 조건(동사 · 시제 · 높임/부정)이 부족: "${q.prompt}"`);
      if (!/^[^/]+\s*\/\s*[^/]+\s*\/\s*[^/]+$/.test(String(q.prompt_en || '').trim())) {
        r.fail(where, `영문 힌트 형식(동사 / 시제 / 높임): "${q.prompt_en}"`);
      }
    }
    if (q.game_type === 'image-click') {
      if (Array.isArray(q.cards) && q.cards.length) {
        const labels = q.cards.map((card) => card?.label);
        if (!labels.includes(q.answer)) r.fail(where, '정답 카드 없음');
        if (q.cards.some((card) => !card?.emoji || !card?.label)) r.fail(where, '카드 이모지/라벨 누락');
        // 문제 단어와 카드 세트가 같은 문항인지 — 문제(prompt)와 정답이 다르거나
        // 카드 라벨이 겹치면 뮤즈가 본 것처럼 "School 문제에 비행기 카드" 같은 풀 수 없는 문항이 된다.
        if (norm(q.prompt) !== norm(q.answer)) r.fail(where, `문제 단어 "${q.prompt}" ≠ 정답 "${q.answer}"`);
        if (new Set(labels).size !== labels.length) r.fail(where, `카드 라벨 중복: ${labels.join(', ')}`);
        if (q.image) r.fail(where, '카드 문항인데 그림(image)이 함께 있음');
      } else if (q.image) {
        checkChoice(r, { where, prompt: null, options: q.choices, answer: q.answer });
      } else {
        r.fail(where, 'cards/image 둘 다 없음');
      }
    }
  }
}

console.log('== 1) 한국어·TOPIK 문제은행');
const gKo = makeUniqueGuard(r, '한국어', { promptWarn: true });
checkBank(QUESTION_BANK, '한국어', gKo);
checkBank(TOPIK_BANK, 'TOPIK', gKo);
console.log(`   한국어 ${QUESTION_BANK.length} · TOPIK ${TOPIK_BANK.length}`);

console.log('== 2) 영어 문제은행(기본·초보자)');
const gEn = makeUniqueGuard(r, '영어', { promptWarn: true });
checkBank(ENGLISH_BANK, '영어', gEn);
checkBank(ENGLISH_BEGINNER_BANK, '영어초보자', gEn);
console.log(`   영어 ${ENGLISH_BANK.length} · 초보자 ${ENGLISH_BEGINNER_BANK.length}`);

console.log('== 3) 방탈출 문항 풀(한국어·영어) — 문 등급별 정답 1개');
for (const language of ['ko', 'en']) {
  const pool = escapePoolFor(language);
  for (const item of pool) {
    const where = `풀 ${language} ${item.key}`;
    if (!item.prompt || !norm(item.prompt)) r.fail(where, '문제 문장 없음');
    if (!item.answer || !norm(item.answer)) r.fail(where, '정답 누락');
    if (item.kind === 'choice') {
      if (!Array.isArray(item.choices) || !item.choices.length) r.fail(where, '객관식인데 보기 없음');
      else {
        const normed = item.choices.map(norm);
        if (new Set(normed).size !== normed.length) r.fail(where, '보기 중복');
        if (normed.filter((o) => o === norm(item.answer)).length !== 1) r.fail(where, '정답이 보기에 정확히 1개가 아님');
      }
    }
    if (item.kind === 'order') {
      const tokens = item.tokens || [];
      if (tokens.length < 2) r.fail(where, '문장 나열 칩 부족');
      else if (norm(tokens.join(' ')).replace(/\s/g, '') !== norm(item.answer).replace(/\s/g, '')) {
        r.fail(where, '칩 조합이 정답과 다름');
      }
    }
  }
  const counts = DEFAULT_TIER_COUNTS;
  const selection = autoEscapeSelection(pool, counts, 7);
  const set = resolveEscapeQuestionSet(pool, selection, counts, 7);
  if (set.length !== ESCAPE_DOORS) r.fail(`풀 ${language}`, `한 판 문항 ${set.length} ≠ ${ESCAPE_DOORS}`);
  set.forEach((q, i) => {
    if (!q.answer) r.fail(`한판 ${language}[${i}]`, '정답 누락');
    if (q.kind === 'choice' && q.choices.length && !q.choices.map(norm).includes(norm(q.answer))) {
      r.fail(`한판 ${language}[${i}]`, '정답이 보기에 없음');
    }
  });
  console.log(`   ${language}: 풀 ${pool.length}문항 · 한 판 ${set.length}문`);
}

// 방탈출 전 문항의 "보기"를 화면에서 읽는 그대로 비교한다 — 앞뒤 공백·문장부호·대소문자·
// 전각/반각(NFKC)이 달라도 같은 글자면 중복으로 본다(예: '예요' / '예요.' / '예요 ').
const choiceKey = (value) =>
  String(value ?? '')
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.!?。！？~]+$/g, '')
    .toLowerCase();

// 문장 끝 높임말 — 복사 타이핑 안내가 "존댓말 어미까지"라고 말하므로 반말 문장은 어긋난다.
const POLITE_END = /(니다|십시오|하세요|으세요|세요|어요|아요|해요|예요|이에요|까요|나요|지요|네요)$/;
const PLAIN_END = /(다|라|자|냐|니|구나|더라)$/;
const bareEnding = (text) =>
  String(text ?? '')
    .normalize('NFC')
    .trim()
    .replace(/[.!?。！？"'”’)]+$/g, '')
    .replace(/\s+/g, ' ');

function gateEscapeChoiceDuplicates(r, language, rows, label) {
  let choiceRows = 0;
  for (const [index, raw] of rows.entries()) {
    const options = Array.isArray(raw?.choices) ? raw.choices : null;
    if (!options || !options.length) continue;
    choiceRows += 1;
    const where = `${label} ${raw?.game_type || ''} #${index} "${String(raw?.prompt || '').slice(0, 24)}"`;
    const keys = options.map(choiceKey);
    if (keys.some((key) => !key)) r.fail(where, '빈 보기');
    const dupes = keys.filter((key, i) => keys.indexOf(key) !== i);
    if (dupes.length) r.fail(where, `보기 중복(화면에서 같은 글자): ${JSON.stringify(options).slice(0, 90)}`);
    const answerHits = keys.filter((key) => key === choiceKey(raw?.answer)).length;
    if (answerHits !== 1) r.fail(where, `정답이 보기에 ${answerHits}개: "${raw?.answer}"`);
  }
  console.log(`   ${language}: 보기 있는 문항 ${choiceRows}건 · 보기 중복 ${choiceRows ? '검사 완료' : '없음'}`);
}

console.log('== 3b) 방탈출 문제은행 전수 — 보기 중복·복사 타이핑 높임말');
// 원본 문제은행 기준으로 검사한다(풀은 중복을 걸러 내므로 원본에서 중복이 숨어 있으면 못 잡는다).
const ESCAPE_SOURCE = {
  ko: QUESTION_BANK,
  en: [...ENGLISH_BANK, ...ENGLISH_BEGINNER_BANK],
};
const TYPING_GAME_TYPES = ['typing', 'verb-typing'];
for (const language of ['ko', 'en']) {
  gateEscapeChoiceDuplicates(r, language, ESCAPE_SOURCE[language], `원본 ${language}`);
  const copyTyping = ESCAPE_SOURCE[language].filter((raw) => {
    if (!TYPING_GAME_TYPES.includes(raw?.game_type)) return false;
    const answer = String(raw.answer ?? '').trim();
    return Boolean(answer) && norm(raw.prompt) === norm(answer);
  });
  if (language === 'ko') {
    let plain = 0;
    for (const raw of copyTyping) {
      const ending = bareEnding(raw.answer);
      if (POLITE_END.test(ending)) continue;
      if (!PLAIN_END.test(ending)) continue;
      plain += 1;
      r.fail(
        `복사 타이핑 "${String(raw.prompt).slice(0, 24)}"`,
        `안내문은 존댓말(어요/습니다)까지 그대로 입력하라고 하는데 정답이 반말입니다: "${ending.slice(-12)}"`,
      );
    }
    console.log(`   ko: 그대로 입력하는 타이핑 ${copyTyping.length}건 · 반말 종결 위반 ${plain}건`);
  }
}

// 한 판(문 25개)에 실제로 붙는 문항도 시드별로 전수 확인 — 풀에서 정상이어도 조립 과정에서
// 같은 보기가 두 번 들어가면 화면에서 중복으로 보인다.
const SET_SEEDS = Number(process.env.SET_SEEDS || 60);
console.log(`== 3c) 한 판 문항 조립 보기 중복 (시드 ${SET_SEEDS})`);
for (const language of ['ko', 'en']) {
  const pool = escapePoolFor(language);
  let steps = 0;
  for (let seed = 1; seed <= SET_SEEDS; seed += 1) {
    const selection = autoEscapeSelection(pool, DEFAULT_TIER_COUNTS, seed);
    const set = resolveEscapeQuestionSet(pool, selection, DEFAULT_TIER_COUNTS, seed);
    set.forEach((question, index) => {
      const list = Array.isArray(question?.steps) && question.steps.length ? question.steps : [question];
      list.forEach((step, stepIndex) => {
        const options = Array.isArray(step?.choices) ? step.choices : [];
        if (!options.length) return;
        steps += 1;
        const keys = options.map(choiceKey);
        if (new Set(keys).size !== keys.length) {
          r.fail(
            `한판 ${language} 시드${seed} 문${index + 1}${stepIndex ? `-${stepIndex + 1}` : ''}`,
            `보기 중복: ${JSON.stringify(options).slice(0, 90)}`,
          );
        }
        if (keys.filter((key) => key === choiceKey(step.answer)).length !== 1) {
          r.fail(`한판 ${language} 시드${seed} 문${index + 1}`, '정답이 보기에 정확히 1개가 아님');
        }
      });
    });
  }
  console.log(`   ${language}: 한 판 문항 ${SET_SEEDS}시드 · 보기 있는 문제 ${steps}건 검사`);
}

console.log(`== 4) 미로 도달성 (시드 ${SEEDS})`);
if (!process.env.SKIP_MAZE) {
  const maze = gateMazeWalls(r, { seeds: SEEDS, buildMap: buildEscapeMap, validateMap: validateEscapeMap });
  console.log(`   ${maze.checked}판 · 문 ${maze.doors}개 · 모든 문/출구 도달 검사`);
}

console.log(`== 5) 문 25개 균등 분산 (시드 ${SPREAD_SEEDS})`);
if (!process.env.SKIP_MAZE) {
  const spread = gateDoorSpread(r, { seeds: SPREAD_SEEDS, buildMap: buildEscapeMap });
  console.log(
    `   사분면 최소 ${spread.quadMin}·최대 ${spread.quadMax} · 구역 최대 ${spread.regionMax} · 최소 문간격 ${spread.minGap}`,
  );
}

console.log('== 6) 교사 문제 세트 — 붙여넣기·CSV 파서와 게임·방탈출 변환');
{
  // ① 샘플 CSV(4지선다) — 3문항이 그대로 문제·정답·보기로 바뀌는지
  const parsed = parseTeacherText(TEACHER_SAMPLE_CSV);
  if (parsed.questions.length !== 3) r.fail('교사 샘플', `문항 ${parsed.questions.length}건(3건이어야 함)`);
  if (parsed.errors.length) r.fail('교사 샘플', `읽기 오류 ${parsed.errors.length}건`);
  for (const question of parsed.questions) {
    const where = `교사 샘플 "${String(question.prompt).slice(0, 16)}"`;
    const problems = validateTeacherQuestion(question);
    if (problems.length) r.fail(where, problems.join(' · '));
    scanText(r, `${where} 문제`, question.prompt);
    scanText(r, `${where} 정답`, question.answer);
    if (question.kind !== 'choice') r.fail(where, '오답 열이 있는데 객관식으로 읽히지 않음');
    if (!question.choices.includes(question.answer)) r.fail(where, '정답이 보기에 없음');
  }

  // ② 단어 | 뜻(2칸) — 타이핑 문제
  const words = parseTeacherText('단어,뜻\n사과,apple\n학교,school\n친구,friend');
  if (words.questions.length !== 3) r.fail('교사 단어 세트', `문항 ${words.questions.length}건(3건이어야 함)`);
  if (words.questions.some((question) => question.kind !== 'typing')) r.fail('교사 단어 세트', '2칸 형식이 타이핑으로 읽히지 않음');
  if (words.questions[0]?.prompt !== '사과' || words.questions[0]?.answer !== 'apple') {
    r.fail('교사 단어 세트', `첫 문항이 "사과/apple"이 아님(${words.questions[0]?.prompt}/${words.questions[0]?.answer})`);
  }

  // ③ 세로줄(·) 구분자 + 따옴표 안의 쉼표 + 빈 정답 줄 건너뛰기
  const pipe = parseTeacherText('문제 | 정답 | 오답1 | 오답2 | 오답3\n"안녕, 반가워요" | 안녕 | 잘가 | 고마워 | 미안\n빈칸 | | a | b | c\n그냥 한 칸');
  if (pipe.questions.length !== 1) r.fail('교사 세로줄', `문항 ${pipe.questions.length}건(1건이어야 함)`);
  if (pipe.questions[0]?.prompt !== '안녕, 반가워요') r.fail('교사 세로줄', `따옴표 안 쉼표가 깨짐: "${pipe.questions[0]?.prompt}"`);
  if (!pipe.errors.length) r.fail('교사 세로줄', '정답이 빈 줄을 오류로 잡지 않음');

  // ④ 학습게임 문항 변환 — 객관식은 보기 그대로, 타이핑은 정답 입력
  const choiceGame = teacherGameQuestions(parsed.questions, 'fill-blank', { setCode: 'QA0001' });
  const typingGame = teacherGameQuestions(parsed.questions, 'typing', { setCode: 'QA0001' });
  if (choiceGame.length !== 3) r.fail('교사→객관식', `문항 ${choiceGame.length}건(3건이어야 함)`);
  if (typingGame.length !== 3) r.fail('교사→타이핑', `문항 ${typingGame.length}건(3건이어야 함)`);
  for (const question of choiceGame) {
    if (question.game_type !== 'fill-blank') r.fail('교사→객관식', 'game_type 이 fill-blank 가 아님');
    if (question.choices.filter((choice) => choice === question.answer).length !== 1) {
      r.fail(`교사→객관식 "${question.prompt.slice(0, 16)}"`, '정답이 보기에 정확히 1개가 아님');
    }
  }
  if (teacherGameQuestions(words.questions, 'fill-blank').length !== 0) {
    r.fail('교사→객관식', '보기 없는 2칸 세트가 객관식 문항으로 나옴(건너뛰어야 함)');
  }

  // ⑤ 방탈출 25문 변환 — 3문항짜리 세트도 문 25개를 순환으로 채워야 한다
  for (const seed of [7, 41, 90210]) {
    const specs = teacherEscapeSpecs(parsed.questions, DEFAULT_TIER_COUNTS, seed);
    if (specs.length !== ESCAPE_DOORS) r.fail(`교사→방탈출 시드${seed}`, `문 ${specs.length}개(25개여야 함)`);
    const prompts = new Set(parsed.questions.map((question) => question.prompt));
    specs.forEach((spec, index) => {
      const where = `교사→방탈출 시드${seed} 문${index + 1}`;
      if (!spec.steps?.length) r.fail(where, '미션 문제 없음');
      if (!spec.answer) r.fail(where, '정답 누락');
      if (!prompts.has(spec.prompt)) r.fail(where, '출제 문항이 세트에 없음');
      if (spec.kind === 'choice' && !spec.choices.includes(spec.answer)) r.fail(where, '정답이 보기에 없음');
      if (spec.kind === 'boss' && ![3, 4, 5].includes(spec.need)) r.fail(where, `보스 미션 문제 수 이상(${spec.need})`);
    });
    const summary = teacherEscapeSummary(parsed.questions, DEFAULT_TIER_COUNTS);
    if (!summary.complete) r.fail(`교사→방탈출 시드${seed}`, '한 판 준비 미완료');
  }
  console.log(`   샘플 3문항 · 단어 3문항 · 세로줄 1문항 → 게임 3/3 · 방탈출 ${ESCAPE_DOORS}문(시드 3종)`);

  // ⑥ 기본 문제은행은 그대로 — 교사 세트 기능이 기본 출제를 건드리지 않았는지
  const baseSelection = autoEscapeSelection(escapePoolFor('ko'), DEFAULT_TIER_COUNTS, 7);
  if (baseSelection.length !== ESCAPE_DOORS) r.fail('기본 문제은행', `자동 배치 ${baseSelection.length}문(25문이어야 함)`);
}

/* == 7) 대회 모드 오답 뒤 '다른 새 문제' — 같은 등급·종류(보스는 같은 문제 수)로 바꾸고,
 *       이번 판에서 낸 문제나 방금 틀린 문제는 다시 나오지 않는다. */
console.log('== 7) 방탈출 대회 모드 — 오답 뒤 대체 문제');
for (const lang of ['ko', 'en']) {
  const pool = escapePoolFor(lang);
  const selection = autoEscapeSelection(pool, DEFAULT_TIER_COUNTS, 11);
  const resolved = resolveEscapeQuestionSet(pool, selection, DEFAULT_TIER_COUNTS, 11);
  const used = new Set();
  for (const q of resolved) {
    const mission = normalizeDoorMission(q, q.tier);
    if (mission) for (const step of mission.steps) used.add(stepSignature(step));
  }
  for (const tier of ['easy', 'normal', 'boss']) {
    const current = resolved.find((q) => q.tier === tier);
    if (!current) { r.fail(`대체문제 ${lang}/${tier}`, '기준 문제 없음'); continue; }
    const currentSig = missionSignature(current);
    for (const rnd of [0.13, 0.51, 0.87]) {
      const next = buildReplacementQuestion(pool, {
        tier,
        currentQuestion: current,
        usedSignatures: used,
        rng: () => rnd,
      });
      const where = `대체문제 ${lang}/${tier}/rnd${rnd}`;
      if (!next) { r.fail(where, '대체 문제를 만들지 못함'); continue; }
      if (next.tier !== tier) r.fail(where, `등급이 바뀜(${tier}→${next.tier})`);
      if (tier === 'boss') {
        if (next.kind !== 'boss' || next.need !== current.need) r.fail(where, `보스 구성을 유지하지 못함(${next.need}문제, 필요 ${current.need})`);
      } else if (next.kind !== current.kind) {
        r.fail(where, `미션 종류가 바뀜(${current.kind}→${next.kind})`);
      }
      if (missionSignature(next) === currentSig) r.fail(where, '방금 틀린 문제와 같은 문제가 나옴');
      const mission = normalizeDoorMission(next, next.tier);
      for (const step of mission?.steps || []) {
        if (used.has(stepSignature(step))) r.fail(where, `이번 판에서 이미 낸 문제가 또 나옴: ${String(step.prompt).slice(0, 24)}`);
        if (!step.answer) r.fail(where, '정답 누락');
        if (step.kind === 'choice' && !(step.choices || []).includes(step.answer)) r.fail(where, '정답이 보기에 없음');
      }
    }
  }
  console.log(`   ${lang}: easy·normal·boss 대체 문제 — 등급·종류·보스 문제 수 유지 · 방금 문제/이미 낸 문제 없음`);
}

reportAndExit(r, { title: '배틀링고(battlelingo-app) 배포 전 차단기' });