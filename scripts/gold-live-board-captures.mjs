import { chromium } from "playwright";

const BASE = "https://henry88587113-tech.github.io";
const OUT = "/workspace/battlelingo/captures";
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror ${e.message.slice(0, 240)}`));
page.on("console", (m) => {
  if (m.type() === "error" && !m.text().includes("404")) errors.push(`console ${m.text().slice(0, 240)}`);
});

await page.goto(`${BASE}/battlelingo-app/broadcast?channel=tournament`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(13000);
await page.getByRole("button", { name: /풀스크린 송출/ }).click();
await page.waitForTimeout(2000);
await page.screenshot({ path: `${OUT}/battlelingo-broadcast-gold-live.png` });
console.log("momentum", await page.evaluate(() => {
  const bar = Array.from(document.querySelectorAll(".bt-gold")).find((el) => el.textContent.includes("MOMENTUM"));
  return bar ? bar.textContent.replace(/\s+/g, " ").trim().slice(0, 60) : "";
}));

async function pickLang(re) {
  await page.getByRole("button", { name: "중계 자막 언어 선택" }).click();
  await page.waitForTimeout(350);
  await page.getByRole("button", { name: re }).first().click();
  await page.waitForTimeout(420);
}

await pickLang(/^한국어/);
await pickLang(/^English/);
await page.screenshot({ path: `${OUT}/battlelingo-broadcast-gold-en-ticker.png` });
console.log("EN", await page.evaluate(() => document.querySelector(".bt-marquee-mask span")?.textContent?.slice(0, 160) || ""));

await pickLang(/^日本語/);
await page.screenshot({ path: `${OUT}/battlelingo-broadcast-gold-ja-ticker.png` });
console.log("JA", await page.evaluate(() => document.querySelector(".bt-marquee-mask span")?.textContent?.slice(0, 160) || ""));

await pickLang(/^한국어/);
await page.screenshot({ path: `${OUT}/battlelingo-broadcast-gold-live.png` });

await page.keyboard.press("Escape");
await page.waitForTimeout(800);
console.log("backToHub", await page.getByRole("button", { name: /풀스크린 송출/ }).isVisible());
console.log("errors", JSON.stringify(errors.slice(0, 8), null, 1));
await browser.close();
