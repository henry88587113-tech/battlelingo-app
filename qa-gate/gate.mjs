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
import { escapePoolFor, autoEscapeSelection, resolveEscapeQuestionSet } from '../src/lib/escapePool.js';
import { DEFAULT_TIER_COUNTS, ESCAPE_DOORS, buildEscapeMap, validateEscapeMap, escapeDoorRegionOf, ESCAPE_DOOR_REGION_COLS, ESCAPE_DOOR_REGION_ROWS } from '../src/lib/escapeRoom.js';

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

    if (['fill-blank', 'listening', 'tikkitaka', 'topik'].includes(q.game_type)) {
      checkChoice(r, { where, prompt: null, options: q.choices, answer: q.answer });
    }
    if (q.game_type === 'sentence-order') {
      if (!Array.isArray(q.tokens) || q.tokens.length < 2) r.fail(where, 'tokens 부족');
      else if (norm(q.tokens.join(' ')).replace(/\s/g, '') !== norm(q.answer).replace(/\s/g, '')) {
        r.fail(where, 'tokens 조합이 정답과 다름');
      }
    }
    if (q.game_type === 'image-click') {
      if (Array.isArray(q.cards) && q.cards.length) {
        const labels = q.cards.map((card) => card?.label);
        if (!labels.includes(q.answer)) r.fail(where, '정답 카드 없음');
        if (q.cards.some((card) => !card?.emoji || !card?.label)) r.fail(where, '카드 이모지/라벨 누락');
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

reportAndExit(r, { title: '배틀링고(battlelingo-app) 배포 전 차단기' });
