// 2026-12-24 뮤즈 FAIL #1 재현 — /broadcast?code=RN2Z7U 를 신선한 비로그인 컨텍스트로 여러 뷰포트에서.
import { chromium } from "playwright";
import fs from "node:fs";

const URL0 = process.env.TARGET || "https://battlelingo.com/broadcast?code=RN2Z7U";
const OUT = process.env.OUT || "/workspace/battlelingo-app/captures-muse-fix2";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const report = [];

async function run(label, viewport, opts = {}) {
  const ctx = await browser.newContext({
    viewport,
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
    serviceWorkers: opts.sw ?? "allow",
    isMobile: viewport.width < 600,
    hasTouch: viewport.width < 600,
  });
  const page = await ctx.newPage();
  const logs = [];
  page.on("console", (m) => logs.push(`[${m.type()}] ${m.text().slice(0, 200)}`));
  page.on("pageerror", (e) => logs.push(`[pageerror] ${String(e.message).slice(0, 200)}`));
  const bad = [];
  page.on("response", (r) => {
    if (r.status() >= 400) bad.push(`${r.status()} ${r.url().slice(0, 140)}`);
  });
  await page.goto(URL0, { waitUntil: "domcontentloaded" });
  const snaps = [];
  for (const ms of [1500, 3000, 6000, 9000]) {
    await page.waitForTimeout(ms === 1500 ? 1500 : ms - snaps.at(-1)?.ms || 1500);
    const text = await page.locator("body").innerText().catch(() => "");
    snaps.push({
      ms,
      url: page.url(),
      has490: text.includes("490"),
      has240: text.includes("240"),
      hasWin: text.includes("한국어 1팀 승리") || text.includes("1팀 승리"),
      has5game: /5게임|릴레이|게임 5|5판/.test(text),
      hasHubList: text.includes("대회 경기") && text.includes("연습경기"),
      hasTabs: text.includes("통합"),
      hasBoardNote: text.includes("경기 정보를 불러오는 중") || text.includes("방 정보를 불러오는 중"),
      hasMatchRoomTitle: text.includes("매치룸 RN2Z7U") || text.includes("한국어 1팀"),
      selectedRoomCard: text.includes("직접 선택한 방"),
      textSample: text.slice(0, 300).replace(/\n+/g, " | "),
    });
  }
  await page.screenshot({ path: `${OUT}/${label}.png` });
  const res = { label, viewport, snaps, bad: bad.slice(0, 8), logs: logs.filter((l) => l.includes("error") || l.includes("Error")).slice(0, 8) };
  report.push(res);
  console.log(JSON.stringify(res, null, 1));
  await ctx.close();
}

await run("before-desktop-1280", { width: 1280, height: 720 });
await run("before-desktop-1440", { width: 1440, height: 900 });
await run("before-mobile-390", { width: 390, height: 844 });
await browser.close();
fs.writeFileSync(`${OUT}/repro-report.json`, JSON.stringify(report, null, 2));
