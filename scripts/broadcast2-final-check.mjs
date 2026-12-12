import { chromium } from "playwright";

const BASE = "https://henry88587113-tech.github.io/battlelingo-app";
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const errs = [];
const steps = [];

const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
page.on("pageerror", (e) => errs.push(`pageerror ${e.message.slice(0, 200)}`));
page.on("console", (m) => {
  if (m.type() === "error" && !m.text().includes("Failed to load resource")) errs.push(`console ${m.text().slice(0, 200)}`);
});

await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(4500);
const nav = await page.locator("aside nav").first().innerText();
steps.push({ sidebar: nav.replace(/\n+/g, " | ").slice(0, 160) });

await page.getByRole("link", { name: /중계화면/ }).first().click();
await page.waitForTimeout(4500);
steps.push({ url: page.url() });
let text = await page.locator("body").innerText();
steps.push({ hub: { channels: ["통합", "대회 경기", "방탈출 대회", "연습경기"].filter((x) => text.includes(x)), demo: text.includes("DEMO 미리보기") } });
await page.screenshot({ path: "/workspace/battlelingo/captures/battlelingo-broadcast-v2-current.png" });

for (const name of ["방탈출 대회", "연습경기", "대회 경기", "통합"]) {
  await page.getByRole("button", { name: new RegExp(name) }).first().click();
  await page.waitForTimeout(1600);
}
steps.push({ channelsSwitched: true, url: page.url() });

// 공개 상태에서 16:9 보드가 렌더되는지(데모/대기 화면)
await page.getByRole("button", { name: /방탈출 대회/ }).first().click();
await page.waitForTimeout(2000);
text = await page.locator("body").innerText();
steps.push({ escapePlaceholder: text.includes("방탈출 대회 중계 대기 중"), hasSplitText: text.includes("2분할") });

// 모바일
const mob = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: "ko-KR" });
const mp = await mob.newPage();
mp.on("pageerror", (e) => errs.push(`mobile ${e.message.slice(0, 160)}`));
await mp.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
await mp.waitForTimeout(4000);
await mp.getByRole("button", { name: /메뉴 열기/ }).first().click();
await mp.waitForTimeout(1000);
await mp.getByRole("link", { name: /중계화면/ }).first().click();
await mp.waitForTimeout(3500);
await mp.screenshot({ path: "/workspace/battlelingo/captures/battlelingo-broadcast-v2-mobile-current.png" });
steps.push({ mobileUrl: mp.url() });

console.log(JSON.stringify({ steps, errs }, null, 1));
await browser.close();
