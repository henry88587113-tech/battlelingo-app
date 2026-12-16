// 👩‍🏫 교사 문제 세트 라이브 검증 (Playwright)
//
//   BASE=https://henry88587113-tech.github.io/battlelingo-app node scripts/teacher-bank-live.mjs
//   BASE=http://127.0.0.1:8137/battlelingo-app node scripts/teacher-bank-live.mjs   (로컬 dist)
//
// 검증 순서
//   1) 교사 문제 올리기 — 샘플 3문항을 붙여넣어 읽고 세트를 만든다(코드 발급)
//   2) 학습게임(/korean-battle/fill-blank?set=코드) — 올린 문제가 그대로 출제되고 정답 채점이 되는지
//   3) 방탈출(/escape?set=코드) — 교사 세트로 방을 만들고, 문을 열어 올린 문제가 출제되는지
//   4) 정리 — 검증에 쓴 세트와 임시 방을 지운다(다른 방·대회 데이터는 건드리지 않는다)
//
// 결과: captures-teacher/ 에 스크린샷, report-teacher.json 에 항목별 PASS/FAIL
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = (process.env.BASE || "https://henry88587113-tech.github.io/battlelingo-app").replace(/\/$/, "");
const OUT = process.env.OUT || "/workspace/work/bl-teacher/captures-teacher";
const KEEP = process.env.KEEP === "1";
fs.mkdirSync(OUT, { recursive: true });

const SAMPLE = ["물을 마셔요,물,불,말,봄", "학교에 가요,학교,학원,회사,병원", "고마워요,감사합니다,미안합니다,반갑습니다,괜찮습니다"].join("\n");
const ANSWERS = { "물을 마셔요": "물", "학교에 가요": "학교", "고마워요": "감사합니다" };
const TITLE = `QA 교사 세트 ${new Date().toISOString().slice(5, 16).replace("T", " ")}`;

const report = { base: BASE, checks: [], failures: [], code: "", roomCode: "", consoleErrors: [], httpErrors: [] };
const check = (name, ok, detail = "") => {
  report.checks.push({ name, ok, detail });
  if (!ok) report.failures.push(`${name}${detail ? ` — ${detail}` : ""}`);
  console.log(`${ok ? "PASS" : "FAIL"} · ${name}${detail ? ` · ${detail}` : ""}`);
};

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROME_PATH || undefined });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await context.newPage();
const spaDocs = new Set();
page.on("pageerror", (error) => report.consoleErrors.push(`pageerror: ${error.message.slice(0, 200)}`));
page.on("console", (message) => {
  if (message.type() !== "error") return;
  const where = message.location?.()?.url || "";
  const text = message.text().slice(0, 200);
  if (/Failed to load resource/.test(text) && !where) return;
  report.consoleErrors.push(`console: ${text} @ ${where.slice(0, 120)}`);
});
page.on("response", (response) => {
  if (response.status() < 400) return;
  if (response.request().resourceType() === "document" && response.status() === 404) {
    spaDocs.add(response.url());
    return;
  }
  report.httpErrors.push(`http ${response.status()}: ${response.url().slice(0, 160)}`);
});

const shot = async (name) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: false });
const firstText = async (selectors) => {
  for (const selector of selectors) {
    const locator = page.locator(selector).first();
    if (await locator.count()) {
      const text = (await locator.innerText().catch(() => ""))?.trim();
      if (text) return text;
    }
  }
  return "";
};

/* ─────────────── 1. 교사 문제 올리기 ─────────────── */
await page.goto(`${BASE}/teacher-bank`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3500);
const pageTitle = await page.locator("h1").first().innerText().catch(() => "");
check("교사 문제 올리기 화면이 열림", /교사 문제/.test(pageTitle), pageTitle.slice(0, 40));

// 엑셀(.xlsx) 업로드 — 라이브러리 없이 브라우저에서 바로 읽는지
await page.locator('[data-testid="teacher-tab-file"]').click();
await page.locator('[data-testid="teacher-file"]').setInputFiles("scripts/fixtures/teacher-sample.xlsx");
await page.waitForTimeout(1500);
const xlsxCount = (await page.locator('[data-testid="teacher-count"]').first().innerText().catch(() => "")).trim();
check("엑셀 파일을 읽어 3문항으로 바꿈", xlsxCount === "3", `count=${xlsxCount}`);
await shot("01a-teacher-xlsx");

