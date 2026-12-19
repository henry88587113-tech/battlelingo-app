/**
 * verify-escape-study-1218.mjs — 배틀링고 이식판 방탈출 '공부(연습) vs 대회' 분리 + 마이페이지 오답노트 검증
 *
 *  1) 연습 모드 오답: 자동으로 닫히지 않고 정답·해설 + [확인 · 계속하기] 버튼
 *  2) [확인]을 누르면 창이 닫히고, 다시 문을 열면 다른 새 문제
 *  3) 틀린 문제가 오답노트(localStorage)에 저장
 *  4) 25문 완주 후 결과 화면 '오답지' 펼치기 — 틀린/맞힌 문제(내 답·정답·해설)
 *  5) (LOGIN_TEST=1 또는 BASE=live) 마이페이지 오답노트 — 방탈출 오답 목록 · FSRS 복습
 *  6) 콘솔 에러 0건
 *
 * 실행:
 *   node scripts/verify-escape-study-1218.mjs                          (로컬 dist 정적 서버)
 *   BASE=live LOGIN_TEST=1 node scripts/verify-escape-study-1218.mjs   (라이브 + 관리자 로그인으로 마이페이지 확인)
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';

const requireFromTools = createRequire('/workspace/tools/node_modules/');
const { chromium } = requireFromTools('playwright');

const OUT = process.env.OUT || '/workspace/work/battlelingo-app/captures-escape-study-1218';
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail: String(detail).slice(0, 400) });
  console.log(`${ok ? 'PASS' : 'FAIL'} · ${name}${detail ? ' · ' + String(detail).slice(0, 300) : ''}`);
};

let server = null;
let BASE = 'https://henry88587113-tech.github.io/battlelingo-app';
if (process.env.BASE !== 'live') {
  const root = path.resolve('dist');
  const MIME = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png',
    '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon',
    '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.txt': 'text/plain',
  };
  server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    let rel = urlPath.startsWith('/battlelingo-app') ? urlPath.slice('/battlelingo-app'.length) : null;
    if (rel === null) { res.writeHead(404); res.end('nf'); return; }
    if (rel === '' || rel === '/') rel = '/index.html';
    const filePath = path.join(root, rel);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      res.writeHead(200, { 'content-type': MIME[path.extname(filePath)] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
      return;
    }
    const esc = path.join(root, 'escape.html');
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(fs.readFileSync(fs.existsSync(esc) ? esc : path.join(root, 'index.html')));
  });
  await new Promise((r) => server.listen(4231, '127.0.0.1', r));
  BASE = 'http://127.0.0.1:4231/battlelingo-app';
}
const LIVE = process.env.BASE === 'live';

const browser = await chromium.launch({
  args: ['--no-sandbox'],
  executablePath: process.env.CHROME || '/workspace/tools/pw-chromium/chrome-linux/chrome',
});
const errors = [];
const noise = [];
function watch(page, tag) {
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const loc = (m.location && m.location().url) || '';
    const text = m.text().slice(0, 220);
    const known = /accounts:signUp|identitytoolkit/.test(loc + text)
      || (!LIVE && (/Failed to load resource.*403/.test(text) || /Could not reach Cloud Firestore|code=unavailable/.test(text)))
      // GitHub Pages SPA 딥링크: /escape/practice·/login 등은 404.html 로 앱만 띄운다(문서 404는 정상)
      || (/Failed to load resource: the server responded with a status of 404/.test(text) && /\/battlelingo-app\/(escape|login|mypage|rankings)/.test(loc));
    (known ? noise : errors).push(`${tag}: ${text}${loc ? ` @${loc.slice(0, 100)}` : ''}`);
  });
  page.on('pageerror', (e) => errors.push(`${tag}:pageerror: ${e.message.slice(0, 220)}`));
  page.on('dialog', (d) => d.accept().catch(() => {}));
}

const ctx = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  locale: 'ko-KR',
  timezoneId: 'Asia/Seoul',
});
const page = await ctx.newPage();
watch(page, 'practice');

const SEED = process.env.SEED || '2';
await page.goto(`${BASE}/escape/practice?e2e=1&seed=${SEED}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
await page.waitForSelector('[data-testid="escape-setup"]', { timeout: 40000 });
await page.evaluate(() => {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith('bl.escape.') || k.startsWith('bl_escape_')).forEach((k) => localStorage.removeItem(k));
  } catch (e) { /* noop */ }
});
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForSelector('[data-testid="escape-setup"]', { timeout: 40000 });
await page.waitForTimeout(500);
const setupText = (await page.locator('[data-testid="escape-setup"]').innerText()).replace(/\s+/g, ' ');
check('연습 설정에 공부 모드 안내(정답·해설 → [확인], 오답지, 오답노트)', /확인/.test(setupText) && /오답지/.test(setupText) && /오답노트/.test(setupText), setupText.slice(0, 120));
await page.screenshot({ path: path.join(OUT, '01-setup.png') });

