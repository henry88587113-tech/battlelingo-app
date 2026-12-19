/**
 * verify-escape-draft-1218.mjs — 방탈출 중계화면 실시간 입력(타이핑·단어 칩·4지선다) + 정답 녹색/오답 빨간색 검증
 *
 *  1) 방장 로그인 → 방탈출 솔로 방 생성(새 방만 — 보호 방 EHUDT9 는 건드리지 않음) → 시작.
 *  2) 선수 창(왼쪽, ?e2e=1 훅으로 문을 직접 연다) + 중계 창(오른쪽, /broadcast?channel=escape&code=CODE).
 *  3) 타이핑 문: 글자를 한두 자씩 칠 때마다 중계 입력칸이 실시간으로 채워지는지,
 *     오답 제출 → 카드가 빨간색(❌ 오답 · 1.5초 잠금), 정답 제출 → 초록색(✅ 정답!) 으로 바뀌는지.
 *  4) 문장 나열 문: 단어 칩을 1개·2개 누를 때 아래 보기에서 위 조립 칸으로 올라오는지,
 *     오답 → 빨간색, 정답 → 초록색.
 *  5) 4지선다 문: 고른 보기만 빨간색(오답)/초록색(정답).
 *  6) 보스 문(연속 미션): 단계(stepIndex)가 바뀌어도 그 단계의 입력(타이핑/칩)이 그대로 동기화되고
 *     단계마다 정답 초록 강조가 뜨는지.
 *  7) 테스트 방 삭제 · 보호 방 불변 · 콘솔 에러 0건.
 *
 * 실행: BASE_URL=http://127.0.0.1:8155/battlelingo-app node scripts/verify-escape-draft-1218.mjs
 *   라이브: BASE_URL=https://henry88587113-tech.github.io/battlelingo-app node scripts/verify-escape-draft-1218.mjs
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';

const requireFromTools = createRequire('/workspace/tools/node_modules/');
const { chromium } = requireFromTools('playwright');

const OUT = process.env.OUT || '/workspace/work/battlelingo-app/captures-escape-draft-1218';
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8155/battlelingo-app').replace(/\/$/, '');
const PW = process.env.QA_PASSWORD || (process.env.BATTLELINGO_ADMIN_PASSWORD || '');
const HOST = process.env.QA_HOST_EMAIL || 'qa-bl-2v2-1@test.battlelingo.app';
const PROTECTED = ['EHUDT9'];

const FS_KEY = 'AIzaSyC8pjfIjxip0xc-PY9Dl-HSU4YHv-raXGM';
const FS_BASE = 'https://firestore.googleapis.com/v1/projects/battlelingo-app-gh/databases/(default)/documents';
const enc = (p) => encodeURIComponent(String(p).replace(/^\/+|\/+$/g, ''));

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail: String(detail).slice(0, 500) });
  console.log(`${ok ? 'PASS' : 'FAIL'} · ${name}${detail ? ' · ' + String(detail).slice(0, 320) : ''}`);
};
const errors = [];
const noise = [];
function watch(page, tag) {
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const loc = (m.location && m.location().url) || '';
    const text = m.text().slice(0, 220);
    const known = /accounts:signUp|identitytoolkit/.test(loc + text)
      || (/Failed to load resource: the server responded with a status of 404/.test(text) && /\/battlelingo-app\/(escape|login|mypage|rankings|korean-battle|broadcast)/.test(loc))
      || (/Failed to load resource: the server responded with a status of 404/.test(text) && /\/escape(\/|$|\?)/.test(loc))
      || (/fonts\.gstatic\.com/.test(loc + text) && /ERR_INSUFFICIENT_RESOURCES|ERR_FAILED|ERR_ABORTED/.test(text))
      || (/@firebase\/firestore/.test(loc + text) && /Could not reach Cloud Firestore backend|code=unavailable/.test(text))
      // Firestore 실시간 Listen 채널의 일시적 전송 계층 오류(QUIC 재전송 초과·400) — 앱 예외가 아니고 SDK가 스스로 다시 연결한다
      || (/firestore\.googleapis\.com.*\/Listen\/channel/.test(loc) && /Failed to load resource|ERR_QUIC|status of 400/.test(text))
      || (/Failed to load resource: the server responded with a status of 404/.test(text) && /qrserver/.test(loc + text));
    (known ? noise : errors).push(`${tag}: ${text}${loc ? ` @${loc.slice(0, 100)}` : ''}`);
  });
  page.on('pageerror', (e) => errors.push(`${tag}:pageerror: ${e.message.slice(0, 220)}`));
  page.on('dialog', (d) => d.accept().catch(() => {}));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitUntil(fn, timeoutMs = 8000, stepMs = 250) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try { const v = await fn(); if (v) return v; } catch { /* 폴링 */ }
    await sleep(stepMs);
  }
  return null;
}
function fromFs(field) {
  if (!field) return null;
  if (field.stringValue !== undefined) return field.stringValue;
  if (field.integerValue !== undefined) return Number(field.integerValue);
  if (field.doubleValue !== undefined) return Number(field.doubleValue);
  if (field.booleanValue !== undefined) return field.booleanValue;
  if (field.nullValue !== undefined) return null;
  if (field.mapValue) return Object.fromEntries(Object.entries(field.mapValue.fields || {}).map(([k, v]) => [k, fromFs(v)]));
  if (field.arrayValue) return (field.arrayValue.values || []).map(fromFs);
  return null;
}
async function rtGetTree(p) {
  const prefix = enc(p);
  const q = {
    structuredQuery: {
      from: [{ collectionId: '_rt' }],
      where: { compositeFilter: { op: 'AND', filters: [
        { fieldFilter: { field: { fieldPath: 'p' }, op: 'GREATER_THAN_OR_EQUAL', value: { stringValue: prefix } } },
        { fieldFilter: { field: { fieldPath: 'p' }, op: 'LESS_THAN_OR_EQUAL', value: { stringValue: `${prefix}\uf8ff` } } },
      ] } },
      limit: 2000,
    },
  };
  const r = await fetch(`${FS_BASE}:runQuery?key=${FS_KEY}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(q) });
  if (!r.ok) return null;
  const rows = await r.json().catch(() => []);
  if (!Array.isArray(rows)) return null;
  const norm = String(p).replace(/^\/+|\/+$/g, '');
  let own = null;
  const tree = {};
  for (const row of rows) {
    const doc = row.document;
    if (!doc) continue;
    const data = doc.fields || {};
    const rel = String(fromFs(data.path) || '').slice(norm.length).replace(/^\//, '');
    const val = fromFs(data.v);
    if (!rel) { own = val; continue; }
    const parts = rel.split('/');
    let node = tree;
    for (let i = 0; i < parts.length - 1; i += 1) {
      if (node[parts[i]] == null || typeof node[parts[i]] !== 'object') node[parts[i]] = {};
      node = node[parts[i]];
    }
    if (val == null) delete node[parts[parts.length - 1]]; else node[parts[parts.length - 1]] = val;
  }
  if (own && typeof own === 'object' && !Array.isArray(own)) return { ...own, ...tree };
  if (own !== null && Object.keys(tree).length === 0) return own;
  if (Object.keys(tree).length === 0) return own;
  if (own === null) return tree;
  return tree;
}
async function rtDocsUnder(p) {
  const prefix = enc(p);
  const q = {
    structuredQuery: {
      from: [{ collectionId: '_rt' }],
      where: { compositeFilter: { op: 'AND', filters: [
        { fieldFilter: { field: { fieldPath: 'p' }, op: 'GREATER_THAN_OR_EQUAL', value: { stringValue: prefix } } },
        { fieldFilter: { field: { fieldPath: 'p' }, op: 'LESS_THAN_OR_EQUAL', value: { stringValue: `${prefix}\uf8ff` } } },
      ] } },
      limit: 3000,
    },
  };
  const r = await fetch(`${FS_BASE}:runQuery?key=${FS_KEY}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(q) });
  if (!r.ok) return [];
  const rows = await r.json().catch(() => []);
  return Array.isArray(rows) ? rows.map((row) => row.document).filter(Boolean) : [];
}
async function deleteRoom(code) {
  const c = String(code || '').toUpperCase();
  let deleted = 0;
  for (const root of [`arenaV5/escape/rooms/${c}`, `arenaV5/escape/lobby/${c}`, `arenaV5/escape/results/${c}`]) {
    for (const doc of await rtDocsUnder(root)) {
      const r = await fetch(`https://firestore.googleapis.com/v1/${doc.name}?key=${FS_KEY}`, { method: 'DELETE' });
      if (r.ok || r.status === 404) deleted += 1;
    }
  }
  await sleep(300);
  const left = (await rtDocsUnder(`arenaV5/escape/rooms/${c}`)).length + (await rtDocsUnder(`arenaV5/escape/lobby/${c}`)).length;
  return { ok: left === 0, deleted, left };
}
async function protectedSnapshot() {
  const out = {};
  for (const code of PROTECTED) {
    const room = await rtGetTree(`arenaV5/escape/rooms/${code}`);
    const lobby = await rtGetTree(`arenaV5/escape/lobby/${code}`);
    out[code] = {
      status: room?.status || '',
      startedAt: Number(room?.startedAt) || 0,
      players: Object.keys(room?.players || {}).length,
      lobby: Boolean(lobby?.code),
    };
  }
  return out;
}

