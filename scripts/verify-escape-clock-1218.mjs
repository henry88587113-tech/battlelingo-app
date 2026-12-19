/**
 * verify-escape-clock-1218.mjs — 방탈출 "곧 시작합니다" 멈춤 버그(기기 시계 오차) + 오래된 대기방 필터 검증
 *
 *  1) 방장·참가자 로그인 → 방탈출 솔로 방 생성(EHUDT9·대회 데이터는 건드리지 않음 — 새 방만).
 *  2) 참가자 브라우저의 Date.now() 를 실제 시각보다 5분 느리게 조작한 뒤 대기실 입장.
 *     → 방장 기기의 startedAt 이 참가자 기기에서는 5분+3.2초 '미래'로 보이는 상태.
 *  3) 방장 시작 → 카운트다운이 5초를 넘기지 않고(최대 5 표시), room.status === "live" 가 되면
 *     참가자 화면이 "곧 시작합니다" 에 갇히지 않고 즉시 미로(EscapeArena)가 열리는지 확인.
 *  4) 시계가 5분 느린 참가자가 실제로 미로에서 이동(Arrow/Down 키)되는지 확인
 *     (EscapeArena startAt 게이트가 내 시계 기준 출발선으로 열렸는지).
 *  5) 탈출 전: 방탈출 입구 목록·중계 목록에서 오래된 대기 방(30분 이상)이 숨겨지는지 확인.
 *  6) 테스트 방 삭제 · EHUDT9 상태 불변 확인 · 콘솔 에러 0건 확인.
 *
 * 실행: BASE_URL=http://127.0.0.1:8155/battlelingo-app node scripts/verify-escape-clock-1218.mjs
 *   라이브: BASE_URL=https://henry88587113-tech.github.io/battlelingo-app node scripts/verify-escape-clock-1218.mjs
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';

const requireFromTools = createRequire('/workspace/tools/node_modules/');
const { chromium } = requireFromTools('playwright');

const OUT = process.env.OUT || '/workspace/work/battlelingo-app/captures-escape-clock-1218';
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:8155/battlelingo-app').replace(/\/$/, '');
const PW = process.env.QA_PASSWORD || (process.env.BATTLELINGO_ADMIN_PASSWORD || '');
const HOST = process.env.QA_HOST_EMAIL || 'qa-bl-2v2-1@test.battlelingo.app';
const P1 = process.env.QA_P1_EMAIL || 'qa-bl-2v2-2@test.battlelingo.app';
const SKEW_MS = 5 * 60 * 1000; // 참가자 기기 시계를 5분 느리게
const PROTECTED = ['EHUDT9'];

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
      || (/fonts\.gstatic\.com/.test(loc + text) && /ERR_INSUFFICIENT_RESOURCES|ERR_FAILED|ERR_ABORTED/.test(text))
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
  const left = (await rtDocsUnder(`arenaV5/escape/rooms/${c}`)).length + (await rtDocsUnder(`arenaV5/escape/lobby/${c}`)).length;
  return { ok: left === 0, deleted, left };
}

// 보호 대상(EHUDT9) 상태 지문 — 시작 전·후가 같아야 한다(절대 건드리지 않음).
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

const browser = await chromium.launch({ args: ['--no-sandbox', '--mute-audio', '--disable-dev-shm-usage'], executablePath: process.env.CHROME || '/workspace/tools/pw-chromium/chrome-linux/chrome' });
const openCtxs = [];
async function newCtx(tag, viewport = { width: 1280, height: 960 }) {
  const ctx = await browser.newContext({ viewport, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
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

const beforeProtected = await protectedSnapshot();
const stamp = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(5, 16).replace(/[-:T]/g, '');
let roomCode = '';

try {
  check('보호 방 EHUDT9 시작 전 스냅샷', Boolean(beforeProtected.EHUDT9?.players > 0), JSON.stringify(beforeProtected.EHUDT9));

  /* ── 0) 오래된 대기 방 필터: 방탈출 입구 목록 ───────────────────── */
  const hub = await newCtx('hub');
  await hub.goto(`${BASE}/escape`, { waitUntil: 'domcontentloaded' });
  await hub.getByRole('button', { name: /방 만들기/ }).first().waitFor({ timeout: 30000 });
  await sleep(1500);
  const hubRoomText = await hub.locator('button').filter({ hasText: /열린 방|명 ·/ }).allInnerTexts().catch(() => []);
  const hubHasOld = /2JHP6P|DJATZX|KQ299H|YBLH2G|SJ2ECE|G8NRMG/.test(hubRoomText.join(' '));
  check('입구 목록: 오래된 대기 방(2JHP6P·DJATZX 등) 안 보임', !hubHasOld, hubRoomText.join(' | ').slice(0, 180));
  await hub.screenshot({ path: `${OUT}/01-hub-old-rooms-hidden.png` });
  await hub.context().close();

  /* ── 1) 방장 로그인 → 솔로 방 생성 ─────────────────────────────── */
  const host = await newCtx('host');
  check('방장 로그인', await doLogin(host, HOST), HOST);
  await host.goto(`${BASE}/escape`, { waitUntil: 'domcontentloaded' });
  await host.getByRole('button', { name: /방 만들기/ }).first().waitFor({ timeout: 30000 });
  await host.getByRole('button', { name: /방 만들기/ }).first().click();
  await host.locator('[data-testid="escape-teammode-solo"]').waitFor({ state: 'visible', timeout: 10000 });
  await host.locator('[data-testid="escape-teammode-solo"]').click();
  await sleep(200);
  await host.locator('input[placeholder*="방탈출"]').first().fill(`QA 시계오차 검증 ${stamp}`);
  await host.getByRole('button', { name: /방 만들고 대기실 열기/ }).first().click();
  await waitUntil(() => /escape\/room\/[A-Z0-9]{4,8}/.test(host.url()), 25000, 300);
  roomCode = (host.url().match(/escape\/room\/([A-Z0-9]{4,8})/) || [])[1] || '';
  check('테스트 방 생성 → 대기실', Boolean(roomCode), roomCode);
  if (!roomCode) throw new Error('room code missing');
  if (PROTECTED.includes(roomCode)) throw new Error('protected code collision');

  /* ── 2) 참가자: 로그인 후 Date.now() 를 5분 느리게 조작 ──────────── */
  const player = await newCtx('player-slow5m');
  check('참가자 로그인(시계 조작 전)', await doLogin(player, P1), P1);
  await player.addInitScript((skew) => {
    const realNow = Date.now.bind(Date);
    Date.now = () => realNow() - skew;
  }, SKEW_MS);
  await player.goto(`${BASE}/escape/room/${roomCode}`, { waitUntil: 'domcontentloaded' });
  const joined = await waitUntil(async () => Object.keys((await rtGetTree(`arenaV5/escape/rooms/${roomCode}`))?.players || {}).length === 2, 15000, 400);
  check('참가자 대기실 입장(2명)', Boolean(joined));
  const clockDelta = await player.evaluate(() => Date.now());
  check('참가자 브라우저 Date.now() 가 실제보다 5분 느림(조작 확인)', Math.abs((clockDelta + SKEW_MS) - Date.now()) < 5000, `delta=${Math.round((Date.now() - clockDelta) / 1000)}s 뒤처짐`);
  await host.screenshot({ path: `${OUT}/02-lobby-host.png` });
  await player.screenshot({ path: `${OUT}/03-lobby-player-slow-clock.png` });

  /* ── 3) 방장 시작 → 카운트다운 상한·즉시 미로 열림 검증 ──────────── */
  await waitUntil(async () => !(await host.locator('[data-testid="escape-start-cta"]').isDisabled().catch(() => true)), 8000, 300);
  await host.locator('[data-testid="escape-start-cta"]').click();
  const tStart = Date.now();

  // 참가자 화면에서 카운트다운 숫자와 '곧 시작합니다' 를 150ms 간격으로 기록
  const samples = [];
  let liveSeenAt = 0;
  let mazeSeenAt = 0;
  let maxCountdownShown = 0;
  while (Date.now() - tStart < 12000) {
    const snap = await player.evaluate(() => {
      const cdEl = document.querySelector('.animate-countdown');
      const cdText = cdEl ? cdEl.textContent.trim() : '';
      const canvas = document.querySelector('[data-testid="escape-canvas"]');
      const bodyHasSoon = document.body.innerText.includes('곧 시작합니다');
      return { cd: cdText, canvas: Boolean(canvas), soon: bodyHasSoon, pos: canvas?.dataset?.playerPos || '' };
    }).catch(() => null);
    if (snap) {
      samples.push({ t: Date.now() - tStart, ...snap });
      if (/^\d+$/.test(snap.cd)) maxCountdownShown = Math.max(maxCountdownShown, Number(snap.cd));
      if (!mazeSeenAt && snap.canvas) mazeSeenAt = Date.now();
      if (snap.canvas && !snap.soon) break;
    }
    const roomNow = await rtGetTree(`arenaV5/escape/rooms/${roomCode}`);
    if (!liveSeenAt && roomNow?.status === 'live') liveSeenAt = Date.now();
    if (liveSeenAt && Date.now() - liveSeenAt > 1500 && mazeSeenAt) break;
    await sleep(150);
  }
  const roomAfter = await rtGetTree(`arenaV5/escape/rooms/${roomCode}`);
  check('방장 시작 → room.status "live" 전환', roomAfter?.status === 'live', `status=${roomAfter?.status}`);
  const skewAtStart = Number(roomAfter?.startedAt) - clockDelta;
  check('버그 조건 재현: startedAt 이 참가자 기기 시계보다 5분 가까이 미래', skewAtStart > 4 * 60 * 1000, `startedAt-참가자now=${Math.round(skewAtStart / 1000)}초`);
  check('시계 5분 느린 참가자 카운트다운 숫자 최대 5 이하(분 단위로 늘어나지 않음)', maxCountdownShown > 0 && maxCountdownShown <= 5, `max=${maxCountdownShown} · samples=${samples.filter((s) => s.cd).map((s) => `${s.t}:${s.cd}`).join(',')}`);
  check('live 후 참가자 화면에 미로(EscapeArena canvas) 즉시 열림', Boolean(mazeSeenAt) && mazeSeenAt - (liveSeenAt || mazeSeenAt) <= 2500, `live→maze=${liveSeenAt ? (mazeSeenAt - liveSeenAt) + 'ms' : 'n/a'}`);
  check('참가자 화면에 "곧 시작합니다" 남아 있지 않음', !(await player.evaluate(() => document.body.innerText.includes('곧 시작합니다'))));
  await player.screenshot({ path: `${OUT}/04-player-slow-clock-maze-open.png` });

  /* ── 4) 시계 5분 느린 참가자가 실제로 걷는다 ─────────────────────── */
  const startPos = await player.evaluate(() => document.querySelector('[data-testid="escape-canvas"]')?.dataset?.playerPos || '');
  let moved = '';
  for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown']) {
    await player.keyboard.press(key);
    await sleep(350);
    const pos = await player.evaluate(() => document.querySelector('[data-testid="escape-canvas"]')?.dataset?.playerPos || '');
    if (pos && pos !== startPos) { moved = pos; break; }
  }
  check('시계 5분 느린 참가자가 미로에서 이동 가능(startAt 게이트 통과)', Boolean(moved) && moved !== startPos, `start=${startPos} → ${moved || '변화 없음'}`);
  await player.screenshot({ path: `${OUT}/05-player-slow-clock-moved.png` });

  // 경과 시간이 0에 묶이지 않고 흐르는지 — 1.5초 뒤 화면의 mm:ss 표기를 비교
  const readElapsed = () => player.evaluate(() => {
    const m = document.body.innerText.match(/\b00:0\d\b/);
    return m ? m[0] : '';
  });
  const el1 = await readElapsed();
  await sleep(2200);
  const el2 = await readElapsed();
  check('참가자 경과 시간이 0에 묶이지 않고 증가', Boolean(el1 && el2) && el1 !== el2, `${el1} → ${el2}`);

  /* ── 5) 중계 목록(관리자 아님)에서 오래된 대기 방 숨김 ───────────── */
  // 무거운 중계 화면을 열기 전에 방장·참가자 창을 닫아 메모리를 확보한다.
  for (const c of openCtxs) { try { await c.close(); } catch { /* 무시 */ } }
  const cast = await newCtx('broadcast-list');
  await cast.goto(`${BASE}/broadcast?channel=escape`, { waitUntil: 'domcontentloaded' });
  await sleep(3500);
  const castText = await cast.locator('body').innerText().catch(() => '');
  const castHasOld = /KQ299H|YBLH2G|SJ2ECE|G8NRMG|2JHP6P|DJATZX/.test(castText);
  check('중계 방탈출 목록: 오래된 대기 방 안 보임', !castHasOld, castHasOld ? '오래된 방 코드 노출' : 'clean');
  await cast.screenshot({ path: `${OUT}/06-broadcast-escape-list.png` }).catch((e) => console.log('broadcast screenshot skip:', e.message.slice(0, 80)));
  await cast.context().close();

  /* ── 6) 정리 ─────────────────────────────────────────────────────── */
  const del = await deleteRoom(roomCode);
  check('테스트 방 삭제 확인', del.ok, `${roomCode}: deleted=${del.deleted} left=${del.left}`);
  const afterProtected = await protectedSnapshot();
  check('보호 방 EHUDT9 데이터 불변(삭제·수정 없음)', JSON.stringify(beforeProtected) === JSON.stringify(afterProtected), JSON.stringify(afterProtected.EHUDT9));
  check('콘솔 에러 0건', errors.length === 0, errors.slice(0, 3).join(' | ') || `(알려진 소음 ${noise.length}건 제외)`);
} catch (e) {
  check('검증 진행(예외)', false, String(e && e.message ? e.message : e).slice(0, 300));
  if (roomCode) { const d = await deleteRoom(roomCode).catch(() => null); check(`예외 후 정리(${roomCode})`, Boolean(d?.ok), d ? `${d.deleted}개 삭제 · 남음 ${d.left}` : '실패'); }
  check('콘솔 에러 0건', errors.length === 0, errors.slice(0, 3).join(' | ') || `(알려진 소음 ${noise.length}건 제외)`);
} finally {
  for (const c of openCtxs) { try { await c.close(); } catch { /* 무시 */ } }
  await browser.close().catch(() => {});
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${failed.length ? `❌ 실패 ${failed.length}건` : '✅ 전체 통과'} · ${results.length}항목 · ${OUT}`);
fs.writeFileSync(`${OUT}/result.json`, JSON.stringify({ base: BASE, roomCode, skewMs: SKEW_MS, checked_at: new Date().toISOString(), results, errors, noise }, null, 2));
process.exit(failed.length ? 1 : 0);
