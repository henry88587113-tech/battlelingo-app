import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1280, height: 950 } });
p.on("pageerror", (e) => console.log("PAGEERROR:", e.message.slice(0, 400)));
p.on("console", (m) => { if (m.type() === "error") console.log("CONSOLE:", m.text().slice(0, 400)); });
await p.goto("http://127.0.0.1:8157/battlelingo-app/korean-battle/fill-blank?level=beginner", { waitUntil: "domcontentloaded" });
await p.waitForTimeout(6000);
console.log("TEXT:", (await p.evaluate(() => document.body.innerText)).slice(0, 600));
await b.close();
