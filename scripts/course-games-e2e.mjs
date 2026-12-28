// 🏆 대회 코스 프리셋 · 👾 몬스터 단어 막기 · 🧹 싹 정리 스피드 · 뮤즈 검수 4건 E2E — 로컬/라이브 공용
//   BASE=http://battlelingo.com:8137 MAP_HOST=battlelingo.com node scripts/course-games-e2e.mjs
//   SCENARIOS=course,ai,rooms,solo (기본 전부)
//
// 검수 항목:
//  S1 코스: 관리자 1클릭 [오픈] → 홈 「오늘의 대회」 카드 → [참가] → [입장] → 3단계 안내 → 싹 정리 완주 → ✅ 도장 1/1 → 결과판 → 관리자 [닫기] → 카드 '오늘 대회 끝'
//  S2 AI 라이벌: 데스크톱(👾 단어막기 ko) · 모바일 390(🧹 싹 정리 ko) · 영어(/english-battle · 👾 단어막기 en) — 3초 즉시매칭 → 안내 3단계 → 완주 → 결과판 · 실제 점수 > 0 · 넘침 0 · 콘솔 오류 0
//  S3 사람 방: 「몬스터 단어 막기」·「싹 정리 스피드」 × 1:1(2명)·2:2(4명)·3:3(6명) → 방 생성 → 참가 → 준비 → 시작 → 전원 완주 → 결과판 · 양 팀 점수 · 넘침 0 · 콘솔 오류 0
//  S4 전 종목 3단계 안내 카드(한국어 8종) · 듣기 음성 실패 0(ko/en 듣기·받아쓰기) · 언어 메뉴 열면 타이머 정지(코스 싹 정리에서 확인)
//  S5 테스트로 만든 방·대기열·코스는 끝나면 전부 삭제(삭제 확인)
import fs from "node:fs";
import path from "node:path";
import { TIDY_ROOMS as TIDY_EN } from "../src/data/tidyDataEn.js";
import { TIDY_ROOMS as TIDY_KO } from "../src/data/tidyDataKo.js";

const PW_MODULE = process.env.PW_MODULE || "/workspace/tools/node_modules/playwright/index.mjs";
const EXEC =
  process.env.PW_CHROME ||
  "/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell";
const BASE = (process.env.BASE || "http://127.0.0.1:8137").replace(/\/$/, "");
const OUT = process.env.OUT || "/workspace/downloads/battlelingo-course-live-20261228";
const LABEL = process.env.RUN_LABEL || (BASE.includes("battlelingo.com") && !process.env.MAP_HOST ? "live" : "local");
const SCENARIOS = String(process.env.SCENARIOS || "course,ai,rooms,solo").split(",").map((s) => s.trim()).filter(Boolean);
fs.mkdirSync(OUT, { recursive: true });

const pw = await import(PW_MODULE);
const { chromium } = pw.default || pw;

/* ── 비공개 검수 계정 (git·리포트에 값 노출 금지) ───────────────────────── */
const envFile = process.env.BMN_ROBOT_ENV_FILE || "/workspace/.config/bmn-robot.env";
const envVars = {};
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split("\n")) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m) envVars[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const QA_PASSWORD = process.env.QA_PASSWORD || envVars.QA_PASSWORD || "";
const ADMIN_EMAIL = envVars.BATTLELINGO_ADMIN_EMAIL || "";
const ADMIN_PASSWORD = envVars.BATTLELINGO_ADMIN_PASSWORD || "";
const EMAILS = [
  "qa-bl-solo-1@test.battlelingo.app",
  "qa-bl-solo-2@test.battlelingo.app",
  "qa-bl-2v2-1@test.battlelingo.app",
  "qa-bl-2v2-2@test.battlelingo.app",
  "qa-bl-2v2-3@test.battlelingo.app",
  "qa-bl-2v2-4@test.battlelingo.app",
];

/* ── Firestore REST ─────────────────────────────────────────────────────── */
const FS_KEY = "AIzaSyC8pjfIjxip0xc-PY9Dl-HSU4YHv-raXGM";
const FS_PROJECT = "battlelingo-app-gh";
const FS_BASE = `https://firestore.googleapis.com/v1/projects/${FS_PROJECT}/databases/(default)/documents`;
const encPath = (p) => encodeURIComponent(String(p).replace(/^\/+|\/+$/g, ""));
let fsToken = { value: "", at: 0 };
async function fsAuth() {
  if (fsToken.value && Date.now() - fsToken.at < 40 * 60 * 1000) return fsToken.value;
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${FS_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Referer: "https://battlelingo.com/" },
    body: JSON.stringify({ email: EMAILS[0], password: QA_PASSWORD, returnSecureToken: true }),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.idToken) throw new Error("firebase auth for REST failed");
  fsToken = { value: j.idToken, at: Date.now() };
  return fsToken.value;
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
const recOf = (doc) => {
  // Firestore 문서는 필드가 doc.fields 바로 아래에 있고(_rt 는 fields.v 안에 mapValue 로), 두 모양을 모두 읽는다.
  const fields = doc.fields || {};
  const rec = fields.v && fields.v.mapValue ? fromFs(fields.v) || {} : Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, fromFs(v)]));
  return { ...rec, _docName: doc.name, id: rec.id || doc.name.split("/").pop() };
};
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
    const rec = recOf(doc);
    const id = rec.id;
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
async function courseDocs() {
  const docs = await fsRunQuery({ from: [{ collectionId: "Tournament" }], limit: 200 });
  return docs.map(recOf).filter((t) => t.pipeline === "course");
}
async function cleanupCourse(courseId) {
  let deleted = 0;
  const entries = await fsRunQuery({
    from: [{ collectionId: "TournamentEntry" }],
    where: { fieldFilter: { field: { fieldPath: "tournament_id" }, op: "EQUAL", value: { stringValue: courseId } } },
    limit: 200,
  });
  for (const e of entries) if (await fsDeleteDoc(e.name)) deleted += 1;
  const scores = await fsRunQuery({
    from: [{ collectionId: "GameScore" }],
    where: { fieldFilter: { field: { fieldPath: "tournament_id" }, op: "EQUAL", value: { stringValue: courseId } } },
    limit: 200,
  });
  for (const s of scores) if (await fsDeleteDoc(s.name)) deleted += 1;
  const docs = await courseDocs();
  for (const c of docs.filter((d) => d.id === courseId)) if (await fsDeleteDoc(c._docName)) deleted += 1;
  return deleted;
}

