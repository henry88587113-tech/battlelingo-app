/**
 * smoke.mjs — 로컬 빌드 실브라우저 점검.
 * 사용: NODE_PATH=/workspace/younggo-academy/node_modules PLAYWRIGHT_BROWSERS_PATH=/workspace/.cache/ms-playwright node smoke.mjs
 */
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE || "http://127.0.0.1:8099";
const OUT = process.env.OUT || "/workspace/battlelingo-app/captures-smoke";
const ROUTES = (process.env.ROUTES || "/").split(",");

fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const results = [];

for (const route of ROUTES) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`[console] ${m.text().slice(0, 300)}`);
  });
  page.on("pageerror", (e) => errors.push(`[pageerror] ${e.message.slice(0, 300)}`));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(`[http ${r.status()}] ${r.url().slice(0, 160)}`);
  });
  try {
    await page.goto(`${BASE}${route}`, { waitUntil: "networkidle", timeout: 45000 });
  } catch (e) {
    errors.push(`[goto] ${e.message.slice(0, 200)}`);
  }
  await page.waitForTimeout(2500);
  const title = await page.title();
  const text = (await page.locator("body").innerText().catch(() => "")).slice(0, 400).replace(/\n+/g, " | ");
  const name = route.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "") || "root";
  const shot = `${OUT}/${name || "root"}.png`;
  await page.screenshot({ path: shot, fullPage: false });
  results.push({ route, url: page.url(), title, text, errors, shot });
  await ctx.close();
}

await browser.close();
console.log(JSON.stringify(results, null, 2));
