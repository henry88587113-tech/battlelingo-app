// 👩‍🏫 교사 세트 → 방탈출 **예선 기록전** 흐름 검증 (Playwright)
//
//   BASE=https://henry88587113-tech.github.io/battlelingo-app node scripts/teacher-bank-qualifier.mjs
//
// 순서: 교사 세트 생성(붙여넣기) → 주최자 화면(/escape/manage)에서 예선 대회 만들기
//       → /escape/q/코드 에서 '도전 시작' → 문을 열어 올린 문제가 출제되는지
//       → 세트·대회 정리(다른 대회는 건드리지 않는다)
//
// 예선은 대회 레코드에 25문을 저장하므로, 세트를 지운 뒤에도 출제가 유지되는지까지 확인한다.
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = (process.env.BASE || "https://henry88587113-tech.github.io/battlelingo-app").replace(/\/$/, "");
const OUT = process.env.OUT || "/workspace/work/bl-teacher/captures-teacher";
fs.mkdirSync(OUT, { recursive: true });

const SAMPLE = ["물을 마셔요,물,불,말,봄", "학교에 가요,학교,학원,회사,병원", "고마워요,감사합니다,미안합니다,반갑습니다,괜찮습니다"].join("\n");
const TEMPLATES = Object.keys({ "물을 마셔요": 1, "학교에 가요": 1, "고마워요": 1 });

// 정리 확인은 화면이 아니라 Firestore 원본으로 본다(목록 캐시·지연에 속지 않게).
const FS_KEY = "AIzaSyC8pjfIjxip0xc-PY9Dl-HSU4YV-raXGM";
const FS = "https://firestore.googleapis.com/v1/projects/battlelingo-app-gh/databases/(default)/documents";
async function teacherSetDocs(code) {
  const res = await fetch(`${FS}/TeacherSet?pageSize=300&key=${FS_KEY}`);
  const data = await res.json().catch(() => ({}));
  return (data.documents || []).filter((doc) => doc.fields?.code?.stringValue === code).map((doc) => doc.name.split("/").pop());
}
async function escapeEventDocs(code) {
  const res = await fetch(`${FS}/EscapeEvent?pageSize=300&key=${FS_KEY}`);
  const data = await res.json().catch(() => ({}));
  return (data.documents || []).filter((doc) => doc.fields?.code?.stringValue === code).map((doc) => doc.name.split("/").pop());
}
async function deleteDocs(collection, ids) {
  for (const id of ids) await fetch(`${FS}/${collection}/${id}?key=${FS_KEY}`, { method: "DELETE" }).catch(() => {});
}
const report = { base: BASE, checks: [], failures: [] };
const check = (name, ok, detail = "") => {
  report.checks.push({ name, ok, detail });
  if (!ok) report.failures.push(`${name}${detail ? ` — ${detail}` : ""}`);
  console.log(`${ok ? "PASS" : "FAIL"} · ${name}${detail ? ` · ${detail}` : ""}`);
};

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await context.newPage();

/* 1) 세트 만들기 */
await page.goto(`${BASE}/teacher-bank`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3500);
await page.locator('[data-testid="teacher-paste"]').fill(SAMPLE);
await page.locator('[data-testid="teacher-parse"]').click();
await page.waitForTimeout(500);
await page.locator('[data-testid="teacher-title"]').fill(`QA 예선 세트 ${new Date().toISOString().slice(11, 19)}`);
await page.locator('[data-testid="teacher-save"]').click();
await page.locator('[data-testid="teacher-created-code"]').waitFor({ timeout: 20000 }).catch(() => {});
const code = (await page.locator('[data-testid="teacher-created-code"]').first().innerText().catch(() => "")).trim();
check("교사 세트 생성", /^[A-Z0-9]{6}$/.test(code), code);

/* 2) 주최자 화면에서 예선 대회 만들기 — 주최자 화면은 로그인이 필요하다(운영진 체험 계정 사용) */
await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
if (await page.locator("#login-email").count()) {
  await page.locator("#login-email").fill(process.env.QA_EMAIL || (process.env.BATTLELINGO_ADMIN_EMAIL || ""));
  await page.locator("#login-password").fill(process.env.QA_PASSWORD || (process.env.BATTLELINGO_ADMIN_PASSWORD || ""));
  await page.getByRole("button", { name: /로그인|Log in/ }).first().click();
  await page.waitForTimeout(4000);
}
check("주최자 화면 로그인", !/\/login/.test(page.url()), page.url());