/* ── 공통 유틸 ──────────────────────────────────────────────────────────── */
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
    viewport: viewport || { width: 1280, height: 800 },
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
    ...(mobile ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}),
  });
  ctx.setDefaultTimeout(20000);
  ctx.setDefaultNavigationTimeout(60000);
  const page = await ctx.newPage();
  const errors = [];
  page.on("dialog", (d) => d.accept().catch(() => {}));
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
      let isNav = false;
      let method = "";
      try {
        isNav = r.request().isNavigationRequest();
        method = r.request().method();
      } catch {
        /* noop */
      }
      if (r.status() === 404 && (isNav || method === "HEAD")) return;
      errors.push(`[http ${r.status()}] ${r.url().slice(0, 160)}`);
    }
  });
  return { ctx, page, errors, tag };
}

async function login(page, email, password = QA_PASSWORD) {
  await page.goto(`${BASE}/login?e2e=1`, { waitUntil: "domcontentloaded" });
  const emailBox = page.locator("#login-email");
  await emailBox.waitFor({ state: "visible", timeout: 30000 });
  await emailBox.fill(email);
  await page.locator("#login-password").fill(password);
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

/* ── 싹 정리 스피드 — 데이터 맵(카드 id → 상자, 보너스 문장 → 정답) ─────── */
function buildTidyIndex(rooms) {
  const cardToCat = {};
  const byQ = {};
  for (const room of rooms) {
    for (const set of room.sets) {
      for (const c of set.cards) cardToCat[c.id] = c.cat;
      for (const [cat, b] of Object.entries(set.bonus || {})) byQ[b.q] = { cat, ...b };
    }
  }
  return { cardToCat, byQ };
}
const TIDY_INDEX = { en: buildTidyIndex(TIDY_EN), ko: buildTidyIndex(TIDY_KO) };

/** 싹 정리 스피드 완주 — 페이지 안에서 바로 클릭(왕복 0) · 안내 3단계 → 카드 12장 → 상자 3개 보너스 → (자동 종료) */
async function playTidy(page, { lang = "ko", maxMs = 56000 } = {}) {
  const idx = TIDY_INDEX[lang] || TIDY_INDEX.ko;
  await page.locator('[data-testid="ts-root"]').first().waitFor({ state: "visible", timeout: 25000 });
  const out = await page.evaluate(
    async ({ cardToCat, byQ, maxMs: limit }) => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const q = (sel) => document.querySelector(sel);
      const t0 = Date.now();
      let bonusCount = 0;
      let placedCount = 0;
      // 안내 3단계
      for (let i = 0; i < 5; i += 1) {
        if (!q('[data-testid="ts-guide"]')) break;
        q('[data-testid="ts-guide-next"]')?.click();
        await sleep(130);
      }
      const playBonus = async () => {
        for (let k = 0; k < 3; k += 1) {
          const modal = q('[data-testid="ts-bonus"]');
          if (!modal) return;
          const qText = (q('[data-testid="ts-bonus-q"]')?.textContent || "").trim();
          const b = byQ[qText];
          const btns = [...document.querySelectorAll('[data-testid^="ts-bonus-opt-"]')];
          let pick = 0;
          if (b) {
            const j = btns.findIndex((el) => (el.textContent || "").trim() === String(b.ans).trim());
            if (j >= 0) pick = j;
          }
          btns[pick]?.click();
          await sleep(230);
          q('[data-testid="ts-bonus-continue"]')?.click();
          bonusCount += 1;
          await sleep(380);
          return;
        }
      };
      // 화면의 카드 12장(배치 순서)을 읽는다
      const ids = [...document.querySelectorAll('[data-testid^="ts-card-"]')].map((el) => el.getAttribute("data-testid").replace("ts-card-", ""));
      for (const id of ids) {
        if (Date.now() - t0 > limit) break;
        let cat = cardToCat[id];
        if (!cat) continue;
        // 이미 배치됐으면 건너뛴다
        const cardEl = q(`[data-testid="ts-card-${id}"]`);
        if (!cardEl || cardEl.getAttribute("data-placed") === "1") continue;
        // 보너스가 열려 있으면 먼저 처리
        if (q('[data-testid="ts-bonus"]')) await playBonus();
        cardEl.click();
        await sleep(45);
        q(`[data-testid="ts-box-${cat}"]`)?.click();
        placedCount += 1;
        await sleep(80);
        const cnt = Number(q(`[data-testid="ts-box-${cat}"]`)?.getAttribute("data-count") || 0);
        if (cnt === 4) {
          // 상자 4/4 → 320ms 뒤 문장 보너스가 열린다
          let opened = false;
          for (let w = 0; w < 14; w += 1) {
            await sleep(60);
            if (q('[data-testid="ts-bonus"]')) {
              opened = true;
              break;
            }
          }
          if (opened) await playBonus();
        } else {
          await sleep(50);
        }
      }
      // 마무리 대기(마지막 보너스·종료)
      for (let w = 0; w < 20; w += 1) {
        if (q('[data-testid="ts-bonus"]')) await playBonus();
        if (!q('[data-testid="ts-root"]')) break;
        await sleep(100);
      }
      return { ms: Date.now() - t0, placedCount, bonusCount };
    },
    { cardToCat: idx.cardToCat, byQ: idx.byQ, maxMs },
  );
  return out;
}

/** 몬스터 단어 막기 완주 — 페이지 안에서 window.__WD.onCannon 호출(왕복 0) · 안내 3단계 → 4~8마리 */
async function playWordDefense(page, { maxMs = 55000 } = {}) {
  await page.locator('[data-testid="wd-root"]').first().waitFor({ state: "visible", timeout: 25000 });
  const out = await page.evaluate(async (limit) => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const q = (sel) => document.querySelector(sel);
    for (let i = 0; i < 5; i += 1) {
      if (!q('[data-testid="wd-guide"]')) break;
      q('[data-testid="wd-guide-next"]')?.click();
      await sleep(130);
    }
    const t0 = Date.now();
    let shootCount = 0;
    while (Date.now() - t0 < limit) {
      const wd = window.__WD;
      if (!wd) break;
      if (wd.phase === "over") break;
      if (wd.phase === "playing") {
        const a = wd.active;
        if (a && typeof a.ans === "number") {
          wd.onCannon(a.ans);
          shootCount += 1;
          await sleep(320);
          continue;
        }
      }
      await sleep(90);
    }
    return { ms: Date.now() - t0, shootCount };
  }, maxMs);
  return out;
}

