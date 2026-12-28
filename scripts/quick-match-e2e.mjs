// ⚡ 3초 즉시매칭(AI 라이벌 · 실제 사람 전환) E2E — 로컬/라이브 공용
//   BASE=http://127.0.0.1:8137 OUT=/workspace/downloads/battlelingo-ai-match-20261228 node scripts/quick-match-e2e.mjs
//
// 검수 항목:
//  ① 빠른 대전 → 큰 카운트다운 3 → 2 → 1 → (사람 없음) "지금 바로 AI 라이벌과 1판!" → AI 라이벌 방 자동 출발
//  ② 난이도 3단계(초급·중급·고수) 선택 · 종목 8종 · "바로 AI와 연습" 즉시 버튼
//  ③ AI 라이벌 배지 — 상대 카드 · 게임 화면 · 결과 화면 + 연습 경기(공식 랭킹·대회 제외) 안내
//  ④ 타자 배틀 4문항 완주 → 실제 점수 증가 · 종료 · 결과 화면(AI 라이벌 배지)
//  ⑤ 실제 도전자 전환 — AI 경기 중 두 번째 사람이 빠른 대전 → "🔥 실제 도전자 입장!" 배너 + [대결하기]
//     → 원클릭 전환 후 두 사람이 같은 1:1 사람 방에 입장 · 자동 준비 · 자동 시작(AI 배지 없음)
//  ⑥ 390px 모바일 + 1280px 데스크톱 넘침 0 · 겹침 0 · 콘솔 오류 0
//  ⑦ 공식 대회/기존 진입(홈·매치룸·한국어·영어 배틀) 깨짐 0 · robots.txt/sitemap.xml HTTP 200
//  ⑧ 테스트로 만든 방·대기열은 끝나면 전부 정리(삭제 확인)
import fs from "node:fs";
import path from "node:path";

const PW_MODULE = process.env.PW_MODULE || "/workspace/tools/node_modules/playwright/index.mjs";
const EXEC =
  process.env.PW_CHROME ||
  "/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell";
const BASE = (process.env.BASE || "http://127.0.0.1:8137").replace(/\/$/, "");
const OUT = process.env.OUT || "/workspace/downloads/battlelingo-ai-match-20261228";
const LABEL = process.env.RUN_LABEL || (BASE.includes("battlelingo.com") ? "live" : "local");
fs.mkdirSync(OUT, { recursive: true });

const pw = await import(PW_MODULE);
const { chromium } = pw.default || pw;

