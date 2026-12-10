import { chromium } from "playwright";
const BASE = process.env.BASE || "https://henry88587113-tech.github.io/battlelingo-app";
const email = `tester${Date.now()}@battlelingo.app`;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 950 }, locale: "ko-KR" });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push("pageerror " + e.message.slice(0, 200)));
page.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 160)); });

await page.goto(`${BASE}/register`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3500);
const inputs = await page.locator("input").evaluateAll((els) => els.map((e) => ({ id: e.id, type: e.type, ph: e.placeholder })));
await page.fill('input[type="email"], #email', email).catch(async () => {
  await page.locator('input[type="email"]').first().fill(email);
});
const pwds = page.locator('input[type="password"]');
const n = await pwds.count();
for (let i = 0; i < n; i += 1) await pwds.nth(i).fill("TestPass!2026");
await page.click('button[type="submit"]');
await page.waitForTimeout(3500);
const step2 = (await page.locator("body").innerText()).slice(0, 400).replace(/\n+/g, " | ");
const otpInput = page.locator('input[inputmode="numeric"], input[maxlength="6"], input[autocomplete="one-time-code"]').first();
let otpFilled = false;
if (await otpInput.count()) {
  await otpInput.fill("000000");
  otpFilled = true;
  await page.click('button[type="submit"]');
  await page.waitForTimeout(5000);
}
const after = page.url();
const body = (await page.locator("body").innerText()).slice(0, 200).replace(/\n+/g, " | ");
await page.screenshot({ path: "/workspace/battlelingo-app/captures-flow/register.png" });
console.log(JSON.stringify({ inputs, otpFilled, step2, after, body, errs: [...new Set(errs)].slice(0, 6) }, null, 2));
await browser.close();