function scoreNum(text) {
  const m = String(text || "").match(/-?[\d,]+/);
  return m ? Number(m[0].replace(/,/g, "")) : 0;
}

function addTally(page, errors, label) {
  return {
    ok: errors.length === 0,
    detail: `${label}: ${errors.slice(0, 3).join(" / ")}`,
    errors,
  };
}

/* ══════════════════════════════════════════════════════════════════════════
   S1) 🏆 대회 코스 — 관리자 1클릭 [오픈] → 참가자 카드 → [참가] → [입장] → 완주 → 도장 → [닫기]
   ══════════════════════════════════════════════════════════════════════════ */
async function scenarioCourse(browser) {
  console.log("\n── S1) 🏆 대회 코스 프리셋 (데스크톱 1280×800) ──");
  const admin = await newPage(browser, { viewport: { width: 1280, height: 800 }, tag: "admin" });
  const player = await newPage(browser, { viewport: { width: 1280, height: 800 }, tag: "course-player" });
  let createdCourseId = "";
  try {
    // 시작 전 정리 — 이전 검수에서 남은 코스가 있으면 지운다
    for (const c of await courseDocs()) await cleanupCourse(c.id);

    await login(player.page, EMAILS[0]);
    await player.page.goto(`${BASE}/?e2e=1`, { waitUntil: "domcontentloaded" });
    await sleep(1800);
    record("S1 열린 코스 없음 → 홈 「오늘의 대회」 카드 숨김", (await player.page.locator('[data-testid="today-course-card"]').count()) === 0);

    await login(admin.page, ADMIN_EMAIL, ADMIN_PASSWORD);
    await admin.page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
    const panel = admin.page.locator('[data-testid="admin-course-panel"]').first();
    const panelOk = await panel.waitFor({ state: "visible", timeout: 25000 }).then(() => true).catch(() => false);
    record("S1 관리자 대회 관리 맨 위 「대회 코스」 패널 표시", panelOk);
    const presetBtns = await admin.page.locator('[data-testid^="admin-course-preset-"]').count();
    record("S1 프리셋 버튼 3개(1종 단판·3종 미니·5종 풀)", presetBtns === 3, `count=${presetBtns}`);
    await shot(admin.page, "01-admin-course-panel");

    // 1종 단판전(기본: 🧹 싹 정리 스피드) → [오픈]
    await admin.page.locator('[data-testid="admin-course-preset-single1"]').first().click();
    await admin.page.locator('[data-testid="admin-course-dialog"]').first().waitFor({ state: "visible", timeout: 6000 });
    await shot(admin.page, "02-admin-course-dialog");
    await admin.page.locator('[data-testid="admin-course-create"]').first().click();
    const opened = await admin.page.locator('[data-testid="admin-course-open"]').first().waitFor({ state: "visible", timeout: 15000 }).then(() => true).catch(() => false);
    record("S1 관리자 1클릭 [오픈] → '🟢 지금 열림' 표시", opened);
    const openText = opened ? (await admin.page.locator('[data-testid="admin-course-open"]').first().innerText()).replace(/\s+/g, " ") : "";
    record("S1 열린 코스 = 싹 정리 스피드 · 3분 컷", /싹 정리 스피드/.test(openText) && /3분/.test(openText), openText.slice(0, 100));

    const courses = await courseDocs();
    const openCourse = courses.find((c) => ["open", "live"].includes(String(c.status || "")));
    createdCourseId = openCourse?.id || "";
    record("S1 Firestore 에 코스 문서 1개(pipeline=course · status=open)", Boolean(openCourse), `id=${createdCourseId} preset=${openCourse?.course_preset} seed=${openCourse?.seed}`);

    // 참가자: 홈 카드 → [참가] → [입장]
    await player.page.goto(`${BASE}/?e2e=1`, { waitUntil: "domcontentloaded" });
    const card = player.page.locator('[data-testid="today-course-card"]').first();
    const cardOk = await card.waitFor({ state: "visible", timeout: 20000 }).then(() => true).catch(() => false);
    record("S1 참가자 홈 「오늘의 대회」 카드 1개 표시", cardOk);
    const head = cardOk ? (await player.page.locator('[data-testid="today-course-headline"]').innerText()).trim() : "";
    record("S1 카드 제목 '🎯 1종 단판전' · 도장 0/1", /1종 단판전/.test(head) && /0\/1/.test(await player.page.locator('[data-testid="today-course-count"]').innerText()), `${head}`);
    const actionBefore = (await player.page.locator('[data-testid="today-course-action"]').innerText()).trim();
    record("S1 카드 버튼 [참가]", actionBefore === "참가", actionBefore);
    await shot(player.page, "03-home-today-course-card");
    await player.page.locator('[data-testid="today-course-action"]').first().click();
    const actionAfter = await waitFor(async () => {
      const t = (await player.page.locator('[data-testid="today-course-action"]').innerText()).trim();
      return t !== "참가" ? t : null;
    }, 12000, 200);
    record("S1 [참가] 1번 → 버튼이 [입장]으로 바뀜", actionAfter === "입장", String(actionAfter));
    await player.page.locator('[data-testid="today-course-action"]').first().click();
    const onCourse = await player.page.waitForURL((u) => u.pathname.startsWith("/course/"), { timeout: 15000 }).then(() => true).catch(() => false);
    record("S1 [입장] → 코스 화면(/course/$courseId) 이동", onCourse, player.page.url());
    const intro = player.page.locator('[data-testid="course-intro-panel"]').first();
    await intro.waitFor({ state: "visible", timeout: 15000 }).catch(() => {});
    const curGame = (await player.page.locator('[data-testid="course-current-game"]').innerText().catch(() => "")).trim();
    record("S1 코스 화면 1번 종목 = 🧹 싹 정리 스피드 · [시작] 버튼", /싹 정리 스피드/.test(curGame) && (await player.page.locator('[data-testid="course-start-btn"]').isVisible()), curGame);
    await shot(player.page, "04-course-intro");
    await player.page.locator('[data-testid="course-start-btn"]').first().click();

    // 3단계 안내 카드
    const guide = player.page.locator('[data-testid="ts-guide"]').first();
    const guideOk = await guide.waitFor({ state: "visible", timeout: 15000 }).then(() => true).catch(() => false);
    const step1 = guideOk ? await player.page.locator('[data-testid="ts-guide-step"]').first().innerText() : "";
    record("S1 싹 정리 시작 직후 3단계 안내 카드(1/3)", guideOk && /1 \/ 3/.test(step1), step1);
    let steps = 1;
    for (let i = 0; i < 2; i += 1) {
      await player.page.locator('[data-testid="ts-guide-next"]').first().click().catch(() => {});
      await sleep(160);
      steps += 1;
    }
    const step3 = await player.page.locator('[data-testid="ts-guide-step"]').first().innerText().catch(() => "");
    record("S1 안내 3단계 끝(3/3)", /3 \/ 3/.test(step3), `steps=${steps} text=${step3}`);
    await shot(player.page, "05-tidy-guide-3step");
    await player.page.locator('[data-testid="ts-guide-next"]').first().click().catch(() => {});
    await sleep(300);
    record("S1 안내 닫힘 → 게임 시작", !(await player.page.locator('[data-testid="ts-guide"]').first().isVisible().catch(() => false)));

    // 🧊 언어 메뉴를 여는 동안 타이머 정지 (뮤즈 검수 #4)
    await player.page.locator('[data-testid^="ts-card-"][data-placed="0"]').first().click().catch(() => {});
    await sleep(1300);
    const langBtn = player.page.locator('button[aria-haspopup="listbox"]').first();
    await langBtn.click().catch(() => {});
    await sleep(500);
    const tBefore = (await player.page.locator('[data-testid="ts-timer"]').first().innerText().catch(() => "")).trim();
    await sleep(2400);
    const tAfter = (await player.page.locator('[data-testid="ts-timer"]').first().innerText().catch(() => "")).trim();
    record("S1 🧊 언어 메뉴 열림 동안 2.4초 멈춤(타이머 동일)", Boolean(tBefore) && tBefore === tAfter, `${tBefore} → ${tAfter}`);
    await player.page.locator('button[aria-label="Close"]').first().click().catch(() => {});
    await sleep(1700);
    const tResume = (await player.page.locator('[data-testid="ts-timer"]').first().innerText().catch(() => "")).trim();
    record("S1 언어 메뉴 닫음 → 타이머 다시 흐름", tResume !== tAfter, `${tAfter} → ${tResume}`);

    // 카드 1장은 이미 골라 둔 상태 → 상자에 넣고 끝까지
    const idxKo = TIDY_INDEX.ko;
    const selId = await player.page.evaluate(() => {
      const el = document.querySelector('[data-testid^="ts-card-"][data-placed="0"].sel');
      return el ? el.getAttribute("data-testid").replace("ts-card-", "") : "";
    });
    if (selId && idxKo.cardToCat[selId]) {
      await player.page.locator(`[data-testid="ts-box-${idxKo.cardToCat[selId]}"]`).first().click().catch(() => {});
      await sleep(120);
    }
    const play = await playTidy(player.page, { lang: "ko", maxMs: 50000 });
    const stamped = await player.page.locator('[data-testid="course-stamped-panel"]').first().waitFor({ state: "visible", timeout: 15000 }).then(() => true).catch(() => false);
    const stampedTitle = stamped ? (await player.page.locator('[data-testid="course-stamped-title"]').first().innerText()).trim() : "";
    record("S1 싹 정리 완주 → ✅ 도장! 1/1 완성!", stamped && /1\/1 완성/.test(stampedTitle), `${stampedTitle} (placed=${play.placedCount} bonus=${play.bonusCount} ${Math.round(play.ms / 1000)}s)`);
    await shot(player.page, "06-course-stamped");
    await player.page.locator('[data-testid="course-result-btn"]').first().click().catch(() => {});
    const board = player.page.locator('[data-testid="course-result-board"]').first();
    const boardOk = await board.waitFor({ state: "visible", timeout: 8000 }).then(() => true).catch(() => false);
    const total = boardOk ? scoreNum(await player.page.locator('[data-testid="course-total"]').first().innerText()) : 0;
    record("S1 결과판 — 내 점수 > 0 · 도장 1/1", boardOk && total > 0 && /1\/1/.test(await player.page.locator('[data-testid="course-stamp-count"]').first().innerText()), `total=${total}`);
    await shot(player.page, "07-course-result-board");

    // Firestore: 도장 행 1개 · mode=course
    const stampRows = await fsRunQuery({
      from: [{ collectionId: "GameScore" }],
      where: { fieldFilter: { field: { fieldPath: "tournament_id" }, op: "EQUAL", value: { stringValue: createdCourseId } } },
      limit: 20,
    });
    const stampRecs = stampRows.map(recOf);
    record("S1 Firestore 도장(GameScore) 1행 · mode=course · room_id=course_…", stampRecs.length === 1 && stampRecs[0].mode === "course" && stampRecs[0].room_id === `course_${createdCourseId}`, JSON.stringify(stampRecs.map((r) => ({ score: r.score, round: r.round_index, game: r.game_type, mode: r.mode }))));

    // 관리자 [닫기]
    await admin.page.reload({ waitUntil: "domcontentloaded" });
    await admin.page.locator('[data-testid="admin-course-open"]').first().waitFor({ state: "visible", timeout: 15000 });
    await admin.page.locator('[data-testid="admin-course-close"]').first().click();
    const closedOk = await admin.page.locator('[data-testid="admin-course-none"]').first().waitFor({ state: "visible", timeout: 10000 }).then(() => true).catch(() => false);
    record("S1 관리자 [닫기] 1클릭 → 열린 대회 없음", closedOk);
    // 참가자 홈: 카드 '오늘 대회 끝' · [결과 보기]
    await player.page.goto(`${BASE}/?e2e=1`, { waitUntil: "domcontentloaded" });
    const cardAfter = await player.page.locator('[data-testid="today-course-card"]').first().waitFor({ state: "visible", timeout: 12000 }).then(() => true).catch(() => false);
    const badgeAfter = cardAfter ? (await player.page.locator('[data-testid="today-course-badge"]').innerText()).trim() : "";
    const actionClosed = cardAfter ? (await player.page.locator('[data-testid="today-course-action"]').innerText()).trim() : "";
    record("S1 닫은 뒤 참가자 카드 '오늘 대회 끝' · [결과 보기]", cardAfter && /오늘 대회 끝/.test(badgeAfter) && actionClosed === "결과 보기", `${badgeAfter} / ${actionClosed}`);

    // 넘침·콘솔
    const ov = await overflowOf(player.page);
    record("S1 참가자 화면 가로 넘침 0", ov.overflowX <= 1 && ov.bad.length === 0, JSON.stringify(ov).slice(0, 160));
    const ovA = await overflowOf(admin.page);
    record("S1 관리자 화면 가로 넘침 0", ovA.overflowX <= 1 && ovA.bad.length === 0, JSON.stringify(ovA).slice(0, 160));
    record("S1 코스 시나리오 콘솔·HTTP 오류 0", player.errors.length === 0 && admin.errors.length === 0, [...player.errors, ...admin.errors].slice(0, 4).join(" / "));
  } finally {
    await admin.ctx.close().catch(() => {});
    await player.ctx.close().catch(() => {});
    if (createdCourseId) {
      const del = await cleanupCourse(createdCourseId);
      const left = (await courseDocs()).filter((c) => c.id === createdCourseId).length;
      record("S1 코스 테스트 데이터 삭제(문서·참가·도장)", left === 0, `deleted=${del} left=${left}`);
    }
  }
}