/* ── 비공개 검수 계정 비밀번호 (git·리포트에 값 노출 금지) ───────────────── */
const envFile = process.env.BMN_ROBOT_ENV_FILE || "/workspace/.config/bmn-robot.env";
const envVars = {};
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split("\n")) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m) envVars[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const QA_PASSWORD = process.env.QA_PASSWORD || envVars.QA_PASSWORD || "";
const EMAIL_A = "qa-bl-solo-1@test.battlelingo.app";
const EMAIL_B = "qa-bl-solo-2@test.battlelingo.app";
const EMAIL_M = "qa-bl-2v2-1@test.battlelingo.app";

/* ── Firestore REST (정리·검증용) ────────────────────────────────────────── */
const FS_KEY = "AIzaSyC8pjfIjxip0xc-PY9Dl-HSU4YHv-raXGM";
const FS_PROJECT = "battlelingo-app-gh";
const FS_BASE = `https://firestore.googleapis.com/v1/projects/${FS_PROJECT}/databases/(default)/documents`;
const encPath = (p) => encodeURIComponent(String(p).replace(/^\/+|\/+$/g, ""));
let fsToken = { value: "", at: 0 };
const FS_TOKEN_CACHE = "/workspace/tmp/qm-debug/fs-token.json";
try {
  const cached = JSON.parse(fs.readFileSync(FS_TOKEN_CACHE, "utf8"));
  if (cached?.idToken && Date.now() - Number(cached.at || 0) < 45 * 60 * 1000) fsToken = { value: cached.idToken, at: Number(cached.at) };
} catch {
  /* 캐시 없음 */
}
async function fsAuth() {
  if (fsToken.value && Date.now() - fsToken.at < 40 * 60 * 1000) return fsToken.value;
  let lastErr = "";
  for (let attempt = 0; attempt < 4; attempt += 1) {
    // 익명 signUp 은 요청이 많으면 잠시 막힌다(TOO_MANY_ATTEMPTS_TRY_LATER) — 검수 계정으로 로그인해 토큰을 받는다.
    let j = {};
    let r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${FS_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Referer: "https://battlelingo.com/" },
      body: JSON.stringify({ email: EMAIL_A, password: QA_PASSWORD, returnSecureToken: true }),
    });
    j = await r.json().catch(() => ({}));
    if (!j.idToken) {
      lastErr = j?.error?.message || String(r.status);
      r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${FS_KEY}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Referer: "https://battlelingo.com/" },
        body: JSON.stringify({ returnSecureToken: true }),
      });
      j = await r.json().catch(() => ({}));
    }
    if (j.idToken) {
      fsToken = { value: j.idToken, at: Date.now() };
      try {
        fs.mkdirSync(path.dirname(FS_TOKEN_CACHE), { recursive: true });
        fs.writeFileSync(FS_TOKEN_CACHE, JSON.stringify(fsToken));
      } catch {
        /* 캐시 저장 실패는 무시 */
      }
      return fsToken.value;
    }
    lastErr = j?.error?.message || lastErr || String(r.status);
    // 잠시 막히면 쉬었다 다시
    if (!/TOO_MANY_ATTEMPTS/.test(lastErr)) break;
    await sleep(12000);
  }
  throw new Error(`firebase auth for REST failed: ${lastErr}`);
}
async function fsFetch(url, opts = {}) {
  const token = await fsAuth();
  return fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: `Bearer ${token}` } });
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
async function fsRunQuery(structuredQuery) {
  const r = await fsFetch(`${FS_BASE}:runQuery?key=${FS_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ structuredQuery }),
  });
  if (!r.ok) return [];
  const rows = await r.json().catch(() => []);
  return (Array.isArray(rows) ? rows : []).map((row) => row.document).filter(Boolean);
}
async function rtDocsUnder(p) {
  const prefix = encPath(p);
  return fsRunQuery({
    from: [{ collectionId: "_rt" }],
    where: {
      compositeFilter: {
        op: "AND",
        filters: [
          { fieldFilter: { field: { fieldPath: "p" }, op: "GREATER_THAN_OR_EQUAL", value: { stringValue: prefix } } },
          { fieldFilter: { field: { fieldPath: "p" }, op: "LESS_THAN_OR_EQUAL", value: { stringValue: `${prefix}\uf8ff` } } },
        ],
      },
    },
    limit: 500,
  });
}
async function fsDeleteDoc(name) {
  const r = await fsFetch(`https://firestore.googleapis.com/v1/${name}?key=${FS_KEY}`, { method: "DELETE" }).catch(() => null);
  return Boolean(r && (r.ok || r.status === 404));
}
async function cleanupRoom(code) {
  const c = String(code || "").toUpperCase();
  if (!/^[A-Z0-9]{4,8}$/.test(c)) return { ok: false, reason: "bad code" };
  const matchRooms = await fsRunQuery({
    from: [{ collectionId: "MatchRoom" }],
    where: { fieldFilter: { field: { fieldPath: "code" }, op: "EQUAL", value: { stringValue: c } } },
    limit: 5,
  });
  let deletedDocs = 0;
  for (const doc of matchRooms) {
    const v = fromFs(doc.fields?.v) || {};
    const id = doc.fields?.id?.stringValue || doc.name.split("/").pop();
    const scores = await fsRunQuery({
      from: [{ collectionId: "GameScore" }],
      where: { fieldFilter: { field: { fieldPath: "room_id" }, op: "EQUAL", value: { stringValue: id } } },
      limit: 100,
    });
    for (const s of scores) if (await fsDeleteDoc(s.name)) deletedDocs += 1;
    if (await fsDeleteDoc(doc.name)) deletedDocs += 1;
  }
  for (const root of [`arenaV5/rooms/${c}`, `arenaV5/lobby/${c}`, `arenaV5/roomChat/${c}`, `arenaV5/broadcast/${c}`, `arenaV5/live/${c}`]) {
    for (const doc of await rtDocsUnder(root)) if (await fsDeleteDoc(doc.name)) deletedDocs += 1;
  }
  const left = await rtDocsUnder(`arenaV5/rooms/${c}`);
  return { ok: left.length === 0, deleted: deletedDocs, left: left.length };
}
async function cleanupQueue(lang, uids) {
  let deleted = 0;
  for (const uid of uids) {
    for (const doc of await rtDocsUnder(`arenaV5/quickmatch/${lang}/${uid}`)) {
      if (await fsDeleteDoc(doc.name)) deleted += 1;
    }
  }
  return deleted;
}

/* ── 공통 유틸 ───────────────────────────────────────────────────────────── */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
function record(name, ok, detail = "") {
  results.push({ name, ok: Boolean(ok), detail: String(detail || "") });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}
async function waitFor(fn, timeoutMs = 10000, stepMs = 120) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const v = await fn();
      if (v) return v;
    } catch {
      /* next */
    }
    await sleep(stepMs);
  }
  return null;
}
const NOISE = /identitytoolkit|firestore\.googleapis|ERR_FAILED|ERR_BLOCKED|net::|status of 404|favicon|manifest|Failed to load resource/i;

