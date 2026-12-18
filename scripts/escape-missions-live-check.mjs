// 방탈출 미션 라이브 검증 (Playwright) — 타이핑·문장 나열·보스 미션(연속) 채점과 문 열림 확인.
//
// 실행(playwright 가 설치된 곳에서):
//   cd /workspace/tools && node escape-missions-check.mjs
//   BASE=https://henry88587113-tech.github.io/battlelingo-app node escape-missions-check.mjs   # 라이브
//   BASE=http://127.0.0.1:8133/battlelingo-app node ...                                        # 로컬 dist
//
// 검증 경로(?e2e=1 이 붙으면 EscapeArena 가 window.__escapeTest 를 연다):
//   /escape/practice?e2e=1 — 한국어·영어 각각 타이핑 문·문장 나열 문·보스 미션 문을 직접 열어
//   오답(1.5초 잠금·연속 리셋)과 정답(문 열림)을 확인하고 스크린샷을 남긴다.
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = (process.env.BASE || "http://127.0.0.1:8133/battlelingo-app").replace(/\/$/, "");
const OUT = process.env.OUT || "/workspace/work/battlelingo-app/captures-missions";
fs.mkdirSync(OUT, { recursive: true });

const errors = [];
const info = [];
// GitHub Pages 는 SPA 깊은 경로 문서 요청을 404.html 로 돌려준다(정상 동작) — 앱 오류와 구분해 둔다.
const spaDocUrls = new Set();
const report = { base: BASE, checks: [], failures: [] };

const check = (name, ok, detail = "") => {
  report.checks.push({ name, ok, detail });
  if (!ok) report.failures.push(`${name}${detail ? ` — ${detail}` : ""}`);
  console.log(`${ok ? "PASS" : "FAIL"} · ${name}${detail ? ` · ${detail}` : ""}`);
};

const browser = await chromium.launch({
  args: ["--no-sandbox"],
  // 이 작업 환경은 playwright 1.49 + 별도 chromium 빌드를 쓴다(없으면 기본 경로).
  executablePath: process.env.CHROME_PATH || undefined,
});

async function openPage(viewport, tag) {
  const ctx = await browser.newContext({ viewport, locale: "ko-KR", timezoneId: "Asia/Seoul" });
  const page = await ctx.newPage();
  page.on("pageerror", (error) => errors.push(`[${tag}] pageerror: ${error.message.slice(0, 220)}`));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const location = message.location?.() || {};
    if (spaDocUrls.has(location.url || "")) {
      info.push(`[${tag}] SPA deep-link 404 (GitHub Pages 404.html fallback): ${location.url}`);
      return;
    }
    errors.push(`[${tag}] console: ${message.text().slice(0, 220)} @ ${location.url || "?"}`);
  });
  page.on("response", (response) => {
    if (response.status() < 400) return;
    // 프로젝트에서 익명 로그인 제공자가 꺼져 있어 생기는 403 — 앱은 로컬/공개 읽기로 계속 동작한다(기존 현상).
    if (/identitytoolkit\.googleapis\.com\/v1\/accounts:signUp/.test(response.url())) {
      info.push(`[${tag}] firebase anonymous sign-in disabled (403, known): ${response.url().slice(0, 120)}`);
      return;
    }
    if (response.request().resourceType() === "document" && response.status() === 404) {
      spaDocUrls.add(response.url());
      info.push(`[${tag}] SPA deep-link 404 (GitHub Pages 404.html fallback): ${response.url()}`);
      return;
    }
    errors.push(`[${tag}] http ${response.status()}: ${response.url().slice(0, 220)}`);
  });
  return page;
}

const visibleMenu = async (page) => {
  // 사이트 안내 배너가 있으면 닫아 둔다(스크린샷 가림 방지).
  await page.locator('button[aria-label*="Close notifications"], button[aria-label*="알림"]').first().click({ timeout: 1200 }).catch(() => {});
};