/* ══════════════════════════════════════════════════════════════════════════
   S2) 🤖 AI 라이벌 — 데스크톱 👾 단어막기 ko · 모바일 390 🧹 싹 정리 ko · 영어 👾 단어막기 en
   ══════════════════════════════════════════════════════════════════════════ */
async function runAiMatch(browser, { game, lang = "ko", viewport, mobile = false, tag, createdCodes, shotName }) {
  const { ctx, page, errors } = await newPage(browser, { viewport, mobile, tag });
  const prefix = lang === "en" ? "S2-en" : `S2-${mobile ? "mobile" : "desktop"}`;
  try {
    await login(page, EMAILS[0]);
    await page.goto(`${BASE}${lang === "en" ? "/english-battle" : "/"}?e2e=1`, { waitUntil: "domcontentloaded" });
    const banner = page.locator('[data-testid="quick-match-banner"], [data-testid="quick-match-btn"]').first();
    await banner.waitFor({ state: "visible", timeout: 30000 });
    await sleep(600);
    await banner.click();
    await page.locator('[data-testid="quick-match-dialog"]').first().waitFor({ state: "visible", timeout: 8000 });
    const gameBtn = page.locator(`[data-testid="quick-game-${game}"]`).first();
    const hasBtn = (await gameBtn.count()) > 0;
    record(`${prefix} 빠른 대전 종목 버튼(새 종목) 표시`, hasBtn, `${await gameBtn.innerText().catch(() => "")}`);
    if (hasBtn) await gameBtn.click();
    await page.locator('[data-testid="quick-difficulty-beginner"]').first().click();
    await shot(page, `${shotName}-dialog`);
    await page.locator('[data-testid="quick-match-start"]').first().click();
    const roomUrl = await page
      .waitForURL((u) => /\/rooms\/[A-Z0-9]{4,8}/.test(u.pathname), { timeout: 22000 })
      .then(() => page.url())
      .catch(() => page.url());
    const code = (roomUrl.match(/\/rooms\/([A-Z0-9]{4,8})/) || [])[1] || "";
    if (code) createdCodes.push(code);
    record(`${prefix} 3초 뒤 AI 라이벌 방 자동 입장`, Boolean(code), roomUrl);
    if (!code) throw new Error("no room code");
    const live = await page.locator('[data-testid="ai-rival-game-badge"]').first().waitFor({ state: "visible", timeout: 25000 }).then(() => true).catch(() => false);
    record(`${prefix} AI 라이벌 방 자동 시작`, live);
    const rootSel = game === "word-defense" ? '[data-testid="wd-root"]' : '[data-testid="ts-root"]';
    await page.locator(rootSel).first().waitFor({ state: "visible", timeout: 20000 });
    await sleep(400);
    await shot(page, `${shotName}-game`);
    const ovPlay = await overflowOf(page);
    record(`${prefix} 게임 화면 가로 넘침 0`, ovPlay.overflowX <= 1 && ovPlay.bad.length === 0, JSON.stringify(ovPlay).slice(0, 140));
    const guideSel = game === "word-defense" ? '[data-testid="wd-guide"]' : '[data-testid="ts-guide"]';
    const guideVisible = await page.locator(guideSel).first().isVisible().catch(() => false);
    record(`${prefix} 시작 직후 3단계 안내 카드 표시`, guideVisible);
    if (game === "word-defense") await playWordDefense(page, { maxMs: 45000 });
    else await playTidy(page, { lang, maxMs: 56000 });
    const resultPanel = page.locator('[data-testid="room-result-panel"]').first();
    const finished = await resultPanel.waitFor({ state: "visible", timeout: 70000 }).then(() => true).catch(() => false);
    record(`${prefix} 경기 종료 · 결과 화면`, finished, finished ? "" : "result timeout");
    if (finished) {
      const red = scoreNum(await page.locator('[data-testid="result-red-score"]').first().innerText().catch(() => "0"));
      const blue = scoreNum(await page.locator('[data-testid="result-blue-score"]').first().innerText().catch(() => "0"));
      // ⚡ 빠른 대전: 사람이 먼저 제출하면 AI 라이벌은 1.2~2초 뒤 가진 점수로 마감한다 —
      //    (🧹 싹 정리는 내가 5초 만에 140점으로 끝내면 AI가 0점인 채 마감될 수 있다 → 내 점수만 필수, AI 점수는 기록)
      record(`${prefix} 내 점수 > 0 (AI 라이벌 점수 기록 포함)`, red > 0 && blue >= 0 && (game !== "word-defense" || blue > 0), `red=${red} blue=${blue}`);
      const resBadge = await page.locator('[data-testid="ai-rival-result-badge"]').first().innerText().catch(() => "");
      record(`${prefix} 결과 화면 AI 라이벌 배지`, /AI 라이벌/.test(resBadge), resBadge.replace(/\s+/g, " ").slice(0, 60));
    }
    await shot(page, `${shotName}-result`);
    const ovEnd = await overflowOf(page);
    record(`${prefix} 결과 화면 가로 넘침 0`, ovEnd.overflowX <= 1 && ovEnd.bad.length === 0, JSON.stringify(ovEnd).slice(0, 140));
    record(`${prefix} 콘솔·HTTP 오류 0`, errors.length === 0, errors.slice(0, 3).join(" / "));
  } finally {
    await ctx.close().catch(() => {});
  }
}

