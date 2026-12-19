// ❓ 사용법 팝업 검증 (배틀링고 · 영고 공용)
//
//   BL_BASE=http://127.0.0.1:8155/battlelingo-app SYG_BASE=http://127.0.0.1:8156 \
//     node scripts/verify-usage-guide.mjs
//   BL_BASE=https://henry88587113-tech.github.io/battlelingo-app \
//   SYG_BASE=https://henry88587113-tech.github.io/speak-young-go \
//     node scripts/verify-usage-guide.mjs   (라이브)
//
// 확인하는 것
//   1) 화면 위 [❓ 사용법] 버튼이 있다
//   2) 누르면 팝업이 열리고 제목·3단계 이상·카톡 문구가 글자 깨짐 없이 보인다
//   3) [문구 복사]를 누르면 클립보드에 안내문이 그대로 들어간다
//   4) ✕·Esc 로 닫힌다
// 결과: captures/<site>/<name>.png + report-usage.json
import { chromium } from "playwright";
import fs from "node:fs";

const BL = (process.env.BL_BASE || "").replace(/\/$/, "");
const SYG = (process.env.SYG_BASE || "").replace(/\/$/, "");
const OUT = process.env.OUT || "/workspace/battlelingo-app/captures-usage-guide";
fs.mkdirSync(OUT, { recursive: true });

const report = { bl: BL, syg: SYG, checks: [], failures: [], consoleErrors: [] };
const check = (name, ok, detail = "") => {
  report.checks.push({ name, ok, detail });
  if (!ok) report.failures.push(`${name}${detail ? ` — ${detail}` : ""}`);
  console.log(`${ok ? "PASS" : "FAIL"} · ${name}${detail ? ` · ${detail}` : ""}`);
};

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  locale: "ko-KR",
  timezoneId: "Asia/Seoul",
  permissions: ["clipboard-read", "clipboard-write"],
});
await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);

const KO = /[가-힣]/;
const BAD = /[\uFFFD\u0000]/;

async function verifyPage({ site, url, testId, name, waitText, prepare }) {
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message.slice(0, 160)}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/favicon|Failed to load resource|PERMISSION|net::ERR|Firebase|401|Failed to fetch/i.test(m.text())) {
      errors.push(`console: ${m.text().slice(0, 160)}`);
    }
  });

  // 로그인·데모 역할은 첫 화면이 그려지기 전에 정해 두어야 한다(init script 는 다음 이동부터 적용).
  if (prepare) await prepare(page);
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4200);

  const button = page.locator(`[data-testid="${testId}"]`).first();
  const buttonCount = await button.count();
  check(`[${site}] ${name} — [❓ 사용법] 버튼이 보인다`, buttonCount > 0, buttonCount ? "" : "버튼 없음");
  if (!buttonCount) {
    await page.screenshot({ path: `${OUT}/${site}-${name}-missing.png` });
    await page.close();
    return;
  }

  // 헤더가 sticky 라서 스크롤 위치에 따라 버튼이 가려질 수 있다 — 맨 위로 올린 뒤 누른다.
  await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
  await page.waitForTimeout(150);
  const clickButton = async () => {
    try {
      await button.click({ timeout: 4000 });
    } catch {
      await button.dispatchEvent("click");
    }
    await page.waitForTimeout(500);
  };
  await clickButton();

  const dialog = page.locator('[data-testid="usage-guide-dialog"]').first();
  const open = (await dialog.count()) > 0;
  check(`[${site}] ${name} — 팝업이 열린다`, open);
  if (!open) {
    await page.screenshot({ path: `${OUT}/${site}-${name}-notopen.png` });
    await page.close();
    return;
  }

  const title = (await dialog.locator("h2").first().innerText().catch(() => "")).trim();
  const steps = await dialog.locator("ol > li").count();
  const kakao = (await dialog.locator('[data-testid="usage-guide-kakao"]').first().innerText().catch(() => "")).trim();
  const dialogText = await dialog.innerText().catch(() => "");

  check(`[${site}] ${name} — 제목이 한글로 나온다`, Boolean(title) && KO.test(title) && !BAD.test(title), title);
  check(`[${site}] ${name} — 단계가 3개 이상이다`, steps >= 3, `${steps}단계`);
  check(`[${site}] ${name} — 카톡 안내문이 있다`, kakao.length > 20 && KO.test(kakao), `${kakao.length}자`);
  check(`[${site}] ${name} — 글자 깨짐(□·제어문자)이 없다`, !BAD.test(dialogText), BAD.test(dialogText) ? "깨진 글자 발견" : "");

  await page.screenshot({ path: `${OUT}/${site}-${name}.png` });

  // [문구 복사] → 클립보드 확인
  const copyBtn = dialog.locator('[data-testid="usage-guide-copy"]').first();
  if (await copyBtn.count()) {
    await copyBtn.click();
    await page.waitForTimeout(450);
    const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ""));
    const copiedLabel = (await copyBtn.innerText().catch(() => "")).trim();
    check(
      `[${site}] ${name} — [문구 복사]가 안내문을 클립보드에 넣는다`,
      clip.trim() === kakao.trim() && /복사/.test(copiedLabel),
      `clipboard ${clip.length}자 / 버튼 "${copiedLabel}"`,
    );
  } else {
    check(`[${site}] ${name} — [문구 복사] 버튼이 있다`, false);
  }

  // ✕ 로 닫기
  await dialog.locator('[data-testid="usage-guide-close"]').first().click();
  await page.waitForTimeout(300);
  check(`[${site}] ${name} — ✕ 로 닫힌다`, (await page.locator('[data-testid="usage-guide-dialog"]').count()) === 0);

  // Esc 로 닫기
  await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
  await page.waitForTimeout(150);
  await clickButton();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  check(`[${site}] ${name} — Esc 로 닫힌다`, (await page.locator('[data-testid="usage-guide-dialog"]').count()) === 0);

  if (errors.length) report.consoleErrors.push({ site, name, errors });
  check(`[${site}] ${name} — 콘솔 오류 없음`, errors.length === 0, errors.slice(0, 2).join(" | "));
  await page.close();
}

