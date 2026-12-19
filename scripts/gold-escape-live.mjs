// 라이브 방탈출 중계 보드 캡처 — 검수 방을 잠깐 만들고 캡처한 뒤, scripts/escape-cleanup.mjs --apply 로 지운다.
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE || "https://henry88587113-tech.github.io";
const OUT = "/workspace/battlelingo/captures";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const errors = [];

async function newPage(viewport = { width: 1440, height: 960 }, tag = "p") {
  const ctx = await browser.newContext({ viewport, locale: "ko-KR", timezoneId: "Asia/Seoul" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`[${tag}] ${e.message.slice(0, 200)}`));
  return page;
}

const host = await newPage({ width: 1440, height: 960 }, "host");
await host.goto(`${BASE}/battlelingo-app/login`, { waitUntil: "domcontentloaded" });
await host.locator("#login-email").waitFor({ state: "visible", timeout: 25000 }).catch(() => {});
if (await host.locator("#login-email").count()) {
  await host.locator("#login-email").fill((process.env.BATTLELINGO_ADMIN_EMAIL || ""));
  await host.locator("#login-password").fill((process.env.BATTLELINGO_ADMIN_PASSWORD || ""));
  await host.click('button[type="submit"]');
  await host.waitForTimeout(4500);
}
await host.goto(`${BASE}/battlelingo-app/escape`, { waitUntil: "domcontentloaded" });
await host.waitForTimeout(4000);
await host.getByRole("button", { name: /방 만들기/ }).first().click();
await host.waitForTimeout(1500);
await host.locator('input[placeholder*="방탈출"]').first().fill("중계 검수 방탈출");
await host.getByRole("button", { name: /방 만들고 대기실 열기/ }).first().click();
await host.waitForTimeout(6500);
const code = (host.url().match(/escape\/room\/([A-Z0-9]+)/) || [])[1] || "";
console.log("code", code);

const guest = await newPage({ width: 1280, height: 900 }, "guest");
await guest.goto(`${BASE}/battlelingo-app/escape/room/${code}`, { waitUntil: "domcontentloaded" });
await guest.waitForTimeout(5500);
const join = guest.getByRole("button", { name: /참가하기/ }).first();
if (await join.count().catch(() => 0)) {
  await join.click().catch(() => {});
  await guest.waitForTimeout(2500);
}
const start = host.getByRole("button", { name: /시작 \(3·2·1\)/ }).first();
if (await start.count().catch(() => 0)) {
  await start.click();
  console.log("started");
}
await host.waitForTimeout(5000);
for (let i = 0; i < 30; i += 1) {
  await host.keyboard.press(["ArrowRight", "ArrowDown", "ArrowRight", "ArrowUp"][i % 4]).catch(() => {});
  await guest.keyboard.press(["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft"][i % 4]).catch(() => {});
  await host.waitForTimeout(240);
}
await host.waitForTimeout(1500);

const cast = await newPage({ width: 1920, height: 1080 }, "cast");
await cast.goto(`${BASE}/battlelingo-app/broadcast?channel=escape&code=${code}`, { waitUntil: "domcontentloaded" });
await cast.waitForTimeout(13000);
await cast.getByRole("button", { name: /풀스크린 송출/ }).click();
await cast.waitForTimeout(1800);

async function pickLang(re) {
  await cast.getByRole("button", { name: "중계 자막 언어 선택" }).click();
  await cast.waitForTimeout(350);
  await cast.getByRole("button", { name: re }).first().click();
  await cast.waitForTimeout(500);
}
await pickLang(/^한국어/);
await cast.screenshot({ path: `${OUT}/battlelingo-broadcast-gold-escape.png` });
await pickLang(/^English/);
await cast.waitForTimeout(300);
await cast.screenshot({ path: `${OUT}/battlelingo-broadcast-gold-escape-en.png` });
console.log("ticker", await cast.evaluate(() => document.querySelector(".bt-marquee-mask span")?.textContent?.slice(0, 150) || ""));
console.log("errors", JSON.stringify(errors.slice(0, 6), null, 1));
console.log("CODE_FOR_CLEANUP", code);
await browser.close();