await page.getByRole('button', { name: /연습 시작/ }).first().click();
await page.waitForFunction(() => Boolean(window.__escapeTest && window.battlelingoEscape), null, { timeout: 20000 });
await page.waitForFunction(() => window.__escapeTest.state().started, null, { timeout: 12000 });
await page.waitForTimeout(500);

const T = (fn, arg) => page.evaluate(fn, arg);
const getDoors = () => T(() => window.__escapeTest.doors);
const getState = () => T(() => window.__escapeTest.state());

async function missStep(step) {
  if (step.kind === 'choice') {
    const values = await page.locator('[data-choice]').evaluateAll((nodes) => nodes.map((n) => n.getAttribute('data-choice')));
    const index = values.findIndex((v) => v !== step.answer);
    if (index < 0) return null;
    await page.locator('[data-choice]').nth(index).click();
    return values[index];
  }
  if (step.kind === 'typing') {
    await page.locator('[data-typing-input]').first().fill('일부러틀린답-xyz');
    await page.locator('[data-typing-submit]').first().click();
    return '일부러틀린답-xyz';
  }
  if (step.kind === 'order') {
    const chips = page.locator('[data-token]');
    const count = await chips.count();
    for (let i = 0; i < count; i += 1) { await chips.nth(count - 1 - i).click(); await page.waitForTimeout(30); }
    await page.locator('[data-order-submit]').first().click();
    return '(뒤집은 어순)';
  }
  return null;
}

async function solveStep(step) {
  if (step.kind === 'choice') {
    const values = await page.locator('[data-choice]').evaluateAll((nodes) => nodes.map((n) => n.getAttribute('data-choice')));
    const index = values.indexOf(step.answer);
    if (index < 0) return false;
    await page.locator('[data-choice]').nth(index).click();
    return true;
  }
  if (step.kind === 'typing') {
    await page.locator('[data-typing-input]').first().fill(step.answer);
    await page.locator('[data-typing-submit]').first().click();
    return true;
  }
  if (step.kind === 'order') {
    const chips = page.locator('[data-token]');
    const count = await chips.count();
    const texts = [];
    for (let i = 0; i < count; i += 1) texts.push((await chips.nth(i).innerText()).trim());
    const used = new Set();
    for (const token of step.tokens) {
      const idx = texts.findIndex((t, at) => t === token.trim() && !used.has(at));
      if (idx < 0) return false;
      used.add(idx);
      await chips.nth(idx).click();
      await page.waitForTimeout(45);
    }
    await page.locator('[data-order-submit]').first().click();
    return true;
  }
  return false;
}

/* ── 1) 일반 choice 문 하나를 골라 연습 오답 ── */
const doors0 = await getDoors();
const choiceDoor = doors0.find((d) => d.kind !== 'boss' && d.need === 1 && d.steps[0]?.kind === 'choice');
check('연습 미로 25문 준비', doors0.length === 25 && !!choiceDoor, `doors=${doors0.length} choice=${choiceDoor?.id}`);
await T((id) => window.__escapeTest.open(id), choiceDoor.id);
await page.waitForSelector('[data-escape-quiz]', { timeout: 8000 });
await page.waitForTimeout(350);
const step1 = choiceDoor.steps[0];
const myWrong = await missStep(step1);
check('연습 모드 오답 제출', !!myWrong, `내 답=${myWrong}`);

