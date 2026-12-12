import { chromium } from "playwright";

const BASE = "https://henry88587113-tech.github.io";
const browser = await chromium.launch({ args: ["--no-sandbox"] });

// 1) 모바일 — 데모 보드 전체화면(스케일) 확인
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ko-KR" });
const mobile = await mctx.newPage();
await mobile.goto(`${BASE}/battlelingo-app/broadcast?channel=tournament`, { waitUntil: "domcontentloaded" });
await mobile.waitForTimeout(10000);
const demoBtn = mobile.getByRole("button", { name: /16:9 데모 중계 미리보기/ }).first();
console.log("demoBtn", await demoBtn.count());
if (await demoBtn.count()) {
  await demoBtn.click();
  await mobile.waitForTimeout(1500);
}
await mobile.screenshot({ path: "/workspace/battlelingo/captures/battlelingo-broadcast-gold-mobile.png" });

// 2) 정리 확인 — 방탈출 채널에 검수 방이 없어야 한다
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, locale: "ko-KR" });
const page = await ctx.newPage();
await page.goto(`${BASE}/battlelingo-app/broadcast?channel=escape`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(9000);
const text = await page.locator("body").innerText();
console.log("hasTestRoom", text.includes("중계 검수"));
console.log("listText", text.replace(/\n+/g, " | ").slice(0, 220));
await browser.close();