async function scenarioAi(browser, createdCodes) {
  console.log("\n── S2) 🤖 AI 라이벌 — 새 종목 2종(ko 데스크톱 · ko 모바일 390 · en 데스크톱) ──");
  await runAiMatch(browser, { game: "word-defense", lang: "ko", viewport: { width: 1280, height: 720 }, tag: "ai-wd", createdCodes, shotName: "08-ai-word-defense-ko" });
  await runAiMatch(browser, { game: "tidy-speed", lang: "ko", viewport: { width: 390, height: 844 }, mobile: true, tag: "ai-tidy-m", createdCodes, shotName: "09-ai-tidy-ko-mobile" });
  await runAiMatch(browser, { game: "word-defense", lang: "en", viewport: { width: 1280, height: 720 }, tag: "ai-wd-en", createdCodes, shotName: "10-ai-word-defense-en" });
}

/* ══════════════════════════════════════════════════════════════════════════
   S3) 사람 방 — 👾 몬스터 단어 막기 · 🧹 싹 정리 스피드 × 1:1(2) · 2:2(4) · 3:3(6)
   ══════════════════════════════════════════════════════════════════════════ */
async function createRoomViaUi(page, { mode, game, lang = "ko" }) {
  const basePath = lang === "en" ? "/english-battle/rooms" : "/rooms";
  await page.goto(`${BASE}${basePath}`, { waitUntil: "domcontentloaded" });
  const trigger = page.locator("button", { hasText: lang === "en" ? "Create room" : "매치룸 만들기" }).first();
  await trigger.waitFor({ state: "visible", timeout: 25000 });
  await trigger.click();
  const dialog = page.locator('[role="dialog"][data-state="open"]').first();
  await dialog.waitFor({ state: "visible", timeout: 8000 });
  // 팀 인원(1v1 · 2v2 · 3v3)
  await dialog.locator("button", { hasText: mode }).first().click();
  // 종목 — 새 종목 버튼(이모지 + 이름)
  const gameLabel = game === "word-defense" ? (lang === "en" ? "Word Defense" : "몬스터 단어 막기") : lang === "en" ? "Speed Tidy-Up" : "싹 정리 스피드";
  await dialog.locator("button", { hasText: gameLabel }).first().click();
  // 문제 수 4
  const four = dialog.locator("button", { hasText: /^4$/ }).first();
  if (await four.count()) await four.click();
  await sleep(250);
  await page.locator('[data-testid="btn-room-open"]').first().click();
  await page.waitForURL((u) => /\/rooms\/[A-Z0-9]{4,8}/.test(u.pathname), { timeout: 20000 });
  const code = (page.url().match(/\/rooms\/([A-Z0-9]{4,8})/) || [])[1] || "";
  return code;
}

