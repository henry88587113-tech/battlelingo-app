import { chromium } from "playwright";
const BASE = process.env.BASE || "http://127.0.0.1:8125";
const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  locale: "ko-KR",
  permissions: ["notifications"],
});
const page = await ctx.newPage();
const errs = [];
page.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 200)); });
page.on("pageerror", (e) => errs.push("pageerror " + e.message.slice(0, 200)));

await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3500);
await page.fill("#login-email", (process.env.BATTLELINGO_ADMIN_EMAIL || ""));
await page.fill("#login-password", (process.env.BATTLELINGO_ADMIN_PASSWORD || ""));
await page.click('button[type="submit"]');
await page.waitForTimeout(5000);

await page.click('button[aria-label="공지 알림"]');
await page.waitForTimeout(1200);
await page.screenshot({ path: "/workspace/battlelingo-app/captures-flow/bell.png" });

const toggle = page.getByRole("button", { name: "켜기" });
await toggle.click();
await page.waitForTimeout(6000);
const note = await page.locator("text=이 기기에서 알림을 받습니다.").count().catch(() => 0);
const note2 = await page.locator("text=FCM 구독까지 등록했습니다.").count().catch(() => 0);
const note3 = await page.locator("text=알림 권한이 허용되지 않았습니다").count().catch(() => 0);
await page.screenshot({ path: "/workspace/battlelingo-app/captures-flow/bell-after.png" });
const testBtn = page.getByRole("button", { name: "테스트 발송" });
let testNote = "";
if (await testBtn.isEnabled().catch(() => false)) {
  await testBtn.click();
  await page.waitForTimeout(3000);
  testNote = (await page.locator("text=테스트 알림을 보냈습니다.").count()) ? "sent" : "no";
}
const body = await page.locator("body").innerText();
console.log(JSON.stringify({ note, note2, note3, testNote, perms: await page.evaluate(() => Notification.permission), errs: [...new Set(errs)].slice(0, 8), bell: body.includes("게임 시작·공지 푸시") }, null, 2));
await browser.close();
