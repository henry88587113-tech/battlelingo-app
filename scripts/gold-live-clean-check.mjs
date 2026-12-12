import { chromium } from "playwright";

const BASE = "https://henry88587113-tech.github.io";
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror ${e.message.slice(0, 200)}`));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(`console ${m.text().slice(0, 200)}`);
});

await page.goto(`${BASE}/battlelingo-app/broadcast`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(12000);
const listText = await page.locator("body").innerText();
console.log("hasTestRoom", listText.includes("중계 검수 방탈출"));
console.log("hubSliver", listText.replace(/\n+/g, " | ").slice(0, 260));

await page.goto(`${BASE}/battlelingo-app/broadcast?channel=escape`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(10000);
await page.getByRole("button", { name: /풀스크린 송출/ }).click();
await page.waitForTimeout(1600);
await page.screenshot({ path: "/workspace/battlelingo/captures/battlelingo-broadcast-gold-escape-wait.png" });
const escText = await page.locator("body").innerText();
console.log("waitText", escText.replace(/\n+/g, " | ").slice(-260));
console.log("errors", JSON.stringify(errors.slice(0, 8), null, 1));
await browser.close();