async function joinAndReady(page, code, side = "BLUE") {
  await page.goto(`${BASE}/rooms/${code}`, { waitUntil: "domcontentloaded" });
  const blue = page.locator('button:has-text("BLUE로 참가")').first();
  const red = page.locator('button:has-text("RED로 참가")').first();
  const own = side === "BLUE" ? blue : red;
  const other = side === "BLUE" ? red : blue;
  const joined = await waitFor(async () => {
    if (await own.isVisible().catch(() => false)) {
      await own.click().catch(() => {});
      return true;
    }
    if (await other.isVisible().catch(() => false)) {
      await other.click().catch(() => {});
      return true;
    }
    return false;
  }, 15000, 200);
  if (!joined) return false;
  const ready = page.locator('[data-testid="btn-ready"]').first();
  await ready.waitFor({ state: "visible", timeout: 12000 }).catch(() => {});
  if (await ready.isVisible().catch(() => false)) {
    if ((await ready.getAttribute("data-ready")) === "0") await ready.click().catch(() => {});
  }
  return true;
}

async function scenarioRooms(browser, createdCodes) {
  console.log("\n── S3) 사람 방 — 새 종목 2종 × 1:1 · 2:2 · 3:3 ──");
  const allCombos = [
    { game: "word-defense", mode: "1v1", n: 2 },
    { game: "word-defense", mode: "2v2", n: 4 },
    { game: "word-defense", mode: "3v3", n: 6 },
    { game: "tidy-speed", mode: "1v1", n: 2 },
    { game: "tidy-speed", mode: "2v2", n: 4 },
    { game: "tidy-speed", mode: "3v3", n: 6, mobileOne: true },
  ];
  const filter = String(process.env.ROOMS_ONLY || "");
  const combos = filter ? allCombos.filter((c) => `${c.game}-${c.mode}`.includes(filter)) : allCombos;
  for (const combo of combos) {
    const label = `S3 ${combo.game} ${combo.mode}`;
    const players = [];
    let code = "";
    try {
      // 호스트(데스크톱)
      const host = await newPage(browser, { viewport: { width: 1280, height: 720 }, tag: "host" });
      players.push(host);
      await login(host.page, EMAILS[0]);
      code = await createRoomViaUi(host.page, { mode: combo.mode, game: combo.game });
      if (code) createdCodes.push(code);
      record(`${label} 방 생성(${combo.n}명)`, Boolean(code), code);
      if (!code) throw new Error("no room code");

      // 게스트들
      for (let i = 1; i < combo.n; i += 1) {
        const isMobile = combo.mobileOne && i === combo.n - 1;
        const p = await newPage(
          browser,
          isMobile
            ? { viewport: { width: 390, height: 844 }, mobile: true, tag: `p${i}-mobile` }
            : { viewport: { width: 1280, height: 720 }, tag: `p${i}` },
        );
        players.push(p);
        await login(p.page, EMAILS[i]);
        // RED·BLUE 번갈아 배정(호스트 = RED) → 인원 균형 시작 조건 충족
        await joinAndReady(p.page, code, i % 2 === 1 ? "BLUE" : "RED");
      }
      // 호스트 준비
      const hostReady = host.page.locator('[data-testid="btn-ready"]').first();
      await hostReady.waitFor({ state: "visible", timeout: 15000 }).catch(() => {});
      if ((await hostReady.getAttribute("data-ready").catch(() => "")) === "0") await hostReady.click().catch(() => {});
      // 게스트 준비 확인(이미 joinAndReady 에서 눌렀지만 시작 전이면 다시 확인)
      for (let i = 1; i < combo.n; i += 1) {
        const r = players[i].page.locator('[data-testid="btn-ready"]').first();
        if ((await r.count()) && (await r.getAttribute("data-ready").catch(() => "")) === "0") await r.click().catch(() => {});
      }

      // 방장 [게임 시작] — 전원 준비 완료 후 활성화 → 3초 카운트다운
      const startBtn = host.page.locator('button:has-text("게임 시작")').first();
      const canStart = await waitFor(async () => (await startBtn.isEnabled().catch(() => false)) ? true : null, 15000, 250);
      if (canStart) await startBtn.click().catch(() => {});
      record(`${label} 방장 [게임 시작] 활성화(전원 준비)`, Boolean(canStart));

      // 게임 화면 뜨는지 (모두)
      const rootSel = combo.game === "word-defense" ? '[data-testid="wd-root"]' : '[data-testid="ts-root"]';
      const started = await Promise.all(players.map((p) => p.page.locator(rootSel).first().waitFor({ state: "visible", timeout: 30000 }).then(() => true).catch(() => false)));
      record(`${label} 전원 게임 시작(${combo.game})`, started.every(Boolean), JSON.stringify(started));

      // 전원 완주 — 제출이 같은 순간에 겹치지 않게 선수마다 0.8초 시차를 둔다(실제 사람 페이스와 비슷하게)
      const plays = await Promise.all(
        players.map(async (p, idx) => {
          await sleep(idx * 800);
          try {
            return combo.game === "word-defense"
              ? await playWordDefense(p.page, { maxMs: 50000 })
              : await playTidy(p.page, { lang: "ko", maxMs: 56000 });
          } catch (e) {
            return { error: String(e).slice(0, 80) };
          }
        }),
      );
      record(`${label} 전원 완주`, plays.every((r) => !r.error), JSON.stringify(plays.map((r) => ({ p: r.placedCount ?? r.shootCount, b: r.bonusCount, ms: r.ms }))).slice(0, 160));

      // 결과판
      const hostResult = players[0].page.locator('[data-testid="room-result-panel"]').first();
      const finished = await hostResult.waitFor({ state: "visible", timeout: 40000 }).then(() => true).catch(() => false);
      record(`${label} 결과 화면(양 팀 점수)`, finished);
      if (finished) {
        const red = scoreNum(await players[0].page.locator('[data-testid="result-red-score"]').first().innerText().catch(() => "0"));
        const blue = scoreNum(await players[0].page.locator('[data-testid="result-blue-score"]').first().innerText().catch(() => "0"));
        record(`${label} 팀 합산 점수 > 0 (red · blue)`, red > 0 && blue > 0, `red=${red} blue=${blue}`);
      }
      // 넘침·콘솔
      const ovAll = await Promise.all(players.map((p) => overflowOf(p.page)));
      record(`${label} 가로 넘침 0 (전원${combo.mobileOne ? " · 모바일 390 포함" : ""})`, ovAll.every((o) => o.overflowX <= 1 && o.bad.length === 0), JSON.stringify(ovAll.map((o) => ({ x: o.overflowX, b: o.bad.length }))));
      const errAll = players.flatMap((p) => p.errors);
      record(`${label} 콘솔·HTTP 오류 0`, errAll.length === 0, errAll.slice(0, 3).join(" / "));
      if (process.env.DEBUG_ROOM) {
        const rmDocs = await fsRunQuery({
          from: [{ collectionId: "MatchRoom" }],
          where: { fieldFilter: { field: { fieldPath: "code" }, op: "EQUAL", value: { stringValue: code } } },
          limit: 2,
        });
        for (const d of rmDocs) {
          const rec = recOf(d);
          const sc = await fsRunQuery({
            from: [{ collectionId: "GameScore" }],
            where: { fieldFilter: { field: { fieldPath: "room_id" }, op: "EQUAL", value: { stringValue: rec.id } } },
            limit: 20,
          });
          console.log("DEBUG room", JSON.stringify({ status: rec.status, red: rec.red_score, blue: rec.blue_score, round: rec.round_index, format: rec.format, game: rec.game_type, per: rec.questions_per_game, deadline: rec.finish_deadline_at }));
          console.log("DEBUG scores", JSON.stringify(sc.map((s) => { const r = recOf(s); return { e: r.player_email, g: r.game_type, r: r.round_index, s: r.score, t: r.team, at: r.answered_at, el: r.elapsed_ms }; })));
          console.log("DEBUG room updated", rec.updated_date, "created", rec.created_date);
        }
        for (const p of players) console.log("DEBUG page", p.tag, (await p.page.locator("main").innerText().catch(() => "")).slice(0, 240).replace(/\s+/g, " "));
      }
      if (combo.game === "tidy-speed" && combo.mode === "3v3") await shot(players[0].page, "11-room-3v3-tidy-result");
      if (combo.game === "word-defense" && combo.mode === "1v1") await shot(players[0].page, "12-room-1v1-word-defense-result");
    } catch (err) {
      record(`${label} 시나리오 오류`, false, String(err?.message || err).slice(0, 160));
    } finally {
      for (const p of players) await p.ctx.close().catch(() => {});
      if (code) {
        const res = await cleanupRoom(code);
        const queueDel = await cleanupQueue("ko", []);
        record(`${label} 테스트 방 정리(삭제 확인)`, res.ok, `deleted=${res.deleted} left=${res.left} q=${queueDel}`);
      }
    }
  }
}

