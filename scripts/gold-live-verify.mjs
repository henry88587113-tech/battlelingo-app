// 라이브(GitHub Pages) 검증 — 골드 보드·풀스크린·7개 언어 티커·콘솔 오류 0건.
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = "https://henry88587113-tech.github.io";
const OUT = process.env.OUT || "/workspace/battlelingo/captures";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror ${e.message.slice(0, 240)}`));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(`console ${m.text().slice(0, 240)}`);
});
page.on("requestfailed", (r) => errors.push(`reqfail ${r.url().slice(0, 120)} ${r.failure()?.errorText || ""}`));

await page.goto(`${BASE}/battlelingo-app/broadcast`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(12000);

const lang = await page.evaluate(() => document.documentElement.getAttribute("data-bl-lang"));
console.log("lang", lang);

await page.getByRole("button", { name: /풀스크린 송출/ }).click();
await page.waitForTimeout(2000);
await page.screenshot({ path: `${OUT}/battlelingo-broadcast-gold-live.png` });

// 언어 전환: English
await page.getByRole("button", { name: "중계 자막 언어 선택" }).click();
await page.waitForTimeout(400);
await page.getByRole("button", { name: /^English/ }).first().click();
await page.waitForTimeout(1600);
await page.screenshot({ path: `${OUT}/battlelingo-broadcast-gold-en-ticker.png` });

const enTicker = await page.evaluate(() => {
  const el = document.querySelector(".bt-marquee-mask span");
  return el ? el.textContent.slice(0, 220) : "";
});
console.log("enTicker", enTicker);

// 일본어도 한 번
await page.getByRole("button", { name: "중계 자막 언어 선택" }).click();
await page.waitForTimeout(300);
const jaVisible = await page.getByRole("button", { name: /^日本語/ }).first().isVisible();
await page.getByRole("button", { name: /^日本語/ }).first().click();
await page.waitForTimeout(1400);
const jaTicker = await page.evaluate(() => {
  const el = document.querySelector(".bt-marquee-mask span");
  return el ? el.textContent.slice(0, 200) : "";
});
console.log("jaVisible", jaVisible, "jaTicker", jaTicker);

// 흐름(움직임) 확인: 1.5초 간격 transform 비교
const t1 = await page.evaluate(() => getComputedStyle(document.querySelector(".bt-marquee-mask div")).transform);
await page.waitForTimeout(1500);
const t2 = await page.evaluate(() => getComputedStyle(document.querySelector(".bt-marquee-mask div")).transform);
console.log("marqueeMoved", t1 !== t2, t1, "->", t2);

// 풀스크린 해제 (Esc)
await page.keyboard.press("Escape");
await page.waitForTimeout(900);
const backToHub = await page.getByRole("button", { name: /풀스크린 송출/ }).isVisible();
console.log("backToHub", backToHub);

// 방탈출 채널
await page.goto(`${BASE}/battlelingo-app/broadcast?channel=escape`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(10000);
await page.getByRole("button", { name: /풀스크린 송출/ }).click();
await page.waitForTimeout(1800);
await page.screenshot({ path: `${OUT}/battlelingo-broadcast-gold-escape.png` });
const escapeText = await page.locator("body").innerText();
console.log("escapeText", escapeText.replace(/\n+/g, " | ").slice(-420));

// 모바일 허브
const mobile = await ctx.newPage();
await mobile.setViewportSize({ width: 390, height: 844 });
await mobile.goto(`${BASE}/battlelingo-app/broadcast`, { waitUntil: "domcontentloaded" });
await mobile.waitForTimeout(9000);
await mobile.screenshot({ path: `${OUT}/battlelingo-broadcast-gold-mobile.png` });

console.log("errors", JSON.stringify(errors.slice(0, 12), null, 1));
await browser.close();
