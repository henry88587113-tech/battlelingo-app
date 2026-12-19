import { chromium } from "playwright";
const BASE = process.env.BASE || "http://127.0.0.1:8127";
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 950 }, locale: "ko-KR" });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push("pageerror " + e.message.slice(0, 300)));
page.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 200)); });

await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3000);
await page.fill("#login-email", (process.env.BATTLELINGO_ADMIN_EMAIL || ""));
await page.fill("#login-password", (process.env.BATTLELINGO_ADMIN_PASSWORD || ""));
await page.click('button[type="submit"]');
await page.waitForTimeout(4500);

await page.goto(`${BASE}/korean-battle/rooms`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3500);
await page.getByRole("button", { name: "매치룸 만들기" }).click();
await page.waitForTimeout(1500);
const dialogInputs = await page.locator('[role="dialog"] input, [role="dialog"] textarea').evaluateAll((els) => els.map((e) => ({ name: e.name, placeholder: e.placeholder, type: e.type, value: e.value })));
const dialogButtons = await page.locator('[role="dialog"] button').allInnerTexts();
await page.screenshot({ path: "/workspace/battlelingo-app/captures-flow/room-dialog.png" });
// 방 이름 채우고 열기
const nameInput = page.locator('[role="dialog"] input').first();
if (await nameInput.count()) await nameInput.fill("자동점검 방");
await page.getByRole("button", { name: "룸 열기" }).click();
await page.waitForTimeout(9000);
await page.screenshot({ path: "/workspace/battlelingo-app/captures-flow/room-created.png", fullPage: false });
const url = page.url();
const body = (await page.locator("body").innerText()).slice(0, 300).replace(/\n+/g, " | ");
console.log(JSON.stringify({ dialogInputs, dialogButtons: dialogButtons.slice(-3), url, body, errs: [...new Set(errs)].slice(0, 6) }, null, 2));
await browser.close();
