import { chromium } from "playwright";
const BASE = "https://henry88587113-tech.github.io/battlelingo-app";
const b = await chromium.launch({ args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1280, height: 950 } });
await p.goto(`${BASE}/korean-battle/typing?level=beginner`, { waitUntil: "domcontentloaded" });
await p.waitForTimeout(4000);
const input = p.locator("input:visible").first();
await input.fill("test");
await input.press("Enter");
await p.waitForTimeout(1600);
const mid = await p.evaluate(() => {
  const key = Object.keys(localStorage).find((k) => k.startsWith("bl.solo.session.v1.") && k.includes(":typing:"));
  const v = key ? JSON.parse(localStorage.getItem(key)) : null;
  return { q: document.body.innerText.match(/Q\s*(\d+)/)?.[1], index: v?.index, score: v?.score, timeLeft: v?.timeLeft };
});
await p.reload({ waitUntil: "domcontentloaded" });
await p.waitForTimeout(4000);
const after = await p.evaluate(() => {
  const key = Object.keys(localStorage).find((k) => k.startsWith("bl.solo.session.v1.") && k.includes(":typing:"));
  const v = key ? JSON.parse(localStorage.getItem(key)) : null;
  return { q: document.body.innerText.match(/Q\s*(\d+)/)?.[1], index: v?.index, score: v?.score, scoreHud: document.body.innerText.match(/SCORE\D{0,4}(\d+)/i)?.[1] };
});
console.log("mid:", JSON.stringify(mid), "\nafter:", JSON.stringify(after));
await b.close();
