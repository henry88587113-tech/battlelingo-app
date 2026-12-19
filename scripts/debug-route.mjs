import { chromium } from "playwright";
const BASE = process.env.BASE || "http://127.0.0.1:8098";
const route = process.env.ROUTE || "/korean-battle/typing";
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "ko-KR" });
await ctx.addInitScript(() => {
  try {
    localStorage.setItem("bl.session.v1", JSON.stringify({ token: "bl.tok.debug", userId: "seed", email: (process.env.BATTLELINGO_ADMIN_EMAIL || ""), role: "admin" }));
  } catch {}
});
const page = await ctx.newPage();
const errs = [];
page.on("console", (m) => { if (["error", "warning"].includes(m.type())) errs.push(`${m.type()}: ${m.text().slice(0, 300)}`); });
page.on("pageerror", (e) => errs.push(`pageerror: ${e.message.slice(0, 400)}`));
await page.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(6000);
const html = await page.evaluate(() => document.getElementById("root")?.innerHTML?.slice(0, 800) || "NO ROOT");
console.log(JSON.stringify({ url: page.url(), errs, html }, null, 2));
await browser.close();
