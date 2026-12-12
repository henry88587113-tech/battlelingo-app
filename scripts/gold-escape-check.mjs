// 방탈출 중계 보드 검증 — 검수용 방을 하나 만들어 실제 데이터로 골드 보드를 캡처한다.
// 끝나면 scripts/escape-cleanup.mjs --apply 로 정리한다.
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE || "http://127.0.0.1:8144";
const OUT = process.env.OUT || "/workspace/battlelingo-app/captures-gold";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const errors = [];

async function newPage(viewport = { width: 1440, height: 960 }, tag = "p") {
  const ctx = await browser.newContext({ viewport, locale: "ko-KR", timezoneId: "Asia/Seoul" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`[${tag}] ${e.message.slice(0, 200)}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`[${tag}] ${m.text().slice(0, 200)}`);
  });
  return page;
}

const host = await newPage({ width: 1440, height: 960 }, "host");
await host.goto(`${BASE}/battlelingo-app/login`, { waitUntil: "domcontentloaded" });
await host.locator("#login-email").waitFor({ state: "visible", timeout: 20000 }).catch(() => {});
if (await host.locator("#login-email").count()) {
  await host.locator("#login-email").fill("admin@battlelingo.app");
  await host.locator("#login-password").fill("BattleLingo!2026");
  await host.click('button[type="submit"]');
  await host.waitForTimeout(4000);
}
console.log("login url", host.url());

await host.goto(`${BASE}/battlelingo-app/escape`, { waitUntil: "domcontentloaded" });
await host.waitForTimeout(3500);
await host.getByRole("button", { name: /방 만들기/ }).first().click();
await host.waitForTimeout(1500);
await host.locator('input[placeholder*="방탈출"]').first().fill("중계 검수 방탈출");
await host.getByRole("button", { name: /방 만들고 대기실 열기/ }).first().click();
await host.waitForTimeout(6000);
const code = (host.url().match(/escape\/room\/([A-Z0-9]+)/) || [])[1] || "";
console.log("escape code", code);

const guest = await newPage({ width: 1280, height: 900 }, "guest");
await guest.goto(`${BASE}/battlelingo-app/escape/room/${code}`, { waitUntil: "domcontentloaded" });
await guest.waitForTimeout(5000);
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

for (let i = 0; i < 26; i += 1) {
  await host.keyboard.press(["ArrowRight", "ArrowDown", "ArrowRight", "ArrowUp"][i % 4]).catch(() => {});
  await guest.keyboard.press(["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft"][i % 4]).catch(() => {});
  await host.waitForTimeout(260);
}
await host.waitForTimeout(2000);

// 중계 화면 — 골드 보드 + 풀스크린 + 언어 전환
const cast = await newPage({ width: 1920, height: 1080 }, "cast");
await cast.goto(`${BASE}/battlelingo-app/broadcast?channel=escape&code=${code}`, { waitUntil: "domcontentloaded" });
await cast.waitForTimeout(9000);
await cast.screenshot({ path: `${OUT}/10-escape-hub.png` });
await cast.getByRole("button", { name: /풀스크린 송출/ }).click();
await cast.waitForTimeout(2000);
await cast.screenshot({ path: `${OUT}/11-escape-fullscreen-ko.png` });
await cast.getByRole("button", { name: "중계 자막 언어 선택" }).click();
await cast.waitForTimeout(400);
await cast.getByRole("button", { name: /^日本語/ }).first().click();
await cast.waitForTimeout(1500);
await cast.screenshot({ path: `${OUT}/12-escape-fullscreen-ja.png` });
const text = await cast.locator("body").innerText();
console.log("cast text", text.replace(/\n+/g, " | ").slice(-700));
console.log("code", code);
console.log("errors", JSON.stringify(errors.slice(0, 8), null, 1));
await browser.close();
