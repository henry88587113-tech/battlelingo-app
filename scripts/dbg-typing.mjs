import { chromium } from "playwright";
const BASE = "https://henry88587113-tech.github.io/battlelingo-app";
const b = await chromium.launch({ args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1280, height: 950 } });
await p.goto(`${BASE}/korean-battle/typing?level=beginner`, { waitUntil: "domcontentloaded" });
await p.waitForTimeout(4000);
const s1 = await p.evaluate(() => {
  const key = Object.keys(localStorage).find((k) => k.startsWith("bl.solo.session.v1.") && k.includes(":typing:"));
  return { key, value: key ? JSON.parse(localStorage.getItem(key)) : null };
});
console.log("saved:", s1.key, "index=", s1.value?.index, "ids=", s1.value?.ids?.length, "timeLeft=", s1.value?.timeLeft);
await p.evaluate(({ key, value }) => {
  localStorage.setItem(key, JSON.stringify({ ...value, index: 2, score: 20, timeLeft: 33, stats: { score: 20, correct: 2, submitted: 2 } }));
}, s1);
await p.reload({ waitUntil: "domcontentloaded" });
await p.waitForTimeout(4000);
const after = await p.evaluate(() => ({
  q: document.body.innerText.match(/Q\s*(\d+)/)?.[1] || "",
  time: document.body.innerText.match(/(\d+)\s*s\b/)?.[1] || document.body.innerText.match(/TIME\D{0,4}(\d+)/i)?.[1] || "",
  text: document.body.innerText.replace(/\n+/g, " ").slice(0, 220),
}));
console.log("after:", JSON.stringify(after).slice(0, 400));
await b.close();
