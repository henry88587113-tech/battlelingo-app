import { chromium } from "playwright";

const BASE = process.env.BASE || "http://127.0.0.1:8133";
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGEERROR", e.message.slice(0, 200)));

await page.goto(`${BASE}/battlelingo-app/login`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
await page.fill("#login-email", (process.env.BATTLELINGO_ADMIN_EMAIL || ""));
await page.fill("#login-password", (process.env.BATTLELINGO_ADMIN_PASSWORD || ""));
await page.click('button[type="submit"]');
await page.waitForTimeout(4000);

await page.goto(`${BASE}/battlelingo-app/korean-battle`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3500);
await page.getByRole("button", { name: /AI 봇과/ }).first().click();
await page.waitForTimeout(1000);
await page.getByRole("button", { name: /중급 봇과 대결 시작/ }).first().click();
await page.waitForTimeout(12000);
console.log("room url", page.url());
console.log("body", (await page.locator("body").innerText()).replace(/\n+/g, " | ").slice(0, 1600));
const buttons = await page.locator("button").allInnerTexts();
console.log("buttons", buttons.filter((t) => t.trim()).slice(0, 50));
await page.screenshot({ path: "/workspace/battlelingo-app/captures-broadcast2/explore-room.png" });
await browser.close();
