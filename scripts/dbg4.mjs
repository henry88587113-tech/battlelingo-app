import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
const p = await ctx.newPage();
p.on("pageerror", (e) => console.log("PAGEERROR:", e.message.slice(0, 300)));
p.on("console", (m) => { if (m.type() === "error") console.log("CONSOLE:", m.text().slice(0, 300)); });
p.on("crash", () => console.log("CRASH EVENT"));
await p.goto("http://127.0.0.1:8157/battlelingo-app/broadcast", { waitUntil: "domcontentloaded" });
for (let i = 0; i < 6; i += 1) {
  await p.waitForTimeout(1000);
  try {
    const t = await p.evaluate(() => document.body.innerText.length);
    console.log("alive", i, "textlen", t);
  } catch (e) { console.log("evaluate failed", i, e.message.slice(0, 80)); break; }
}
await b.close();