// 샘플 CSV 내려받기
await page.locator('[data-testid="teacher-tab-file"]').click();
const [download] = await Promise.all([
  page.waitForEvent("download", { timeout: 6000 }).catch(() => null),
  page.locator('[data-testid="teacher-sample-download"]').click().catch(() => {}),
]);
check("샘플 CSV 다운로드가 실제로 내려받아짐", Boolean(download), download?.suggestedFilename?.() || "");

// 엑셀에서 읽은 문항을 지우고(검증용) 붙여넣기로 다시 올린다.
await page.getByText("전체 지우기").first().click().catch(() => {});
await page.locator('[data-testid="teacher-tab-paste"]').click();
await page.locator('[data-testid="teacher-paste"]').fill(SAMPLE);
await page.locator('[data-testid="teacher-parse"]').click();
await page.waitForTimeout(600);
const countText = (await page.locator('[data-testid="teacher-count"]').first().innerText().catch(() => "")).trim();
check("붙여넣은 3문항을 읽음", countText === "3", `count=${countText}`);
await shot("01-teacher-upload");

await page.locator('[data-testid="teacher-title"]').fill(TITLE);
await page.locator('[data-testid="teacher-save"]').click();
await page.locator('[data-testid="teacher-created-code"]').waitFor({ timeout: 20000 }).catch(() => {});
const code = (await page.locator('[data-testid="teacher-created-code"]').first().innerText().catch(() => "")).trim();
report.code = code;
check("세트가 만들어지고 코드가 발급됨", /^[A-Z0-9]{6}$/.test(code), `code=${code}`);
await shot("02-teacher-set-created");

