// 최종 라이브 검증 — 골드 16:9 보드(대회 경기 데모) / English 티커 / 방탈출 보드 + 콘솔 오류.
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = "https://henry88587113-tech.github.io";
const OUT = "/workspace/battlelingo/captures";
const CODE = process.env.CODE || "";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror ${e.message.slice(0, 200)}`));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(`console ${m.text().slice(0, 200)}`);
});

async function fullscreenShot(path, url) {
  await page.goto(`${BASE}/battlelingo-app/broadcast${url}`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(11000);
  await page.getByRole("button", { name: /풀스크린 송출/ }).click();
  await page.waitForTimeout(2200);
  await page.screenshot({ path });
}

// 1) 대회 경기 채널 — 챔피언십 골드 16:9 보드
await fullscreenShot(`${OUT}/battlelingo-broadcast-gold-live.png`, "?channel=tournament");

// 2) English 티커 — 한국어로 되돌린 뒤 English로 바꿔 문장 처음부터 보이게 한다
async function pickLang(re) {
  await page.getByRole("button", { name: "중계 자막 언어 선택" }).click();
  await page.waitForTimeout(350);
  await page.getByRole("button", { name: re }).first().click();
  await page.waitForTimeout(450);
}
await pickLang(/^한국어/);
await pickLang(/^English/);
await page.screenshot({ path: `${OUT}/battlelingo-broadcast-gold-en-ticker.png` });
const en = await page.evaluate(() => document.querySelector(".bt-marquee-mask span")?.textContent?.slice(0, 200) || "");
console.log("EN:", en);

// 3) 방탈출 채널
await page.keyboard.press("Escape");
await page.waitForTimeout(600);
await fullscreenShot(`${OUT}/battlelingo-broadcast-gold-escape.png`, CODE ? `?channel=escape&code=${CODE}` : "?channel=escape");
await pickLang(/^한국어/);
await page.waitForTimeout(300);
await page.screenshot({ path: `${OUT}/battlelingo-broadcast-gold-escape.png` });
const esc = await page.locator("body").innerText();
console.log("ESCAPE:", esc.replace(/\n+/g, " | ").slice(-320));

// 4) 연습경기 채널
await page.keyboard.press("Escape");
await page.waitForTimeout(600);
await fullscreenShot(`${OUT}/battlelingo-broadcast-gold-practice.png`, "?channel=practice");

// 5) 허브(운영진 화면) & 모바일
await page.keyboard.press("Escape");
await page.waitForTimeout(800);
await page.screenshot({ path: `${OUT}/battlelingo-broadcast-gold-hub.png` });

const mobile = await ctx.newPage();
await mobile.setViewportSize({ width: 390, height: 844 });
await mobile.goto(`${BASE}/battlelingo-app/broadcast?channel=tournament`, { waitUntil: "domcontentloaded" });
await mobile.waitForTimeout(9000);
await mobile.getByRole("button", { name: /데모 중계 미리보기|16:9/ }).first().click().catch(() => {});
await mobile.waitForTimeout(1200);
await mobile.screenshot({ path: `${OUT}/battlelingo-broadcast-gold-mobile.png` });

console.log("errors", JSON.stringify(errors.slice(0, 10), null, 1));
await browser.close();
