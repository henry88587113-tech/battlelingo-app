import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE || "http://127.0.0.1:8135";
const OUT = process.env.OUT || "/workspace/battlelingo-app/captures-broadcast2";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text().slice(0, 200));
});
page.on("response", (r) => {
  if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url().slice(0, 160)}`);
});

async function login() {
  await page.goto(`${BASE}/battlelingo-app/login`, { waitUntil: "domcontentloaded" });
  const email = page.locator("#login-email");
  try {
    await email.waitFor({ state: "visible", timeout: 15000 });
  } catch {
    return `already signed in? ${page.url()}`;
  }
  await email.fill((process.env.BATTLELINGO_ADMIN_EMAIL || ""));
  await page.locator("#login-password").fill((process.env.BATTLELINGO_ADMIN_PASSWORD || ""));
  await page.click('button[type="submit"]');
  await page.waitForTimeout(4500);
  return page.url();
}

console.log("login:", await login());

// 1) AI 봇 방 생성 → 방 페이지
await page.goto(`${BASE}/battlelingo-app/korean-battle`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3500);
await page.getByRole("button", { name: /AI 봇과/ }).first().click();
await page.waitForTimeout(1200);
await page.getByRole("button", { name: /중급 봇과 대결 시작/ }).first().click();
await page.waitForTimeout(12000);
console.log("room:", page.url());
const code = (page.url().split("/rooms/")[1] || "").replace(/[^A-Z0-9]/g, "").slice(0, 6);
console.log("code:", code, "errors:", errors.slice(0, 5));

// 방 페이지에서 준비/시작 버튼 찾기
const roomText = await page.locator("body").innerText();
console.log("room-text:", roomText.replace(/\n+/g, " | ").slice(-1200));
const buttons = await page.locator("button").allInnerTexts();
console.log("room-buttons:", buttons.filter((t) => t.trim()).slice(0, 40));
await page.screenshot({ path: `${OUT}/explore-room2.png` });

// 준비 버튼이 있으면 누른다
for (const label of [/^준비/, /준비 완료/, /게임 시작/, /시작하기/]) {
  const btn = page.getByRole("button", { name: label }).first();
  if (await btn.count().catch(() => 0)) {
    await btn.click({ force: true }).catch(() => {});
    console.log("clicked", String(label));
    await page.waitForTimeout(6000);
    break;
  }
}
await page.screenshot({ path: `${OUT}/explore-room3.png` });

// 2) 중계 화면 (연습경기 채널) — 이 방이 보이는지
await page.goto(`${BASE}/battlelingo-app/broadcast?channel=practice&code=${code}`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(6000);
await page.screenshot({ path: `${OUT}/explore-broadcast-practice.png` });
const btext = await page.locator("body").innerText();
console.log("broadcast-has-code:", btext.includes(code), "| live:", btext.includes("LIVE"));
console.log("broadcast-text:", btext.replace(/\n+/g, " | ").slice(0, 600));

console.log("errors:", JSON.stringify(errors.slice(0, 12), null, 1));
await browser.close();
