import { chromium } from "playwright";
const BASE = process.env.BASE || "http://127.0.0.1:8129";
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 950 }, locale: "ko-KR" });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push("pageerror " + e.message.slice(0, 250)));
page.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 200)); });

const login = async () => {
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  await page.fill("#login-email", (process.env.BATTLELINGO_ADMIN_EMAIL || ""));
  await page.fill("#login-password", (process.env.BATTLELINGO_ADMIN_PASSWORD || ""));
  await page.click('button[type="submit"]');
  await page.waitForTimeout(4000);
};
await login();

// 1) 대회 개최 다이얼로그 열기
await page.goto(`${BASE}/tournaments`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3500);
await page.getByRole("button", { name: "대회 개최" }).click();
await page.waitForTimeout(1500);
const dlg = await page.locator('[role="dialog"]').innerText().catch(() => "");
const inputs = await page.locator('[role="dialog"] input, [role="dialog"] textarea').evaluateAll((els) => els.map((e) => ({ ph: e.placeholder, type: e.type, value: e.value })));
const btns = await page.locator('[role="dialog"] button').allInnerTexts();
await page.screenshot({ path: "/workspace/battlelingo-app/captures-flow/tournament-dialog.png", fullPage: false });
// 대회명 채우고 생성
const first = page.locator('[role="dialog"] input[type="text"]').first();
if (await first.count()) await first.fill("자동점검 대회");
await page.getByRole("button", { name: "대회 생성" }).click();
await page.waitForTimeout(9000);
await page.screenshot({ path: "/workspace/battlelingo-app/captures-flow/tournament-created.png", fullPage: false });
console.log(JSON.stringify({ dlg: dlg.slice(0, 400), inputs: inputs.slice(0, 4), btns: btns.slice(-3), url: page.url(), body: (await page.locator("body").innerText()).slice(0, 260).replace(/\n+/g, " | "), errs: [...new Set(errs)].slice(0, 5) }, null, 2));
await browser.close();
