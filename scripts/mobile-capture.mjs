import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE || "https://henry88587113-tech.github.io/battlelingo-app";
const OUT = process.env.OUT || "/workspace/battlelingo/captures/battlelingo-app";
fs.mkdirSync(OUT, { recursive: true });

const PAGES = (process.env.PAGES || "/,/korean-battle/typing,/tournaments,/rooms,/mypage,/announcements").split(",");
const browser = await chromium.launch();
const results = [];

for (const path of PAGES) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: "ko-KR", isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message.slice(0, 160)));
  page.on("console", (m) => { if (m.type() === "error" && !/404/.test(m.text())) errs.push(m.text().slice(0, 160)); });
  await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${OUT}/mobile${path.replace(/\//g, "_") || "_home"}.png`, fullPage: false });
  results.push({ path, errs: [...new Set(errs)].slice(0, 3) });
  await ctx.close();
}

// 공지 벨 + 푸시 스위치 (데스크톱)
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "ko-KR" });
const page = await ctx.newPage();
await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3000);
await page.fill("#login-email", (process.env.BATTLELINGO_ADMIN_EMAIL || ""));
await page.fill("#login-password", (process.env.BATTLELINGO_ADMIN_PASSWORD || ""));
await page.click('button[type="submit"]');
await page.waitForTimeout(4500);
await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3000);
await page.click('button[aria-label="공지 알림"]');
await page.waitForTimeout(1200);
await page.screenshot({ path: `${OUT}/bell-push.png`, fullPage: false });
const bell = await page.locator("body").innerText();
results.push({ bell: bell.includes("게임 시작·공지 푸시") ? "push-ui-ok" : "push-ui-missing" });
await ctx.close();

await browser.close();
console.log(JSON.stringify(results, null, 2));
