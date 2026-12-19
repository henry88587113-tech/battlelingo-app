/**
 * verify-escape-locked-public-1218.mjs — 🔒 잠금 방 + 🌐 공개 방 + 매치룸 노출 + 중계 EXIT 배지 검증
 *
 *  1) EscapeEventForm: 공개 범위 [🌐 공개 방] / [🔒 잠금 방(학원·학교 전용)] 선택,
 *     잠금 방은 비밀번호(4자 이상)가 있어야 만들 수 있다.
 *  2) 잠금 방: 방장은 그대로 대기실. 다른 로그인 사용자가 비밀번호 없이 들어오면 잠금 안내가 뜨고(입장 안 됨),
 *     틀린 비밀번호는 오류, 맞는 비밀번호는 입장. 초대 링크(?invite=열쇠)로는 바로 입장한다.
 *     방 기록에는 locked·roomPassword·inviteKey, 로비 요약에는 locked만(비밀번호·열쇠 없음).
 *  3) 방장 [초대 링크] 복사 → 클립보드에 ?invite=열쇠 포함.
 *  4) 방탈출 입구 목록에 잠금 방은 🔒 잠금 배지로 표시.
 *  5) 공개 방은 /korean-battle/rooms (RoomsBoard) '열린 방탈출 공개 방'에 노출, 잠금 방은 미노출.
 *  6) 중계 화면(/broadcast?channel=escape&code=…) 미로에 🚪 EXIT 배지(금색) + 범례가 보인다.
 *  7) 테스트 방 삭제 확인 · 콘솔 에러 0건.
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';

const requireFromTools = createRequire('/workspace/tools/node_modules/');
const { chromium } = requireFromTools('playwright');

const OUT = process.env.OUT || '/workspace/work/battlelingo-app/captures-escape-locked-public-1218';
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8155/battlelingo-app').replace(/\/$/, '');
const PW = process.env.QA_PASSWORD || (process.env.BATTLELINGO_ADMIN_PASSWORD || '');
const HOST = process.env.QA_HOST_EMAIL || 'qa-bl-2v2-1@test.battlelingo.app';
const P1 = process.env.QA_P1_EMAIL || 'qa-bl-2v2-2@test.battlelingo.app';
const P2 = process.env.QA_P2_EMAIL || 'qa-bl-2v2-3@test.battlelingo.app';

const FS_KEY = 'AIzaSyC8pjfIjxip0xc-PY9Dl-HSU4YHv-raXGM';
const FS_BASE = 'https://firestore.googleapis.com/v1/projects/battlelingo-app-gh/databases/(default)/documents';
const enc = (p) => encodeURIComponent(String(p).replace(/^\/+|\/+$/g, ''));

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
      || (/Failed to load resource: the server responded with a status of 404/.test(text) && /\/battlelingo-app\/(escape|login|mypage|rankings|korean-battle|broadcast)/.test(loc))
      || (/Failed to load resource: the server responded with a status of 404/.test(text) && /\/escape(\/|$|\?)/.test(loc))
      || (/@firebase\/firestore/.test(text) && /Could not reach Cloud Firestore backend|code=unavailable/.test(text));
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
  const left = [];
  for (const root of [`arenaV5/escape/rooms/${c}`, `arenaV5/escape/lobby/${c}`]) left.push(...(await rtDocsUnder(root)));
  return { ok: left.length === 0, deleted, left: left.length };
}

const browser = await chromium.launch({ args: ['--no-sandbox', '--mute-audio', '--disable-dev-shm-usage'], executablePath: process.env.CHROME || '/workspace/tools/pw-chromium/chrome-linux/chrome' });
const openCtxs = [];
async function newCtx(tag, viewport = { width: 1280, height: 960 }) {
  const ctx = await browser.newContext({ viewport, locale: 'ko-KR', timezoneId: 'Asia/Seoul', permissions: ['clipboard-read', 'clipboard-write'] });
  ctx.setDefaultTimeout(20000);
  ctx.setDefaultNavigationTimeout(60000);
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

const stamp = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(5, 16).replace(/[-:T]/g, '');
let lockedCode = '';
let publicCode = '';

try {
  /* ── 1) 방장: 🔒 잠금 방 만들기 (비밀번호 2468) ─────────────────── */
  const host = await newCtx('host');
  const hostLogin = await doLogin(host, HOST);
  check('방장 로그인', hostLogin, HOST);
  await host.goto(`${BASE}/escape`, { waitUntil: 'domcontentloaded' });
  await host.getByRole('button', { name: /방 만들기/ }).first().waitFor({ timeout: 30000 });
  await host.getByRole('button', { name: /방 만들기/ }).first().click();
  await host.locator('[data-testid="escape-teammode-solo"]').waitFor({ state: 'visible', timeout: 10000 });
  await host.locator('[data-testid="escape-teammode-solo"]').click();
  await sleep(200);
  const visSeen = await host.locator('[data-testid="escape-visibility"]').waitFor({ state: 'visible', timeout: 8000 }).then(() => true).catch(() => false);
  check('방 만들기 폼에 공개 범위 선택(🌐 공개 방 / 🔒 잠금 방)', visSeen
    && (await host.locator('[data-testid="escape-visibility-public"]').count()) === 1
    && (await host.locator('[data-testid="escape-visibility-locked"]').count()) === 1,
    (await host.locator('[data-testid="escape-visibility"]').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 110));
  await host.locator('[data-testid="escape-visibility-locked"]').click();
  const pwSeen = await host.locator('[data-testid="escape-room-password"]').waitFor({ state: 'visible', timeout: 6000 }).then(() => true).catch(() => false);
  const nameInput = host.locator('input[placeholder*="방탈출"]').first();
  await nameInput.fill(`QA 잠금방 검증 ${stamp}`);
  await sleep(200);
  const submitBtn = host.getByRole('button', { name: /방 만들고 대기실 열기/ }).first();
  const disabledWithoutPw = await submitBtn.isDisabled().catch(() => false);
  await host.locator('[data-testid="escape-room-password"]').fill('2468');
  await sleep(200);
  const enabledWithPw = !(await submitBtn.isDisabled().catch(() => true));
  check('잠금 방: 비밀번호 없으면 만들기 불가 · 입력하면 활성', pwSeen && disabledWithoutPw && enabledWithPw, `pwField=${pwSeen} disabledWithout=${disabledWithoutPw} enabledWith=${enabledWithPw}`);
  await host.screenshot({ path: `${OUT}/01-form-locked.png` });
  await submitBtn.click();
  await waitUntil(() => /escape\/room\/[A-Z0-9]{4,8}/.test(host.url()), 25000, 300);
  lockedCode = (host.url().match(/escape\/room\/([A-Z0-9]{4,8})/) || [])[1] || '';
  check('잠금 방 생성 → 대기실', Boolean(lockedCode), lockedCode);
  if (!lockedCode) throw new Error('locked room code missing');
  const lockedPath = `arenaV5/escape/rooms/${lockedCode}`;
  const roomL = await waitUntil(async () => {
    const r = await rtGetTree(lockedPath);
    return r && r.code && r.locked === true ? r : null;
  }, 12000, 400);
  const lobbyL = await rtGetTree(`arenaV5/escape/lobby/${lockedCode}`);
  check('방 기록: locked=true · roomPassword · inviteKey 저장', Boolean(roomL) && roomL.roomPassword === '2468' && typeof roomL.inviteKey === 'string' && roomL.inviteKey.length >= 4,
    `locked=${roomL?.locked} pw=${roomL?.roomPassword} inviteKey=${roomL?.inviteKey?.slice(0, 6)}…`);
  check('로비 요약: locked 표시만 있고 비밀번호·열쇠는 없음', lobbyL?.locked === true && lobbyL?.roomPassword === undefined && lobbyL?.inviteKey === undefined,
    `lobby.locked=${lobbyL?.locked} hasPassword=${lobbyL?.roomPassword !== undefined} hasKey=${lobbyL?.inviteKey !== undefined}`);
  const hostInLobby = await host.locator('[data-testid="escape-room-capacity"]').waitFor({ state: 'visible', timeout: 12000 }).then(() => true).catch(() => false);
  check('방장은 잠금 방 대기실을 그대로 연다 + 🔒 잠금 방 배지', hostInLobby && (await host.locator('[data-testid="escape-room-locked-badge"]').count()) === 1,
    (await host.locator('[data-testid="escape-room-locked-badge"]').innerText().catch(() => '')).trim());

  // 방장 [초대 링크] → 클립보드에 ?invite=열쇠 포함
  await host.getByRole('button', { name: /초대 링크/ }).first().click();
  await sleep(500);
  const clip = await host.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  check('방장 [초대 링크] → ?invite=열쇠가 들어간 링크 복사', clip.includes(`/escape/room/${lockedCode}`) && clip.includes('invite=') && clip.includes(roomL.inviteKey),
    clip.replace('https://henry88587113-tech.github.io', '').replace('http://127.0.0.1:8155', ''));

  /* ── 2) 다른 로그인 사용자: 비밀번호 없이 → 잠금 안내, 틀린 비번 → 오류, 맞는 비번 → 입장 ── */
  const p1 = await newCtx('player1');
  check('학생1 로그인', await doLogin(p1, P1), P1);
  await p1.goto(`${BASE}/escape/room/${lockedCode}`, { waitUntil: 'domcontentloaded' });
  const lockGateSeen = await p1.locator('[data-testid="escape-room-locked"]').waitFor({ state: 'visible', timeout: 15000 }).then(() => true).catch(() => false);
  const lobbyHidden = (await p1.locator('[data-testid="escape-room-capacity"]').count()) === 0;
  await sleep(2000);
  const before = Object.keys((await rtGetTree(lockedPath))?.players || {}).length;
  check('학생1(비밀번호 없음): 잠금 안내 카드 · 대기실 안 보임 · 입장 안 됨', lockGateSeen && lobbyHidden && before === 1,
    `gate=${lockGateSeen} lobbyHidden=${lobbyHidden} players=${before}`);
  await p1.screenshot({ path: `${OUT}/02-lock-gate.png` });
  await p1.locator('[data-testid="escape-lock-password"]').fill('0000');
  await p1.locator('[data-testid="escape-lock-submit"]').click();
  const wrongMsg = await p1.locator('[data-testid="escape-lock-error"]').waitFor({ state: 'visible', timeout: 4000 }).then(() => true).catch(() => false);
  check('틀린 비밀번호 → 오류 안내(입장 안 됨)', wrongMsg, (await p1.locator('[data-testid="escape-lock-error"]').innerText().catch(() => '')).trim());
  await p1.locator('[data-testid="escape-lock-password"]').fill('2468');
  await p1.locator('[data-testid="escape-lock-submit"]').click();
  const unlockedSeen = await p1.locator('[data-testid="escape-room-capacity"]').waitFor({ state: 'visible', timeout: 12000 }).then(() => true).catch(() => false);
  const joined2 = await waitUntil(async () => Object.keys((await rtGetTree(lockedPath))?.players || {}).length === 2, 10000, 300);
  check('맞는 비밀번호 → 잠금 해제 → 대기실 입장(2명)', unlockedSeen && Boolean(joined2), `capacity=${(await p1.locator('[data-testid="escape-room-capacity"]').innerText().catch(() => '')).trim()} players=${Object.keys((await rtGetTree(lockedPath))?.players || {}).length}`);

  /* ── 3) 초대 링크(?invite=열쇠) 로 로그인 사용자 → 비밀번호 없이 바로 입장 ── */
  const p2 = await newCtx('player2');
  check('학생2 로그인', await doLogin(p2, P2), P2);
  const inviteUrl = `${BASE}/escape/room/${lockedCode}?invite=${encodeURIComponent(roomL.inviteKey)}`;
  await p2.goto(inviteUrl, { waitUntil: 'domcontentloaded' });
  const p2Lobby = await p2.locator('[data-testid="escape-room-capacity"]').waitFor({ state: 'visible', timeout: 15000 }).then(() => true).catch(() => false);
  const p2Gate = (await p2.locator('[data-testid="escape-room-locked"]').count()) > 0;
  const joined3 = await waitUntil(async () => Object.keys((await rtGetTree(lockedPath))?.players || {}).length === 3, 10000, 300);
  check('초대 링크(?invite=열쇠) → 잠금 안내 없이 바로 입장(3명)', p2Lobby && !p2Gate && Boolean(joined3), `lobby=${p2Lobby} gate=${p2Gate} players=${Object.keys((await rtGetTree(lockedPath))?.players || {}).length}`);

  /* ── 4) 방탈출 입구 목록: 잠금 방은 🔒 잠금 배지로 표시 ─────────────── */
  const guest = await newCtx('guest-hub');
  await guest.goto(`${BASE}/escape`, { waitUntil: 'domcontentloaded' });
  const lockBadge = await guest.locator(`[data-testid="escape-room-locked-${lockedCode}"]`).waitFor({ state: 'visible', timeout: 15000 }).then(() => true).catch(() => false);
  check('방탈출 입구 목록에 잠금 방이 🔒 잠금 배지로 표시', lockBadge);
  await guest.screenshot({ path: `${OUT}/03-hub-locked-badge.png` });

  /* ── 5) 🌐 공개 방 생성 → /korean-battle/rooms 에 노출(잠금 방은 미노출) ── */
  await host.goto(`${BASE}/escape`, { waitUntil: 'domcontentloaded' });
  await host.getByRole('button', { name: /방 만들기/ }).first().waitFor({ timeout: 30000 });
  await host.getByRole('button', { name: /방 만들기/ }).first().click();
  await host.locator('[data-testid="escape-teammode-solo"]').waitFor({ state: 'visible', timeout: 10000 });
  await host.locator('[data-testid="escape-teammode-solo"]').click();
  await sleep(200);
  const pubActive = await host.locator('[data-testid="escape-visibility-public"]').getAttribute('class').catch(() => '');
  check('기본 공개 범위는 🌐 공개 방', /cyan-400/.test(pubActive || ''), (pubActive || '').split(' ').slice(0, 3).join(' '));
  await host.locator('input[placeholder*="방탈출"]').first().fill(`QA 공개방 검증 ${stamp}`);
  await host.getByRole('button', { name: /방 만들고 대기실 열기/ }).first().click();
  await waitUntil(() => /escape\/room\/[A-Z0-9]{4,8}/.test(host.url()), 25000, 300);
  publicCode = (host.url().match(/escape\/room\/([A-Z0-9]{4,8})/) || [])[1] || '';
  const roomP = await waitUntil(async () => {
    const r = await rtGetTree(`arenaV5/escape/rooms/${publicCode}`);
    return r && r.code && Object.keys(r.players || {}).length >= 1 ? r : null;
  }, 12000, 400);
  check('🌐 공개 방 생성(locked=false · inviteKey 없음)', Boolean(publicCode) && roomP?.locked === false && !roomP?.inviteKey && !roomP?.roomPassword,
    `code=${publicCode} locked=${roomP?.locked} inviteKey=${JSON.stringify(roomP?.inviteKey)}`);

  const roomsPage = await newCtx('korean-battle-rooms');
  await roomsPage.goto(`${BASE}/korean-battle/rooms`, { waitUntil: 'domcontentloaded' });
  const escSection = await roomsPage.locator('[data-testid="rooms-public-escape"]').waitFor({ state: 'visible', timeout: 20000 }).then(() => true).catch(() => false);
  const pubCard = await waitUntil(async () => (await roomsPage.locator(`[data-testid="rooms-escape-card-${publicCode}"]`).count()) > 0, 15000, 400);
  const lockCard = (await roomsPage.locator(`[data-testid="rooms-escape-card-${lockedCode}"]`).count()) > 0;
  const secText = (await roomsPage.locator('[data-testid="rooms-public-escape"]').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 160);
  check('/korean-battle/rooms 에 열린 방탈출 공개 방 노출(공개 방 카드 보임 · 잠금 방 카드 없음)', escSection && Boolean(pubCard) && !lockCard, `section=${escSection} publicCard=${Boolean(pubCard)} lockedCard=${lockCard} · ${secText}`);
  await roomsPage.screenshot({ path: `${OUT}/04-korean-battle-rooms-public-escape.png` });

  /* ── 6) 공개 방 시작 → 중계 화면 미로 EXIT 배지 ─────────────────── */
  await waitUntil(async () => !(await host.locator('[data-testid="escape-start-cta"]').isDisabled().catch(() => true)), 8000, 300);
  await host.locator('[data-testid="escape-start-cta"]').click();
  const liveP = await waitUntil(async () => {
    const r = await rtGetTree(`arenaV5/escape/rooms/${publicCode}`);
    return r && r.status === 'live' ? r : null;
  }, 15000, 300);
  check('공개 방 시작(live)', Boolean(liveP), liveP ? `status=${liveP.status}` : 'live 아님');

  const cast = await newCtx('broadcast');
  await cast.goto(`${BASE}/broadcast?channel=escape&code=${publicCode}`, { waitUntil: 'domcontentloaded' });
  const legend = await cast.locator('[data-testid="escape-broadcast-exit-legend"]').waitFor({ state: 'visible', timeout: 25000 }).then(() => true).catch(() => false);
  await sleep(2500);
  // 미로 캔버스에 금색(EXIT 배지) 픽셀이 실제로 그려졌는지 확인
  const amber = await cast.evaluate(() => {
    const canvases = [...document.querySelectorAll('canvas')];
    for (const c of canvases) {
      try {
        const ctx = c.getContext('2d');
        const img = ctx.getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        for (let i = 0; i < img.length; i += 4) {
          const r = img[i], g = img[i + 1], b = img[i + 2];
          if (r > 200 && g > 150 && b < 110) n += 1;
        }
        if (n > 30) return { found: true, n, w: c.width, h: c.height };
      } catch { /* 다른 캔버스는 건너뜀 */ }
    }
    return { found: false, n: 0 };
  });
  check('중계 화면 범례에 🚪 EXIT 출구 표시', legend, (await cast.locator('[data-testid="escape-broadcast-exit-legend"]').innerText().catch(() => '')).trim());
  check('중계 미로 캔버스에 금색 EXIT 배지 픽셀 렌더링됨', Boolean(amber?.found), JSON.stringify(amber));
  await cast.screenshot({ path: `${OUT}/05-broadcast-exit.png` });

  /* ── 7) 정리 ─────────────────────────────────────────────────────── */
  const del1 = lockedCode ? await deleteRoom(lockedCode) : { ok: false, deleted: 0, left: -1 };
  const del2 = publicCode ? await deleteRoom(publicCode) : { ok: false, deleted: 0, left: -1 };
  check('테스트 방(잠금·공개) 삭제 확인', del1.ok && del2.ok, `잠금 ${lockedCode}: ${del1.deleted}개/${del1.left}남음 · 공개 ${publicCode}: ${del2.deleted}개/${del2.left}남음`);
  check('콘솔 에러 0건', errors.length === 0, errors.slice(0, 3).join(' | ') || `(알려진 소음 ${noise.length}건 제외)`);
} catch (e) {
  check('검증 진행(예외)', false, String(e && e.message ? e.message : e).slice(0, 300));
  for (const c of [lockedCode, publicCode]) if (c) { const d = await deleteRoom(c).catch(() => null); check(`예외 후 정리(${c})`, Boolean(d?.ok), d ? `${d.deleted}개 삭제 · 남음 ${d.left}` : '실패'); }
} finally {
  for (const c of openCtxs) { try { await c.close(); } catch { /* 무시 */ } }
  await browser.close().catch(() => {});
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${failed.length ? `❌ 실패 ${failed.length}건` : '✅ 전체 통과'} · ${results.length}항목 · ${OUT}`);
fs.writeFileSync(`${OUT}/result.json`, JSON.stringify({ base: BASE, lockedCode, publicCode, checked_at: new Date().toISOString(), results, errors, noise }, null, 2));
process.exit(failed.length ? 1 : 0);
