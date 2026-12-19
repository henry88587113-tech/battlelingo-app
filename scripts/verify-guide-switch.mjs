// 보조 확인 — 화면에 따라 안내가 바뀌는지(관리자 탭별 · 방탈출 주최자)
//   node verify-guide-switch.mjs   (BL_BASE / OUT)
import { chromium } from "playwright";

const BL = (process.env.BL_BASE || "").replace(/\/$/, "");
const OUT = process.env.OUT || "/workspace/battlelingo-app/captures-usage-guide";
const report = [];
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });

async function titleFor(url, { admin = false, testId = "admin-usage-guide" } = {}) {
  const page = await ctx.newPage();
  if (admin) {
    await page.addInitScript(() => {
      try {
        localStorage.setItem(
          "bl.session.v1",
          JSON.stringify({ token: "bl.tok.qa", userId: "u_qa_admin", email: (process.env.BATTLELINGO_ADMIN_EMAIL || ""), role: "admin", full_name: "QA" }),
        );
      } catch {}
    });
  }
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4000);
  const button = page.locator(`[data-testid="${testId}"]`).first();
  const count = await button.count();
  if (!count) {
    await page.close();
    return { url, ok: false, title: "", guide: "" };
  }
  const guide = await button.getAttribute("data-guide");
  await button.click({ timeout: 5000 }).catch(async () => button.dispatchEvent("click"));
  await page.waitForTimeout(450);
  const title = (await page.locator('[data-testid="usage-guide-dialog"] h2').first().innerText().catch(() => "")).trim();
  const shot = `${OUT}/switch-${url.split("/").slice(-1)[0] || "root"}.png`;
  await page.screenshot({ path: shot });
  await page.close();
  return { url, ok: true, title, guide, shot };
}

const rows = [];
rows.push(await titleFor(`${BL}/escape/manage`, { testId: "escape-usage-guide" }));
rows.push(await titleFor(`${BL}/admin/control`, { admin: true }));
rows.push(await titleFor(`${BL}/admin/rental`, { admin: true }));
rows.push(await titleFor(`${BL}/admin/questions`, { admin: true }));
rows.push(await titleFor(`${BL}/admin/stats`, { admin: true }));

for (const row of rows) {
  report.push(row);
  console.log(`${row.ok ? "PASS" : "FAIL"} · ${row.url} → [${row.guide}] ${row.title}`);
}
const expected = ["escape-manage", "admin-control", "admin-rental", "admin-questions", "admin-stats"];
const got = rows.map((r) => r.guide);
const allOk = expected.every((id, i) => got[i] === id);
console.log(allOk ? "\n✅ 탭·화면별로 안내가 바뀐다" : `\n❌ 안내 매핑 불일치: ${got.join(", ")}`);
if (!allOk) process.exitCode = 1;
await browser.close();
