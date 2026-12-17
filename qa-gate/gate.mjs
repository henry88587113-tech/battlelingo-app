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
import { buildSimLeague, rankEntrants, SIM_STAGE_ORDER } from '../src/lib/tournament.js';
import { QUESTION_BANK, TOPIK_BANK } from '../src/lib/questionBank.js';
import { ENGLISH_BANK } from '../src/lib/englishBank.js';
import { ENGLISH_BEGINNER_BANK } from '../src/lib/englishBeginnerBank.js';
import { escapePoolFor, autoEscapeSelection, resolveEscapeQuestionSet } from '../src/lib/escapePool.js';
import { DEFAULT_TIER_COUNTS, ESCAPE_DOORS, buildEscapeMap, validateEscapeMap } from '../src/lib/escapeRoom.js';

const SEEDS = Number(process.env.SEEDS || 120);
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

console.log('== 5) 월드컵 32강 리그 규칙 (1,000 → TOP100 → 32 → A~H → 16강 교차 → 결승)');
{
  // 동점 컷오프: 점수가 같으면 소요 시간이 빠른 쪽이 위(성헌님 확정 규칙).
  const tie = rankEntrants([
    { id: 'slow', nickname: 'slow', total: 400, accuracy: 99, durationMs: 61000 },
    { id: 'fast', nickname: 'fast', total: 400, accuracy: 90, durationMs: 52000 },
  ]);
  if (tie[0].id !== 'fast') r.fail('동점 컷오프', '점수 동점일 때 소요 시간이 빠른 쪽이 1위가 아님');

  for (const seed of [1, 1219, 20261219]) {
    const where = `리그 seed ${seed}`;
    const record = { id: `gate-${seed}`, name: '게이트 검사', pipeline: 'sim', sim_seed: seed, sim_players: 1000, sim_stage: 'DONE', mode: 'solo' };
    const sim = buildSimLeague(record);
    if (!sim) { r.fail(where, '시뮬레이션 리그를 만들지 못함'); continue; }
    if (sim.entrants.length !== 1000) r.fail(where, `1차 예선 인원 ${sim.entrants.length} ≠ 1000`);
    if (sim.qualifierTop.length !== 100) r.fail(where, `TOP100 인원 ${sim.qualifierTop.length} ≠ 100`);
    if (sim.secondStandings.length !== 100) r.fail(where, `2차 선발 인원 ${sim.secondStandings.length} ≠ 100`);
    if (sim.qualified.length !== 32) r.fail(where, `32강 인원 ${sim.qualified.length} ≠ 32`);

    const ids = sim.groups.flatMap((group) => group.rows.map((row) => row.entrant.id));
    if (ids.length !== 32) r.fail(where, `조 배정 인원 ${ids.length} ≠ 32`);
    if (new Set(ids).size !== ids.length) r.fail(where, '같은 선수가 두 조에 배정됨');
    if (sim.groups.length !== 8) r.fail(where, `조 수 ${sim.groups.length} ≠ 8`);
    sim.groups.forEach((group) => {
      if (group.rows.length !== 4) r.fail(`${where} ${group.letter}조`, `조 인원 ${group.rows.length} ≠ 4`);
      const matches = sim.groupMatches.filter((match) => match.group === group.letter);
      if (matches.length !== 6) r.fail(`${where} ${group.letter}조`, `조별 경기 ${matches.length} ≠ 6`);
      matches.forEach((match) => {
        if (match.totalA === match.totalB && !match.walkover) r.fail(`${where} ${match.key}`, '무승부 경기가 남아 있음');
        if ((match.winnerSide === 'a') !== (match.totalA > match.totalB)) r.fail(`${where} ${match.key}`, '승자와 점수가 어긋남');
      });
    });
    if (sim.groupMatches.length !== 48) r.fail(where, `32강 경기 수 ${sim.groupMatches.length} ≠ 48`);
    if (sim.groupMatches.filter((match) => match.walkover).length !== 1) r.fail(where, '부전승 경기 수가 1이 아님');

    const r16 = sim.knockoutByStage.R16 || [];
    if (r16.length !== 8) r.fail(where, `16강 경기 ${r16.length} ≠ 8`);
    if (sim.knockoutByStage.QF.length !== 4) r.fail(where, `8강 경기 ${sim.knockoutByStage.QF.length} ≠ 4`);
    if (sim.knockoutByStage.SF.length !== 2) r.fail(where, `4강 경기 ${sim.knockoutByStage.SF.length} ≠ 2`);
    if (sim.knockoutByStage.FINAL.length !== 1) r.fail(where, `결승 경기 ${sim.knockoutByStage.FINAL.length} ≠ 1`);
    const cross = r16.slice(0, 2).map((match) => `${match.a?.id}|${match.b?.id}`);
    const want = [`${sim.seeds.A1?.id}|${sim.seeds.B2?.id}`, `${sim.seeds.B1?.id}|${sim.seeds.A2?.id}`];
    if (!sim.seeds.A1 || cross[0] !== want[0] || cross[1] !== want[1]) {
      r.fail(where, `16강 교차 배정 이상: ${cross.join(' , ')}`);
    }
    const finalMatch = sim.knockoutByStage.FINAL[0];
    if (!finalMatch?.winner) r.fail(where, '결승 승자가 없음');
    if (sim.champion !== finalMatch?.winner) r.fail(where, '우승자와 결승 승자가 다름');
    if (sim.promotions.length !== 2) r.fail(where, `차순위 승계 ${sim.promotions.length}건 ≠ 2`);
    if (sim.stage !== 'DONE') r.fail(where, `종료 단계 ${sim.stage} ≠ DONE`);
    if (SIM_STAGE_ORDER.join(',') !== 'QUALIFIER,TOP100,GROUP,R16,QF,SF,FINAL') r.fail(where, '단계 순서가 바뀜');
  }
  console.log('   1,000→100→32 · A~H조 48경기 · 16강 교차 · 부전승 · 차순위 승계 · 우승자 일치 OK');
}

reportAndExit(r, { title: '배틀링고(battlelingo-app) 배포 전 차단기' });