/* ─────────────── 2. 학습게임에서 그 문제가 출제되는지 ─────────────── */
await page.goto(`${BASE}/korean-battle/fill-blank?set=${code}`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(4000);
const quizPrompt = await firstText(['[data-testid="source-loaded"] ~ * h3', "h3.text-xl", "h3"]);
const promptHit = Object.keys(ANSWERS).find((prompt) => quizPrompt.includes(prompt));
check("학습게임에 교사 문제가 출제됨", Boolean(promptHit), quizPrompt.slice(0, 40));
await shot("03-game-question");

if (promptHit) {
  const answer = ANSWERS[promptHit];
  await page.getByRole("button", { name: answer, exact: true }).first().click({ timeout: 8000 }).catch(() => {});
  const marked = await page
    .getByText("정답입니다", { exact: false })
    .first()
    .waitFor({ timeout: 2000 })
    .then(() => true)
    .catch(() => false);
  check("정답을 고르면 채점이 맞게 됨", marked, `answer=${answer}`);
  const sourceLoaded = await page.locator('[data-testid="source-loaded"]').first().innerText().catch(() => "");
  check("게임 화면에 세트 정보가 표시됨", sourceLoaded.includes(code), sourceLoaded.slice(0, 50));
  await shot("04-game-correct");
}

/* ─────────────── 3. 방탈출에서 그 문제가 출제되는지 ─────────────── */
await page.goto(`${BASE}/escape?set=${code}`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3500);
const teacherLoaded = await page.locator('[data-testid="escape-teacher-loaded"]').first().innerText().catch(() => "");
check("방 만들기에서 교사 세트를 불러옴", teacherLoaded.includes(code), teacherLoaded.slice(0, 60));
await shot("05-escape-form-teacher");

await page.getByRole("button", { name: /방 만들고 대기실 열기/ }).first().click();
await page.waitForURL(/\/escape\/room\/[A-Z0-9]+/, { timeout: 25000 }).catch(() => {});
const roomCode = (page.url().match(/escape\/room\/([A-Z0-9]+)/) || [])[1] || "";
report.roomCode = roomCode;
check("교사 세트로 방이 열림", Boolean(roomCode), page.url());

// 검증용 손잡이(?e2e=1)를 붙여 대기실로 다시 들어간다 — 방장은 localStorage 열쇠로 유지된다.
if (roomCode) {
  await page.goto(`${BASE}/escape/room/${roomCode}?e2e=1`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3500);
  const nick = page.locator('input[placeholder="예: 민지"]').first();
  if (await nick.count()) {
    await nick.fill("QA선생님");
    await nick.press("Enter");
    await page.waitForTimeout(1500);
  }
  await page.getByRole("button", { name: /게임 시작/ }).first().click({ timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(6000);

  const arenaReady = await page
    .waitForFunction(() => Boolean(document.querySelector("[data-escape-arena] canvas")), null, { timeout: 25000 })
    .then(() => true)
    .catch(() => false);
  check("방탈출 미로가 시작됨", arenaReady);

  if (arenaReady) {
    const doors = await page.evaluate(() => window.__escapeTest?.doors || []);
    const teacherPrompts = doors
      .flatMap((door) => (door.steps || []).map((step) => step.prompt))
      .filter(Boolean);
    const inSet = teacherPrompts.filter((prompt) => Object.keys(ANSWERS).includes(prompt));
    check(
      "방 25문이 올린 교사 문제로 채워짐",
      inSet.length > 0 && teacherPrompts.every((prompt) => Object.keys(ANSWERS).includes(prompt)),
      `문항 ${teacherPrompts.length}개 중 교사 문제 ${inSet.length}개`,
    );

    // 첫 문을 열어 실제 출제 화면을 확인한다.
    await page.evaluate(() => window.__escapeTest.open("D01"));
    await page.waitForTimeout(1200);
    const quizCount = await page.locator("[data-escape-quiz]").count();
    let quizText = "";
    let solved = false;
    if (quizCount) {
      quizText = (await page.locator("[data-escape-quiz]").first().innerText().catch(() => "")) || "";
      await shot("06-escape-door-question");
      const doorId = await page.locator("[data-escape-quiz]").first().getAttribute("data-escape-quiz");
      const kind = await page.locator("[data-escape-quiz]").first().getAttribute("data-mission-kind");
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
      solved = opened.includes(doorId);
      await shot("07-escape-door-correct");
    }
    check("문에 올린 교사 문제가 출제됨", quizCount > 0 && Object.keys(ANSWERS).some((prompt) => quizText.includes(prompt)), quizText.replace(/\s+/g, " ").slice(0, 60));
    check("출제된 교사 문제를 정답으로 풀면 문이 열림", solved);
  }
}

/* ─────────────── 4. 정리 ─────────────── */
if (!KEEP) {
  // 세트 삭제 — 화면의 삭제 버튼으로 지우고, 목록이 실제로 비워질 때까지 기다린다(2.5초 캐시·재조회).
  await page.goto(`${BASE}/teacher-bank`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);
  page.on("dialog", (dialog) => dialog.accept().catch(() => {}));
  const row = page.locator(`[data-testid="teacher-set-${code}"]`).first();
  if (code && (await row.count())) {
    await row.locator('button[aria-label="세트 삭제"], button[aria-label="Delete set"]').click().catch(() => {});
    // 삭제 → Firestore 삭제 → 목록 재조회까지 기다린다(최대 15초).
    const gone = await page
      .waitForFunction((target) => !document.querySelector(`[data-testid="teacher-set-${target}"]`), code, { timeout: 15000 })
      .then(() => true)
      .catch(() => false);
    check("검증용 세트를 삭제함", gone, gone ? "" : "목록에 남아 있음");
  } else {
    check("검증용 세트를 삭제함", false, "삭제할 세트 행을 찾지 못함");
  }

  // 방 삭제 — 방 코드만 지우는 전용 스크립트를 부른다.
  if (roomCode) {
    const { execFileSync } = await import("node:child_process");
    try {
      const out = execFileSync(process.execPath, ["scripts/escape-room-delete.mjs", roomCode], { encoding: "utf8", timeout: 60000 });
      console.log(out.trim());
      check("검증용 방을 삭제함", /left=0/.test(out), out.trim().slice(0, 80));
    } catch (error) {
      check("검증용 방을 삭제함", false, String(error?.message || error).slice(0, 120));
    }
  }
}

fs.writeFileSync(`${OUT}/report-teacher.json`, JSON.stringify(report, null, 2));
await browser.close();

console.log("\n──────────────────────────────");
console.log(`실패 ${report.failures.length}건 · 콘솔오류 ${report.consoleErrors.length}건 · HTTP오류 ${report.httpErrors.length}건`);
if (report.consoleErrors.length) console.log(report.consoleErrors.slice(0, 6).join("\n"));
if (report.httpErrors.length) console.log(report.httpErrors.slice(0, 6).join("\n"));
console.log(`세트 코드 ${report.code || "-"} · 방 코드 ${report.roomCode || "-"} · 스크린샷 ${OUT}`);
process.exit(report.failures.length ? 1 : 0);
