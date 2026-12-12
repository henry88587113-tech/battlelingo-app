import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE || "http://127.0.0.1:8138";
const URL_PATH = process.env.PATHQ || "/broadcast";
const SHOT = process.env.SHOT || "/workspace/battlelingo-app/captures-broadcast2/shot.png";
fs.mkdirSync(SHOT.split("/").slice(0, -1).join("/"), { recursive: true });

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: Number(process.env.W || 1600), height: Number(process.env.H || 900) }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
await page.goto(`${BASE}/battlelingo-app${URL_PATH}`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(Number(process.env.WAIT || 7000));
await page.screenshot({ path: SHOT });
const text = await page.locator("body").innerText();
console.log("url", page.url());
console.log("text", text.replace(/\n+/g, " | ").slice(0, 400));
console.log("errors", JSON.stringify(errors.slice(0, 8)));
await browser.close();