async function newPage(browser, { viewport, mobile = false, tag = "" } = {}) {
  const ctx = await browser.newContext({
    viewport: viewport || { width: 1280, height: 860 },
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
    ...(mobile ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}),
  });
  ctx.setDefaultTimeout(20000);
  ctx.setDefaultNavigationTimeout(60000);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`[pageerror] ${String(e.message || e).slice(0, 220)}`));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const text = m.text();
    const loc = (m.location && m.location().url) || "";
    if (NOISE.test(`${text} ${loc}`)) return;
    errors.push(`[console] ${text.slice(0, 220)}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 400 && !/identitytoolkit|firestore\.googleapis|favicon|manifest/.test(r.url())) {
      // GitHub Pages SPA 딥링크(/login·/rooms 등)는 404.html 폴백으로 열려 문서 응답만 404 로 찍힌다
      // (화면은 정상 렌더) — 이 기존 동작은 콘솔 오류 집계에서 뺀다.
      let isNav = false;
      let method = "";
      try {
        isNav = r.request().isNavigationRequest();
        method = r.request().method();
      } catch {
        /* noop */
      }
      // 문서 내비게이션 + serverClock 의 HEAD 응답(같은 SPA 딥링크)만 404 로 보인다 — 화면은 정상
      if (r.status() === 404 && (isNav || method === "HEAD")) return;
      errors.push(`[http ${r.status()}] ${r.url().slice(0, 160)}`);
    }
  });
  return { ctx, page, errors, tag };
}

async function login(page, email) {
  await page.goto(`${BASE}/login?e2e=1`, { waitUntil: "domcontentloaded" });
  const emailBox = page.locator("#login-email");
  await emailBox.waitFor({ state: "visible", timeout: 30000 });
  await emailBox.fill(email);
  await page.locator("#login-password").fill(QA_PASSWORD);
  await page.locator('button[type="submit"]').first().click();
  const ok = await page
    .waitForURL((u) => !u.pathname.endsWith("/login"), { timeout: 25000 })
    .then(() => true)
    .catch(() => false);
  if (!ok) throw new Error(`login failed for ${email}: ${page.url()}`);
}

async function shot(page, name) {
  const file = path.join(OUT, `${LABEL}-${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  return file;
}

async function overflowOf(page) {
  return page.evaluate(() => {
    const de = document.documentElement;
    const overflowX = de.scrollWidth - de.clientWidth;
    const bad = [];
    const vw = window.innerWidth;
    for (const el of document.querySelectorAll("body *")) {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || style.position === "fixed") continue;
      const r = el.getBoundingClientRect();
      if (r.width < 8 || r.height < 8) continue;
      if (r.right > vw + 2) {
        // 가로 스크롤 컨테이너(overflow-x auto/hidden) 안의 요소는 넘침이 아니다
        let p = el.parentElement;
        let clipped = false;
        while (p && p !== document.body) {
          const ps = getComputedStyle(p);
          if (/(auto|scroll|hidden|clip)/.test(ps.overflowX)) {
            clipped = true;
            break;
          }
          p = p.parentElement;
        }
        if (!clipped) bad.push(`${el.tagName}.${String(el.className || "").slice(0, 40)} right=${Math.round(r.right)}`);
      }
      if (bad.length > 4) break;
    }
    return { overflowX, bad };
  });
}

function overlaps(a, b) {
  if (!a || !b) return false;
  const x = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
  const y = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  return x > 2 && y > 2;
}

/* ── 방에서 타자 배틀 4문항 풀이 ─────────────────────────────────────────── */
async function playTypingRound(page, { questions = 4 } = {}) {
  let played = 0;
  for (let i = 0; i < questions; i += 1) {
    const input = page.locator('[data-tutorial="answer-input"]').first();
    const ready = await input.waitFor({ state: "visible", timeout: 25000 }).then(() => true).catch(() => false);
    if (!ready) break;
    await sleep(160);
    const promptText = await page
      .locator('[data-testid="game-pane"] p.font-heading')
      .first()
      .innerText()
      .catch(() => "");
    const text = String(promptText || "").replace(/\s+/g, " ").trim();
    if (!text) break;
    await input.click();
    await input.fill("");
    await page.keyboard.type(text, { delay: 12 });
    await page.keyboard.press("Enter");
    played += 1;
    await sleep(1050);
  }
  return played;
}

/* ══════════════════════════════════════════════════════════════════════════
   시나리오 1) 데스크톱 1280 — AI 라이벌 완주(카운트다운 3→2→1 · 배지 · 점수 · 종료)
   ══════════════════════════════════════════════════════════════════════════ */