if (BL) {
  // 관리자 화면은 로그인이 필요하다 — 로컬 빌드에서는 이 브라우저 안의 세션만 흉내 낸다(서버·실데이터 무관).
  const blAdmin = async (page) => {
    await page.addInitScript(() => {
      try {
        localStorage.setItem(
          "bl.session.v1",
          JSON.stringify({ token: "bl.tok.qa", userId: "u_qa_admin", email: (process.env.BATTLELINGO_ADMIN_EMAIL || ""), role: "admin", full_name: "QA" }),
        );
      } catch {}
    });
  };
  await verifyPage({ site: "battlelingo", url: `${BL}/teacher-bank`, testId: "teacher-usage-guide", name: "teacher-bank" });
  await verifyPage({ site: "battlelingo", url: `${BL}/escape`, testId: "escape-usage-guide", name: "escape" });
  await verifyPage({ site: "battlelingo", url: `${BL}/rental`, testId: "rental-usage-guide", name: "rental" });
  if (process.env.SKIP_BL_ADMIN !== "1") {
    await verifyPage({ site: "battlelingo", url: `${BL}/admin`, testId: "admin-usage-guide", name: "admin", prepare: blAdmin });
  }
  // 화면 어디서나 있는 헤더 [❓] — 지금 화면에 맞는 안내가 뜨는지
  await verifyPage({ site: "battlelingo", url: `${BL}/`, testId: "shell-usage-guide", name: "shell-home" });
}

if (SYG) {
  const asAdmin = async (page) => {
    await page.addInitScript(() => {
      try {
        localStorage.setItem("younggo_demo_role_v3", "admin");
      } catch {}
    });
  };
  await verifyPage({ site: "younggo", url: `${SYG}/#/admin`, testId: "admin-usage-guide", name: "admin", prepare: asAdmin });
  await verifyPage({ site: "younggo", url: `${SYG}/#/games`, testId: "games-usage-guide", name: "games" });
  await verifyPage({ site: "younggo", url: `${SYG}/#/wrong-notebook`, testId: "wrong-usage-guide", name: "wrong-notebook" });
  await verifyPage({ site: "younggo", url: `${SYG}/#/escape`, testId: "escape-usage-guide", name: "escape" });
}

fs.writeFileSync(`${OUT}/report-usage.json`, JSON.stringify(report, null, 2));
console.log(`\n총 ${report.checks.length}건 · 실패 ${report.failures.length}건`);
if (report.failures.length) {
  console.log("실패 목록:\n" + report.failures.map((f) => ` - ${f}`).join("\n"));
  process.exitCode = 1;
}
await browser.close();
