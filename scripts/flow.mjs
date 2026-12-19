/**
 * flow.mjs — 실제 플레이 흐름 점검(로그인 → 게임 → 기록 저장).
 */
import { chromium } from "playwright";

const BASE = process.env.BASE || "http://127.0.0.1:8098";
const OUT = process.env.OUT || "/workspace/battlelingo-app/captures-flow";
import fs from "node:fs";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => {
  if (m.type() === "error") errors.push(`[console] ${m.text().slice(0, 240)}`);
});
page.on("pageerror", (e) => errors.push(`[pageerror] ${e.message.slice(0, 240)}`));

const log = [];
const step = async (name, fn) => {
  try {
    const r = await fn();
    log.push({ step: name, ok: true, note: r ?? "" });
  } catch (e) {
    log.push({ step: name, ok: false, note: e.message.slice(0, 300) });
  }
};

await step("login", async () => {
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3500);
  await page.fill("#login-email", (process.env.BATTLELINGO_ADMIN_EMAIL || ""));
  await page.fill("#login-password", (process.env.BATTLELINGO_ADMIN_PASSWORD || ""));
  await page.click('button[type="submit"]');
  await page.waitForTimeout(5000);
  return page.url();
});

await step("home-after-login", async () => {
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4000);
  const txt = await page.locator("body").innerText();
  return txt.includes("운영진") ? "user shown" : txt.slice(0, 120).replace(/\n/g, " | ");
});

await step("solo-typing", async () => {
  await page.goto(`${BASE}/korean-battle/typing`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4500);
  const text = await page.locator("body").innerText();
  await page.screenshot({ path: `${OUT}/typing-start.png` });
  // 문제가 보이면 시작 버튼류를 눌러 본다.
  const buttons = await page.locator("button").allInnerTexts();
  return JSON.stringify(buttons.slice(0, 12));
});

await step("rankings", async () => {
  await page.goto(`${BASE}/rankings`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4000);
  const t = await page.locator("body").innerText();
  return t.slice(0, 160).replace(/\n/g, " | ");
});

await step("mypage", async () => {
  await page.goto(`${BASE}/mypage`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4000);
  const t = await page.locator("body").innerText();
  await page.screenshot({ path: `${OUT}/mypage.png` });
  return t.slice(0, 160).replace(/\n/g, " | ");
});

await step("admin-control", async () => {
  await page.goto(`${BASE}/admin/control`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4500);
  await page.screenshot({ path: `${OUT}/admin-control.png` });
  const t = await page.locator("body").innerText();
  return t.slice(0, 160).replace(/\n/g, " | ");
});

await browser.close();
console.log(JSON.stringify({ log, errors: [...new Set(errors)].slice(0, 12) }, null, 2));
