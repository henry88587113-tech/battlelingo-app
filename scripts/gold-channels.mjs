import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE || "http://127.0.0.1:8144";
const OUT = process.env.OUT || "/workspace/battlelingo-app/captures-gold";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror ${e.message.slice(0, 200)}`));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(`console ${m.text().slice(0, 200)}`);
});

async function go(query) {
  await page.goto(`${BASE}/battlelingo-app/broadcast${query}`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(7000);
}

await go("?channel=escape");
await page.getByRole("button", { name: /풀스크린 송출/ }).click();
await page.waitForTimeout(1500);
await page.screenshot({ path: `${OUT}/06-escape-wait.png` });

await page.keyboard.press("Escape");
await page.waitForTimeout(600);
await go("?channel=practice");
await page.getByRole("button", { name: /풀스크린 송출/ }).click();
await page.waitForTimeout(1200);
await page.screenshot({ path: `${OUT}/07-practice.png` });

await page.keyboard.press("Escape");
await page.waitForTimeout(600);
await go("?channel=tournament");
await page.getByRole("button", { name: /풀스크린 송출/ }).click();
await page.waitForTimeout(1200);
await page.screenshot({ path: `${OUT}/08-tournament.png` });

console.log("errors", JSON.stringify(errors.slice(0, 8), null, 1));
await browser.close();