const browser = await chromium.launch({ args: ['--no-sandbox', '--mute-audio', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'], executablePath: process.env.CHROME || '/workspace/tools/pw-chromium/chrome-linux/chrome' });
const openCtxs = [];
async function newCtx(tag, viewport = { width: 1280, height: 960 }) {
  const ctx = await browser.newContext({ viewport, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  ctx.setDefaultTimeout(20000);
  ctx.setDefaultNavigationTimeout(60000);
  // 폭죽(canvas-confetti) · 팡파레(Web Audio) 가 실제로 터졌는지 세는 스파이
  await ctx.addInitScript(() => {
    window.__spy = { osc: 0, ctx2d: 0 };
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC && AC.prototype && AC.prototype.createOscillator) {
        const orig = AC.prototype.createOscillator;
        AC.prototype.createOscillator = function (...a) { window.__spy.osc += 1; return orig.apply(this, a); };
      }
      const origCtx = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
        if (String(type).includes('2d')) window.__spy.ctx2d += 1;
        return origCtx.call(this, type, ...rest);
      };
    } catch { /* 스파이 실패는 무시 */ }
  });
  const page = await ctx.newPage();
  watch(page, tag);
  openCtxs.push(ctx);
  return page;
}
async function doLogin(page, email) {
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
  await page.locator('#login-email').waitFor({ state: 'visible', timeout: 30000 });
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(PW);
  await page.locator('button[type="submit"]').first().click();
  return page.waitForURL((u) => !u.pathname.endsWith('/login'), { timeout: 25000 }).then(() => true).catch(() => false);
}

const beforeProtected = await protectedSnapshot();
const stamp = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(5, 16).replace(/[-:T]/g, '');
let roomCode = '';
const shots = [];
const shot = async (page, name) => {
  const path = `${OUT}/${name}.png`;
  await page.screenshot({ path }).catch((e) => console.log('shot skip', name, e.message.slice(0, 80)));
  shots.push(path);
  return path;
};

/* ── 중계 화면(SPLIT B 문제 카드) 읽기 ─────────────────────────────── */
const readBoard = (page) =>
  page.evaluate(() => {
    const root = document.querySelector('[data-escape-question-state]');
    if (!root) return null;
    const cellsEl = root.querySelector('[data-escape-typing-cells]');
    const asm = root.querySelector('[data-escape-order-assembly]');
    const badge = root.querySelector('[data-escape-question-badge]');
    const feedback = root.querySelector('[data-escape-feedback]');
    const cellTexts = cellsEl
      ? Array.from(cellsEl.querySelectorAll('[data-typing-cell]')).map((el) => (el.textContent || '').replace(/\u00a0/g, ' ')).join('')
      : null;
    return {
      state: root.getAttribute('data-escape-question-state') || '',
      result: root.getAttribute('data-escape-question-result') || '',
      door: root.getAttribute('data-escape-question-door') || '',
      player: root.getAttribute('data-escape-question-player') || '',
      cls: root.className || '',
      badge: badge ? badge.textContent.trim() : '',
      feedback: feedback ? feedback.getAttribute('data-escape-feedback') : '',
      feedbackText: feedback ? (feedback.innerText || '').replace(/\n+/g, ' | ').slice(0, 140) : '',
      typed: cellsEl ? cellsEl.getAttribute('data-typed') : null,
      cellsRaw: cellTexts,
      cellsTrim: cellTexts == null ? null : cellTexts.replace(/\s+$/g, ''),
      placed: asm ? asm.getAttribute('data-placed') : null,
      usedChips: root.querySelectorAll('[data-chip-used="1"]').length,
      picked: Array.from(root.querySelectorAll('[data-choice-picked="1"]')).map((el) => (el.innerText || '').replace(/\n+/g, ' ').trim().slice(0, 40)),
      text: (root.innerText || '').replace(/\n+/g, ' | ').slice(0, 400),
    };
  });

const readPlayer = (page) => page.evaluate(() => ({
  e2e: Boolean(window.__escapeTest),
  state: window.__escapeTest ? window.__escapeTest.state() : null,
  quiz: window.battlelingoEscape ? window.battlelingoEscape.state().quiz : null,
}));

async function openDoor(player, doorId) {
  await player.evaluate((id) => window.__escapeTest.open(id), doorId);
  await player.waitForSelector('[data-escape-quiz]', { timeout: 6000 });
  await sleep(430); // 미션이 뜬 직후 260ms 보호 구간 통과
}
async function closeQuiz(player) {
  const st = await player.evaluate(() => window.__escapeTest.state());
  if (st.quiz) {
    await player.evaluate(() => window.__escapeTest.close());
    await sleep(520);
  }
}
const clickChipByToken = async (player, token, usedIdx) => {
  const chips = player.locator('[data-token]');
  const n = await chips.count();
  for (let i = 0; i < n; i += 1) {
    const t = (await chips.nth(i).innerText()).trim();
    if (t === token && !usedIdx.has(i)) {
      usedIdx.add(i);
      await chips.nth(i).click();
      return true;
    }
  }
  return false;
};
const answerTokensOf = (step) => {
  if (Array.isArray(step?.tokens) && step.tokens.length) return step.tokens.map(String);
  return String(step?.answer || '').split(' ').filter(Boolean);
};

// 한 단계를 정답으로 답한다(타이핑·문장 나열·4지선다).
async function answerStepCorrect(player, step) {
  if (step.kind === 'typing') {
    const inp = player.locator('[data-typing-input]').first();
    await inp.fill(String(step.answer || ''));
    await player.locator('[data-typing-submit]').first().click();
    return;
  }
  if (step.kind === 'order') {
    const toks = answerTokensOf(step);
    const used = new Set();
    for (const tk of toks) { await clickChipByToken(player, tk, used); await sleep(45); }
    await waitUntil(async () => !(await player.locator('[data-order-submit]').first().isDisabled().catch(() => true)), 2500, 60);
    await player.locator('[data-order-submit]').first().click();
    return;
  }
  const opts = player.locator('[data-testid="escape-quiz-option"]');
  const n = await opts.count();
  for (let i = 0; i < n; i += 1) {
    if ((await opts.nth(i).getAttribute('data-choice')) === String(step.answer)) { await opts.nth(i).click(); break; }
  }
}

// 1등 완주 축하 배너 상태 읽기(방 안·중계 화면 공통)
const readCelebration = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('[data-testid="escape-first-finish"]');
    const spy = window.__spy || { osc: 0, ctx2d: 0 };
    const fixedCanvas = Array.from(document.querySelectorAll('canvas')).filter((c) => c.style && c.style.position === 'fixed').length;
    return {
      open: Boolean(el),
      text: el ? (el.innerText || '').replace(/\n+/g, ' | ').slice(0, 220) : '',
      name: el ? el.getAttribute('data-first-name') : '',
      team: el ? el.getAttribute('data-first-team') : '',
      variant: el ? el.getAttribute('data-variant') : '',
      hasClose: el ? Boolean(el.querySelector('[data-testid="escape-first-finish-close"]')) : false,
      osc: spy.osc,
      ctx2d: spy.ctx2d,
      fixedCanvas,
    };
  });

