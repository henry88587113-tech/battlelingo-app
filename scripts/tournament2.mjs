import { chromium } from "playwright";
const BASE = process.env.BASE || "http://127.0.0.1:8131";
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

await page.goto(`${BASE}/tournaments`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3000);
await page.getByRole("button", { name: "대회 개최" }).click();
await page.waitForTimeout(1500);

const filled = await page.evaluate(() => {
  const dlg = document.querySelector('[role="dialog"]');
  if (!dlg) return "no dialog";
  const inputs = [...dlg.querySelectorAll("input[type=text], input:not([type])")];
  const target = inputs.find((el) => {
    const label = el.closest("div")?.parentElement?.innerText || "";
    return /대회 이름|이름/.test(label);
  }) || inputs[0];
  if (!target) return "no input";
  target.focus();
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
  setter.call(target, "자동점검 대회");
  target.dispatchEvent(new Event("input", { bubbles: true }));
  target.dispatchEvent(new Event("change", { bubbles: true }));
  return target.value;
});
await page.waitForTimeout(500);
await page.getByRole("button", { name: "대회 생성" }).click();
await page.waitForTimeout(12000);
const body = (await page.locator("body").innerText()).slice(0, 300).replace(/\n+/g, " | ");
await page.screenshot({ path: "/workspace/battlelingo-app/captures-flow/tournament-created2.png", fullPage: false });
console.log(JSON.stringify({ filled, url: page.url(), body, errs: [...new Set(errs)].slice(0, 6) }, null, 2));
await browser.close();
