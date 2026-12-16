// 휴대폰(390px)에서 교사 화면이 깨지지 않는지 확인용 스크린샷
import { chromium } from "playwright";
const BASE = (process.env.BASE || "https://henry88587113-tech.github.io/battlelingo-app").replace(/\/$/, "");
const OUT = process.env.OUT || "/workspace/work/bl-teacher/captures-teacher";
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "ko-KR", timezoneId: "Asia/Seoul", deviceScaleFactor: 2 });
const page = await ctx.newPage();
await page.goto(`${BASE}/teacher-bank`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(4000);
await page.screenshot({ path: `${OUT}/21-mobile-teacher-bank.png`, fullPage: false });
await page.locator('[data-testid="teacher-paste"]').fill("물을 마셔요,물,불,말,봄\n학교에 가요,학교,학원,회사,병원");
await page.locator('[data-testid="teacher-parse"]').click();
await page.waitForTimeout(500);
await page.locator('[data-testid="teacher-count"]').scrollIntoViewIfNeeded();
await page.screenshot({ path: `${OUT}/22-mobile-teacher-questions.png`, fullPage: false });
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
console.log("teacher-bank horizontal overflow px:", overflow);

await page.goto(`${BASE}/escape`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3500);
await page.getByRole("button", { name: /방 만들기/ }).first().click();
await page.waitForTimeout(800);
await page.locator('[data-testid="escape-source-teacher"]').scrollIntoViewIfNeeded();
await page.screenshot({ path: `${OUT}/23-mobile-escape-teacher.png`, fullPage: false });
const overflow2 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
console.log("escape horizontal overflow px:", overflow2);
await browser.close();