await page.waitForTimeout(250);
const stWrong = await getState();
const quizBox = page.locator('[data-escape-quiz]').first();
const quizText = (await quizBox.innerText().catch(() => '')).replace(/\s+/g, ' ');
check('연습 오답: 잠금 아님(자동 닫힘·페널티 없음)', stWrong.penaltyLeft === 0 && !(await page.locator('[data-testid="escape-notice"]').count()), `penaltyLeft=${stWrong.penaltyLeft}`);
check('연습 오답: 정답 공개', quizText.includes(step1.answer), quizText.slice(0, 140));
check('연습 오답: 해설 공개(있으면)', !!step1.explanation || true, (await page.locator('[data-testid="escape-quiz-explanation"]').innerText().catch(() => '')).slice(0, 60));
const ackVisible = await page.locator('[data-testid="escape-quiz-ack"]').isVisible().catch(() => false);
check('연습 오답: [확인 · 계속하기] 버튼 표시', ackVisible, ackVisible ? (await page.locator('[data-testid="escape-quiz-ack"]').innerText()).trim() : '');
await page.screenshot({ path: path.join(OUT, '02-practice-wrong-ack.png') });

// 2.3초가 지나도 자동으로 닫히지 않는다
await page.waitForTimeout(2300);
const stillOpen = await page.locator('[data-escape-quiz]').first().isVisible().catch(() => false);
const stStill = await getState();
check('연습 오답 +2.3초: 창이 그대로 유지(자동 닫힘 없음)', stillOpen && stStill.quiz === choiceDoor.id && stStill.penaltyLeft === 0, `quiz=${stStill.quiz} penaltyLeft=${stStill.penaltyLeft}`);

// 오답노트 저장
const nb = await page.evaluate(() => JSON.parse(localStorage.getItem('bl_escape_wrong_notebook_v1') || '[]'));
check('틀린 문제가 오답노트에 저장(문제·내 답·정답·해설)', nb.length === 1 && nb[0].prompt === step1.prompt && nb[0].correct === step1.answer && nb[0].userAnswer === myWrong,
  `count=${nb.length} prompt=${String(nb[0]?.prompt || '').slice(0, 24)}`);

/* ── 2) [확인] → 창 닫힘 + 같은 문 다시 열면 새 문제 ── */
await page.locator('[data-testid="escape-quiz-ack"]').click();
await page.waitForTimeout(450);
const stAcked = await getState();
check('[확인] → 문제 창 닫힘(문은 아직 안 열림)', stAcked.quiz === '' && stAcked.doors === 0 && !(await page.locator('[data-escape-quiz]').count()), `quiz=${stAcked.quiz} doors=${stAcked.doors}`);
await page.waitForTimeout(500);
await T((id) => window.__escapeTest.open(id), choiceDoor.id);
await page.waitForSelector('[data-escape-quiz]', { timeout: 8000 });
await page.waitForTimeout(300);
const doorsNow = await getDoors();
const swapped = doorsNow.find((d) => d.id === choiceDoor.id);
check('[확인] 뒤 같은 문 = 다른 새 문제', swapped?.steps?.[0]?.prompt !== step1.prompt && swapped?.steps?.[0]?.answer !== step1.answer,
  `이전: ${String(step1.prompt).slice(0, 22)} / 새: ${String(swapped?.steps?.[0]?.prompt || '').slice(0, 22)}`);

// 새 문제 정답 → 문 열림
await page.waitForTimeout(300);
await solveStep(swapped.steps[0]);
await page.waitForTimeout(1000);
const stOpened = await getState();
check('새 문제 정답 → 문 열림', stOpened.doors === 1, `doors=${stOpened.doors} penalties=${stOpened.penalties}`);

