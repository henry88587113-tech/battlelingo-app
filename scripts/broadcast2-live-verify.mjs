import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE || "https://henry88587113-tech.github.io/battlelingo-app";
const OUT = process.env.OUT || "/workspace/battlelingo/captures";
const ESCAPE_CODE = process.env.ESCAPE_CODE || "";
const ROOM_CODE = process.env.ROOM_CODE || "";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const errors = [];
const steps = [];

function watch(page, tag) {
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`[${tag}] ${m.text().slice(0, 240)}`);
  });
  page.on("pageerror", (e) => errors.push(`[${tag}] pageerror ${e.message.slice(0, 240)}`));
  page.on("response", (r) => {
    if (r.status() >= 400 && r.url().includes("henry88587113-tech.github.io")) errors.push(`[${tag}] HTTP ${r.status()} ${r.url().slice(0, 140)}`);
  });
}

// 1) 사이드바(비로그인)에서 중계화면 클릭
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
watch(page, "guest");
await page.goto(`${BASE}/?t=${Date.now()}`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(4000);
const nav = await page.locator("aside nav").first().innerText().catch(() => "");
steps.push({ step: "sidebar", broadcastVisible: nav.includes("중계화면"), live: nav.includes("LIVE") });
await page.getByRole("link", { name: /중계화면/ }).first().click();
await page.waitForTimeout(5000);
steps.push({ step: "clicked", url: page.url() });
const body = await page.locator("body").innerText();
steps.push({
  step: "hub",
  channels: ["통합", "대회 경기", "방탈출 대회", "연습경기"].map((label) => [label, body.includes(label)]),
  loginWall: /로그인|운영진 전용/.test(body),
});
await page.screenshot({ path: `${OUT}/battlelingo-broadcast-v2.png` });

// 채널 전환 확인
for (const [name, file] of [["방탈출 대회", "battlelingo-broadcast-v2-escape-channel.png"], ["연습경기", "battlelingo-broadcast-v2-practice-channel.png"], ["대회 경기", "battlelingo-broadcast-v2-tournament-channel.png"]]) {
  await page.getByRole("button", { name: new RegExp(name) }).first().click();
  await page.waitForTimeout(1800);
  await page.screenshot({ path: `${OUT}/${file}` });
  steps.push({ step: `channel-${name}`, url: page.url() });
}

// 방탈출 코드가 있으면 2분할 미로 보드 확인
if (ESCAPE_CODE) {
  await page.goto(`${BASE}/broadcast?channel=escape&code=${ESCAPE_CODE}&t=${Date.now()}`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(7000);
  const t = await page.locator("body").innerText();
  steps.push({ step: "escape-board", hasSplit: t.includes("SPLIT A") && t.includes("SPLIT B"), hasRank: t.includes("실시간 순위") });
  await page.screenshot({ path: `${OUT}/battlelingo-broadcast-v2.png` });
  await page.screenshot({ path: `${OUT}/battlelingo-broadcast-v2-escape.png` });
}

if (ROOM_CODE) {
  await page.goto(`${BASE}/broadcast?channel=practice&code=${ROOM_CODE}&t=${Date.now()}`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(7000);
  const t = await page.locator("body").innerText();
  steps.push({ step: "practice-board", hasRed: t.includes("RED"), hasCode: t.includes(ROOM_CODE), live: t.includes("LIVE") });
  await page.screenshot({ path: `${OUT}/battlelingo-broadcast-v2-practice.png` });
}

// 2) 모바일
const mob = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "ko-KR", timezoneId: "Asia/Seoul", isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const mp = await mob.newPage();
watch(mp, "mobile");
await mp.goto(`${BASE}/broadcast?t=${Date.now()}`, { waitUntil: "domcontentloaded" });
await mp.waitForTimeout(5000);
await mp.screenshot({ path: `${OUT}/battlelingo-broadcast-v2-mobile-list.png` });
const mt = await mp.locator("body").innerText();
steps.push({ step: "mobile", tabs: ["통합", "대회 경기", "방탈출 대회", "연습경기"].every((label) => mt.includes(label)) });
const firstCard = mp.locator("main button").filter({ hasText: /CODE|LIVE|종료|대기/ }).first();
if (await firstCard.count()) {
  await firstCard.click({ force: true }).catch(() => {});
  await mp.waitForTimeout(3500);
}
await mp.screenshot({ path: `${OUT}/battlelingo-broadcast-v2-mobile.png` });

console.log(JSON.stringify({ steps, errors: errors.slice(0, 12) }, null, 1));
await browser.close();
