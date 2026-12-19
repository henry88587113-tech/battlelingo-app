/**
 * verify-escape-login-team-1218.mjs — 배틀링고 이식판 방탈출 로그인 필수 + 팀 바꾸기 UI + 방장 관전 검증
 *
 *  1) 비로그인으로 /escape/room/$code(쿼리 ?nick·team 포함)에 들어오면
 *     - 게스트 자동 입장이 막히고 [로그인 · 무료 회원가입하고 방 들어가기] 안내 카드가 뜬다(방 인원 변화 0).
 *     - 버튼 → /login(returnTo=원래 주소+쿼리) → 회원가입 → 원래 방(쿼리 포함)으로 자동 복귀 → 대기실 합류·팀 반영.
 *  2) 로그인 계정으로 초대 링크 → 로그인 → 원래 방 자동 복귀.
 *  3) /escape 입구: 비로그인 안내 + 방 만들기 → 로그인 안내 카드, 방 코드 입장 → 방 페이지 안내로 이어짐. 연습 모드는 그대로.
 *  4) 팀전 2:2 대기실: 내 팀 선택 바(현재 내 팀 ✓ / 상대 팀 옮기기 / 만원 비활성) · 로스터 카드 [이 팀으로 옮기기]
 *     · 블루↔레드 이동이 Firestore와 양쪽 화면에 즉시 반영.
 *  5) 방장이 [선수로 안 뛰고 관전·진행만 하기] → 명단에서 빠지고(0/4명) 방장 권한 유지(시작·초대 링크·방 닫기)
 *     → 학생 4명만으로 시작 → 방장은 관전 화면(중계)으로 구경, 학생은 내 미로.
 *  6) 테스트 방 삭제 확인, 콘솔 에러 0건.
 *
 * 실행: BASE_URL=http://127.0.0.1:8155/battlelingo-app node scripts/verify-escape-login-team-1218.mjs
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';

const requireFromTools = createRequire('/workspace/tools/node_modules/');
const { chromium } = requireFromTools('playwright');

const OUT = process.env.OUT || '/workspace/work/battlelingo-app/captures-escape-login-team-1218';
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8155/battlelingo-app').replace(/\/$/, '');
const PW = process.env.QA_PASSWORD || (process.env.BATTLELINGO_ADMIN_PASSWORD || '');
const REG_EMAIL = process.env.QA_REG_EMAIL || 'qa-bl-reg-1@test.battlelingo.app';
const HOST_EMAIL = process.env.QA_HOST_EMAIL || 'qa-bl-2v2-1@test.battlelingo.app';
const JOIN_EMAIL_1 = process.env.QA_J1_EMAIL || 'qa-bl-2v2-2@test.battlelingo.app';
const JOIN_EMAIL_2 = process.env.QA_J2_EMAIL || 'qa-bl-2v2-3@test.battlelingo.app';
const JOIN_EMAIL_3 = process.env.QA_J3_EMAIL || 'qa-bl-2v2-4@test.battlelingo.app';

const FS_KEY = 'AIzaSyC8pjfIjxip0xc-PY9Dl-HSU4YHv-raXGM';
const FS_PROJECT = 'battlelingo-app-gh';
const FS_BASE = `https://firestore.googleapis.com/v1/projects/${FS_PROJECT}/databases/(default)/documents`;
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
      || (/Failed to load resource: the server responded with a status of 404/.test(text) && /\/battlelingo-app\/(escape|login|mypage|rankings)/.test(loc))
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
    try { const v = await fn(); if (v) return v; } catch { /* 다음 폴링 */ }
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
      where: {
        compositeFilter: {
          op: 'AND',
          filters: [
            { fieldFilter: { field: { fieldPath: 'p' }, op: 'GREATER_THAN_OR_EQUAL', value: { stringValue: prefix } } },
            { fieldFilter: { field: { fieldPath: 'p' }, op: 'LESS_THAN_OR_EQUAL', value: { stringValue: `${prefix}\uf8ff` } } },
          ],
        },
      },
      limit: 2000,
    },
  };
  const r = await fetch(`${FS_BASE}:runQuery?key=${FS_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(q),
  });
  if (!r.ok) return null;
  const rows = await r.json().catch(() => []);
  if (!Array.isArray(rows)) return null;
  const normPath = String(p).replace(/^\/+|\/+$/g, '');
  let own = null;
  const tree = {};
  for (const row of rows) {
    const doc = row.document;
    if (!doc) continue;
    const data = doc.fields || {};
    const rel = String(fromFs(data.path) || '').slice(normPath.length).replace(/^\//, '');
    const val = fromFs(data.v);
    if (!rel) { own = val; continue; }
    const parts = rel.split('/');
    let node = tree;
    for (let i = 0; i < parts.length - 1; i += 1) {
      if (node[parts[i]] == null || typeof node[parts[i]] !== 'object') node[parts[i]] = {};
      node = node[parts[i]];
    }
    if (val == null) delete node[parts[parts.length - 1]];
    else node[parts[parts.length - 1]] = val;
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
      where: {
        compositeFilter: {
          op: 'AND',
          filters: [
            { fieldFilter: { field: { fieldPath: 'p' }, op: 'GREATER_THAN_OR_EQUAL', value: { stringValue: prefix } } },
            { fieldFilter: { field: { fieldPath: 'p' }, op: 'LESS_THAN_OR_EQUAL', value: { stringValue: `${prefix}\uf8ff` } } },
          ],
        },
      },
      limit: 3000,
    },
  };
  const r = await fetch(`${FS_BASE}:runQuery?key=${FS_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(q),
  });
  if (!r.ok) return [];
  const rows = await r.json().catch(() => []);
  return Array.isArray(rows) ? rows.map((row) => row.document).filter(Boolean) : [];
}