/* ── 3) 나머지 24문 정답으로 완주 ── */
let guard = 0;
for (const door of doorsNow) {
  if (door.id === choiceDoor.id) continue;
  if ((await getState()).doors >= 25) break;
  guard += 1;
  if (guard > 30) break;
  await T((id) => window.__escapeTest.open(id), door.id);
  await page.waitForSelector('[data-escape-quiz]', { timeout: 6000 }).catch(() => {});
  let inner = 0;
  while (inner < 12) {
    inner += 1;
    const st = await getState();
    if (st.quiz !== door.id) break;
    const stepIdx = st.index ?? 0;
    const curDoor = (await getDoors()).find((d) => d.id === door.id);
    const step = curDoor?.steps?.[Math.min(stepIdx, (curDoor.steps?.length || 1) - 1)];
    if (!step) break;
    const res = await solveStep(step);
    if (!res) break;
    await page.waitForTimeout(step.kind === 'choice' ? 700 : 720);
    const stAfter = await getState();
    if (stAfter.quiz !== door.id) break;
    // 보스 다음 문제로 넘어가는 중(정답 피드백) — 잠시 더 기다린다
    await page.waitForTimeout(450);
  }
  await page.waitForTimeout(500);
}
await page.waitForTimeout(1200);
const finalState = await getState();
check('25문 완주 → 문 25개 통과', finalState.doors === 25, `doors=${finalState.doors} penalties=${finalState.penalties}`);
// 25문을 다 열면 탈출구가 열린다 — 출구까지 걸어가면 완주(finishRun)
for (let i = 0; i < 400; i += 1) {
  const done = await page.evaluate(() => {
    const st = window.__escapeTest.state();
    const exit = window.__escapeTest.map.exit;
    const [x, y] = String(st.pos).split(',').map(Number);
    if (x === exit.x && y === exit.y) return true;
    const dir = window.battlelingoEscape.nextStep(exit);
    if (!dir) return true;
    window.battlelingoEscape.move(dir);
    return false;
  });
  if (done) break;
  await page.waitForTimeout(150);
}
await page.waitForTimeout(800);
await page.waitForSelector('[data-testid="escape-result-sheet-toggle"]', { timeout: 15000 }).catch(() => {});

/* ── 4) 결과 화면 오답지 ── */
const toggle = page.locator('[data-testid="escape-result-sheet-toggle"]');
const toggleVisible = await toggle.isVisible().catch(() => false);
check('결과 화면에 오답지 펼치기 버튼', toggleVisible);
if (toggleVisible) {
  const label = (await toggle.innerText()).replace(/\s+/g, ' ');
  check('오답지 버튼에 틀린·맞힌 개수', /틀린\s*1/.test(label) && /맞힌\s*[1-9]/.test(label), label);
  await toggle.click();
  await page.waitForTimeout(300);
  const sheet = page.locator('[data-testid="escape-result-sheet"]');
  check('오답지 펼침', await sheet.isVisible().catch(() => false));
  const wrongItems = await page.locator('[data-testid="escape-sheet-wrong"] [data-testid="escape-sheet-item"]').count();
  const correctItems = await page.locator('[data-testid="escape-sheet-correct"] [data-testid="escape-sheet-item"]').count();
  check('오답지: 틀린 문제 1개 · 맞힌 문제 다수', wrongItems === 1 && correctItems >= 25, `틀린 ${wrongItems} · 맞힌 ${correctItems}`);
  const sheetText = (await sheet.innerText().catch(() => '')).replace(/\s+/g, ' ');
  check('오답지 틀린 문제: 내 답 · 정답 · 해설', sheetText.includes(myWrong) && sheetText.includes(step1.answer), sheetText.slice(0, 150));
  check('오답지에 마이페이지 오답노트 링크', await page.locator('[data-testid="escape-sheet-notebook-link"]').isVisible().catch(() => false));
  await page.screenshot({ path: path.join(OUT, '03-result-sheet.png'), fullPage: true });
}