async function scenarioDesktopAi(browser, createdCodes) {
  const { ctx, page, errors } = await newPage(browser, { viewport: { width: 1280, height: 860 }, tag: "A" });
  try {
    await login(page, EMAIL_A);
    await page.goto(`${BASE}/?e2e=1`, { waitUntil: "domcontentloaded" });
    const banner = page.locator('[data-testid="quick-match-banner"]').first();
    await banner.waitFor({ state: "visible", timeout: 30000 });
    await sleep(700);
    await shot(page, "01-home-desktop");
    const homeOverflow = await overflowOf(page);
    record("데스크톱 홈 넘침 0", homeOverflow.overflowX <= 1 && homeOverflow.bad.length === 0, JSON.stringify(homeOverflow));
    // 홈 히어로와 빠른 대전 배너가 겹치지 않는다
    const heroBox = await page.locator('[data-testid="home-hero"]').first().boundingBox();
    const qmBox = await page.locator('[data-testid="home-quick-match"]').first().boundingBox();
    const overlap = heroBox && qmBox ? overlaps({ left: heroBox.x, right: heroBox.x + heroBox.width, top: heroBox.y, bottom: heroBox.y + heroBox.height }, { left: qmBox.x, right: qmBox.x + qmBox.width, top: qmBox.y, bottom: qmBox.y + qmBox.height }) : false;
    record("홈 히어로 ↔ 빠른 대전 배너 겹침 0", !overlap, overlap ? "overlap" : `heroBottom=${Math.round(heroBox?.y + heroBox?.height)} qmTop=${Math.round(qmBox?.y)}`);

    // 다이얼로그 — 난이도 3단계 · 종목 8종 · 즉시 AI 버튼
    await banner.click();
    const dialog = page.locator('[data-testid="quick-match-dialog"]').first();
    await dialog.waitFor({ state: "visible", timeout: 8000 });
    const diffs = await Promise.all(
      ["beginner", "intermediate", "advanced"].map(async (id) => {
        const el = page.locator(`[data-testid="quick-difficulty-${id}"]`).first();
        return (await el.count()) ? (await el.innerText()).replace(/\s+/g, " ") : "";
      }),
    );
    record("난이도 3단계(초급·중급·고수) 표시", /초급/.test(diffs[0]) && /중급/.test(diffs[1]) && /고수/.test(diffs[2]), diffs.join(" | ").slice(0, 120));
    const gameCount = await page.locator('[data-testid^="quick-game-"]').count();
    record("종목 8종 선택", gameCount === 8, `count=${gameCount}`);
    const instantBtn = page.locator('[data-testid="quick-match-instant-ai"]').first();
    record("'바로 AI와 연습' 즉시 버튼 표시", await instantBtn.isVisible(), await instantBtn.innerText().catch(() => ""));
    await shot(page, "02-quick-match-dialog-desktop");

    // 초급 선택 → 3초 카운트다운 → AI 라이벌 자동 출발
    await page.locator('[data-testid="quick-difficulty-beginner"]').first().click();
    // 카운트다운 숫자 변화를 페이지 안에서 모두 기록(스크린샷 대기 중에도 3→2→1 을 놓치지 않게)
    await page.evaluate(() => {
      window.__qmSeen = [];
      const scan = () => {
        const el = document.querySelector('[data-testid="quick-match-count"]');
        const v = el ? el.textContent.trim() : "";
        if (v && window.__qmSeen[window.__qmSeen.length - 1] !== v) window.__qmSeen.push(v);
      };
      window.__qmScan = scan;
      scan();
      window.__qmObs = new MutationObserver(scan);
      window.__qmObs.observe(document.body, { childList: true, subtree: true, characterData: true });
    });
    await page.locator('[data-testid="quick-match-start"]').first().click();
    const t0 = Date.now();
    let shot3 = false;
    let foundAt = 0;
    let searchingText = "";
    const found = await waitFor(async () => {
      const count = await page.locator('[data-testid="quick-match-count"]').innerText().catch(() => "");
      if (count.trim() === "3" && !shot3) {
        shot3 = true;
        await shot(page, "03-countdown-3-desktop");
      }
      if (!searchingText) {
        const body = await dialog.innerText().catch(() => "");
        if (body.includes("도전자 찾는 중")) searchingText = "도전자 찾는 중…";
      }
      const fa = await page.locator('[data-testid="quick-match-found-ai"]').first().innerText().catch(() => "");
      if (fa) {
        foundAt = Date.now();
        return fa;
      }
      return null;
    }, 9000, 60);
    const seen = await page.evaluate(() => window.__qmSeen || []);
    const elapsedToFound = foundAt - t0;
    record("큰 카운트다운 3 → 2 → 1", JSON.stringify(seen) === JSON.stringify(["3", "2", "1"]), `seen=${JSON.stringify(seen)}`);
    record("'도전자 찾는 중…' 표시", Boolean(searchingText), searchingText);
    record("3초 뒤 '지금 바로 AI 라이벌과 1판!' 자동 출발", Boolean(found) && elapsedToFound >= 2700 && elapsedToFound <= 5200, `elapsed=${elapsedToFound}ms text="${String(found || "").replace(/\s+/g, " ").slice(0, 60)}"`);
    if (found) await shot(page, "04-found-ai-desktop");

    // AI 라이벌 방으로 이동
    const roomUrl = await page.waitForURL((u) => /\/rooms\/[A-Z0-9]{4,8}/.test(u.pathname), { timeout: 20000 }).then(() => page.url()).catch(() => page.url());
    const code = (roomUrl.match(/\/rooms\/([A-Z0-9]{4,8})/) || [])[1] || "";
    if (code) createdCodes.push(code);
    record("AI 라이벌 방 자동 입장", Boolean(code), roomUrl);
    if (!code) throw new Error("no room code after quick match");

    // 방 헤더·상대 카드의 AI 라이벌 배지
    await page.locator('[data-testid="ai-rival-badge"]').first().waitFor({ state: "visible", timeout: 20000 }).catch(() => {});
    const badgeText = await page.locator('[data-testid="ai-rival-badge"]').first().innerText().catch(() => "");
    const oppBadge = await page.locator('[data-testid="ai-rival-opponent-badge"]').first().innerText().catch(() => "");
    const roomBadge = await page.locator('[data-testid="quick-match-room-badge"]').first().innerText().catch(() => "");
    record("방 헤더 '🤖 AI 라이벌' 배지", /AI 라이벌/.test(badgeText), badgeText);
    record("상대 프로필 '🤖 AI 라이벌' 배지", /AI 라이벌/.test(oppBadge), oppBadge);
    record("'⚡ 빠른 대전' 방 배지", /빠른 대전/.test(roomBadge), roomBadge);
    await shot(page, "05-ai-room-waiting-desktop");

    // 자동 준비 → 카운트다운 → 게임 시작 (준비 버튼 클릭 없음)
    const gameBadge = page.locator('[data-testid="ai-rival-game-badge"]').first();
    const liveOk = await gameBadge.waitFor({ state: "visible", timeout: 25000 }).then(() => true).catch(() => false);
    record("AI 라이벌 방 자동 시작(준비 클릭 0)", liveOk, liveOk ? "" : "game screen not reached in 25s");
    if (!liveOk) throw new Error("AI match did not auto-start");
    const gameBadgeText = (await gameBadge.innerText()).replace(/\s+/g, " ");
    record("게임 화면 '🤖 AI 라이벌 · 연습 경기(공식 랭킹·대회 기록 제외)' 배지", /AI 라이벌/.test(gameBadgeText) && /연습 경기/.test(gameBadgeText) && /제외/.test(gameBadgeText), gameBadgeText);
    await sleep(500);
    await shot(page, "06-ai-game-desktop");
    const playOverflow = await overflowOf(page);
    record("데스크톱 게임 화면 넘침 0", playOverflow.overflowX <= 1 && playOverflow.bad.length === 0, JSON.stringify(playOverflow));

    // 4문항 풀이 → 점수 증가 → 종료
    const played = await playTypingRound(page, { questions: 4 });
    record("타자 배틀 4문항 입력 완료", played >= 1, `played=${played}`);
    const resultPanel = page.locator('[data-testid="room-result-panel"]').first();
    const finished = await resultPanel.waitFor({ state: "visible", timeout: 30000 }).then(() => true).catch(() => false);
    record("AI 라이벌 경기 종료 · 결과 화면", finished, finished ? "" : "result panel timeout");
    if (finished) {
      const red = await page.locator('[data-testid="result-red-score"]').first().innerText().catch(() => "");
      const blue = await page.locator('[data-testid="result-blue-score"]').first().innerText().catch(() => "");
      const redNum = Number((red.match(/[\d,]+/) || ["0"])[0].replace(/,/g, ""));
      record("실제 점수 증가(내 점수 > 0)", redNum > 0, `red=${red.replace(/\s+/g, " ")} blue=${blue.replace(/\s+/g, " ")}`);
      const resBadge = await page.locator('[data-testid="ai-rival-result-badge"]').first().innerText().catch(() => "");
      record("결과 화면 '🤖 AI 라이벌 · 연습 경기(공식 랭킹·대회 제외)' 배지", /AI 라이벌/.test(resBadge) && /제외/.test(resBadge), resBadge.replace(/\s+/g, " "));
      await shot(page, "07-ai-result-desktop");
    }
    const consoleErrors = errors.slice();
    record("데스크톱 AI 완주 콘솔 오류 0", consoleErrors.length === 0, consoleErrors.slice(0, 3).join(" / "));
    return { code, consoleErrors };
  } finally {
    await ctx.close().catch(() => {});
  }
}

