import { chromium } from "playwright";

const BASE = "https://henry88587113-tech.github.io/battlelingo-app";
const OUT = "/workspace/battlelingo/captures";
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push(e.message.slice(0, 200)));
page.on("console", (m) => {
  if (m.type() === "error" && !m.text().includes("Failed to load resource")) errs.push(m.text().slice(0, 200));
});
await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(4500);
await page.getByRole("link", { name: /중계화면/ }).first().click();
await page.waitForTimeout(4000);
await page.getByRole("button", { name: /대회 경기/ }).first().click();
await page.waitForTimeout(3000);
const text = await page.locator("body").innerText();
console.log("hasMatches:", text.includes("세종대왕"), text.includes("한글정벌"), text.includes("8강"));
await page.screenshot({ path: `${OUT}/battlelingo-broadcast-v2-tournament.png` });
const row = page.locator("aside button").filter({ hasText: "세종대왕" }).first();
if (await row.count()) {
  await row.click({ force: true });
  await page.waitForTimeout(6000);
}
await page.screenshot({ path: `${OUT}/battlelingo-broadcast-v2-tournament-board.png` });
console.log("url", page.url());
console.log("errs", JSON.stringify(errs.slice(0, 6)));
await browser.close();