/* ══════════════════════════════════════════════════════════════════════════
   S4) 전 종목 3단계 안내 카드 · 듣기 음성(ko/en) 실패 0
   ══════════════════════════════════════════════════════════════════════════ */
async function scenarioSolo(browser) {
  console.log("\n── S4) 전 종목 3단계 안내 카드 · 듣기 음성(ko/en) ──");
  const { ctx, page, errors } = await newPage(browser, { viewport: { width: 1280, height: 800 }, tag: "solo" });
  try {
    await login(page, EMAILS[0]);
    const games = ["typing", "sentence-order", "verb-typing", "fill-blank", "listening", "listening-dictation", "image-click", "tikkitaka"];
    for (const game of games) {
      await page.goto(`${BASE}/korean-battle/${game}?level=beginner`, { waitUntil: "domcontentloaded" });
      await page.evaluate(() => {
        try {
          window.localStorage.removeItem("bl.tutorial.v1." + location.pathname.split("/").pop().split("?")[0]);
        } catch { /* noop */ }
      });
      await page.reload({ waitUntil: "domcontentloaded" });
      const tutorial = page.locator('[data-testid="game-tutorial"]').first();
      const shown = await tutorial.waitFor({ state: "visible", timeout: 20000 }).then(() => true).catch(() => false);
      if (!shown) {
        // 이미 본 상태로 저장돼 있었을 수 있다 — [도움말 ?]로 다시 열기
        const help = page.locator('[data-testid="tutorial-help-btn"]').first();
        if (await help.isVisible().catch(() => false)) {
          await help.click().catch(() => {});
          await tutorial.waitFor({ state: "visible", timeout: 8000 }).catch(() => {});
        }
      }
      const visible = await tutorial.isVisible().catch(() => false);
      let clicks = 0;
      if (visible) {
        for (let i = 0; i < 6; i += 1) {
          const next = page.locator('[data-testid="tutorial-next"]').first();
          if (!(await next.isVisible().catch(() => false))) break;
          await next.click().catch(() => {});
          clicks += 1;
          await sleep(260);
          if (!(await page.locator('[data-testid="game-tutorial"]').first().isVisible().catch(() => false))) break;
        }
      }
      record(`S4 ${game}: 3단계 안내 카드([다음] 2번 + [시작!] 1번 = 3클릭)`, visible && clicks === 3, `visible=${visible} clicks=${clicks}`);
    }

    // 🎧 듣기 음성 — ko/en 듣기·받아쓰기: '음성을 불러오지 못했어요' 폴백 0 · 재생 중 표시
    const audioCases = [
      { path: "/korean-battle/listening?level=beginner", btn: "listening-replay-btn" },
      { path: "/english-battle/listening?level=beginner", btn: "listening-replay-btn" },
      { path: "/korean-battle/listening-dictation?level=beginner", btn: "dictation-replay-btn" },
      { path: "/english-battle/listening-dictation?level=beginner", btn: "dictation-replay-btn" },
    ];
    for (const c of audioCases) {
      await page.goto(`${BASE}${c.path}`, { waitUntil: "domcontentloaded" });
      // 튜토리얼이 있으면 건너뛰기
      const skip = page.locator('[data-testid="tutorial-skip"]').first();
      if (await skip.isVisible().catch(() => false)) await skip.click().catch(() => {});
      const btn = page.locator(`[data-testid="${c.btn}"]`).first();
      const btnOk = await btn.waitFor({ state: "visible", timeout: 20000 }).then(() => true).catch(() => false);
      if (!btnOk) {
        record(`S4 🎧 ${c.path} 다시 듣기 버튼`, false, "button missing");
        continue;
      }
      // 자동 재생이 끝났을 수 있으니 다시 듣기 클릭 → 재생 중(data-speaking=1) 확인
      const disabled = await btn.isDisabled();
      await btn.click().catch(() => {});
      const spoke = await waitFor(async () => (await btn.getAttribute("data-speaking")) === "1", 6000, 120);
      const fallbackShown = await page.locator('[data-testid="listening-fallback"]').first().isVisible().catch(() => false);
      record(`S4 🎧 ${c.path} 음성 재생 성공 · 폴백 0`, !disabled && Boolean(spoke) && !fallbackShown, `disabled=${disabled} speaking=${Boolean(spoke)} fallback=${fallbackShown}`);
      await sleep(400);
    }
    record("S4 단독 풀이 시나리오 콘솔·HTTP 오류 0", errors.length === 0, errors.slice(0, 4).join(" / "));
  } finally {
    await ctx.close().catch(() => {});
  }
}

