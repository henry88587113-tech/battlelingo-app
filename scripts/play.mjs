import { chromium } from "playwright";
const BASE = process.env.BASE || "http://127.0.0.1:8132";
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 950 }, locale: "ko-KR" });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push("pageerror " + e.message.slice(0, 250)));
page.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 200)); });

await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
await page.fill("#login-email", (process.env.BATTLELINGO_ADMIN_EMAIL || ""));
await page.fill("#login-password", (process.env.BATTLELINGO_ADMIN_PASSWORD || ""));
await page.click('button[type="submit"]');
await page.waitForTimeout(4000);

await page.goto(`${BASE}/rooms/P8LKPT`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(4000);
const bots = page.getByRole("button", { name: /봇 채우기/ });
if (await bots.count()) await bots.first().click();
await page.waitForTimeout(6000);
const body1 = (await page.locator("body").innerText()).slice(0, 200).replace(/\n+/g, " | ");

const solo = page.getByRole("button", { name: /봇끼리만 대결/ });
if (await solo.count()) {
  await solo.first().click();
} else {
  const ready = page.getByRole("button", { name: /준비하기/ });
  if (await ready.count()) await ready.first().click();
  await page.waitForTimeout(2000);
  const start = page.getByRole("button", { name: "게임 시작" });
  if (await start.count()) { try { await start.click(); } catch (e) { errs.push("start click: " + e.message.slice(0, 120)); } }
}
await page.waitForTimeout(14000);
await page.screenshot({ path: "/workspace/battlelingo-app/captures-flow/room-playing.png" });
const body2 = (await page.locator("body").innerText()).slice(0, 600).replace(/\n+/g, " | ");
console.log(JSON.stringify({ body1, body2, errs: [...new Set(errs)].slice(0, 6) }, null, 2));
await browser.close();
