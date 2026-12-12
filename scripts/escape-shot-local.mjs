import { chromium } from "playwright";

const BASE = process.env.BASE || "http://127.0.0.1:8144";
const OUT = "/workspace/battlelingo-app/captures-gold";
const CODE = process.env.CODE || "X78WLD";

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
await page.goto(`${BASE}/battlelingo-app/broadcast?channel=escape&code=${CODE}`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(9000);
await page.getByRole("button", { name: /풀스크린 송출/ }).click();
await page.waitForTimeout(1600);
// 언어를 한국어로
const picker = page.getByRole("button", { name: "중계 자막 언어 선택" });
const label = (await picker.innerText()).trim();
if (!label.includes("한국어")) {
  await picker.click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: /^한국어/ }).first().click();
  await page.waitForTimeout(500);
}
await page.screenshot({ path: `${OUT}/13-escape-ghost.png` });
console.log("ok");
await browser.close();