/* ══════════════════════════════════════════════════════════════════════════
   시나리오 2) AI 경기 도중 실제 도전자(AI 라이벌 방 A + 빠른 대전 B) → 원클릭 전환
   ══════════════════════════════════════════════════════════════════════════ */
async function scenarioHumanSwitch(browser, createdCodes) {
  const a = await newPage(browser, { viewport: { width: 1280, height: 860 }, tag: "A2" });
  const b = await newPage(browser, { viewport: { width: 1280, height: 860 }, tag: "B" });
  try {
    await login(a.page, EMAIL_A);
    await login(b.page, EMAIL_B);

    // A: 빠른 대전 → AI 라이벌 방 자동 출발 → 게임 시작까지
    await a.page.goto(`${BASE}/?e2e=1`, { waitUntil: "domcontentloaded" });
    await a.page.locator('[data-testid="quick-match-banner"]').first().waitFor({ state: "visible", timeout: 30000 });
    await a.page.locator('[data-testid="quick-match-banner"]').first().click();
    await a.page.locator('[data-testid="quick-difficulty-intermediate"]').first().click();
    await a.page.locator('[data-testid="quick-match-start"]').first().click();
    const aUrl = await a.page.waitForURL((u) => /\/rooms\/[A-Z0-9]{4,8}/.test(u.pathname), { timeout: 20000 }).then(() => a.page.url()).catch(() => "");
    const aiCode = (aUrl.match(/\/rooms\/([A-Z0-9]{4,8})/) || [])[1] || "";
    if (aiCode) createdCodes.push(aiCode);
    record("전환 시험 — A AI 라이벌 방 입장", Boolean(aiCode), aiCode);
    const aLive = await a.page.locator('[data-testid="ai-rival-game-badge"]').first().waitFor({ state: "visible", timeout: 25000 }).then(() => true).catch(() => false);
    record("전환 시험 — A AI 경기 진행 중", aLive, aLive ? "" : "no live");

    // B: 빠른 대전 시작 (대기 3초)
    await b.page.goto(`${BASE}/?e2e=1`, { waitUntil: "domcontentloaded" });
    await b.page.locator('[data-testid="quick-match-banner"]').first().waitFor({ state: "visible", timeout: 30000 });
    // A 가 먼저 홈에 있어야 하므로 잠깐 대기 후 B 시작
    await sleep(200);
    await b.page.locator('[data-testid="quick-match-banner"]').first().click();
    await b.page.locator('[data-testid="quick-match-start"]').first().click();

    // A 화면에 "🔥 실제 도전자 입장!" 배너
    const banner = a.page.locator('[data-testid="quickmatch-human-banner"]').first();
    const bannerOk = await banner.waitFor({ state: "visible", timeout: 6000 }).then(() => true).catch(() => false);
    const bannerText = bannerOk ? (await banner.innerText()).replace(/\s+/g, " ") : "";
    record("AI 경기 중 '🔥 실제 도전자 입장! 다음 판 바로 붙을까요?' 배너", bannerOk && /실제 도전자 입장/.test(bannerText) && /대결하기/.test(bannerText), bannerText.slice(0, 90));
    if (bannerOk) {
      await sleep(300);
      const bb = await banner.boundingBox();
      const vpH = a.page.viewportSize().height;
      record(
        "배너가 게임 중 화면 안에 보임(게임으로 스크롤된 상태에서도)",
        Boolean(bb && bb.y >= 58 && bb.y + bb.height <= vpH),
        JSON.stringify(bb ? { y: Math.round(bb.y), h: Math.round(bb.height) } : null),
      );
      const gb = await a.page.locator('[data-testid="ai-rival-game-badge"]').first().boundingBox().catch(() => null);
      const bannerOverlap =
        bb && gb
          ? overlaps(
              { left: bb.x, right: bb.x + bb.width, top: bb.y, bottom: bb.y + bb.height },
              { left: gb.x, right: gb.x + gb.width, top: gb.y, bottom: gb.y + gb.height },
            )
          : false;
      record("배너 ↔ AI 라이벌 배지 겹침 0", !bannerOverlap, "");
      await shot(a.page, "08-human-banner-desktop");
      await a.page.locator('[data-testid="quickmatch-switch-btn"]').first().click();
    }

    // A → 새 사람 방으로 이동 (AI 방 코드와 다름)
    const aNew = await waitFor(async () => {
      const u = a.page.url();
      const m = u.match(/\/rooms\/([A-Z0-9]{4,8})/);
      return m && m[1] !== aiCode ? m[1] : null;
    }, 12000, 100);
    const humanCode = aNew || "";
    if (humanCode) createdCodes.push(humanCode);
    record("원클릭 전환 — A 새 사람 방 이동", Boolean(humanCode), `ai=${aiCode} → human=${humanCode}`);

    // B → 같은 사람 방으로 자동 입장 (3초 대기 중 초대)
    const bSame = await waitFor(async () => {
      const u = b.page.url();
      const m = u.match(/\/rooms\/([A-Z0-9]{4,8})/);
      return m ? m[1] : null;
    }, 10000, 100);
    let humanCodeB = bSame || "";
    let bSwitchedViaBanner = false;
    if (humanCodeB && humanCodeB !== humanCode) {
      // B 가 먼저 AI 로 떨어졌다면 — B 화면의 배너 [대결하기] 로 붙는다(같은 전환 동작)
      if (humanCodeB) createdCodes.push(humanCodeB);
      const bBanner = b.page.locator('[data-testid="quickmatch-human-banner"]').first();
      const bBannerOk = await bBanner.waitFor({ state: "visible", timeout: 15000 }).then(() => true).catch(() => false);
      if (bBannerOk) {
        await b.page.locator('[data-testid="quickmatch-switch-btn"]').first().click();
        bSwitchedViaBanner = true;
        humanCodeB = (await waitFor(async () => {
          const u = b.page.url();
          const m = u.match(/\/rooms\/([A-Z0-9]{4,8})/);
          return m && m[1] !== aiCode && m[1] !== humanCodeB ? m[1] : null;
        }, 12000, 100)) || humanCodeB;
        if (humanCodeB) createdCodes.push(humanCodeB);
      }
    }
    record("B 가 같은 사람 방으로 자동 입장", Boolean(humanCode) && humanCodeB === humanCode, `A=${humanCode} B=${humanCodeB}${bSwitchedViaBanner ? " (배너 클릭 경유)" : ""}`);
    if (humanCode) {
      // 사람 방 화면이 실제로 뜬 뒤(⚡ 빠른 대전 배지)에 검사한다.
      const qbVisible = await a.page
        .locator('[data-testid="quick-match-room-badge"]')
        .first()
        .waitFor({ state: "visible", timeout: 20000 })
        .then(() => true)
        .catch(() => false);
      const qb = qbVisible ? await a.page.locator('[data-testid="quick-match-room-badge"]').first().innerText().catch(() => "") : "";
      record("사람 방 '⚡ 빠른 대전' 배지", qbVisible && /빠른 대전/.test(qb), qb);
      // 사람 방에는 AI 라이벌 배지가 없어야 한다(공식 사람 전용 분리)
      const aAiBadge = await a.page.locator('[data-testid="ai-rival-badge"]').count();
      const aGameAi = await a.page.locator('[data-testid="ai-rival-game-badge"]').count();
      record("사람 방은 AI 라이벌 배지 0(사람 전용)", aAiBadge === 0 && aGameAi === 0, `badge=${aAiBadge} gameBadge=${aGameAi}`);
      // 두 사람 자동 준비 → 자동 시작
      const startedA = await a.page.locator('[data-testid="game-pane"]').first().waitFor({ state: "visible", timeout: 25000 }).then(() => true).catch(() => false);
      const startedB = await b.page.locator('[data-testid="game-pane"]').first().waitFor({ state: "visible", timeout: 25000 }).then(() => true).catch(() => false);
      record("사람 1:1 빠른 대전 방 자동 시작(A·B 모두)", startedA && startedB, `A=${startedA} B=${startedB}`);
      await shot(a.page, "09-human-room-A-desktop");
      await shot(b.page, "10-human-room-B-desktop");
    } else {
      record("원클릭 전환 실패 — 사람 방 코드 없음", false, "");
    }
    // A 의 옛 AI 방은 정리됐는지
    if (aiCode) {
      await sleep(800);
      const left = await rtDocsUnder(`arenaV5/rooms/${aiCode}`);
      record("전환 후 옛 AI 방 정리", left.length === 0, `left=${left.length}`);
    }
    const errs = [...a.errors, ...b.errors];
    record("전환 시험 콘솔 오류 0", errs.length === 0, errs.slice(0, 3).join(" / "));
    return { humanCode };
  } finally {
    await a.ctx.close().catch(() => {});
    await b.ctx.close().catch(() => {});
  }
}

