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
await page.waitForTimeout(4500);
console.log("after login", page.url());

await page.goto(`${BASE}/battlelingo-app/korean-battle`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(4000);
const buttons = await page.locator("button").allInnerTexts();
console.log("buttons", buttons.filter((t) => t.trim()).slice(0, 30));

await page.getByRole("button", { name: /AI 봇과/ }).first().click();
await page.waitForTimeout(1200);
const dlg = await page.locator('[role="dialog"]').innerText().catch(() => "");
console.log("dialog", dlg.slice(0, 500));
const dlgButtons = await page.locator('[role="dialog"] button').allInnerTexts();
console.log("dialog buttons", dlgButtons);
await page.getByRole("button", { name: /봇과.*대결 시작|봇과 5게임/ }).first().click();
await page.waitForTimeout(6000);
console.log("after create", page.url());
console.log("body", (await page.locator("body").innerText()).slice(0, 800));
await page.screenshot({ path: "/workspace/battlelingo-app/captures-broadcast2/explore-bot-room.png" });
const roomButtons = await page.locator("button").allInnerTexts();
console.log("room buttons", roomButtons.filter((t) => t.trim()).slice(0, 40));
await browser.close();
