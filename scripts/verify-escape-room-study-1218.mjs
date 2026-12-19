/**
 * verify-escape-room-study-1218.mjs — 배틀링고 이식판 대회(1:1 대결방 · 예선 기록전) 방탈출 라이브 검증
 *
 * 대회 모드(대결방·팀전·예선)에서 오답이면:
 *  1) 정답·해설을 표시하지 않고 "틀렸어요!"만 안내한다(보기 초록 표시·체크 아이콘 없음)
 *  2) 1.5초 뒤 같은 창에 같은 문제가 아니라 다른 새 문제가 나온다(등급·종류 유지)
 *  3) 새 문제를 맞히면 문이 열린다
 *  4) 틀린 문제는 오답노트(localStorage)에 저장된다(마이페이지에서 복습)
 *  5) 테스트 방·예선 정리, 콘솔 에러 0건
 *
 * 실행: node scripts/verify-escape-room-study-1218.mjs   (라이브)
 */
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const requireFromTools = createRequire('/workspace/tools/node_modules/');
const { chromium } = requireFromTools('playwright');

const OUT = process.env.OUT || '/workspace/work/battlelingo-app/captures-escape-room-study-1218-live';
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.BASE_URL || 'https://henry88587113-tech.github.io/battlelingo-app').replace(/\/$/, '');
const FS_KEY = 'AIzaSyC8pjfIjxip0xc-PY9Dl-HSU4YHv-raXGM';
const FS = 'https://firestore.googleapis.com/v1/projects/battlelingo-app-gh/databases/(default)/documents';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail: String(detail).slice(0, 400) });
  console.log(`${ok ? 'PASS' : 'FAIL'} · ${name}${detail ? ' · ' + String(detail).slice(0, 300) : ''}`);
};

const errors = [];
const noise = [];
function watch(page, tag) {
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const loc = (m.location && m.location().url) || '';
    const text = m.text().slice(0, 220);
    const known = /accounts:signUp|identitytoolkit/.test(loc + text)
      || (/Failed to load resource: the server responded with a status of 404/.test(text) && /\/battlelingo-app\/(escape|login|mypage|rankings)/.test(loc))
      || (/Failed to load resource: the server responded with a status of 404/.test(text) && /\/escape(\/|$|\?)/.test(loc))
      // Firestore SDK 실시간 listen 연결 재시도 경고 — 화면 동작(대회 생성·불러오기)에는 영향 없음
      || (/@firebase\/firestore/.test(text) && /Could not reach Cloud Firestore backend|code=unavailable/.test(text));
    (known ? noise : errors).push(`${tag}: ${text}${loc ? ` @${loc.slice(0, 100)}` : ''}`);
  });
  page.on('pageerror', (e) => errors.push(`${tag}:pageerror: ${e.message.slice(0, 220)}`));
  page.on('dialog', (d) => d.accept().catch(() => {}));
}