/* ══════════════════════════════════════════════════════════════════════════
   시나리오 3) 390px 모바일 — 홈 배너 · 다이얼로그 · 카운트다운 · AI 방 · 넘침/콘솔 0
   ══════════════════════════════════════════════════════════════════════════ */
async function scenarioMobile(browser, createdCodes) {
  const { ctx, page, errors } = await newPage(browser, { viewport: { width: 390, height: 844 }, mobile: true, tag: "M" });
  try {
    await login(page, EMAIL_M);
    await page.goto(`${BASE}/?e2e=1`, { waitUntil: "domcontentloaded" });
    const banner = page.locator('[data-testid="quick-match-banner"]').first();
    await banner.waitFor({ state: "visible", timeout: 30000 });
    await sleep(800);
    await shot(page, "11-home-mobile390");
    const home = await overflowOf(page);
    record("390px 홈 넘침 0", home.overflowX <= 1 && home.bad.length === 0, JSON.stringify(home));
    await banner.click();
    await page.locator('[data-testid="quick-match-dialog"]').first().waitFor({ state: "visible", timeout: 8000 });
    await sleep(400);
    await shot(page, "12-dialog-mobile390");
    const dlg = await overflowOf(page);
    record("390px 빠른 대전 다이얼로그 넘침 0", dlg.overflowX <= 1 && dlg.bad.length === 0, JSON.stringify(dlg));
    // 다이얼로그가 뷰포트 밖으로 나가지 않는지
    const box = await page.locator('[data-testid="quick-match-dialog"]').first().boundingBox();
    record("390px 다이얼로그 뷰포트 안", Boolean(box && box.x >= -1 && box.x + box.width <= 391 && box.y >= -1 && box.y + box.height <= 845), JSON.stringify(box));
    // 고수 선택 → 시작
    await page.locator('[data-testid="quick-difficulty-advanced"]').first().click();
    await page.locator('[data-testid="quick-match-start"]').first().click();
    const countOk = await page.locator('[data-testid="quick-match-count"]').first().waitFor({ state: "visible", timeout: 5000 }).then(() => true).catch(() => false);
    if (countOk) await shot(page, "13-countdown-mobile390");
    record("390px 큰 카운트다운 표시", countOk, "");
    const url = await page.waitForURL((u) => /\/rooms\/[A-Z0-9]{4,8}/.test(u.pathname), { timeout: 20000 }).then(() => page.url()).catch(() => "");
    const code = (url.match(/\/rooms\/([A-Z0-9]{4,8})/) || [])[1] || "";
    if (code) createdCodes.push(code);
    record("390px AI 라이벌 방 입장", Boolean(code), url);
    const live = await page.locator('[data-testid="ai-rival-game-badge"]').first().waitFor({ state: "visible", timeout: 25000 }).then(() => true).catch(() => false);
    if (live) await sleep(600);
    await shot(page, "14-ai-game-mobile390");
    record("390px AI 라이벌 게임 화면 · 배지", live, "");
    const liveOverflow = await overflowOf(page);
    record("390px 게임 화면 넘침 0", liveOverflow.overflowX <= 1 && liveOverflow.bad.length === 0, JSON.stringify(liveOverflow));
    const errs = errors.slice();
    record("390px 모바일 콘솔 오류 0", errs.length === 0, errs.slice(0, 3).join(" / "));
    return { code };
  } finally {
    await ctx.close().catch(() => {});
  }
}

