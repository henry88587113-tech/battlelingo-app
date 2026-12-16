import { chromium } from "playwright";
const BASE = (process.env.BASE || "https://henry88587113-tech.github.io/battlelingo-app").replace(/\/$/, "");
const b = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const p = await ctx.newPage();
p.on("pageerror", (e) => console.log("pageerror:", e.message.slice(0, 200)));
await p.goto(`${BASE}/escape?e2e=1`, { waitUntil: "domcontentloaded" });
await p.waitForTimeout(4000);
await p.getByText("방 만들기", { exact: false }).first().click();
await p.waitForTimeout(2500);
console.log("url", p.url());
const info = await p.evaluate(() => ({
  testids: [...document.querySelectorAll("[data-testid]")].map((el) => el.dataset.testid).slice(0, 40),
  inputs: [...document.querySelectorAll("input,select")].map((el) => ({ tag: el.tagName, type: el.type, ph: el.placeholder, id: el.id, name: el.name })),
  buttons: [...document.querySelectorAll("button")].map((el) => (el.innerText || "").trim()).filter(Boolean).slice(0, 30),
}));
console.log(JSON.stringify(info, null, 1));
await p.screenshot({ path: "/workspace/work/bl-r2/captures-recheck2-live/debug-room.png", fullPage: true });
await b.close();