async function startPractice(page, language) {
  await page.goto(`${BASE}/escape/practice?e2e=1`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2600);
  await visibleMenu(page);
  const korean = page.getByRole("button", { name: /^(한국어|Korean)$/ }).first();
  const english = page.getByRole("button", { name: /^English$/ }).first();
  if (language === "en") await english.click();
  else await korean.click();
  await page.getByRole("button", { name: /연습 시작|Start practice/ }).first().click();
  await page.waitForFunction(() => Boolean(window.__escapeTest), null, { timeout: 15000 });
  await page.waitForTimeout(3600); // 3·2·1 카운트다운이 끝나고 미로가 그려질 때까지
  const doors = await page.evaluate(() => window.__escapeTest.doors);
  check(`${language}: 문 25개 · 미션 목록 노출`, doors.length === 25, `doors=${doors.length}`);
  const kinds = doors.reduce((acc, door) => ({ ...acc, [door.kind]: (acc[door.kind] || 0) + 1 }), {});
  check(
    `${language}: 타이핑·문장 나열·보스 문 배치`,
    kinds.typing >= 1 && kinds.order >= 1 && kinds.boss >= 3,
    JSON.stringify(kinds),
  );
  return { doors, kinds };
}

const state = (page) => page.evaluate(() => window.__escapeTest.state());

async function openDoor(page, doorId) {
  await page.evaluate((id) => window.__escapeTest.open(id), doorId);
  await page.waitForSelector("[data-escape-quiz]", { timeout: 5000 });
  return page.locator("[data-escape-quiz]").first();
}

async function typeAnswer(page, answer) {
  const input = page.locator("[data-typing-input]").first();
  await input.fill("");
  await input.fill(answer);
  await page.locator("[data-typing-submit]").first().click();
}

async function buildOrder(page, tokens) {
  const chips = page.locator("[data-token]");
  const chipCount = await chips.count();
  const usedChips = new Set();
  const chipTexts = [];
  for (let i = 0; i < chipCount; i += 1) chipTexts.push(await chips.nth(i).innerText());
  for (const token of tokens) {
    const index = chipTexts.findIndex((text, at) => text.trim() === token && !usedChips.has(at));
    if (index < 0) return false;
    usedChips.add(index);
    await chips.nth(index).click();
    await page.waitForTimeout(90);
  }
  await page.locator("[data-order-submit]").first().click();
  return true;
}

/** 한 미션 문제를 정답으로 푼다(보스 미션의 한 단계). */
async function solveStep(page, step) {
  if (step.kind === "choice") {
    const values = await page.locator("[data-choice]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-choice")));
    const index = values.findIndex((value) => value === step.answer);
    if (index < 0) return false;
    await page.locator("[data-choice]").nth(index).click();
    return true;
  }
  if (step.kind === "typing") {
    await typeAnswer(page, step.answer);
    return true;
  }
  if (step.kind === "order") return buildOrder(page, step.tokens);
  return false;
}

/** 한 미션 문제를 일부러 틀린다. */
async function missStep(page, step) {
  if (step.kind === "choice") {
    const values = await page.locator("[data-choice]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-choice")));
    const index = values.findIndex((value) => value !== step.answer);
    if (index < 0) return false;
    await page.locator("[data-choice]").nth(index).click();
    return true;
  }
  if (step.kind === "typing") {
    await typeAnswer(page, "오타-틀린답");
    return true;
  }
  if (step.kind === "order") {
    const chips = page.locator("[data-token]");
    const count = await chips.count();
    for (let i = 0; i < count; i += 1) {
      await chips.nth(count - 1 - i).click();
      await page.waitForTimeout(60);
    }
    await page.locator("[data-order-submit]").first().click();
    return true;
  }
  return false;
}

const closeQuiz = async (page) => {
  await page.locator("[data-escape-quiz]").first().press("Escape").catch(() => {});
  await page.waitForTimeout(400);
};