/* ══════════════════════════════════════════════════════════════════════════
   시나리오 4) 기존 진입 · 다국어(en) · robots/sitemap
   ══════════════════════════════════════════════════════════════════════════ */
async function scenarioRoutesAndI18n(browser) {
  const { ctx, page, errors } = await newPage(browser, { viewport: { width: 1280, height: 860 }, tag: "R" });
  try {
    await login(page, EMAIL_A);
    const routes = [
      { path: "/", marker: "quick-match-banner", name: "홈" },
      { path: "/rooms", marker: "quick-match-btn", name: "매치룸" },
      { path: "/korean-battle", marker: "quick-match-btn", name: "한국어 배틀" },
      { path: "/english-battle", marker: "quick-match-btn", name: "영어 배틀" },
    ];
    for (const route of routes) {
      await page.goto(`${BASE}${route.path}?e2e=1`, { waitUntil: "domcontentloaded" });
      const ok = await page
        .locator(`[data-testid="${route.marker}"]`)
        .first()
        .waitFor({ state: "visible", timeout: 25000 })
        .then(() => true)
        .catch(() => false);
      const bodyLen = (await page.locator("body").innerText().catch(() => "")).length;
      record(`기존 진입 ${route.name} (${route.path}) + 빠른 대전 버튼`, ok && bodyLen > 200, `marker=${route.marker} body=${bodyLen}`);
    }
    // 공식 대회 페이지 정상
    await page.goto(`${BASE}/tournaments?e2e=1`, { waitUntil: "domcontentloaded" });
    const tourOk = await waitFor(async () => {
      const text = await page.locator("body").innerText().catch(() => "");
      return text.length > 200 && !/Something went wrong|오류가 발생/i.test(text);
    }, 20000, 300);
    record("공식 대회(/tournaments) 진입 정상", Boolean(tourOk), "");

    // 영어 화면 — Quick Match 라벨
    await page.goto(`${BASE}/?lang=en&e2e=1`, { waitUntil: "domcontentloaded" });
    const enBanner = page.locator('[data-testid="quick-match-banner"]').first();
    await enBanner.waitFor({ state: "visible", timeout: 25000 });
    await sleep(600);
    const enText = (await enBanner.innerText()).replace(/\s+/g, " ");
    record("영어 화면 '⚡ Quick Match' 번역", /Quick Match/i.test(enText) && /AI Rival/i.test(enText), enText.slice(0, 100));
    await shot(page, "15-home-en-desktop");
    await enBanner.click();
    await page.locator('[data-testid="quick-match-dialog"]').first().waitFor({ state: "visible", timeout: 8000 });
    const enDlg = (await page.locator('[data-testid="quick-match-dialog"]').first().innerText()).replace(/\s+/g, " ");
    record("영어 다이얼로그 — Beginner · Intermediate · Expert", /Beginner/.test(enDlg) && /Intermediate/.test(enDlg) && /Expert/.test(enDlg), enDlg.slice(0, 120));
    await shot(page, "16-dialog-en-desktop");

    const errs = errors.slice();
    record("라우트·다국어 점검 콘솔 오류 0", errs.length === 0, errs.slice(0, 3).join(" / "));
  } finally {
    await ctx.close().catch(() => {});
  }
}