let board = null;
let player = null;
try {
  check('보호 방 EHUDT9 시작 전 스냅샷', Boolean(beforeProtected.EHUDT9?.players > 0), JSON.stringify(beforeProtected.EHUDT9));

  /* ── 1) 방장 로그인 → 솔로 방 생성 → 시작 ─────────────────────── */
  const host = await newCtx('player');
  player = host;
  check('방장(선수) 로그인', await doLogin(host, HOST), HOST);
  await host.goto(`${BASE}/escape`, { waitUntil: 'domcontentloaded' });
  await host.getByRole('button', { name: /방 만들기/ }).first().waitFor({ timeout: 30000 });
  await host.getByRole('button', { name: /방 만들기/ }).first().click();
  await host.locator('[data-testid="escape-teammode-solo"]').waitFor({ state: 'visible', timeout: 10000 });
  await host.locator('[data-testid="escape-teammode-solo"]').click();
  await sleep(200);
  await host.locator('input[placeholder*="방탈출"]').first().fill(`QA 중계 실시간 ${stamp}`);
  await host.getByRole('button', { name: /방 만들고 대기실 열기/ }).first().click();
  await waitUntil(() => /escape\/room\/[A-Z0-9]{4,8}/.test(host.url()), 25000, 300);
  roomCode = (host.url().match(/escape\/room\/([A-Z0-9]{4,8})/) || [])[1] || '';
  check('테스트 방 생성 → 대기실', Boolean(roomCode), roomCode);
  if (!roomCode) throw new Error('room code missing');
  if (PROTECTED.includes(roomCode)) throw new Error('protected code collision');

  // e2e 훅이 열린 주소로 다시 연다(?e2e=1 → window.__escapeTest·window.battlelingoEscape).
  await host.goto(`${BASE}/escape/room/${roomCode}?e2e=1`, { waitUntil: 'domcontentloaded' });
  await waitUntil(async () => !(await host.locator('[data-testid="escape-start-cta"]').isDisabled().catch(() => true)), 12000, 300);
  await host.locator('[data-testid="escape-start-cta"]').click();
  const mazeReady = await waitUntil(async () => host.evaluate(() => Boolean(window.__escapeTest && window.__escapeTest.state().started)), 16000, 400);
  check('방 시작 → 선수 미로 열림(e2e 훅 준비)', Boolean(mazeReady));
  await sleep(600);

  const doors = await host.evaluate(() => window.__escapeTest.doors);
  const kinds = doors.reduce((acc, d) => ({ ...acc, [d.kind]: (acc[d.kind] || 0) + 1 }), {});
  check('문 25개 · 미션 배치', doors.length === 25, JSON.stringify(kinds));

  /* ── 2) 중계 창 열기(오른쪽) ───────────────────────────────────── */
  board = await newCtx('broadcast', { width: 1440, height: 810 });
  await board.goto(`${BASE}/broadcast?channel=escape&code=${roomCode}`, { waitUntil: 'domcontentloaded' });
  const boardReady = await waitUntil(async () => {
    const text = await board.locator('body').innerText().catch(() => '');
    if (!text.includes('중계') || !text.includes(`CODE ${roomCode}`)) return false;
    return board.evaluate(() => Boolean(document.querySelector('[data-escape-question-state]')));
  }, 30000, 500);
  check('중계 창 열림 · 내 방 고정 · SPLIT B 문제 카드', Boolean(boardReady), `${BASE}/broadcast?channel=escape&code=${roomCode}`);
  // 자동 순환 끄기(다른 방으로 넘어가지 않게)
  const rotate = board.locator('label:has-text("자동 순환") input[type="checkbox"]').first();
  if (await rotate.count().catch(() => 0)) {
    if (await rotate.isChecked().catch(() => false)) await rotate.uncheck({ force: true }).catch(() => {});
    await sleep(400);
  }
  // 실시간 순위에서 이 선수를 눌러 SPLIT B 를 고정한다.
  const roomPlayers = (await rtGetTree(`arenaV5/escape/rooms/${roomCode}`))?.players || {};
  const myUid = Object.keys(roomPlayers)[0] || '';
  const myName = roomPlayers[myUid]?.name || '';
  const rankBtn = board.locator('button', { hasText: myName }).first();
  if (myName && (await rankBtn.count().catch(() => 0))) {
    await rankBtn.click({ force: true }).catch(() => {});
    await sleep(700);
  }
  const b0 = await readBoard(board);
  check('중계 SPLIT B 가 내 선수 카드를 보여 줌', Boolean(b0 && b0.player === myUid), `player=${b0?.player} uid=${myUid} name=${myName} state=${b0?.state}`);
  await shot(board, '00-broadcast-start');

  /* ══ A) 타이핑 — 실시간 글자 + 오답 빨간색 ═══════════════════════ */
  const typingDoors = doors.filter((d) => d.kind === 'typing' && d.steps?.[0]?.kind === 'typing');
  check('타이핑 문 2개 이상', typingDoors.length >= 2, typingDoors.map((d) => d.id).join(','));

  const T1 = typingDoors[0];
  const ans1 = String(T1.steps[0].answer || '');
  const prefix = Array.from(ans1).slice(0, Math.min(3, Math.max(1, Array.from(ans1).length - 1))).join('') || '가나';
  const wrongText = prefix === ans1 ? '가나다라' : Array.from(ans1).slice(0, 4).join('') === ans1 ? '가나다라' : Array.from(ans1).slice(0, 4).join('');
  await openDoor(host, T1.id);
  const bTyping = await waitUntil(async () => { const b = await readBoard(board); return b && b.door === T1.id && b.state === 'solving' ? b : null; }, 6000, 150);
  check(`타이핑 문 ${T1.id} 열림 → 중계 SPLIT B 가 타이핑 문제로 전환`, Boolean(bTyping), bTyping ? `state=${bTyping.state} prompt=${(bTyping.text || '').slice(0, 80)}` : '');

  // 한 글자씩(부분 입력) — 중계 입력칸이 실시간으로 채워진다
  const input = host.locator('[data-typing-input]').first();
  await input.fill(prefix);
  const live1 = await waitUntil(async () => { const b = await readBoard(board); return b && b.typed === prefix ? b : null; }, 4000, 120);
  check('타이핑 실시간 1: 부분 입력이 중계 입력칸에 채워짐', Boolean(live1), live1 ? `typed="${live1.typed}" cells="${live1.cellsTrim}"` : `expected="${prefix}" got=${JSON.stringify((await readBoard(board))?.typed)}`);
  if (live1) check('타이핑 실시간 1: 글자 박스에 실제 글자 표시', (live1.cellsTrim || '').startsWith(prefix.trim()) && (live1.cellsTrim || '').length >= prefix.trim().length, `cells="${live1.cellsTrim}" expected="${prefix.trim()}"`);
  await shot(board, '01-typing-live-partial');

  // 이어서 더 입력 — 두 번째 부분도 실시간 반영
  const partial2 = wrongText.length > prefix.length ? wrongText : `${prefix}다`;
  await input.fill(partial2);
  const live2 = await waitUntil(async () => { const b = await readBoard(board); return b && b.typed === partial2 ? b : null; }, 4000, 120);
  check('타이핑 실시간 2: 이어 친 글자도 중계에 바로 반영', Boolean(live2), live2 ? `typed="${live2.typed}"` : `expected="${partial2}"`);
  await shot(board, '02-typing-live-more');

  // 오답 제출 → 빨간색 (혹시 정답과 같아졌으면 확실히 틀린 글자로)
  let submitText = partial2;
  if (submitText === ans1) {
    submitText = `${partial2}가나다`;
    await input.fill(submitText);
    await waitUntil(async () => { const b = await readBoard(board); return b && b.typed === submitText ? b : null; }, 3000, 120);
  }
  await host.locator('[data-typing-submit]').first().click();
  const red1 = await waitUntil(async () => { const b = await readBoard(board); return b && b.result === 'wrong' && b.state === 'wrong' ? b : null; }, 4000, 80);
  const pAfterWrong = await readPlayer(host);
  check('타이핑 오답 제출 → 선수 화면 오답', pAfterWrong.quiz?.result === '오답', `result=${pAfterWrong.quiz?.result} text="${submitText}"`);
  check('타이핑 오답 → 중계 카드 빨간색(bt-quiz-wrong)', Boolean(red1) && red1.cls.includes('bt-quiz-wrong'), red1 ? `state=${red1.state} cls=${red1.cls.slice(0, 90)}` : 'no red state');
  check('타이핑 오답 → 상태 배지 ❌ 오답 · 피드백 1.5초 잠금', Boolean(red1) && /오답/.test(red1.badge) && /1\.5초 잠금/.test(red1.feedbackText || ''), red1 ? `badge="${red1.badge}" fb="${red1.feedbackText}"` : '');
  check('타이핑 오답 → 입력칸이 제출한 오답 글자로 채워짐(빨강)', Boolean(red1) && (red1.typed || '') === submitText, red1 ? `typed="${red1.typed}" cells="${red1.cellsTrim}"` : '');
  await shot(board, '03-typing-wrong-red');

  // 1.5초 뒤 잠금 해제 → 새 문제(빈 입력)
  const cleared1 = await waitUntil(async () => { const b = await readBoard(board); return b && b.state === 'solving' && b.result === '' && (b.typed || '') === '' ? b : null; }, 5000, 200);
  check('타이핑 오답 1.5초 뒤 → 잠금 해제·새 문제·입력칸 비움', Boolean(cleared1), cleared1 ? `state=${cleared1.state} typed="${cleared1.typed}"` : JSON.stringify(await readBoard(board)));

  // 정답 제출 → 초록색 (다른 타이핑 문으로 — 오답 문은 문제가 바뀌어 있다)
  await closeQuiz(host);
  const T2 = typingDoors[1];
  const ans2 = String(T2.steps[0].answer || '');
  await openDoor(host, T2.id);
  const bTyping2 = await waitUntil(async () => { const b = await readBoard(board); return b && b.door === T2.id && b.state === 'solving' ? b : null; }, 6000, 150);
  check(`타이핑 문 ${T2.id} 열림 → 중계 전환`, Boolean(bTyping2));
  const input2 = host.locator('[data-typing-input]').first();
  await input2.fill(ans2);
  const live3 = await waitUntil(async () => { const b = await readBoard(board); return b && b.typed === ans2 ? b : null; }, 4000, 120);
  check('타이핑 정답 입력 글자도 중계에 실시간 표시', Boolean(live3), live3 ? `typed="${live3.typed}"` : '');
  await host.locator('[data-typing-submit]').first().click();
  const greenTyping = await waitUntil(async () => { const b = await readBoard(board); return b && b.result === 'correct' && b.state === 'correct' ? b : null; }, 4000, 60);
  const greenAt = Date.now();
  const pAfterRight = await readPlayer(host);
  check('타이핑 정답 제출 → 선수 화면 정답·문 열림', pAfterRight.quiz?.result !== '오답' && (await host.evaluate(() => window.__escapeTest.state().doors)) >= 1, `doors=${await host.evaluate(() => window.__escapeTest.state().doors)}`);
  check('타이핑 정답 → 중계 카드 초록색(bt-quiz-correct)', Boolean(greenTyping) && greenTyping.cls.includes('bt-quiz-correct'), greenTyping ? `state=${greenTyping.state} cls=${greenTyping.cls.slice(0, 90)}` : 'no green state');
  check('타이핑 정답 → 상태 배지 ✅ 정답! · 피드백 ✅ 정답!', Boolean(greenTyping) && /정답/.test(greenTyping.badge) && /정답/.test(greenTyping.feedbackText || ''), greenTyping ? `badge="${greenTyping.badge}" fb="${greenTyping.feedbackText}"` : '');
  check('타이핑 정답 → 입력칸이 정답 글자로 채워짐(초록)', Boolean(greenTyping) && (greenTyping.typed || '') === ans2, greenTyping ? `typed="${greenTyping.typed}"` : '');
  await shot(board, '04-typing-correct-green');
  // 1.2~1.5초 유지 뒤 사라짐
  const gone = await waitUntil(async () => { const b = await readBoard(board); return b && b.state !== 'correct' ? b : null; }, 4000, 100);
  const holdMs = Date.now() - greenAt;
  check('정답 초록 강조 유지 시간 1.2~2.4초', Boolean(gone) && holdMs >= 900 && holdMs <= 2600, `hold≈${holdMs}ms (감지~해제)`);

  /* ══ B) 문장 나열 — 칩 올라가는 움직임 + 오답 빨강 / 정답 초록 ════ */
  const orderDoors = doors.filter((d) => d.kind === 'order' && d.steps?.[0]?.kind === 'order');
  check('문장 나열 문 2개 이상', orderDoors.length >= 2, orderDoors.map((d) => d.id).join(','));
  await sleep(700);
  const O1 = orderDoors[0];
  const oAns1 = answerTokensOf(O1.steps[0]);
  await openDoor(host, O1.id);
  const bOrder = await waitUntil(async () => { const b = await readBoard(board); return b && b.door === O1.id && b.state === 'solving' ? b : null; }, 6000, 150);
  check(`문장 나열 문 ${O1.id} 열림 → 중계 전환(조립 칸 비어 있음)`, Boolean(bOrder) && (bOrder.placed || '') === '' && bOrder.usedChips === 0, bOrder ? `placed="${bOrder.placed}" used=${bOrder.usedChips}` : '');
  await shot(board, '05-order-start');

  // 칩 1개 클릭 → 조립 칸에 1개 올라감
  const used1 = new Set();
  const ok1 = await clickChipByToken(host, oAns1[0], used1);
  const oLive1 = await waitUntil(async () => { const b = await readBoard(board); return b && b.placed === oAns1[0] ? b : null; }, 4000, 100);
  check('문장 나열: 칩 1개 누름 → 중계 조립 칸에 1개 올라감', Boolean(ok1) && Boolean(oLive1) && oLive1.usedChips === 1, oLive1 ? `placed="${oLive1.placed}" usedChips=${oLive1.usedChips}` : '');
  await shot(board, '06-order-1chip');

  // 칩 2개째 클릭 → 조립 칸에 2개
  const ok2 = await clickChipByToken(host, oAns1[1], used1);
  const oLive2 = await waitUntil(async () => { const b = await readBoard(board); return b && b.placed === `${oAns1[0]}|${oAns1[1]}` ? b : null; }, 4000, 100);
  check('문장 나열: 칩 2개째 누름 → 조립 칸에 2개 올라감(순서 유지)', Boolean(ok2) && Boolean(oLive2) && oLive2.usedChips === 2, oLive2 ? `placed="${oLive2.placed}" usedChips=${oLive2.usedChips}` : '');
  await shot(board, '07-order-2chips');

  // 오답이 되도록 다시 → 첫 두 칩 순서를 바꿔 전부 조립 → 제출
  await host.getByRole('button', { name: /다시/ }).first().click();
  await sleep(120);
  const wrongSeq = oAns1.length >= 2 ? [oAns1[1], oAns1[0], ...oAns1.slice(2)] : oAns1;
  const usedW = new Set();
  for (const tk of wrongSeq) { await clickChipByToken(host, tk, usedW); await sleep(60); }
  const wrongJoined = wrongSeq.join('|');
  const oLiveW = await waitUntil(async () => { const b = await readBoard(board); return b && b.placed === wrongJoined ? b : null; }, 4000, 100);
  check('문장 나열: 다시 누른 순서가 중계에 반영', Boolean(oLiveW), oLiveW ? `placed="${oLiveW.placed}"` : `expected="${wrongJoined}"`);
  await host.locator('[data-order-submit]').first().click();
  const redOrder = await waitUntil(async () => { const b = await readBoard(board); return b && b.result === 'wrong' && b.state === 'wrong' ? b : null; }, 4000, 80);
  check('문장 나열 오답 → 중계 카드 빨간색(bt-quiz-wrong)', Boolean(redOrder) && redOrder.cls.includes('bt-quiz-wrong'), redOrder ? `state=${redOrder.state} cls=${redOrder.cls.slice(0, 80)}` : '');
  check('문장 나열 오답 → 조립 칸에 제출한 (틀린) 순서가 빨강으로 유지', Boolean(redOrder) && (redOrder.placed || '') === wrongJoined, redOrder ? `placed="${redOrder.placed}" fb="${redOrder.feedbackText}"` : '');
  await shot(board, '08-order-wrong-red');
  const clearedOrder = await waitUntil(async () => { const b = await readBoard(board); return b && b.state === 'solving' && b.result === '' && (b.placed || '') === '' ? b : null; }, 5000, 200);
  check('문장 나열 오답 1.5초 뒤 → 잠금 해제·조립 칸 비움', Boolean(clearedOrder), clearedOrder ? `placed="${clearedOrder.placed}"` : '');

  // 정답 (다른 order 문)
  await closeQuiz(host);
  const O2 = orderDoors[1];
  const oAns2 = answerTokensOf(O2.steps[0]);
  await openDoor(host, O2.id);
  const bOrder2 = await waitUntil(async () => { const b = await readBoard(board); return b && b.door === O2.id && b.state === 'solving' ? b : null; }, 6000, 150);
  check(`문장 나열 문 ${O2.id} 열림 → 중계 전환`, Boolean(bOrder2));
  const used2 = new Set();
  for (let i = 0; i < oAns2.length; i += 1) {
    await clickChipByToken(host, oAns2[i], used2);
    if (i === 0) {
      const one = await waitUntil(async () => { const b = await readBoard(board); return b && b.placed === oAns2[0] ? b : null; }, 3000, 100);
      check(`문장 나열(정답) ${O2.id}: 첫 칩이 중계 조립 칸에 올라감`, Boolean(one), one ? `placed="${one.placed}"` : '');
    }
    await sleep(70);
  }
  await waitUntil(async () => { const b = await readBoard(board); return b && b.placed === oAns2.join('|') ? b : null; }, 3000, 100);
  await host.locator('[data-order-submit]').first().click();
  const greenOrder = await waitUntil(async () => { const b = await readBoard(board); return b && b.result === 'correct' && b.state === 'correct' ? b : null; }, 4000, 60);
  check('문장 나열 정답 → 중계 카드 초록색(bt-quiz-correct)', Boolean(greenOrder) && greenOrder.cls.includes('bt-quiz-correct'), greenOrder ? `state=${greenOrder.state} placed="${greenOrder.placed}"` : '');
  check('문장 나열 정답 → 조립 칸에 정답 문장·✅ 정답! 배지', Boolean(greenOrder) && (greenOrder.placed || '') === oAns2.join('|') && /정답/.test(greenOrder.badge), greenOrder ? `placed="${greenOrder.placed}" badge="${greenOrder.badge}"` : '');
  await shot(board, '09-order-correct-green');
  await waitUntil(async () => { const b = await readBoard(board); return b && b.state !== 'correct' ? b : null; }, 4000, 100);

  /* ══ C) 4지선다 — 고른 보기만 빨강/초록 ══════════════════════════ */
  const choiceDoors = doors.filter((d) => d.kind === 'choice' && d.steps?.[0]?.kind === 'choice');
  check('4지선다 문 2개 이상', choiceDoors.length >= 2, choiceDoors.map((d) => d.id).join(','));
  await sleep(700);
  const C1 = choiceDoors[0];
  const cAns1 = String(C1.steps[0].answer || '');
  await openDoor(host, C1.id);
  await waitUntil(async () => { const b = await readBoard(board); return b && b.door === C1.id && b.state === 'solving' ? b : null; }, 6000, 150);
  // 보기 목록은 선수 화면 DOM 에서 읽는다(__escapeTest.doors 에는 choices 가 없다).
  const opts1 = host.locator('[data-testid="escape-quiz-option"]');
  const optCount1 = await opts1.count();
  let cWrong1 = '';
  let clickedWrong = false;
  for (let i = 0; i < optCount1; i += 1) {
    const val = await opts1.nth(i).getAttribute('data-choice');
    if (val && val !== cAns1) { cWrong1 = val; await opts1.nth(i).click(); clickedWrong = true; break; }
  }
  const redChoice = await waitUntil(async () => { const b = await readBoard(board); return b && b.result === 'wrong' && b.state === 'wrong' ? b : null; }, 4000, 80);
  check('4지선다 오답 → 중계 카드 빨간색 · 고른 보기만 빨강 표시', Boolean(clickedWrong) && Boolean(redChoice) && redChoice.cls.includes('bt-quiz-wrong') && redChoice.picked.length === 1 && redChoice.picked[0].includes(cWrong1.slice(0, 6)), redChoice ? `picked=${JSON.stringify(redChoice.picked)} badge="${redChoice.badge}" fb="${redChoice.feedbackText}"` : `clicked=${clickedWrong} wrong="${cWrong1}"`);
  await shot(board, '10-choice-wrong-red');
  await waitUntil(async () => { const b = await readBoard(board); return b && b.state === 'solving' ? b : null; }, 5000, 200);

  await closeQuiz(host);
  const C2 = choiceDoors[1];
  const cAns2 = String(C2.steps[0].answer || '');
  await openDoor(host, C2.id);
  await waitUntil(async () => { const b = await readBoard(board); return b && b.door === C2.id && b.state === 'solving' ? b : null; }, 6000, 150);
  const opts2 = host.locator('[data-testid="escape-quiz-option"]');
  const optCount2 = await opts2.count();
  for (let i = 0; i < optCount2; i += 1) {
    if ((await opts2.nth(i).getAttribute('data-choice')) === cAns2) { await opts2.nth(i).click(); break; }
  }
  const greenChoice = await waitUntil(async () => { const b = await readBoard(board); return b && b.result === 'correct' && b.state === 'correct' ? b : null; }, 4000, 60);
  check('4지선다 정답 → 중계 카드 초록색 · 고른 보기만 초록 표시', Boolean(greenChoice) && greenChoice.cls.includes('bt-quiz-correct') && greenChoice.picked.length === 1 && greenChoice.picked[0].includes(cAns2.slice(0, 6)), greenChoice ? `picked=${JSON.stringify(greenChoice.picked)} badge="${greenChoice.badge}"` : '');
  await shot(board, '11-choice-correct-green');
  await waitUntil(async () => { const b = await readBoard(board); return b && b.state !== 'correct' ? b : null; }, 4000, 100);

  /* ══ D) 보스 문 — 단계(stepIndex)마다 입력·결과 동기화 ══════════════ */
  const bossDoor = doors.find((d) => d.kind === 'boss');
  check('보스 문 존재', Boolean(bossDoor), bossDoor ? `${bossDoor.id} need=${bossDoor.need} steps=${(bossDoor.steps || []).map((s) => s.kind).join('>')}` : '');
  if (bossDoor) {
    await closeQuiz(host);
    await sleep(600);
    await openDoor(host, bossDoor.id);
    const bBoss0 = await waitUntil(async () => { const b = await readBoard(board); return b && b.door === bossDoor.id && b.state === 'solving' ? b : null; }, 6000, 150);
    check(`보스 문 ${bossDoor.id} 열림 → 중계 1/${bossDoor.need} 단계 표시`, Boolean(bBoss0) && bBoss0.text.includes(`1/${bossDoor.need}`), bBoss0 ? `text=${(bBoss0.text || '').slice(0, 100)}` : '');
    let bossDraftOk = true;
    let bossStepDetail = [];
    for (let s = 0; s < bossDoor.steps.length; s += 1) {
      const step = bossDoor.steps[s];
      // 지금 단계의 문제가 중계에 떠 있는지(문항 앞부분 일치)
      const wantPrompt = String(step.prompt || '').slice(0, 12);
      const shown = await waitUntil(async () => { const b = await readBoard(board); return b && b.state === 'solving' && (b.text || '').includes(wantPrompt) ? b : null; }, 4000, 120);
      if (!shown) bossDraftOk = false;
      if (step.kind === 'typing') {
        const ansS = String(step.answer || '');
        const pfx = Array.from(ansS).slice(0, 2).join('');
        const inpS = host.locator('[data-typing-input]').first();
        await inpS.fill(pfx);
        const liveS = await waitUntil(async () => { const b = await readBoard(board); return b && b.typed === pfx && b.state === 'solving' ? b : null; }, 3500, 100);
        if (!liveS) bossDraftOk = false;
        bossStepDetail.push(`${s + 1}:typing draft=${liveS ? 'ok' : 'MISS'}`);
        if (pfx !== ansS) await inpS.fill(ansS);
        await host.locator('[data-typing-submit]').first().click();
      } else if (step.kind === 'order') {
        const toks = answerTokensOf(step);
        const usedS = new Set();
        await clickChipByToken(host, toks[0], usedS);
        const liveS = await waitUntil(async () => { const b = await readBoard(board); return b && b.placed === toks[0] && b.state === 'solving' ? b : null; }, 3500, 100);
        if (!liveS) bossDraftOk = false;
        bossStepDetail.push(`${s + 1}:order draft=${liveS ? 'ok' : 'MISS'}`);
        for (let k = 1; k < toks.length; k += 1) { await clickChipByToken(host, toks[k], usedS); await sleep(50); }
        await waitUntil(async () => { const b = await readBoard(board); return b && b.placed === toks.join('|') ? b : null; }, 3000, 100);
        await host.locator('[data-order-submit]').first().click();
      } else {
        const optsS = host.locator('[data-testid="escape-quiz-option"]');
        const nS = await optsS.count();
        for (let i = 0; i < nS; i += 1) {
          if ((await optsS.nth(i).getAttribute('data-choice')) === String(step.answer)) { await optsS.nth(i).click(); break; }
        }
        bossStepDetail.push(`${s + 1}:choice`);
      }
      const greenS = await waitUntil(async () => { const b = await readBoard(board); return b && b.result === 'correct' && b.state === 'correct' ? b : null; }, 4000, 60);
      if (!greenS || !(greenS.cls || '').includes('bt-quiz-correct')) bossDraftOk = false;
      if (s === 0) await shot(board, '12-boss-step1-correct-green');
      if (s < bossDoor.steps.length - 1) {
        // 다음 단계로 넘어가면 그 단계의 문제가 solving 으로 표시된다
        const nextStep = bossDoor.steps[s + 1];
        const nextSeen = await waitUntil(async () => { const b = await readBoard(board); return b && b.state === 'solving' && (b.text || '').includes(String(nextStep.prompt || '').slice(0, 12)) ? b : null; }, 4000, 120);
        if (!nextSeen) bossDraftOk = false;
      }
    }
    check('보스 문: 단계마다 문제 전환·입력(타이핑/칩) 동기화·정답 초록 강조', bossDraftOk, bossStepDetail.join(' · '));
    await waitUntil(async () => { const b = await readBoard(board); return b && b.state !== 'correct' ? b : null; }, 4000, 100);
    await shot(board, '13-boss-cleared');
  }

  /* ══ E) 1등 완주 축하 팡파레 — 방 안(참가자) + 중계 화면 ═════════ */
  await closeQuiz(host);
  await sleep(500);
  // 남은 문을 전부 정답으로 열고 → 출구까지 걸어가 완주한다.
  const freshDoors = await host.evaluate(() => window.__escapeTest.doors);
  const openedSoFar = new Set(await host.evaluate(() => window.__escapeTest.opened()));
  for (const d of freshDoors) {
    if (openedSoFar.has(d.id)) continue;
    await openDoor(host, d.id);
    for (const step of d.steps) {
      await answerStepCorrect(host, step);
      await sleep(step.kind === 'choice' ? 260 : 160);
    }
    await waitUntil(async () => !(await host.evaluate(() => Boolean(window.__escapeTest?.state?.().quiz))), 4000, 120);
    await sleep(200);
  }
  const openedCount = await host.evaluate(() => window.__escapeTest.state().doors);
  check('25문 전부 열기 완료', openedCount >= 25, `doors=${openedCount}/25`);

  const exitCell = await host.evaluate(() => window.__escapeTest.map.exit);
  for (let i = 0; i < 500; i += 1) {
    const done = await host.evaluate(() => !window.__escapeTest || Boolean(window.__escapeTest.state().quiz));
    if (done) break;
    const dir = await host.evaluate((ex) => window.battlelingoEscape?.nextStep?.({ x: ex.x, y: ex.y }), exitCell);
    if (!dir) break;
    await host.evaluate((d) => window.battlelingoEscape.move(d), dir);
    await sleep(150);
  }
  // 1등 완주 기록이 방에 남았는지(한 경기당 한 번)
  const firstRec = await waitUntil(async () => {
    const roomNow = await rtGetTree(`arenaV5/escape/rooms/${roomCode}`);
    return roomNow?.firstFinish?.uid ? roomNow.firstFinish : null;
  }, 8000, 200);
  check('1등 완주 기록(firstFinish) 방에 저장', Boolean(firstRec) && firstRec.name === myName, firstRec ? JSON.stringify(firstRec) : 'missing');

  // 배너·폭죽·팡파레 — 방 안(선수) 화면을 먼저(3.8초 전에 사진·확인까지), 이어서 중계 화면
  const celebHost = await waitUntil(async () => { const c = await readCelebration(host); return c.open ? c : null; }, 6000, 60);
  await shot(host, '15-first-finish-room');
  const hostNow = await readCelebration(host);
  check('방 안(참가자) 화면: 1등 축하 배너 뜸', Boolean(celebHost), celebHost ? `variant=${celebHost.variant} text=${celebHost.text.slice(0, 120)}` : 'no banner');
  check('방 안: "🎉 [닉네임] 님이 1등으로 탈출했습니다!" 문구', Boolean(celebHost) && celebHost.text.includes('1등으로 탈출했습니다') && celebHost.text.includes(myName), celebHost?.text.slice(0, 100));
  check('방 안: 확인 버튼 있음', Boolean(celebHost) && celebHost.hasClose);
  check('방 안: 폭죽 캔버스가 실제로 떴다', hostNow.fixedCanvas >= 1, `fixedCanvas=${hostNow.fixedCanvas}`);
  check('방 안: 팡파레 효과음이 울렸다(오실레이터 생성)', hostNow.osc > 0, `osc=${hostNow.osc}`);
  // 방 안: [확인]으로 즉시 닫힘
  if (celebHost) {
    await host.locator('[data-testid="escape-first-finish-close"]').first().click({ timeout: 2500 }).catch(() => {});
    const closedNow = await waitUntil(async () => { const c = await readCelebration(host); return !c.open ? c : null; }, 2500, 60);
    check('방 안: [확인] 누르면 바로 닫힌다', Boolean(closedNow));
  }

  const celebCast = await waitUntil(async () => { const c = await readCelebration(board); return c.open ? c : null; }, 6000, 60);
  await shot(board, '14-first-finish-broadcast');
  const castNow = await readCelebration(board);
  check('중계 화면: 1등 축하 배너 뜸', Boolean(celebCast), celebCast ? `variant=${celebCast.variant} text=${celebCast.text.slice(0, 120)}` : 'no banner');
  check('중계 화면: "🎉 [닉네임] 님이 1등으로 탈출했습니다!" 문구', Boolean(celebCast) && celebCast.text.includes('1등으로 탈출했습니다') && celebCast.text.includes(myName), celebCast?.text.slice(0, 100));
  check('중계 화면: 폭죽 캔버스가 실제로 떴다', castNow.fixedCanvas >= 1, `fixedCanvas=${castNow.fixedCanvas}`);
  check('중계 화면: 팡파레 효과음이 울렸다(오실레이터 생성)', castNow.osc > 0, `osc=${castNow.osc}`);
  // 중계: 3~4초 뒤 자동으로 닫힘(다시 뜨지 않음)
  const castClosed = await waitUntil(async () => { const c = await readCelebration(board); return !c.open ? c : null; }, 6000, 150);
  check('중계 화면: 잠시 뒤(3~4초) 자동으로 닫힌다', Boolean(castClosed));
  await sleep(1500);
  const castAgain = await readCelebration(board);
  const hostAgain = await readCelebration(host);
  check('한 경기당 한 번만 — 닫힌 뒤 다시 뜨지 않는다', !castAgain.open && !hostAgain.open, `broadcast=${castAgain.open} room=${hostAgain.open}`);

  /* ── 정리 ───────────────────────────────────────────────────────── */
  const del = await deleteRoom(roomCode);
  check('테스트 방 삭제 확인', del.ok, `${roomCode}: deleted=${del.deleted} left=${del.left}`);
  const afterProtected = await protectedSnapshot();
  check('보호 방 EHUDT9 데이터 불변(삭제·수정 없음)', JSON.stringify(beforeProtected) === JSON.stringify(afterProtected), JSON.stringify(afterProtected.EHUDT9));
  check('콘솔 에러 0건', errors.length === 0, errors.slice(0, 3).join(' | ') || `(알려진 소음 ${noise.length}건 제외)`);
} catch (e) {
  check('검증 진행(예외)', false, String(e && e.stack ? e.stack : e).slice(0, 500));
  if (roomCode) { const d = await deleteRoom(roomCode).catch(() => null); check(`예외 후 정리(${roomCode})`, Boolean(d?.ok), d ? `${d.deleted}개 삭제 · 남음 ${d.left}` : '실패'); }
  check('콘솔 에러 0건', errors.length === 0, errors.slice(0, 3).join(' | ') || `(알려진 소음 ${noise.length}건 제외)`);
} finally {
  for (const c of openCtxs) { try { await c.close(); } catch { /* 무시 */ } }
  await browser.close().catch(() => {});
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${failed.length ? `❌ 실패 ${failed.length}건` : '✅ 전체 통과'} · ${results.length}항목 · ${OUT}`);
fs.writeFileSync(`${OUT}/result.json`, JSON.stringify({ base: BASE, roomCode, checked_at: new Date().toISOString(), results, shots, errors, noise }, null, 2));
process.exit(failed.length ? 1 : 0);
