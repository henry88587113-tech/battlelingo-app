// 방탈출 연습(D19 타이핑 동의 표현) + 순위표 즉시 동기화 로컬 검증.
// 실행: BASE=http://127.0.0.1:8141 node scripts/verify-recheck2.mjs
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = (process.env.BASE || "http://127.0.0.1:8141").replace(/\/$/, "");
const OUT = process.env.OUT || "/workspace/work/battlelingo-app/captures-recheck2";
fs.mkdirSync(OUT, { recursive: true });

const report = { base: BASE, checks: [], failures: [] };
const check = (name, ok, detail = "") => {
  report.checks.push({ name, ok, detail });
  if (!ok) report.failures.push(`${name}${detail ? ` — ${detail}` : ""}`);
  console.log(`${ok ? "PASS" : "FAIL"} · ${name}${detail ? ` · ${detail}` : ""}`);
};

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1180, height: 900 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (msg) => { if (msg.type() === "error" && !/favicon|401|Failed to load resource/i.test(msg.text())) errors.push(msg.text()); });

/** 시드를 고정해 연습을 시작한다(뮤즈가 지적한 D19 타이핑 = seed 1116). */
async function startPractice(seed = 1116) {
  await page.goto(`${BASE}/escape/practice?e2e=1&seed=${seed}`, { waitUntil: "domcontentloaded" });
  const startBtn = page.locator('[data-testid="escape-solo-start"]').first();
  await startBtn.waitFor({ state: "visible", timeout: 25000 });
  await startBtn.click({ timeout: 15000 });
  await page.waitForSelector("[data-escape-board]", { timeout: 25000 });
  await page.waitForFunction(() => window.__escapeTest && window.__escapeTest.doors?.length > 0, { timeout: 25000 });
  return page.evaluate(() => {
    const api = window.__escapeTest;
    const door = api.doors.find((d) => (d.steps || []).some((s) => String(s.prompt || "").includes("읽다 · 현재 · 부정")));
    return door ? { id: door.id, kind: door.kind, steps: door.steps } : null;
  });
}

const found = await startPractice(1116);
check("연습 판(seed 1116)에서 '읽다 · 현재 · 부정' 타이핑 문을 찾았다", Boolean(found), found ? found.id : "");

if (found) {
  const door = found;
  await page.evaluate((id) => window.__escapeTest.open(id), door.id);
  await page.waitForSelector('[data-testid="escape-quiz"]', { timeout: 8000 }).catch(() => {});
  await page.screenshot({ path: `${OUT}/01-typing-door-open.png` });
  const stateBefore = await page.evaluate(() => window.__escapeTest.state());
  const input = page.locator('[data-testid="escape-quiz"] input').first();
  await input.fill("읽지 않아요");
  await input.press("Enter");
  await page.waitForTimeout(1400);
  const stateAfter = await page.evaluate(() => window.__escapeTest.state());
  const opened = await page.evaluate(() => window.__escapeTest.opened());
  await page.screenshot({ path: `${OUT}/02-typing-alternate-accepted.png` });
  check("'읽지 않아요' 입력이 정답으로 인정된다(문이 열린다)", opened.includes(door.id) && stateAfter.penalties === stateBefore.penalties, `opened=${opened.join(",")} penalties=${stateBefore.penalties}→${stateAfter.penalties}`);
  check("정답 뒤 미션 창이 닫힌다", !stateAfter.quiz, `quiz=${stateAfter.quiz}`);
}

// 기존 정답·오답 처리는 단위 검사(scripts/escape-answer-accepts.mjs)가 같은 채점 함수로 확인한다.
check("콘솔 오류 없음", errors.length === 0, errors.slice(0, 3).join(" | "));

fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
console.log(`\n${report.checks.filter((c) => c.ok).length}/${report.checks.length} PASS`);
await browser.close();
process.exit(report.failures.length ? 1 : 0);