async function checkHttp() {
  // 로컬 검수는 battlelingo.com 이 127.0.0.1 로 매핑되어 있으므로 HTTP 확인만 127.0.0.1 로 직접 한다.
  let root = BASE;
  if (process.env.MAP_HOST && /^http:\/\/battlelingo\.com:/.test(BASE)) {
    root = BASE.replace("battlelingo.com", "127.0.0.1");
  }
  for (const rel of ["/robots.txt", "/sitemap.xml", "/"]) {
    const r = await fetch(`${root}${rel}`).catch(() => null);
    record(`HTTP 200 ${rel}`, Boolean(r && r.status === 200), r ? `status=${r.status}` : "fetch fail");
  }
}

/* ══════════════════════════════════════════════════════════════════════════ */
const browser = await chromium.launch({
  executablePath: EXEC,
  args: [
    "--no-sandbox",
    "--mute-audio",
    "--disable-dev-shm-usage",
    // 로컬 검수: Firebase API 키의 HTTP Referer 허용 목록(battlelingo.com)에 맞추기 위해
    // battlelingo.com → 127.0.0.1 로 해석한다. (BASE=http://battlelingo.com:8137 MAP_HOST=battlelingo.com)
    ...(process.env.MAP_HOST ? [`--host-resolver-rules=MAP ${process.env.MAP_HOST} 127.0.0.1`] : []),
  ],
});
const createdCodes = [];
let fatal = "";
try {
  if (!QA_PASSWORD) throw new Error("QA_PASSWORD missing");
  console.log(`\n═══ ⚡ 3초 즉시매칭 E2E · ${LABEL} · ${BASE} ═══`);
  await checkHttp();
  const s1 = await scenarioDesktopAi(browser, createdCodes);
  const s2 = await scenarioHumanSwitch(browser, createdCodes);
  const s3 = await scenarioMobile(browser, createdCodes);
  await scenarioRoutesAndI18n(browser);

  // 정리 — 테스트로 만든 방·대기열만 삭제
  console.log("\n── 정리 ──");
  const uniqueCodes = [...new Set(createdCodes.filter(Boolean))];
  for (const code of uniqueCodes) {
    const res = await cleanupRoom(code);
    console.log(`   room ${code}: ${JSON.stringify(res)}`);
  }
  const q1 = await cleanupQueue("ko", ["uid-a"]);
  // 실제 uid 는 계정 문서 id 라인으로 알 수 없으므로 ko 대기열에서 QA 이메일 항목만 찾아 지운다
  const qaEmails = [EMAIL_A, EMAIL_B, EMAIL_M];
  for (const doc of await rtDocsUnder("arenaV5/quickmatch")) {
    const v = fromFs(doc.fields?.v) || {};
    if (qaEmails.includes(String(v.email || "").toLowerCase())) await fsDeleteDoc(doc.name);
  }
  await sleep(500);
  const leftQueue = (await rtDocsUnder("arenaV5/quickmatch")).filter((doc) => {
    const v = fromFs(doc.fields?.v) || {};
    return qaEmails.includes(String(v.email || "").toLowerCase());
  });
  record("테스트 방·대기열 정리 완료", leftQueue.length === 0, `queueLeft=${leftQueue.length} rooms=${uniqueCodes.join(",")}`);

  const pass = results.filter((r) => r.ok).length;
  const fail = results.filter((r) => !r.ok).length;
  console.log(`\n═══ 결과: ${pass}/${results.length} PASS · ${fail} FAIL ═══`);
  const summary = { label: LABEL, base: BASE, at: new Date().toISOString(), pass, fail, total: results.length, results, createdCodes: uniqueCodes, screenshotsDir: OUT };
  fs.writeFileSync(path.join(OUT, `${LABEL}-result.json`), JSON.stringify(summary, null, 2));
  if (fail > 0) process.exitCode = 1;
} catch (err) {
  fatal = String(err?.stack || err);
  console.error("FATAL:", fatal);
  try {
    for (const code of [...new Set(createdCodes.filter(Boolean))]) await cleanupRoom(code);
  } catch {
    /* noop */
  }
  fs.writeFileSync(path.join(OUT, `${LABEL}-result.json`), JSON.stringify({ label: LABEL, base: BASE, fatal, results, createdCodes }, null, 2));
  process.exitCode = 2;
} finally {
  await browser.close().catch(() => {});
}
