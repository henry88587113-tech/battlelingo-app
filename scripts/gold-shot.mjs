import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE || "http://127.0.0.1:8144";
const OUT = process.env.OUT || "/workspace/battlelingo-app/captures-gold";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await browser.newContext({
  viewport: { width: Number(process.env.W || 1920), height: Number(process.env.H || 1080) },
  deviceScaleFactor: 1,
  locale: "ko-KR",
  timezoneId: "Asia/Seoul",
});
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`.slice(0, 300)));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(`console: ${m.text()}`.slice(0, 300));
});

await page.goto(`${BASE}/battlelingo-app/broadcast`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(Number(process.env.WAIT || 9000));
await page.screenshot({ path: `${OUT}/01-hub.png` });

const fullBtn = page.getByRole("button", { name: /풀스크린 송출/ });
await fullBtn.click();
await page.waitForTimeout(1600);
await page.screenshot({ path: `${OUT}/02-fullscreen-ko.png` });

// 언어 선택기 → English
await page.getByRole("button", { name: "중계 자막 언어 선택" }).click();
await page.waitForTimeout(400);
await page.screenshot({ path: `${OUT}/03-lang-menu.png` });
await page.getByRole("button", { name: /^English/ }).first().click();
await page.waitForTimeout(1200);
await page.screenshot({ path: `${OUT}/04-fullscreen-en.png` });

// 티커가 실제로 흐르는지: 2초 간격 두 장 비교
const box = await page.evaluate(() => {
  const el = document.querySelector(".bt-marquee-mask");
  if (!el) return null;
  const m = el.querySelector("div");
  return { transform: m ? getComputedStyle(m).transform : "", width: el.clientWidth };
});
await page.waitForTimeout(2000);
const box2 = await page.evaluate(() => {
  const el = document.querySelector(".bt-marquee-mask");
  const m = el?.querySelector("div");
  return { transform: m ? getComputedStyle(m).transform : "" };
});
console.log("marquee", JSON.stringify({ box, box2 }));

// Esc 로 복귀
await page.keyboard.press("Escape");
await page.waitForTimeout(900);
await page.screenshot({ path: `${OUT}/05-back-to-hub.png` });

const text = await page.locator("body").innerText();
console.log("text", text.replace(/\n+/g, " | ").slice(0, 600));
console.log("errors", JSON.stringify(errors.slice(0, 10), null, 1));
await browser.close();