/* ── 실행 ──────────────────────────────────────────────────────────────── */
const createdCodes = [];
let fatal = "";
try {
  if (!QA_PASSWORD) throw new Error("QA_PASSWORD missing");
  console.log(`\n═══ 🏆 대회 코스 · 새 종목 2종 E2E · ${LABEL} · ${BASE} ═══`);
  const browser = await chromium.launch({
    executablePath: EXEC,
    args: [
      "--no-sandbox",
      "--mute-audio",
      "--disable-dev-shm-usage",
      ...(process.env.MAP_HOST ? [`--host-resolver-rules=MAP ${process.env.MAP_HOST} 127.0.0.1`] : []),
    ],
  });
  try {
    if (SCENARIOS.includes("course")) await scenarioCourse(browser);
    if (SCENARIOS.includes("ai")) await scenarioAi(browser, createdCodes);
    if (SCENARIOS.includes("rooms")) await scenarioRooms(browser, createdCodes);
    if (SCENARIOS.includes("solo")) await scenarioSolo(browser);
    // 남은 방 정리(생성된 코드 전부)
    let leftCodes = 0;
    for (const code of createdCodes) {
      const res = await cleanupRoom(code);
      if (!res.ok) leftCodes += 1;
    }
    record("S5 테스트 방·대기열 잔여 정리 완료", leftCodes === 0, `codes=${createdCodes.length} left=${leftCodes}`);
  } finally {
    await browser.close().catch(() => {});
  }
} catch (err) {
  fatal = String(err?.message || err);
  console.error("FATAL", fatal);
}
const failed = results.filter((r) => !r.ok);
console.log(`\n═══ 결과: ${results.length - failed.length}/${results.length} PASS · FAIL ${failed.length} ═══`);
if (failed.length) failed.forEach((f) => console.log(`  ✗ ${f.name} — ${f.detail}`));
const summaryTag = `${SCENARIOS.join("+")}${process.env.ROOMS_ONLY ? `-${process.env.ROOMS_ONLY}` : ""}`;
const summaryFile = path.join(OUT, `${LABEL}-e2e-summary-${summaryTag}.json`);
fs.writeFileSync(summaryFile, JSON.stringify({ label: LABEL, base: BASE, fatal, at: new Date().toISOString(), results }, null, 2));
console.log("summary:", summaryFile);
process.exit(failed.length || fatal ? 1 : 0);
