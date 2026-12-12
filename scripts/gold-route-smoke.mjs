import { chromium } from "playwright";

const BASE = "https://henry88587113-tech.github.io";
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`${page.url()} :: ${e.message.slice(0, 160)}`));
page.on("console", (m) => {
  if (m.type() === "error" && !m.text().includes("404")) errors.push(`${page.url()} :: ${m.text().slice(0, 160)}`);
});

const routes = ["/", "/broadcast", "/rooms", "/escape", "/escape/practice", "/rankings", "/tournaments", "/faq"];
for (const route of routes) {
  await page.goto(`${BASE}/battlelingo-app${route}`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3500);
  const text = (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 60);
  console.log(route, "→", text);
}
console.log("errors", JSON.stringify(errors.slice(0, 10), null, 1));
await browser.close();
