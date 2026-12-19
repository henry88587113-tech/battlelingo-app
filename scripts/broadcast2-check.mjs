import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE || "http://127.0.0.1:8133";
const OUT = process.env.OUT || "/workspace/battlelingo-app/captures-broadcast2";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const errors = [];
const steps = [];

function watch(page, tag) {
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`[${tag}][console] ${m.text().slice(0, 300)}`);
  });
  page.on("pageerror", (e) => errors.push(`[${tag}][pageerror] ${e.message.slice(0, 300)}`));
}

// 1) 로그아웃 상태 — 사이드바에 중계화면이 보이는지
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
watch(page, "guest");
await page.goto(`${BASE}/battlelingo-app/`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3500);
const navText = await page.locator("aside nav").first().innerText().catch(() => "");
steps.push({ step: "guest-sidebar", hasBroadcast: navText.includes("중계화면"), text: navText.replace(/\n+/g, " | ").slice(0, 400) });
await page.screenshot({ path: `${OUT}/01-home-sidebar-guest.png` });

// 2) 사이드바 클릭 → 통합 중계
await page.getByRole("link", { name: /중계화면/ }).first().click().catch(async () => {
  await page.goto(`${BASE}/battlelingo-app/broadcast`, { waitUntil: "domcontentloaded" });
});
await page.waitForTimeout(4500);
steps.push({ step: "guest-broadcast-url", url: page.url() });
const bodyText = await page.locator("body").innerText();
steps.push({
  step: "guest-broadcast-content",
  channels: ["통합", "대회 경기", "방탈출 대회", "연습경기"].filter((t) => bodyText.includes(t)),
  hasDemo: bodyText.includes("DEMO") || bodyText.includes("미리보기"),
  hasLoginWall: bodyText.includes("운영진 전용"),
});
await page.screenshot({ path: `${OUT}/02-broadcast-guest-desktop.png` });

// 채널 전환
for (const [idx, name] of [["03", "방탈출 대회"], ["04", "연습경기"], ["05", "대회 경기"]]) {
  await page.getByRole("button", { name: new RegExp(name) }).first().click().catch(() => {});
  await page.waitForTimeout(1600);
  await page.screenshot({ path: `${OUT}/${idx}-channel-${name.replace(/\s/g, "")}.png` });
}
steps.push({ step: "guest-channels-done", url: page.url() });

// 3) 운영진 로그인 후 전체 보기
const admin = await browser.newContext({ viewport: { width: 1600, height: 900 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const apage = await admin.newPage();
watch(apage, "admin");
await apage.goto(`${BASE}/battlelingo-app/login`, { waitUntil: "domcontentloaded" });
await apage.waitForTimeout(3000);
await apage.fill("#login-email", (process.env.BATTLELINGO_ADMIN_EMAIL || ""));
await apage.fill("#login-password", (process.env.BATTLELINGO_ADMIN_PASSWORD || ""));
await apage.click('button[type="submit"]');
await apage.waitForTimeout(5000);
steps.push({ step: "admin-login-url", url: apage.url() });
await apage.goto(`${BASE}/battlelingo-app/broadcast`, { waitUntil: "domcontentloaded" });
await apage.waitForTimeout(5000);
const adminText = await apage.locator("body").innerText();
steps.push({
  step: "admin-broadcast",
  hasAllToggle: adminText.includes("운영진 전체 보기"),
  hasControl: adminText.includes("방송 제어"),
  hasScoreboard: adminText.includes("RED") || adminText.includes("BattleLingo"),
});
await apage.screenshot({ path: `${OUT}/06-broadcast-admin-desktop.png` });

// 4) 모바일
const mob = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "ko-KR", timezoneId: "Asia/Seoul", isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const mpage = await mob.newPage();
watch(mpage, "mobile");
await mpage.goto(`${BASE}/battlelingo-app/broadcast`, { waitUntil: "domcontentloaded" });
await mpage.waitForTimeout(4500);
await mpage.screenshot({ path: `${OUT}/07-broadcast-mobile-list.png` });
const mtext = await mpage.locator("body").innerText();
steps.push({ step: "mobile", hasTabs: mtext.includes("방탈출 대회") && mtext.includes("연습경기") });
// 첫 경기 카드가 있으면 눌러 16:9 보드
const card = mpage.locator("main button").filter({ hasText: /CODE|LIVE|종료|대기/ }).last();
if (await card.count()) {
  await card.click().catch(() => {});
  await mpage.waitForTimeout(2500);
  await mpage.screenshot({ path: `${OUT}/08-broadcast-mobile-board.png` });
}
steps.push({ step: "mobile-url", url: mpage.url() });

console.log(JSON.stringify({ steps, errors }, null, 2));
await browser.close();