/* ───────────────────────── 한국어 ───────────────────────── */
{
  const page = await openPage({ width: 1280, height: 900 }, "ko");
  const { doors } = await startPractice(page, "ko");

  // 1) 타이핑 문 — 오답으로 1.5초 잠금, 잠금 뒤 정답으로 문 열림
  const typingDoor = doors.find((door) => door.kind === "typing");
  const before = await state(page);
  await openDoor(page, typingDoor.id);
  const typingHeader = await page.locator("[data-escape-quiz]").getAttribute("data-mission-kind");
  check("ko: 타이핑 문 모달", typingHeader === "typing", typingHeader || "");
  await page.screenshot({ path: `${OUT}/ko-01-typing.png` });
  const typoAnswer = `오타테스트${Date.now()}`;
  await typeAnswer(page, typoAnswer);
  await page.waitForTimeout(500);
  const lockedText = await page.locator("[data-escape-quiz]").innerText();
  const afterMiss = await state(page);
  check(
    "ko: 타이핑 오답 → 1.5초 잠금·오답 카운트",
    afterMiss.penalties === before.penalties + 1 && /오답|Wrong/.test(lockedText) && afterMiss.doors === before.doors,
    `penalties ${before.penalties}→${afterMiss.penalties}`,
  );
  await page.screenshot({ path: `${OUT}/ko-02-typing-locked.png` });
  const disabledDuringLock = await page.locator("[data-typing-input]").isDisabled();
  check("ko: 잠금 중 입력 비활성", disabledDuringLock);
  await page.waitForTimeout(1900);
  const enabledAfterLock = await page.locator("[data-typing-input]").isEnabled();
  check("ko: 1.5초 뒤 다시 입력 가능", enabledAfterLock);
  await typeAnswer(page, typingDoor.steps[0].answer);
  await page.waitForSelector("[data-escape-quiz]", { state: "detached", timeout: 4000 });
  const afterTyping = await state(page);
  check("ko: 타이핑 정답 → 문 열림", afterTyping.doors === afterMiss.doors + 1, `doors ${afterMiss.doors}→${afterTyping.doors}`);

  // 2) 문장 나열 문
  const orderDoor = doors.find((door) => door.kind === "order");
  await openDoor(page, orderDoor.id);
  check(
    "ko: 문장 나열 문 모달",
    (await page.locator("[data-escape-quiz]").getAttribute("data-mission-kind")) === "order",
  );
  await page.screenshot({ path: `${OUT}/ko-03-order.png` });
  const chipCount = await page.locator("[data-token]").count();
  check("ko: 문장 칩 렌더", chipCount === orderDoor.steps[0].tokens.length, `chips=${chipCount}`);
  await buildOrder(page, orderDoor.steps[0].tokens);
  await page.waitForSelector("[data-escape-quiz]", { state: "detached", timeout: 4000 });
  const afterOrder = await state(page);
  check("ko: 문장 나열 정답 → 문 열림", afterOrder.doors === afterTyping.doors + 1, `doors=${afterOrder.doors}`);

  // 3) 보스 미션 — 중간에 한 번 틀려 연속이 끊기는지, 이어서 끝까지 맞히면 열리는지
  const bossDoors = doors.filter((door) => door.kind === "boss");
  const bossDoor = bossDoors[0];
  check("ko: 첫 보스 문은 3문제 미션", bossDoor.need === 3, `need=${bossDoor.need}`);
  await openDoor(page, bossDoor.id);
  await page.screenshot({ path: `${OUT}/ko-04-boss.png` });
  check(
    "ko: 보스 미션 배지·진행도",
    (await page.locator("[data-escape-quiz]").getAttribute("data-boss-need")) === String(bossDoor.need) &&
      /보스 미션|Boss mission/.test(await page.locator("[data-escape-quiz]").innerText()),
  );
  const bossBefore = await state(page);
  const firstStep = bossDoor.steps[0];
  await solveStep(page, firstStep);
  await page.waitForFunction(() => window.__escapeTest.state().cleared === 1, null, { timeout: 4000 });
  check("ko: 보스 1문제 정답 → 1/3", true);
  // 2번째 문제를 일부러 틀린다 → 연속 리셋
  const secondStep = bossDoor.steps[1];
  await missStep(page, secondStep);
  await page.waitForTimeout(600);
  const bossAfterMiss = await state(page);
  const resetOk = bossAfterMiss.cleared === 0 && bossAfterMiss.index === 0;
  // 잠금 중 오답 카운트는 이미 올라간 상태로 확인한다(보스 미션은 하나라도 틀리면 연속이 끊긴다).
  check(
    "ko: 보스 미션 오답 → 연속 0으로 리셋·오답 카운트",
    resetOk && bossAfterMiss.penalties >= bossBefore.penalties + 1,
    JSON.stringify(bossAfterMiss),
  );
  await page.screenshot({ path: `${OUT}/ko-05-boss-reset.png` });
  // 잠금이 풀린 뒤 문을 다시 열어 1번부터 새로 도전한다.
  await page.waitForTimeout(5400);
  await closeQuiz(page);
  await openDoor(page, bossDoor.id);
  // 3문제를 연속으로 모두 맞힌다
  for (let step = 0; step < bossDoor.need; step += 1) {
    await solveStep(page, bossDoor.steps[step]);
    if (step < bossDoor.need - 1) {
      await page.waitForFunction((next) => window.__escapeTest.state().cleared === next, step + 1, { timeout: 4000 });
    }
  }
  await page.waitForSelector("[data-escape-quiz]", { state: "detached", timeout: 5000 });
  const afterBoss = await state(page);
  check("ko: 보스 미션 3연속 → 문 열림", afterBoss.doors === bossAfterMiss.doors + 1, `doors ${bossAfterMiss.doors}→${afterBoss.doors}`);
  await page.screenshot({ path: `${OUT}/ko-06-after-boss.png` });

  // 4) 마지막 보스 문(5문제) 미션 길이 확인
  const lastBoss = bossDoors[bossDoors.length - 1];
  check("ko: 마지막 보스 문은 5문제 미션", lastBoss.need === 5, `need=${lastBoss.need}`);
  await openDoor(page, lastBoss.id);
  const needText = await page.locator("[data-escape-quiz]").getAttribute("data-boss-need");
  check("ko: 보스 미션 0/5 배지", needText === "5" && /0\/5/.test(await page.locator("[data-escape-quiz]").innerText()), needText || "");
  await page.screenshot({ path: `${OUT}/ko-07-boss-five.png` });
  await closeQuiz(page);

  await page.context().close();
}