async function deleteRoom(code) {
  const c = String(code || '').toUpperCase();
  let deleted = 0;
  for (const root of [`arenaV5/escape/rooms/${c}`, `arenaV5/escape/lobby/${c}`, `arenaV5/escape/results/${c}`]) {
    const docs = await rtDocsUnder(root);
    for (const doc of docs) {
      const r = await fetch(`https://firestore.googleapis.com/v1/${doc.name}?key=${FS_KEY}`, { method: 'DELETE' });
      if (r.ok || r.status === 404) deleted += 1;
    }
  }
  await sleep(300);
  const left = [];
  for (const root of [`arenaV5/escape/rooms/${c}`, `arenaV5/escape/lobby/${c}`]) left.push(...(await rtDocsUnder(root)));
  return { ok: left.length === 0, deleted, left: left.length };
}

const browser = await chromium.launch({
  args: ['--no-sandbox', '--mute-audio', '--disable-dev-shm-usage'],
  executablePath: process.env.CHROME || '/workspace/tools/pw-chromium/chrome-linux/chrome',
});

async function newCtx(tag, viewport = { width: 1280, height: 960 }) {
  const ctx = await browser.newContext({ viewport, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  ctx.setDefaultTimeout(20000);
  ctx.setDefaultNavigationTimeout(60000);
  const page = await ctx.newPage();
  watch(page, tag);
  return { ctx, page };
}

async function doLogin(page, email) {
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
  const seen = await page.locator('#login-email').waitFor({ state: 'visible', timeout: 30000 }).then(() => true).catch(() => false);
  if (!seen) return false;
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(PW);
  await page.locator('button[type="submit"]').first().click();
  return page.waitForURL((u) => !u.pathname.endsWith('/login'), { timeout: 25000 }).then(() => true).catch(() => false);
}

const stamp = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(5, 16).replace(/[-:T]/g, '');
const title = `QA 로그인·관전 검증 ${stamp}`;
let code = '';
const openCtxs = [];

try {
  /* ── 0) 방장 로그인 → 2:2 팀전 방 만들기 ─────────────────────────── */
  const hostC = await newCtx('host');
  openCtxs.push(hostC.ctx);
  const hp = hostC.page;
  const hostLogin = await doLogin(hp, HOST_EMAIL);
  check('방장 계정 로그인', hostLogin, HOST_EMAIL);
  if (!hostLogin) throw new Error('host login failed');

  await hp.goto(`${BASE}/escape`, { waitUntil: 'domcontentloaded' });
  await hp.getByRole('button', { name: /방 만들기/ }).first().waitFor({ timeout: 30000 });
  await hp.getByRole('button', { name: /방 만들기/ }).first().click();
  await hp.locator('[data-testid="escape-teammode-2v2"]').waitFor({ state: 'visible', timeout: 10000 });
  await hp.locator('[data-testid="escape-teammode-2v2"]').click();
  await sleep(300);
  await hp.locator('input[placeholder*="방탈출"]').first().fill(title);
  await hp.getByRole('button', { name: /방 만들고 대기실 열기/ }).first().click();
  const gotUrl = await waitUntil(() => /escape\/room\/[A-Z0-9]{4,8}/.test(hp.url()), 25000, 300);
  code = (hp.url().match(/escape\/room\/([A-Z0-9]{4,8})/) || [])[1] || '';
  check('2:2 팀전 방 만들기(로그인 방장)', Boolean(gotUrl && code), code ? `방 코드 ${code}` : hp.url());
  if (!code) throw new Error('room code missing');
  const roomPath = `arenaV5/escape/rooms/${code}`;

  const room1 = await waitUntil(async () => {
    const r = await rtGetTree(roomPath);
    return r && r.code && Object.keys(r.players || {}).length >= 1 ? r : null;
  }, 12000, 400);
  const hostUid = room1?.hostUid || '';
  check('방장이 선수 명단에 자동 입장(1/4명)', Boolean(room1 && room1.players?.[hostUid]), `hostUid=${hostUid} · players=${Object.keys(room1?.players || {}).length}`);
  check('방장 첫 화면: 내 팀 선택 바·현재 내 팀 ✓', (await hp.locator('[data-testid="escape-team-switch-bar"]').count()) === 1
    && /현재 내 팀 ✓/.test(await hp.locator('[data-testid="escape-my-team"]').innerText().catch(() => '')),
    (await hp.locator('[data-testid="escape-my-team"]').innerText().catch(() => '')).trim());
  await hp.screenshot({ path: `${OUT}/01-host-waiting-player.png` });

  /* ── 1) 방장: 선수로 안 뛰고 관전·진행만 하기 ──────────────────────── */
  await hp.locator('[data-testid="escape-spectate-only"]').click();
  const spec1 = await waitUntil(async () => {
    const r = await rtGetTree(roomPath);
    return r && r.hostWatching === true && !Object.keys(r.players || {}).includes(hostUid) ? r : null;
  }, 12000, 300);
  check('방장 관전 전환: 선수 명단에서 빠짐 + hostWatching=true', Boolean(spec1), spec1 ? `players=${Object.keys(spec1.players || {}).length} · hostWatching=${spec1.hostWatching}` : '반영 안 됨');
  const capAfterSpec = await waitUntil(async () => {
    const t = (await hp.locator('[data-testid="escape-room-capacity"]').innerText().catch(() => '')).trim();
    return t === '0/4명' ? t : null;
  }, 8000, 250);
  check('관전 전환 후 인원 0/4명(정원·팀 집계 제외)', capAfterSpec === '0/4명', `정원 표시 "${capAfterSpec || ''}"`);
  check('관전 중 안내 + [나도 선수로 참가하기] 버튼', (await hp.locator('[data-testid="escape-spectating-note"]').count()) === 1
    && (await hp.locator('[data-testid="escape-join-spectate"]').count()) === 1, await hp.locator('[data-testid="escape-spectating-note"]').innerText().catch(() => ''));
  const hostCtaSeen = await hp.locator('[data-testid="escape-start-cta"]').count();
  const hostCtaDisabled = await hp.locator('[data-testid="escape-start-cta"]').isDisabled().catch(() => null);
  check('관전 중에도 방장 시작 버튼 유지(선수 0명이라 비활성)', hostCtaSeen === 1 && hostCtaDisabled === true, `cta=${hostCtaSeen} disabled=${hostCtaDisabled}`);
  check('방장 초대 링크 버튼 유지', (await hp.getByRole('button', { name: /초대 링크/ }).count()) >= 1);
  await hp.screenshot({ path: `${OUT}/02-host-spectating-empty.png` });

  // 방장: 나도 선수로 참가하기 → 다시 관전 (왕복)
  await hp.locator('[data-testid="escape-join-spectate"]').click();
  const backJoin = await waitUntil(async () => {
    const r = await rtGetTree(roomPath);
    return r && r.hostWatching === false && Object.keys(r.players || {}).includes(hostUid) ? r : null;
  }, 10000, 300);
  check('관전 중 → [나도 선수로 참가하기] 로 선수 복귀', Boolean(backJoin), backJoin ? `players=${Object.keys(backJoin.players || {}).length} · hostWatching=${backJoin.hostWatching}` : '복귀 안 됨');
  if (backJoin) {
    await hp.locator('[data-testid="escape-spectate-only"]').click();
    const spec2 = await waitUntil(async () => {
      const r = await rtGetTree(roomPath);
      return r && r.hostWatching === true && !Object.keys(r.players || {}).includes(hostUid) ? r : null;
    }, 10000, 300);
    check('다시 [선수로 안 뛰고 관전·진행만 하기] → 0명 유지', Boolean(spec2), spec2 ? `players=${Object.keys(spec2.players || {}).length}` : '반영 안 됨');
  }

  /* ── 2) 비로그인 초대 링크 → 로그인/가입 안내 카드 ───────────────── */
  const guestC = await newCtx('guest-gate');
  openCtxs.push(guestC.ctx);
  const gp = guestC.page;
  const inviteUrl = `${BASE}/escape/room/${code}?nick=${encodeURIComponent('지니')}&team=red`;
  await gp.goto(inviteUrl, { waitUntil: 'domcontentloaded' });
  const gateSeen = await gp.locator('[data-testid="escape-login-required"]').waitFor({ state: 'visible', timeout: 20000 }).then(() => true).catch(() => false);
  const gateText = (await gp.locator('[data-testid="escape-login-required"]').innerText().catch(() => '')).replace(/\s+/g, ' ');
  check('비로그인 초대 링크: 게스트 자동 입장 대신 로그인 안내 카드', gateSeen
    && /방탈출 대회\/대결에 참가하려면 로그인·회원가입이 필요해요/.test(gateText)
    && /로그인 · 무료 회원가입하고 방 들어가기/.test(gateText), gateText.slice(0, 120));
  await sleep(2500);
  const roomAfterGuest = await rtGetTree(roomPath);
  const guestPlayers = Object.entries(roomAfterGuest?.players || {}).filter(([uid]) => uid.startsWith('guest-'));
  check('비로그인 상태에서 게스트(guest-*) 자동 입장 없음', guestPlayers.length === 0 && Object.keys(roomAfterGuest?.players || {}).length === 0,
    `players=${Object.keys(roomAfterGuest?.players || {}).length} guest=${guestPlayers.length}`);
  await gp.screenshot({ path: `${OUT}/03-guest-login-gate.png` });

  // CTA → /login (returnTo = 원래 방 주소 + 쿼리 포함)
  await gp.locator('[data-testid="escape-login-cta"]').click();
  const loginArrived = await gp.waitForURL((u) => u.pathname.endsWith('/login'), { timeout: 15000 }).then(() => true).catch(() => false);
  const loginUrl = new URL(gp.url());
  const returnTo = loginUrl.searchParams.get('returnTo') || '';
  check('CTA → /login 으로 이동 + returnTo 에 원래 방 주소·쿼리 포함', loginArrived
    && returnTo.includes(`/escape/room/${code}`) && returnTo.includes('nick=') && returnTo.includes('team=red'),
    `${loginUrl.pathname}?returnTo=${decodeURIComponent(returnTo).slice(0, 140)}`);
  await gp.screenshot({ path: `${OUT}/04-login-page-returnto.png` });

  // 로그인 페이지 → [회원가입] 링크 → 가입 → 원래 방(쿼리 포함) 자동 복귀
  await gp.getByRole('link', { name: '회원가입' }).first().click();
  const regArrived = await gp.waitForURL((u) => u.pathname.endsWith('/register'), { timeout: 15000 }).then(() => true).catch(() => false);
  check('로그인 화면 [회원가입] 링크 → /register (returnTo 유지)', regArrived && new URL(gp.url()).searchParams.get('returnTo')?.includes(`/escape/room/${code}`), gp.url().split('?')[0]);
  await gp.locator('#register-email').waitFor({ state: 'visible', timeout: 20000 });
  await gp.locator('#register-email').fill(REG_EMAIL);
  await gp.locator('#register-password').fill(PW);
  await gp.locator('#register-confirm').fill(PW);
  await gp.locator('button[type="submit"]').first().click();
  let registered = await gp.waitForURL((u) => u.pathname.includes(`/escape/room/${code}`), { timeout: 8000 }).then(() => true).catch(() => false);
  if (!registered) {
    // 이미 만들어 둔 계정이면 로그인으로 이어 간다(회원가입은 이미 계정이 있다고 안내).
    const curReturn = new URL(gp.url()).searchParams.get('returnTo') || returnTo;
    await gp.goto(`${BASE}/login?returnTo=${encodeURIComponent(curReturn)}`, { waitUntil: 'domcontentloaded' });
    await gp.locator('#login-email').waitFor({ state: 'visible', timeout: 20000 });
    await gp.locator('#login-email').fill(REG_EMAIL);
    await gp.locator('#login-password').fill(PW);
    await gp.locator('button[type="submit"]').first().click();
    registered = await gp.waitForURL((u) => u.pathname.includes(`/escape/room/${code}`), { timeout: 25000 }).then(() => true).catch(() => false);
  }
  const returnedUrl = gp.url();
  check('회원가입/로그인 완료 → 원래 초대 주소(쿼리 nick·team 포함)로 자동 복귀', registered
    && decodeURIComponent(returnedUrl).includes(`/escape/room/${code}`) && returnedUrl.includes('nick=') && returnedUrl.includes('team=red'),
    decodeURIComponent(returnedUrl).replace(BASE, ''));
  const joined1 = await waitUntil(async () => {
    const r = await rtGetTree(roomPath);
    const p = Object.values(r?.players || {});
    return p.length === 1 && p[0].name === '지니' ? r : null;
  }, 15000, 400);
  await gp.locator('[data-testid="escape-room-capacity"]').waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
  const cap1 = (await gp.locator('[data-testid="escape-room-capacity"]').innerText().catch(() => '')).trim();
  check('복귀 후 대기실 자동 합류(닉네임 지니 · 1/4명)', Boolean(joined1) && cap1 === '1/4명', `capacity=${cap1} · 이름=${Object.values(joined1?.players || {}).map((p) => p.name).join(',')}`);
  const teamApplied = await waitUntil(async () => {
    const r = await rtGetTree(roomPath);
    const p = Object.values(r?.players || {});
    return p.length === 1 && p[0].team === 'red' ? r : null;
  }, 12000, 300);
  check('쿼리 team=red 자동 반영(블루 자동배정 → 레드로 이동)', Boolean(teamApplied), `team=${Object.values(teamApplied?.players || {}).map((p) => p.team).join(',')}`);
  const myTeamText1 = await waitUntil(async () => {
    const t = (await gp.locator('[data-testid="escape-my-team"]').innerText().catch(() => '')).trim();
    return /레드팀/.test(t) ? t : null;
  }, 8000, 300);
  check('화면의 현재 내 팀 표시도 레드팀', Boolean(myTeamText1), myTeamText1 || '');
  await gp.screenshot({ path: `${OUT}/05-returned-and-joined.png` });

  /* ── 3) 비로그인 /escape 입구: 안내 + 방 만들기 게이트 + 코드 입장 → 방 안내 + 연습 모드 유지 ── */
  const hubC = await newCtx('guest-hub');
  openCtxs.push(hubC.ctx);
  const hub = hubC.page;
  await hub.goto(`${BASE}/escape`, { waitUntil: 'domcontentloaded' });
  const hubNotice = await hub.locator('[data-testid="escape-hub-login-notice"]').waitFor({ state: 'visible', timeout: 20000 }).then(() => true).catch(() => false);
  check('/escape 입구: 비로그인 로그인 안내 배너', hubNotice, (await hub.locator('[data-testid="escape-hub-login-notice"]').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 90));
  await hub.getByRole('button', { name: /방 만들기/ }).first().click();
  const createGate = await hub.locator('[data-testid="escape-create-login-required"]').waitFor({ state: 'visible', timeout: 10000 }).then(() => true).catch(() => false);
  const createFormShown = await hub.getByRole('button', { name: /방 만들고 대기실 열기/ }).count();
  check('/escape [방 만들기]: 비로그인은 폼 대신 로그인 안내 카드', createGate && createFormShown === 0, `gate=${createGate} form=${createFormShown}`);
  await hub.screenshot({ path: `${OUT}/06-hub-create-gate.png` });
  await hub.locator('[data-testid="escape-create-login-cta"]').click();
  const hubLoginNav = await hub.waitForURL((u) => u.pathname.endsWith('/login'), { timeout: 12000 }).then(() => true).catch(() => false);
  check('/escape 방 만들기 안내 버튼 → /login (returnTo=/escape)', hubLoginNav && (new URL(hub.url()).searchParams.get('returnTo') || '').includes('/escape'), hub.url().split('?')[0]);
  await hub.goto(`${BASE}/escape`, { waitUntil: 'domcontentloaded' });
  await hub.locator('input[placeholder*="K7QF2M"]').fill(code);
  await hub.getByRole('button', { name: '입장', exact: true }).first().click();
  const codeNav = await hub.waitForURL((u) => u.pathname.includes(`/escape/room/${code}`), { timeout: 15000 }).then(() => true).catch(() => false);
  const gateFromCode = await hub.locator('[data-testid="escape-login-required"]').waitFor({ state: 'visible', timeout: 15000 }).then(() => true).catch(() => false);
  check('/escape 초대 코드 입장 → 방 페이지의 로그인 안내로 이어짐', codeNav && gateFromCode, `nav=${codeNav} gate=${gateFromCode}`);
  await hub.goto(`${BASE}/escape/practice`, { waitUntil: 'domcontentloaded' });
  const practiceOk = await hub.locator('[data-testid="escape-setup"]').waitFor({ state: 'visible', timeout: 25000 }).then(() => true).catch(() => false);
  check('연습 모드는 비로그인 그대로 이용 가능', practiceOk, practiceOk ? 'escape-setup 표시' : '연습 모드 화면 없음');

  /* ── 4) 학생 2 (로그인 계정 · 초대 링크 ?nick=민수&team=blue → 안내 → 로그인 → 자동 복귀) ── */
  const s2C = await newCtx('student2');
  openCtxs.push(s2C.ctx);
  const s2 = s2C.page;
  await s2.goto(`${BASE}/escape/room/${code}?nick=${encodeURIComponent('민수')}&team=blue`, { waitUntil: 'domcontentloaded' });
  await s2.locator('[data-testid="escape-login-cta"]').waitFor({ state: 'visible', timeout: 20000 });
  await s2.locator('[data-testid="escape-login-cta"]').click();
  await s2.waitForURL((u) => u.pathname.endsWith('/login'), { timeout: 15000 });
  await s2.locator('#login-email').waitFor({ state: 'visible', timeout: 20000 });
  await s2.locator('#login-email').fill(JOIN_EMAIL_1);
  await s2.locator('#login-password').fill(PW);
  await s2.locator('button[type="submit"]').first().click();
  const s2Back = await s2.waitForURL((u) => u.pathname.includes(`/escape/room/${code}`), { timeout: 25000 }).then(() => true).catch(() => false);
  const s2Joined = await waitUntil(async () => {
    const r = await rtGetTree(roomPath);
    return Object.values(r?.players || {}).length === 2 ? r : null;
  }, 15000, 400);
  check('학생2: 로그인 후 원래 방 자동 복귀 + 합류(2/4명)', s2Back && Boolean(s2Joined), `players=${Object.keys(s2Joined?.players || {}).length}`);

  /* ── 5) 학생 3 입장 → 팀 바꾸기 UI·즉시 반영 ─────────────────────── */
  const s3C = await newCtx('student3');
  openCtxs.push(s3C.ctx);
  const s3 = s3C.page;
  const s3Login = await doLogin(s3, JOIN_EMAIL_2);
  await s3.goto(`${BASE}/escape/room/${code}`, { waitUntil: 'domcontentloaded' });
  const s3Joined = await waitUntil(async () => {
    const r = await rtGetTree(roomPath);
    return Object.values(r?.players || {}).length === 3 ? r : null;
  }, 15000, 400);
  const p3 = Object.values(s3Joined?.players || {}).map((p) => ({ name: p.name, team: p.team }));
  check('학생3 합류(3/4명) · 블루 2(민수·학생3) / 레드 1(지니)', s3Login && Boolean(s3Joined) && p3.filter((x) => x.team === 'blue').length === 2 && p3.filter((x) => x.team === 'red').length === 1, JSON.stringify(p3));

  const s3Bar = await s3.locator('[data-testid="escape-team-switch-bar"]').waitFor({ state: 'visible', timeout: 12000 }).then(() => true).catch(() => false);
  const s3MyTeam = s3Bar ? (await s3.locator('[data-testid="escape-my-team"]').innerText().catch(() => '')).trim() : '';
  const s3BlueDisabled = await s3.locator('[data-testid="escape-team-switch-blue"]').isDisabled().catch(() => null);
  const s3BlueText = (await s3.locator('[data-testid="escape-team-switch-blue"]').innerText().catch(() => '')).trim();
  const s3RedDisabled = await s3.locator('[data-testid="escape-team-switch-red"]').isDisabled().catch(() => null);
  const s3RedText = (await s3.locator('[data-testid="escape-team-switch-red"]').innerText().catch(() => '')).trim();
  check('학생3 화면: 내 팀 선택 바 — 현재 내 팀 ✓(블루) / 레드팀으로 옮기기 활성', s3Bar && /블루팀/.test(s3MyTeam) && s3BlueDisabled === true && /현재 내 팀 ✓/.test(s3BlueText) && s3RedDisabled === false && /레드팀으로 옮기기/.test(s3RedText),
    `myTeam="${s3MyTeam}" blue="${s3BlueText}"(dis=${s3BlueDisabled}) red="${s3RedText}"(dis=${s3RedDisabled})`);
  await s3.screenshot({ path: `${OUT}/07-team-switch-bar-student3.png` });

  // 지니(레드) 화면: 블루팀 만원(2/2) → 블루로 옮기기 (만원) 비활성
  const gBlueDisabled = await gp.locator('[data-testid="escape-team-switch-blue"]').isDisabled().catch(() => null);
  const gBlueText = (await gp.locator('[data-testid="escape-team-switch-blue"]').innerText().catch(() => '')).trim();
  const gRosterBlueDisabled = await gp.locator('[data-testid="escape-team-move-blue"]').isDisabled().catch(() => null);
  const gRosterBlueText = (await gp.locator('[data-testid="escape-team-move-blue"]').innerText().catch(() => '')).trim();
  check('지니(레드) 화면: 블루팀 만원 → (만원) 비활성 + 로스터 카드 버튼도 비활성', gBlueDisabled === true && /만원/.test(gBlueText) && gRosterBlueDisabled === true && /만원/.test(gRosterBlueText),
    `bar="${gBlueText}"(dis=${gBlueDisabled}) roster="${gRosterBlueText}"(dis=${gRosterBlueDisabled})`);
  await gp.screenshot({ path: `${OUT}/08-team-full-waiting-ganie.png` });

  // 학생3: [🔴 레드팀으로 옮기기] 1클릭 → Firestore 즉시 반영 + 지니 화면 로스터에 등장
  await s3.locator('[data-testid="escape-team-switch-red"]').click();
  const movedRed = await waitUntil(async () => {
    const r = await rtGetTree(roomPath);
    return Object.values(r?.players || {}).filter((p) => p.team === 'red').length === 2 ? r : null;
  }, 10000, 250);
  check('학생3 [레드팀으로 옮기기] → Firestore team=red 즉시 반영', Boolean(movedRed), JSON.stringify(Object.values(movedRed?.players || {}).map((p) => `${p.name}:${p.team}`)));
  const gRedRoster = await waitUntil(async () => {
    const t = (await gp.locator('[data-escape-team-roster="red"]').innerText().catch(() => '')).replace(/\s+/g, ' ');
    return /qa-bl-2v2-3/.test(t) ? t : null;
  }, 6000, 250);
  check('지니 화면 레드 로스터에 학생3 즉시 표시(양쪽 화면 동기화)', Boolean(gRedRoster), gRedRoster || '');
  const s3Now = await waitUntil(async () => {
    const t = (await s3.locator('[data-testid="escape-my-team"]').innerText().catch(() => '')).trim();
    return /레드팀/.test(t) ? t : null;
  }, 6000, 250);
  check('학생3 화면도 현재 내 팀 ✓ 레드팀으로 갱신', Boolean(s3Now), s3Now || '');

  // 학생3: 레드 로스터 카드의 [▶ 이 팀으로 옮기기] → 블루 복귀
  const s3MoveBtn = s3.locator('[data-testid="escape-team-move-blue"]');
  const s3MoveEnabled = (await s3MoveBtn.count()) === 1 && !(await s3MoveBtn.isDisabled().catch(() => true));
  const s3MoveText = (await s3MoveBtn.innerText().catch(() => '')).trim();
  if (s3MoveEnabled) await s3MoveBtn.click();
  const movedBlue = await waitUntil(async () => {
    const r = await rtGetTree(roomPath);
    return Object.values(r?.players || {}).filter((p) => p.team === 'blue').length === 2 ? r : null;
  }, 10000, 250);
  check('로스터 카드 [이 팀으로 옮기기] → 블루로 복귀(양방향 이동)', s3MoveEnabled && Boolean(movedBlue), `btn="${s3MoveText}" · ${JSON.stringify(Object.values(movedBlue?.players || {}).map((p) => `${p.name}:${p.team}`))}`);
  await s3.screenshot({ path: `${OUT}/09-team-switched-back.png` });

  /* ── 6) 학생 4 입장 → 4/4 만원 → 방장(관전) 시작 ─────────────────── */
  const s4C = await newCtx('student4');
  openCtxs.push(s4C.ctx);
  const s4 = s4C.page;
  const s4Login = await doLogin(s4, JOIN_EMAIL_3);
  await s4.goto(`${BASE}/escape/room/${code}`, { waitUntil: 'domcontentloaded' });
  const full4 = await waitUntil(async () => {
    const r = await rtGetTree(roomPath);
    return Object.values(r?.players || {}).length === 4 ? r : null;
  }, 15000, 400);
  const teams4 = Object.values(full4?.players || {}).reduce((a, p) => { a[p.team] = (a[p.team] || 0) + 1; return a; }, {});
  check('학생4 합류 → 4/4명 · 블루 2 / 레드 2', s4Login && Boolean(full4) && teams4.blue === 2 && teams4.red === 2, JSON.stringify(teams4));

  // 만원 상태: 학생2(블루) 화면의 레드팀 버튼 (만원) 비활성
  const s2RedDisabled = await s2.locator('[data-testid="escape-team-switch-red"]').isDisabled().catch(() => null);
  const s2RedText = (await s2.locator('[data-testid="escape-team-switch-red"]').innerText().catch(() => '')).trim();
  check('정원 가득(4/4): 상대 팀 버튼 (만원) 비활성', s2RedDisabled === true && /만원/.test(s2RedText), `student2 red="${s2RedText}"(dis=${s2RedDisabled})`);
  const hostCap4 = (await hp.locator('[data-testid="escape-room-capacity"]').innerText().catch(() => '')).trim();
  const hostStartEnabled = await waitUntil(async () => !(await hp.locator('[data-testid="escape-start-cta"]').isDisabled().catch(() => true)), 8000, 300);
  check('방장(관전 중) 화면: 4/4명 · 학생만으로 시작 버튼 활성', hostCap4 === '4/4명' && Boolean(hostStartEnabled), `capacity=${hostCap4} startEnabled=${Boolean(hostStartEnabled)}`);
  await hp.screenshot({ path: `${OUT}/10-host-spectating-full.png` });

  await hp.locator('[data-testid="escape-start-cta"]').click();
  const started = await waitUntil(async () => {
    const r = await rtGetTree(roomPath);
    return r && r.startedAt > 0 && (r.status === 'countdown' || r.status === 'live') ? r : null;
  }, 8000, 250);
  check('방장(관전 중) [게임 시작] → 카운트다운 시작', Boolean(started), started ? `status=${started.status}` : '시작 안 됨');
  const live = await waitUntil(async () => {
    const r = await rtGetTree(roomPath);
    return r && r.status === 'live' ? r : null;
  }, 12000, 300);
  check('게임 진행(live) 전환', Boolean(live), live ? `status=${live.status}` : 'live 아님');

  // 방장: 관전 화면(중계 2분할) — 내 미로 없음, 방 닫기 있음
  const hostCast = await waitUntil(async () => {
    const t = (await hp.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ');
    return /SPLIT A/.test(t) && /중계 \(2분할\)/.test(t) ? t : null;
  }, 15000, 400);
  const hostTxt = (await hp.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ');
  check('방장(관전) 라이브 화면: 중계 뷰(SPLIT A/B) · 순위표 탭 · "내 미로" 없음', Boolean(hostCast) && /순위표/.test(hostTxt) && !/내 미로/.test(hostTxt) && (await hp.locator('[data-testid="escape-play"]').count()) === 0,
    hostCast ? 'SPLIT A 표시 · 내 미로 탭 없음' : '중계 뷰가 뜨지 않음');
  check('방장 권한 유지: [방 닫기] 버튼 표시(관전 중)', (await hp.getByRole('button', { name: '방 닫기' }).count()) >= 1);
  await hp.screenshot({ path: `${OUT}/11-host-spectate-live.png`, fullPage: false });

  // 학생: 내 미로(플레이 화면) 표시
  const s2Play = await s2.locator('[data-testid="escape-play"]').first().waitFor({ state: 'visible', timeout: 15000 }).then(() => true).catch(() => false);
  check('학생2 화면: 게임 시작 후 내 미로(escape-play) 표시', s2Play);
  await s2.screenshot({ path: `${OUT}/12-student-live.png` });

  // 관전 중인 방장은 live 상태에서도 시작/방닫기 조작 후 방 닫기 가능한지(권한) — 닫고 최종 정리
  await hp.getByRole('button', { name: '방 닫기' }).first().click().catch(() => {});
  const closed = await waitUntil(async () => {
    const r = await rtGetTree(roomPath);
    return r && r.status === 'closed' ? r : null;
  }, 10000, 300);
  check('방장(관전 중) [방 닫기] 동작', Boolean(closed), closed ? `status=${closed.status}` : '닫힘 반영 안 됨');

  /* ── 7) 정리 ─────────────────────────────────────────────────────── */
  const del = await deleteRoom(code);
  check('테스트 방(방·로비·결과) 삭제 확인', del.ok, `문서 ${del.deleted}개 삭제 · 남음 ${del.left}개`);

  check('콘솔 에러 0건', errors.length === 0, errors.slice(0, 3).join(' | ') || `(알려진 소음 ${noise.length}건 제외)`);
} catch (e) {
  check('검증 진행(예외)', false, String(e && e.message ? e.message : e).slice(0, 300));
  if (code) {
    const del = await deleteRoom(code).catch(() => null);
    check('예외 후 테스트 방 삭제', Boolean(del?.ok), del ? `문서 ${del.deleted}개 · 남음 ${del.left}개` : '삭제 확인 실패');
  }
} finally {
  for (const c of openCtxs) { try { await c.close(); } catch { /* 무시 */ } }
  await browser.close().catch(() => {});
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${failed.length ? `❌ 실패 ${failed.length}건` : '✅ 전체 통과'} · ${results.length}항목 · ${OUT}`);
fs.writeFileSync(`${OUT}/result.json`, JSON.stringify({ base: BASE, code, checked_at: new Date().toISOString(), results, errors, noise }, null, 2));
process.exit(failed.length ? 1 : 0);
