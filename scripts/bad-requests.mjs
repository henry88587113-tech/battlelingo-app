import { chromium } from "playwright";

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
const bad = [];
page.on("response", (r) => {
  if (r.status() >= 400) bad.push(`${r.status()} ${r.url().slice(0, 160)}`);
});
await page.goto("https://henry88587113-tech.github.io/battlelingo-app/broadcast?channel=tournament", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(12000);
console.log(JSON.stringify(bad, null, 1));
await browser.close();