await page.goto(`${BASE}/escape/manage`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(4000);
await page.locator('[data-testid="escape-source-teacher"]').click();
await page.waitForTimeout(800);
await page.locator('[data-testid="escape-teacher-code"]').fill(code);
await page.locator('[data-testid="escape-teacher-load"]').click();
await page.waitForTimeout(2500);
const loaded = await page.locator('[data-testid="escape-teacher-loaded"]').first().innerText().catch(() => "");
check("예선 만들기에서 교사 세트를 불러옴", loaded.includes(code), loaded.slice(0, 60));
await page.screenshot({ path: `${OUT}/11-qualifier-form.png` });

await page.getByRole("button", { name: /예선 대회 만들기/ }).first().click();
await page.waitForURL(/\/escape\/q\/[A-Z0-9]+/, { timeout: 25000 }).catch(() => {});
const eventCode = (page.url().match(/escape\/q\/([A-Z0-9]+)/) || [])[1] || "";
check("예선 대회가 열림", Boolean(eventCode), page.url());
await page.waitForTimeout(2500);
const teacherBadge = await page.locator('[data-testid="qualifier-teacher-set"]').first().innerText().catch(() => "");
check("예선 화면에 교사 세트 표시", teacherBadge.includes(code), teacherBadge.slice(0, 60));
await page.screenshot({ path: `${OUT}/12-qualifier-page.png` });

/* 3) 도전 시작 → 문을 열어 출제 확인 */
if (eventCode) {
  await page.goto(`${BASE}/escape/q/${eventCode}?e2e=1`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);
  const nick = page.locator('input[placeholder="예: 민지"]').first();
  if (await nick.count()) {
    await nick.fill("QA응시생");
    await nick.press("Enter");
    await page.waitForTimeout(800);
  }
  await page.getByRole("button", { name: /도전 시작/ }).first().click({ timeout: 10000 }).catch(() => {});
  const arena = await page
    .waitForFunction(() => Boolean(document.querySelector("[data-escape-arena] canvas")), null, { timeout: 30000 })
    .then(() => true)
    .catch(() => false);
  check("예선 기록전 미로가 시작됨", arena);

  if (arena) {
    const doors = await page.evaluate(() => window.__escapeTest?.doors || []);
    const prompts = doors.flatMap((door) => (door.steps || []).map((step) => step.prompt)).filter(Boolean);
    const fromSet = prompts.filter((prompt) => TEMPLATES.includes(prompt));
    check("예선 25문이 교사 문제로 채워짐", fromSet.length > 0 && fromSet.length === prompts.length, `문항 ${prompts.length}개 · 교사 문제 ${fromSet.length}개`);

    await page.evaluate(() => window.__escapeTest.open("D01"));
    await page.waitForTimeout(1200);
    const quiz = await page.locator("[data-escape-quiz]").first().innerText().catch(() => "");
    check("예선 문에 교사 문제가 출제됨", TEMPLATES.some((prompt) => quiz.includes(prompt)), quiz.replace(/\s+/g, " ").slice(0, 50));
    await page.screenshot({ path: `${OUT}/13-qualifier-door.png` });

    const doorId = await page.locator("[data-escape-quiz]").first().getAttribute("data-escape-quiz");
    const missionIndex = Number(await page.locator("[data-escape-quiz]").first().getAttribute("data-mission-index")) || 0;
    const step = doors.find((door) => door.id === doorId)?.steps?.[missionIndex];
    if (step?.kind === "choice") {
      const values = await page.locator("[data-choice]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-choice")));
      const at = values.indexOf(step.answer);
      if (at >= 0) await page.locator("[data-choice]").nth(at).click();
    } else if (step?.kind === "typing") {
      await page.locator("[data-typing-input]").fill(step.answer);
      await page.locator("[data-typing-submit]").click();
    }
    await page.waitForTimeout(1500);
    const opened = await page.evaluate(() => window.__escapeTest?.opened?.() || []);
    check("교사 문제 정답으로 예선 문이 열림", opened.includes(doorId));
  }
}

/* 4) 정리 — 세트와 대회만 지운다(다른 대회·방은 그대로) */
if (process.env.KEEP !== "1") {
  // 확인창은 한 번만 등록해 모든 삭제 확인을 수락한다(이미 처리된 창을 또 누르면 예외가 난다).
  page.on("dialog", (dialog) => dialog.accept().catch(() => {}));
  await page.goto(`${BASE}/teacher-bank`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  const row = page.locator(`[data-testid="teacher-set-${code}"]`).first();
  if (await row.count()) {
    await row.locator('button[aria-label="세트 삭제"], button[aria-label="Delete set"]').click().catch(() => {});
    // 삭제 → 저장소 삭제 → 목록 재조회까지 기다린다(최대 15초).
    await page
      .waitForFunction((target) => !document.querySelector(`[data-testid="teacher-set-${target}"]`), code, { timeout: 15000 })
      .catch(() => {});
  }
  check("검증용 세트 삭제(화면)", (await page.locator(`[data-testid="teacher-set-${code}"]`).count()) === 0);
  // 화면 캐시와 무관하게 실제 저장소에서도 사라졌는지 확인하고, 남아 있으면 지운다.
  await page.waitForTimeout(1500);
  let left = await teacherSetDocs(code);
  check("검증용 세트가 저장소에서 삭제됨", left.length === 0, `남은 문서 ${left.length}`);
  if (left.length) {
    await deleteDocs("TeacherSet", left);
    left = await teacherSetDocs(code);
    check("남은 세트 문서 정리", left.length === 0, `남은 문서 ${left.length}`);
  }

  if (eventCode) {
    // 화면의 삭제 버튼으로 먼저 지운다(사용자가 쓰는 경로 그대로).
    await page.goto(`${BASE}/escape/manage`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(3200);
    const codeRow = page.locator(`text=${eventCode}`).first();
    const card = codeRow.locator("xpath=ancestor::div[contains(@class,'rounded-xl')][1]");
    await card.locator('button[aria-label="대회 삭제"]').click().catch(async () => {
      await card.locator("button").last().click().catch(() => {});
    });
    await page.waitForTimeout(2500);
    let events = await escapeEventDocs(eventCode);
    check("검증용 예선 대회가 저장소에서 삭제됨", events.length === 0, `남은 문서 ${events.length}`);
    if (events.length) {
      await deleteDocs("EscapeEvent", events);
      events = await escapeEventDocs(eventCode);
      check("남은 예선 대회 정리", events.length === 0, `남은 문서 ${events.length}`);
    }
  }
}

fs.writeFileSync(`${OUT}/report-teacher-qualifier.json`, JSON.stringify(report, null, 2));
await browser.close();
console.log("\n──────────────────────────────");
console.log(`실패 ${report.failures.length}건 · 세트 ${code} · 예선 ${eventCode}`);
process.exit(report.failures.length ? 1 : 0);