/* ───────────────────────── 영어 + 모바일 ───────────────────────── */
{
  const page = await openPage({ width: 390, height: 844 }, "en-mobile");
  const { doors } = await startPractice(page, "en");

  const typingDoor = doors.find((door) => door.kind === "typing");
  check(
    "en: 영어 타이핑 문항(영문 문장)",
    /[A-Za-z]/.test(typingDoor.steps[0].answer) && !/[가-힣]/.test(typingDoor.steps[0].answer),
    typingDoor.steps[0].answer,
  );
  await openDoor(page, typingDoor.id);
  await page.screenshot({ path: `${OUT}/en-01-typing-mobile.png` });
  await typeAnswer(page, typingDoor.steps[0].answer);
  await page.waitForSelector("[data-escape-quiz]", { state: "detached", timeout: 4000 });
  const afterTyping = await state(page);
  check("en: 타이핑 정답 → 문 열림", afterTyping.doors === 1, `doors=${afterTyping.doors}`);

  const orderDoor = doors.find((door) => door.kind === "order");
  check(
    "en: 영어 문장 나열 문항",
    orderDoor.steps[0].tokens.length >= 3 && !/[가-힣]/.test(orderDoor.steps[0].tokens.join(" ")),
    orderDoor.steps[0].tokens.join(" "),
  );
  await openDoor(page, orderDoor.id);
  await page.screenshot({ path: `${OUT}/en-02-order-mobile.png` });
  await buildOrder(page, orderDoor.steps[0].tokens);
  await page.waitForSelector("[data-escape-quiz]", { state: "detached", timeout: 4000 });
  const afterOrder = await state(page);
  check("en: 문장 나열 정답 → 문 열림", afterOrder.doors === 2, `doors=${afterOrder.doors}`);

  const bossDoor = doors.filter((door) => door.kind === "boss")[Math.min(2, doors.filter((door) => door.kind === "boss").length - 1)];
  await openDoor(page, bossDoor.id);
  await page.screenshot({ path: `${OUT}/en-03-boss-mobile.png` });
  for (let step = 0; step < bossDoor.need; step += 1) {
    await solveStep(page, bossDoor.steps[step]);
    if (step < bossDoor.need - 1) {
      await page.waitForFunction((next) => window.__escapeTest.state().cleared === next, step + 1, { timeout: 4000 });
    }
  }
  await page.waitForSelector("[data-escape-quiz]", { state: "detached", timeout: 5000 });
  const afterBoss = await state(page);
  check(`en: 보스 미션 ${bossDoor.need}연속 → 문 열림`, afterBoss.doors === 3, `doors=${afterBoss.doors} need=${bossDoor.need}`);
  await page.screenshot({ path: `${OUT}/en-04-after-boss-mobile.png`, fullPage: false });
  await page.context().close();
}

await browser.close();

report.consoleErrors = errors;
report.info = info;
check("콘솔 에러 0건(자바스크립트 오류·실패 요청 없음)", errors.length === 0, errors.slice(0, 3).join(" | "));

fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
console.log(`\n${report.failures.length ? "실패" : "전체 통과"} · checks=${report.checks.length} · consoleErrors=${errors.length}`);
process.exitCode = report.failures.length ? 1 : 0;
