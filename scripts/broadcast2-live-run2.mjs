import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE || "https://henry88587113-tech.github.io/battlelingo-app";
const OUT = "/workspace/battlelingo/captures";
const ESCAPE_CODE = process.env.ESCAPE_CODE || "";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const errs = [];
const log = [];

async function newPage(viewport, tag) {
  const ctx = await browser.newContext({ viewport, locale: "ko-KR", timezoneId: "Asia/Seoul" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errs.push(`[${tag}] pageerror ${e.message.slice(0, 200)}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().includes("Failed to load resource")) errs.push(`[${tag}] ${m.text().slice(0, 200)}`);
  });
  return page;
}

async function login(page) {
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  try {
    await page.locator("#login-email").waitFor({ state: "visible", timeout: 15000 });
  } catch {
    return page.url();
  }
  await page.locator("#login-email").fill((process.env.BATTLELINGO_ADMIN_EMAIL || ""));
  await page.locator("#login-password").fill((process.env.BATTLELINGO_ADMIN_PASSWORD || ""));
  await page.click('button[type="submit"]');
  await page.waitForTimeout(4500);
  return page.url();
}

const host = await newPage({ width: 1400, height: 950 }, "host");
log.push({ login: await login(host) });
await host.goto(`${BASE}/korean-battle`, { waitUntil: "domcontentloaded" });
await host.waitForTimeout(4000);
await host.getByRole("button", { name: /AI 봇과/ }).first().click();
await host.waitForTimeout(1200);
const dlgButtons = await host.locator('[role="dialog"] button').allInnerTexts();
log.push({ dialog: dlgButtons.map((t) => t.replace(/\n/g, " ")).slice(-4) });
await host.getByRole("button", { name: /봇과 대결 시작/ }).first().click();
await host.waitForTimeout(10000);
const roomCode = (host.url().match(/rooms\/([A-Z0-9]+)/) || [])[1] || "";
log.push({ roomCode, url: host.url() });
const ready = host.getByRole("button", { name: /^준비하기/ }).first();
if (await ready.count().catch(() => 0)) await ready.click({ force: true }).catch(() => {});
await host.waitForTimeout(5000);

// 관중(비로그인) — 사이드바 클릭 → 연습경기 → 방 선택
const cast = await newPage({ width: 1600, height: 900 }, "cast");
await cast.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
await cast.waitForTimeout(4000);
await cast.getByRole("link", { name: /중계화면/ }).first().click();
await cast.waitForTimeout(4000);
await cast.screenshot({ path: `${OUT}/battlelingo-broadcast-v2-integrated.png` });
await cast.getByRole("button", { name: /연습경기/ }).first().click();
await cast.waitForTimeout(2000);
const row = cast.locator("aside button").filter({ hasText: roomCode }).first();
if (await row.count()) {
  await row.click({ force: true });
  await cast.waitForTimeout(6000);
}
log.push({ practice: cast.url(), text: (await cast.locator("body").innerText()).replace(/\n+/g, " | ").slice(0, 200) });
await cast.screenshot({ path: `${OUT}/battlelingo-broadcast-v2-practice.png` });

// 모바일 — 메뉴 → 중계화면 → 방탈출 탭 → 방 선택
const mob = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "ko-KR", timezoneId: "Asia/Seoul", isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const mp = await mob.newPage();
mp.on("pageerror", (e) => errs.push(`[mobile] ${e.message.slice(0, 200)}`));
await mp.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
await mp.waitForTimeout(4000);
await mp.getByRole("button", { name: /메뉴 열기/ }).first().click().catch(() => {});
await mp.waitForTimeout(1200);
await mp.getByRole("link", { name: /중계화면/ }).first().click().catch(() => {});
await mp.waitForTimeout(4500);
await mp.screenshot({ path: `${OUT}/battlelingo-broadcast-v2-mobile-list.png` });
await mp.getByRole("button", { name: /방탈출 대회/ }).first().click().catch(() => {});
await mp.waitForTimeout(2000);
const mRow = mp.locator("main button").filter({ hasText: ESCAPE_CODE }).first();
if (await mRow.count()) {
  await mRow.click({ force: true });
  await mp.waitForTimeout(5000);
}
await mp.screenshot({ path: `${OUT}/battlelingo-broadcast-v2-mobile.png` });
log.push({ mobile: mp.url() });

console.log(JSON.stringify({ log, errs: errs.slice(0, 10), roomCode }, null, 1));
await browser.close();