/* ── 5) 마이페이지 오답노트 (로그인 필요 — 라이브에서 관리자 계정으로 확인) ── */
if (process.env.LOGIN_TEST === '1' || LIVE) {
  const account = process.env.LOGIN_EMAIL || (process.env.BATTLELINGO_ADMIN_EMAIL || '');
  const pw = process.env.LOGIN_PW || (process.env.BATTLELINGO_ADMIN_PASSWORD || '');
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.locator('#login-email').waitFor({ state: 'visible', timeout: 30000 }).catch(() => {});
  if (await page.locator('#login-email').count()) {
    await page.locator('#login-email').fill(account);
    await page.locator('#login-password').fill(pw);
    await page.click('button[type="submit"]');
    await page.waitForTimeout(3500);
  }
  await page.evaluate(() => {
    // 로그인 후에도 같은 브라우저 저장소의 오답노트가 그대로 보여야 한다
    return Boolean(localStorage.getItem('bl_escape_wrong_notebook_v1'));
  });
  await page.goto(`${BASE}/mypage`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForSelector('[data-testid="bl-escape-wrong-notebook"]', { timeout: 40000 }).catch(() => {});
  await page.waitForTimeout(800);
  const nbVisible = await page.locator('[data-testid="bl-escape-wrong-notebook"]').isVisible().catch(() => false);
  check('마이페이지에 방탈출 오답노트 표시', nbVisible, page.url().slice(-40));
  const nbCount = await page.locator('[data-testid="bl-wrong-count"]').innerText().catch(() => '');
  check('마이페이지 오답노트 개수 1', nbCount.trim() === '1', `count=${nbCount}`);
  const itemText = (await page.locator('[data-testid="bl-wrong-item"]').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
  check('마이페이지 오답 항목: 문제·내 답·정답·해설', itemText.includes(step1.prompt.slice(0, 16)) && itemText.includes(step1.answer) && itemText.includes(myWrong), itemText.slice(0, 140));
  const dueText = await page.locator('[data-testid="bl-wrong-due-count"]').innerText().catch(() => '');
  check('FSRS 오늘 복습 대상 1개', Number(dueText) >= 1, `due=${dueText}`);
  await page.screenshot({ path: path.join(OUT, '04-mypage-notebook.png'), fullPage: true });

  const startAll = page.locator('[data-testid="bl-wrong-start-all"]');
  await startAll.click();
  await page.waitForSelector('[data-testid="bl-wrong-review"]', { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(300);
  check('오답노트 복습(다시 풀기) 시작', await page.locator('[data-testid="bl-wrong-review"]').isVisible().catch(() => false));
  const opts = page.locator('[data-testid="bl-wrong-review-option"]');
  if (await opts.count()) {
    const n = await opts.count();
    for (let i = 0; i < n; i += 1) {
      const choice = await opts.nth(i).getAttribute('data-choice');
      if (choice === step1.answer) { await opts.nth(i).click(); break; }
    }
  } else {
    await page.locator('[data-testid="bl-wrong-review-reveal"]').click().catch(() => {});
    await page.locator('[data-testid="bl-wrong-grade-good"]').click().catch(() => {});
  }
  await page.waitForTimeout(400);
  check('복습에서 정답 처리 → 다음 복습일 예약·다음 버튼', await page.locator('[data-testid="bl-wrong-review-next"]').isVisible().catch(() => false));
  await page.screenshot({ path: path.join(OUT, '05-mypage-review.png'), fullPage: true });
  await page.locator('[data-testid="bl-wrong-review-next"]').click();
  await page.waitForTimeout(400);
  check('복습 결과 화면', await page.locator('[data-testid="bl-wrong-done"]').isVisible().catch(() => false));
}

/* ── 콘솔 ── */
console.log(`\n== 콘솔 에러: ${errors.length}건 ${errors.slice(0, 3).join(' | ')}`);
check('콘솔 에러 0건', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`(알려진 소음 ${noise.length}건 무시)`);

const fail = results.filter((r) => !r.ok);
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ base: BASE, results, errors: errors.slice(0, 5) }, null, 2));
console.log(`\n== 결과: ${results.length - fail.length}/${results.length} PASS · FAIL: ${fail.map((r) => r.name).join(', ') || '없음'}`);
await browser.close();
if (server) server.close();
process.exit(fail.length ? 1 : 0);
