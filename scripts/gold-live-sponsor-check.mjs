import { chromium } from "playwright";

const BASE = "https://henry88587113-tech.github.io";
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
await page.goto(`${BASE}/battlelingo-app/broadcast?channel=tournament`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(11000);
await page.getByRole("button", { name: /풀스크린 송출/ }).click();
await page.waitForTimeout(1200);

const read = () =>
  page.evaluate(() => {
    const panel = Array.from(document.querySelectorAll(".bt-gold")).find((el) => el.textContent.includes("OFFICIAL SPONSORS"));
    if (!panel) return null;
    const brand = panel.querySelector("p[data-no-i18n]");
    const pager = panel.textContent.match(/(\d+)\s*\/\s*(\d+)/);
    return { brand: brand?.textContent?.trim() || "", pager: pager ? pager[0].replace(/\s+/g, "") : "" };
  });

const a = await read();
await page.waitForTimeout(8600);
const b = await read();
await page.waitForTimeout(8600);
const c = await read();
console.log("sponsorA", a, "sponsorB", b, "sponsorC", c);

const momentum = await page.evaluate(() => {
  const bar = Array.from(document.querySelectorAll(".bt-gold")).find((el) => el.textContent.includes("MOMENTUM"));
  return bar ? bar.textContent.replace(/\s+/g, " ").trim().slice(0, 80) : "";
});
console.log("momentum", momentum);

// Esc 복귀 확인
await page.keyboard.press("Escape");
await page.waitForTimeout(800);
console.log("backToHub", await page.getByRole("button", { name: /풀스크린 송출/ }).isVisible());
await browser.close();
