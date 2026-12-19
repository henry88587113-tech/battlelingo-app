import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE || "https://henry88587113-tech.github.io/battlelingo-app";
const OUT = process.env.OUT || "/workspace/battlelingo/captures";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const log = [];
const broadcastErrors = [];

async function newPage(viewport, tag) {
  const ctx = await browser.newContext({ viewport, locale: "ko-KR", timezoneId: "Asia/Seoul" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => broadcastErrors.push(`[${tag}] pageerror ${e.message.slice(0, 200)}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().includes("Failed to load resource")) broadcastErrors.push(`[${tag}] ${m.text().slice(0, 200)}`);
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

// 1) 방탈출 방 생성 + 게스트 참가 + 시작
const host = await newPage({ width: 1400, height: 950 }, "host");
log.push({ step: "login", url: await login(host) });
await host.goto(`${BASE}/escape`, { waitUntil: "domcontentloaded" });
await host.waitForTimeout(4000);
await host.getByRole("button", { name: /방 만들기/ }).first().click();
await host.waitForTimeout(1200);
await host.locator('input[placeholder*="방탈출"]').first().fill("12/19 리허설 중계 검수");
await host.getByRole("button", { name: /방 만들고 대기실 열기/ }).first().click();
await host.waitForTimeout(6000);
const escapeCode = (host.url().match(/escape\/room\/([A-Z0-9]+)/) || [])[1] || "";
log.push({ step: "escape-room", code: escapeCode, url: host.url() });

const guestEscape = await newPage({ width: 1280, height: 900 }, "guestEscape");
await guestEscape.goto(`${BASE}/escape/room/${escapeCode}`, { waitUntil: "domcontentloaded" });
await guestEscape.waitForTimeout(5000);
const join = guestEscape.getByRole("button", { name: /참가하기/ }).first();
if (await join.count().catch(() => 0)) {
  await join.click({ force: true }).catch(() => {});
  await guestEscape.waitForTimeout(2500);
}
const start = host.getByRole("button", { name: /시작 \(3·2·1\)/ }).first();
if (await start.count().catch(() => 0)) await start.click().catch(() => {});
await host.waitForTimeout(6000);
for (let i = 0; i < 18; i += 1) {
  await host.keyboard.press(["ArrowRight", "ArrowDown", "ArrowRight", "ArrowUp"][i % 4]).catch(() => {});
  await guestEscape.keyboard.press(["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft"][i % 4]).catch(() => {});
  await host.waitForTimeout(350);
}
await host.waitForTimeout(1500);
log.push({ step: "escape-started", text: (await host.locator("body").innerText()).replace(/\n+/g, " | ").slice(0, 220) });

// 2) 비로그인 관중 — 사이드바에서 중계화면 클릭(클라이언트 이동, 리로드 없음)
const cast = await newPage({ width: 1600, height: 900 }, "cast");
await cast.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
await cast.waitForTimeout(4500);
await cast.getByRole("link", { name: /중계화면/ }).first().click();
await cast.waitForTimeout(4500);
log.push({ step: "hub", url: cast.url() });
await cast.screenshot({ path: `${OUT}/battlelingo-broadcast-v2-integrated.png` });

await cast.getByRole("button", { name: /방탈출 대회/ }).first().click();
await cast.waitForTimeout(2200);
const escapeRow = cast.locator("aside button").filter({ hasText: escapeCode }).first();
if (await escapeRow.count()) {
  await escapeRow.click({ force: true });
  await cast.waitForTimeout(6000);
}
log.push({ step: "escape-channel", url: cast.url(), boardText: (await cast.locator("body").innerText()).replace(/\n+/g, " | ").slice(0, 240) });
await cast.screenshot({ path: `${OUT}/battlelingo-broadcast-v2.png` });

// 3) 연습경기 — AI 봇 방 생성 후 중계
const host2 = await newPage({ width: 1400, height: 950 }, "host2");
await login(host2);
await host2.goto(`${BASE}/korean-battle`, { waitUntil: "domcontentloaded" });
await host2.waitForTimeout(4000);
await host2.getByRole("button", { name: /AI 봇과/ }).first().click();
await host2.waitForTimeout(1200);
await host2.getByRole("button", { name: /고급 봇과 대결 시작/ }).first().click();
await host2.waitForTimeout(9000);
const roomCode = (host2.url().match(/rooms\/([A-Z0-9]+)/) || [])[1] || "";
log.push({ step: "bot-room", code: roomCode, url: host2.url() });
const ready = host2.getByRole("button", { name: /^준비하기/ }).first();
if (await ready.count().catch(() => 0)) await ready.click({ force: true }).catch(() => {});
await host2.waitForTimeout(4000);

await cast.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
await cast.waitForTimeout(3000);
await cast.getByRole("link", { name: /중계화면/ }).first().click();
await cast.waitForTimeout(3500);
await cast.getByRole("button", { name: /연습경기/ }).first().click();
await cast.waitForTimeout(2000);
const roomRow = cast.locator("aside button").filter({ hasText: roomCode }).first();
if (await roomRow.count()) {
  await roomRow.click({ force: true });
  await cast.waitForTimeout(6000);
}
log.push({ step: "practice-board", url: cast.url(), text: (await cast.locator("body").innerText()).replace(/\n+/g, " | ").slice(0, 240) });
await cast.screenshot({ path: `${OUT}/battlelingo-broadcast-v2-practice.png` });

// 4) 모바일
const mob = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "ko-KR", timezoneId: "Asia/Seoul", isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const mp = await mob.newPage();
mp.on("pageerror", (e) => broadcastErrors.push(`[mobile] pageerror ${e.message.slice(0, 200)}`));
await mp.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
await mp.waitForTimeout(4000);
await mp.getByRole("button", { name: /메뉴 열기/ }).first().click().catch(() => {});
await mp.waitForTimeout(1200);
await mp.getByRole("link", { name: /중계화면/ }).first().click().catch(async () => {
  await mp.goto(`${BASE}/broadcast`, { waitUntil: "domcontentloaded" });
});
await mp.waitForTimeout(4500);
await mp.screenshot({ path: `${OUT}/battlelingo-broadcast-v2-mobile-list.png` });
await mp.getByRole("button", { name: /방탈출 대회/ }).first().click().catch(() => {});
await mp.waitForTimeout(1800);
const mRow = mp.locator("main button").filter({ hasText: escapeCode }).first();
if (await mRow.count()) {
  await mRow.click({ force: true });
  await mp.waitForTimeout(5000);
}
await mp.screenshot({ path: `${OUT}/battlelingo-broadcast-v2-mobile.png` });
log.push({ step: "mobile", url: mp.url() });

console.log(JSON.stringify({ log, broadcastErrors: broadcastErrors.slice(0, 12), escapeCode, roomCode }, null, 1));
await browser.close();
