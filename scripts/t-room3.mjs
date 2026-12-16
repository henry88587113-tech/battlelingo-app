import { chromium } from "playwright";
const BASE = (process.env.BASE || "https://henry88587113-tech.github.io/battlelingo-app").replace(/\/$/, "");
const b = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 950 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const p = await ctx.newPage();
p.on("pageerror", (e) => console.log("PAGEERROR:", e.stack?.slice(0, 800)));
p.on("console", (m) => { if (m.type() === "error") console.log("CONSOLE:", m.text().slice(0, 300)); });
await p.goto(`${BASE}/escape?e2e=1`, { waitUntil: "domcontentloaded" });
await p.waitForTimeout(3500);
await p.getByText("방 만들기", { exact: false }).first().click();
await p.waitForTimeout(900);
await p.getByText("개인전", { exact: false }).first().click();
await p.getByText("방 만들고 대기실 열기", { exact: false }).first().click();
await p.waitForTimeout(4000);
console.log("url", p.url());
const show = p.getByText("Show Error", { exact: false });
if (await show.count()) {
  await show.first().click().catch(() => {});
  await p.waitForTimeout(600);
}
console.log("err", (await p.evaluate(() => document.body.innerText)).slice(0, 1200));
await b.close();
