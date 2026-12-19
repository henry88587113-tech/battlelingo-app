import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE || "http://127.0.0.1:8136";
const OUT = process.env.OUT || "/workspace/battlelingo-app/captures-broadcast2";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const errors = [];

async function newPage(viewport = { width: 1500, height: 950 }, tag = "p") {
  const ctx = await browser.newContext({ viewport, locale: "ko-KR", timezoneId: "Asia/Seoul" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`[${tag}] ${e.message.slice(0, 200)}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`[${tag}] ${m.text().slice(0, 200)}`);
  });
  return page;
}

async function login(page) {
  await page.goto(`${BASE}/battlelingo-app/login`, { waitUntil: "domcontentloaded" });
  try {
    await page.locator("#login-email").waitFor({ state: "visible", timeout: 15000 });
  } catch {
    return page.url();
  }
  await page.locator("#login-email").fill((process.env.BATTLELINGO_ADMIN_EMAIL || ""));
  await page.locator("#login-password").fill((process.env.BATTLELINGO_ADMIN_PASSWORD || ""));
  await page.click('button[type="submit"]');
  await page.waitForTimeout(4000);
  return page.url();
}

const host = await newPage({ width: 1400, height: 950 }, "host");
console.log("login", await login(host));

await host.goto(`${BASE}/battlelingo-app/escape`, { waitUntil: "domcontentloaded" });
await host.waitForTimeout(3500);
await host.getByRole("button", { name: /방 만들기/ }).first().click();
await host.waitForTimeout(1200);
const nameInput = host.locator('input[placeholder*="방탈출"]').first();
await nameInput.fill("중계 검수 방탈출");
const submit = host.getByRole("button", { name: /방 만들고 대기실 열기/ }).first();
await submit.click();
await host.waitForTimeout(6000);
console.log("host url", host.url());
const code = (host.url().match(/escape\/room\/([A-Z0-9]+)/) || [])[1] || "";
console.log("escape code", code);
console.log("host body", (await host.locator("body").innerText()).replace(/\n+/g, " | ").slice(-900));
await host.screenshot({ path: `${OUT}/escape-01-room-host.png` });

// 게스트 참가
const guest = await newPage({ width: 1280, height: 900 }, "guest");
await guest.goto(`${BASE}/battlelingo-app/escape/room/${code}`, { waitUntil: "domcontentloaded" });
await guest.waitForTimeout(5000);
const join = guest.getByRole("button", { name: /참가하기/ }).first();
if (await join.count().catch(() => 0)) {
  await join.click().catch(() => {});
  await guest.waitForTimeout(2500);
}
console.log("guest body", (await guest.locator("body").innerText()).replace(/\n+/g, " | ").slice(-500));

// 호스트 시작
await host.waitForTimeout(1500);
const start = host.getByRole("button", { name: /시작 \(3·2·1\)/ }).first();
if (await start.count().catch(() => 0)) {
  await start.click();
  console.log("started");
}
await host.waitForTimeout(6000);

// 두 선수 이동
for (let i = 0; i < 14; i += 1) {
  const key = ["ArrowRight", "ArrowDown", "ArrowRight", "ArrowUp"][i % 4];
  await host.keyboard.press(key).catch(() => {});
  await guest.keyboard.press(["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft"][i % 4]).catch(() => {});
  await host.waitForTimeout(400);
}
await host.waitForTimeout(2500);
await host.screenshot({ path: `${OUT}/escape-02-room-live.png` });

// 중계 화면
const cast = await newPage({ width: 1600, height: 900 }, "cast");
await cast.goto(`${BASE}/battlelingo-app/broadcast?channel=escape&code=${code}`, { waitUntil: "domcontentloaded" });
await cast.waitForTimeout(8000);
console.log("cast url", cast.url());
const castText = await cast.locator("body").innerText();
console.log("cast text", castText.replace(/\n+/g, " | ").slice(0, 900));
await cast.screenshot({ path: `${OUT}/escape-03-broadcast.png` });
await cast.waitForTimeout(4000);
await cast.screenshot({ path: `${OUT}/escape-04-broadcast-later.png` });

console.log("errors", JSON.stringify(errors.slice(0, 10), null, 1));
await browser.close();