const browser = await chromium.launch({
  args: ['--no-sandbox'],
  executablePath: process.env.CHROME || '/workspace/tools/pw-chromium/chrome-linux/chrome',
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fsList(collection) {
  const res = await fetch(`${FS}/${collection}?pageSize=300&key=${FS_KEY}`);
  const data = await res.json().catch(() => ({}));
  return data.documents || [];
}
async function fsDelete(collection, ids) {
  for (const id of ids) await fetch(`${FS}/${collection}/${id}?key=${FS_KEY}`, { method: 'DELETE' }).catch(() => {});
}

/** 대회 모드 오답 → 정답 미노출 확인 + 1.5초 뒤 새 문제 교체 확인 (공통) */
async function verifyCompetitionWrong(page, label, shots) {
  await page.waitForFunction(() => Boolean(window.__escapeTest && window.battlelingoEscape), null, { timeout: 25000 });
  const doors = await page.evaluate(() => window.__escapeTest.doors);
  const door = doors.find((d) => d.kind !== 'boss' && d.need === 1 && d.steps[0]?.kind === 'choice')
    || doors.find((d) => d.kind !== 'boss' && d.need === 1);
  check(`${label}: 문 25개 · 시험할 문 준비`, doors.length === 25 && !!door, `door=${door?.id} kind=${door?.steps?.[0]?.kind}`);
  if (!door) return false;
  const step1 = door.steps[0];
  await page.evaluate((id) => window.__escapeTest.open(id), door.id);
  await page.waitForSelector('[data-escape-quiz]', { timeout: 8000 });
  await page.waitForTimeout(420); // 문을 연 직후 260ms 입력 무시 가드

  // 오답 제출
  let wrongVal = '';
  if (step1.kind === 'choice') {
    const values = await page.locator('[data-choice]').evaluateAll((nodes) => nodes.map((n) => n.getAttribute('data-choice')));
    wrongVal = values.find((v) => v !== step1.answer) || '';
    await page.locator('[data-choice]').nth(values.indexOf(wrongVal)).click();
  } else if (step1.kind === 'typing') {
    await page.locator('[data-typing-input]').first().fill('일부러틀린답-xyz');
    await page.locator('[data-typing-submit]').first().click();
    wrongVal = '일부러틀린답-xyz';
  } else {
    const chips = page.locator('[data-token]');
    const n = await chips.count();
    for (let i = 0; i < n; i += 1) { await chips.nth(n - 1 - i).click(); await page.waitForTimeout(25); }
    await page.locator('[data-order-submit]').first().click();
    wrongVal = '(뒤집은 어순)';
  }
  const tWrong = Date.now();
  await page.waitForTimeout(180);

  const notice = (await page.locator('[data-testid="escape-notice"]').innerText().catch(() => '')).replace(/\s+/g, ' ');
  const answerEls = await page.locator('[data-testid="escape-quiz-answer"]').count();
  const explEls = await page.locator('[data-testid="escape-quiz-explanation"]').count();
  const ackEls = await page.locator('[data-testid="escape-quiz-ack"]').count();
  const greenOpts = await page.evaluate(() => [...document.querySelectorAll('[data-escape-quiz] button[data-choice]')]
    .filter((b) => /emerald/.test(b.className || '')).length);
  const checkIcons = await page.evaluate(() => [...document.querySelectorAll('[data-escape-quiz] button')].filter((b) => b.querySelector('svg.lucide-check')).length);
  const state = await page.evaluate(() => window.battlelingoEscape.state());
  check(`${label}: 오답 → "틀렸어요!"만 안내(정답·해설 없음)`, /틀렸어요!/.test(notice) && !notice.includes(step1.answer) && answerEls === 0 && explEls === 0 && ackEls === 0,
    `${notice.slice(0, 80)} · answerEl=${answerEls} explEl=${explEls}`);
  check(`${label}: 정답 보기 초록 표시·체크 아이콘 없음(정답 미노출)`, greenOpts === 0 && checkIcons === 0 && state.quiz.result === '오답',
    `greenOpts=${greenOpts} checkIcons=${checkIcons} result=${state.quiz.result}`);
  check(`${label}: 오답 직후 보기 잠김(재입력 불가)`, await page.locator('[data-escape-quiz] button[data-choice]').first().isDisabled().catch(() => false));
  await page.screenshot({ path: path.join(OUT, shots[0]) });

  // 1.5초 뒤 같은 창에 새 문제 — data-prompt(질문 문장)가 바뀌는 시점을 잰다
  const beforePrompt = await page.locator('[data-escape-quiz]').first().getAttribute('data-prompt').catch(() => '');
  let changedAt = null;
  for (let i = 0; i < 80; i += 1) {
    const now = await page.evaluate(() => ({
      prompt: document.querySelector('[data-escape-quiz]')?.getAttribute('data-prompt') || '',
      notice: Boolean(document.querySelector('[data-testid="escape-notice"]')),
      disabled: [...document.querySelectorAll('[data-escape-quiz] button[data-choice]')].some((b) => b.disabled),
    }));
    if (now.prompt && now.prompt !== beforePrompt && !now.notice) { changedAt = Date.now(); break; }
    await page.waitForTimeout(50);
  }
  const swapMs = changedAt ? changedAt - tWrong : null;
  check(`${label}: 약 1.5초 뒤 다른 새 문제로 바뀜`, swapMs != null && swapMs >= 1200 && swapMs <= 2400, `${swapMs}ms`);
  const afterPrompt = await page.locator('[data-escape-quiz]').first().getAttribute('data-prompt').catch(() => '');
  const doors2 = await page.evaluate(() => window.__escapeTest.doors);
  const door2 = doors2.find((d) => d.id === door.id);
  const step2 = door2?.steps?.[0];
  check(`${label}: 새 문제는 이전 문제와 다름(같은 등급·종류 유지)`, afterPrompt !== beforePrompt && step2?.prompt !== step1.prompt && step2?.answer !== step1.answer && step2?.kind === step1.kind,
    `이전: ${String(step1.prompt).slice(0, 22)} / 새: ${String(step2?.prompt || '').slice(0, 22)} kind=${step2?.kind}`);
  const unlocked = await page.evaluate(() => [...document.querySelectorAll('[data-escape-quiz] button[data-choice]')].every((b) => !b.disabled));
  check(`${label}: 새 문제는 바로 풀 수 있음(잠금 해제)`, unlocked);
  await page.screenshot({ path: path.join(OUT, shots[1]) });

  // 새 문제 정답 → 문 열림
  if (step2.kind === 'choice') {
    const values = await page.locator('[data-choice]').evaluateAll((nodes) => nodes.map((n) => n.getAttribute('data-choice')));
    const idx = values.indexOf(step2.answer);
    if (idx >= 0) await page.locator('[data-choice]').nth(idx).click();
  } else if (step2.kind === 'typing') {
    await page.locator('[data-typing-input]').first().fill(step2.answer);
    await page.locator('[data-typing-submit]').first().click();
  } else {
    const chips = page.locator('[data-token]');
    const n = await chips.count();
    const texts = [];
    for (let i = 0; i < n; i += 1) texts.push((await chips.nth(i).innerText()).trim());
    const used = new Set();
    for (const token of step2.tokens) {
      const i = texts.findIndex((t, at) => t === token.trim() && !used.has(at));
      if (i < 0) break;
      used.add(i);
      await chips.nth(i).click();
      await page.waitForTimeout(45);
    }
    await page.locator('[data-order-submit]').first().click();
  }
  await page.waitForTimeout(1100);
  const opened = await page.evaluate(() => window.__escapeTest.opened());
  check(`${label}: 새 문제 정답 → 문 열림`, opened.includes(door.id), `opened=${JSON.stringify(opened)}`);

  // 오답노트 저장
  const nb = await page.evaluate(() => JSON.parse(localStorage.getItem('bl_escape_wrong_notebook_v1') || '[]'));
  const saved = nb.find((it) => it.prompt === step1.prompt);
  check(`${label}: 오답이 오답노트에 저장(정답·해설 포함)`, !!saved && saved.correct === step1.answer && saved.userAnswer === wrongVal,
    `items=${nb.length} correct=${saved?.correct}`);
  return true;
}

/* ══════════════ A) 1:1 실시간 대결방 ══════════════ */
let roomCode = '';
try {
  const hostCtx = await browser.newContext({ viewport: { width: 1440, height: 960 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  const host = await hostCtx.newPage();
  watch(host, 'room-host');
  await host.goto(`${BASE}/escape`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await host.waitForTimeout(3500);
  const createBtn = host.getByRole('button', { name: /방 만들기|Create Room/ }).first();
  if (!(await createBtn.count().catch(() => 0))) {
    await host.reload({ waitUntil: 'domcontentloaded' });
    await host.waitForTimeout(4000);
  }
  await host.getByRole('button', { name: /방 만들기|Create Room/ }).first().click();
  await host.waitForTimeout(1200);
  await host.locator('input[placeholder*="방탈출"]').first().fill(`공부/대회 검증 ${new Date().toISOString().slice(11, 19)}`);
  await host.getByRole('button', { name: /방 만들고 대기실 열기|Open room/ }).first().click();
  await host.waitForURL(/\/escape\/room\/[A-Z0-9]+/, { timeout: 25000 }).catch(() => {});
  await host.waitForTimeout(2500);
  roomCode = (host.url().match(/escape\/room\/([A-Z0-9]+)/) || [])[1] || '';
  check('대결방: 방 생성 후 대기실', Boolean(roomCode), host.url());

  const playerCtx = await browser.newContext({ viewport: { width: 430, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  const player = await playerCtx.newPage();
  watch(player, 'room-player');
  await player.goto(`${BASE}/escape/room/${roomCode}?e2e=1`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await player.waitForTimeout(4000);
  const nickInput = player.locator('input[placeholder="예: 민지"]').first();
  if (await nickInput.count()) {
    await nickInput.fill('테스트선수');
    await nickInput.press('Enter');
    await player.waitForTimeout(2500);
    await nickInput.blur().catch(() => {});
  }
  const joined = await player.waitForFunction(() => (document.body.innerText || '').includes('테스트선수'), null, { timeout: 15000 }).then(() => true).catch(() => false);
  check('대결방: 참가자 입장(닉네임 반영)', joined);
  await player.evaluate(() => { try { localStorage.removeItem('bl_escape_wrong_notebook_v1'); localStorage.removeItem('bl_escape_fsrs_cards_v1'); } catch (e) { /* noop */ } });

  const startCta = host.getByRole('button', { name: /게임 시작|Start/ }).first();
  await startCta.click().catch(() => {});
  await host.waitForTimeout(7000);
  await player.waitForFunction(() => window.__escapeTest && window.__escapeTest.state().started, null, { timeout: 20000 }).catch(() => {});
  await player.waitForTimeout(500);
  check('대결방: 시작 후 참가자 미로 진입', await player.evaluate(() => Boolean(document.querySelector('[data-escape-arena] canvas'))));

  await verifyCompetitionWrong(player, '대결방', ['01-room-wrong-hidden.png', '02-room-new-question.png']);

  // 방 닫기 — 방장 화면의 방 닫기 버튼(있으면)
  try {
    const hostAgain = await hostCtx.newPage();
    await hostAgain.goto(`${BASE}/escape/room/${roomCode}`, { waitUntil: 'domcontentloaded' }).catch(() => {});
    await hostAgain.waitForTimeout(3500);
    const closeBtn = hostAgain.getByRole('button', { name: /방 닫기/ }).first();
    if (await closeBtn.count()) { await closeBtn.click().catch(() => {}); await hostAgain.waitForTimeout(1200); }
    await hostAgain.close();
  } catch (e) { /* noop */ }
  await hostCtx.close();
  await playerCtx.close();
} catch (e) {
  check('대결방 검증 실행', false, String(e?.message || e).slice(0, 220));
}
// 남은 방 데이터 정리(특정 방 코드만)
if (roomCode) {
  try {
    const out = execFileSync(process.execPath, ['scripts/escape-room-delete.mjs', roomCode], { encoding: 'utf8' });
    check('테스트 방 정리', /left=0/.test(out), out.trim().slice(0, 120));
  } catch (e) {
    check('테스트 방 정리', false, String(e?.message || e).slice(0, 160));
  }
}

/* ══════════════ B) 예선 기록전 (30명 방탈출 · 대회 기록전) ══════════════ */
let eventCode = '';
try {
  const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 960 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  const admin = await adminCtx.newPage();
  watch(admin, 'qualifier-admin');
  await admin.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await admin.locator('#login-email').waitFor({ state: 'visible', timeout: 30000 });
  await admin.locator('#login-email').fill(process.env.LOGIN_EMAIL || (process.env.BATTLELINGO_ADMIN_EMAIL || ''));
  await admin.locator('#login-password').fill(process.env.LOGIN_PW || (process.env.BATTLELINGO_ADMIN_PASSWORD || ''));
  await admin.click('button[type="submit"]');
  await admin.waitForTimeout(3500);
  await admin.goto(`${BASE}/escape/manage`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await admin.waitForTimeout(3000);
  await admin.getByRole('button', { name: /예선 기록전|Qualifier/ }).first().click();
  await admin.waitForTimeout(600);
  await admin.locator('input[placeholder*="방탈출 예선"]').first().fill(`공부/대회 검증 예선 ${new Date().toISOString().slice(11, 19)}`);
  await admin.getByRole('button', { name: /예선 대회 만들기|Create qualifier/ }).first().click();
  await admin.waitForURL(/\/escape\/q\/[A-Z0-9]+/, { timeout: 30000 }).catch(() => {});
  await admin.waitForTimeout(2000);
  eventCode = (admin.url().match(/escape\/q\/([A-Z0-9]+)/) || [])[1] || '';
  check('예선 기록전: 주최자가 예선 개설', Boolean(eventCode), admin.url());

  if (eventCode) {
    const qCtx = await browser.newContext({ viewport: { width: 1000, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    const qPage = await qCtx.newPage();
    watch(qPage, 'qualifier-player');
    await qPage.goto(`${BASE}/escape/q/${eventCode}?e2e=1`, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await qPage.waitForTimeout(3500);
    const nick = qPage.locator('input[placeholder="예: 민지"]').first();
    if (await nick.count()) {
      await nick.fill('QA응시생');
      await nick.press('Enter');
      await qPage.waitForTimeout(600);
    }
    await qPage.evaluate(() => { try { localStorage.removeItem('bl_escape_wrong_notebook_v1'); } catch (e) { /* noop */ } });
    await qPage.getByRole('button', { name: /도전 시작/ }).first().click({ timeout: 10000 }).catch(() => {});
    await qPage.waitForFunction(() => Boolean(window.__escapeTest && window.battlelingoEscape), null, { timeout: 30000 }).catch(() => {});
    await qPage.waitForTimeout(600);
    await verifyCompetitionWrong(qPage, '예선 기록전', ['03-qualifier-wrong-hidden.png', '04-qualifier-new-question.png']);
    await qCtx.close();
  }
  // 예선 대회 정리
  if (eventCode) {
    const docs = await fsList('EscapeEvent');
    const ids = docs.filter((doc) => doc.fields?.code?.stringValue === eventCode).map((doc) => doc.name.split('/').pop());
    await fsDelete('EscapeEvent', ids);
    check('테스트 예선 정리', ids.length > 0, `deleted=${ids.length} code=${eventCode}`);
  }
  await adminCtx.close();
} catch (e) {
  check('예선 기록전 검증 실행', false, String(e?.message || e).slice(0, 220));
}

console.log(`\n== 콘솔 에러: ${errors.length}건 ${errors.slice(0, 3).join(' | ')}`);
check('콘솔 에러 0건', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`(알려진 소음 ${noise.length}건 무시: SPA 문서 404 등)`);

const fail = results.filter((r) => !r.ok);
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ base: BASE, roomCode, eventCode, results, errors: errors.slice(0, 5) }, null, 2));
console.log(`\n== 결과: ${results.length - fail.length}/${results.length} PASS · FAIL: ${fail.map((r) => r.name).join(', ') || '없음'}`);
await browser.close();
process.exit(fail.length ? 1 : 0);
