import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1280, height: 950 } });
await p.goto("http://127.0.0.1:8155/korean-battle/fill-blank?level=beginner", { waitUntil: "domcontentloaded" });
await p.waitForTimeout(4500);
console.log("URL:", p.url());
console.log((await p.evaluate(() => document.body.innerText)).slice(0, 900));
await p.screenshot({ path: "/workspace/work/bl-r2/captures-muse1216/dbg-fillblank.png" });
await b.close();
