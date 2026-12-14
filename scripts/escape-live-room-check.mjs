// 방탈출 방 만들기 → 시작 → 참가자 이동 라이브 검증 (Playwright)
//  - 방장 화면: 방 만들기 → 대기실 상단 🚀 게임 시작 → 3·2·1 → 내 미로 정상 표시(검은 화면 아님)
//  - 참가자: 닉네임 입력 → 이동(문에 막히면 미션을 풀고 통과) → 좌표 변화
//  - 캔버스 깜박임 0회(4초간 canvas.width 재설정 0회)
//  중계 화면 검증은 escape-cast-check.mjs 가 따로 담당한다.

import { chromium } from "playwright";
import fs from "node:fs";

const BASE = (process.env.BASE || "https://henry88587113-tech.github.io/battlelingo-app").replace(/\/$/, "");
const OUT = process.env.OUT || "/workspace/work/battlelingo-app/captures-live-room";
fs.mkdirSync(OUT, { recursive: true });

const errors = [];
const info = [];
const report = { base: BASE, checks: [], failures: [], roomCode: "" };
const spaDocs = new Set();
// 지금 떠 있는 미션을 정답으로 푼다(보스 미션이면 1문제만).
const solveVisibleMission = async (page) => {
  const quiz = page.locator("[data-escape-quiz]").first();
  if (!(await quiz.count())) return false;
  const doorId = await quiz.getAttribute("data-escape-quiz");
  const kind = await quiz.getAttribute("data-mission-kind");
  const target = (await page.evaluate(() => window.__escapeTest?.doors || [])).find((door) => door.id === doorId);
  const step = target?.steps?.[Number(await quiz.getAttribute("data-mission-index")) || 0];
  if (!step) return false;
  if (step.kind === "choice") {
    const values = await page.locator("[data-choice]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-choice")));
    const index = values.indexOf(step.answer);
    if (index < 0) return false;
    await page.locator("[data-choice]").nth(index).click();
  } else if (step.kind === "typing") {
    await page.locator("[data-typing-input]").fill(step.answer);
    await page.locator("[data-typing-submit]").click();
  } else {
    const chips = page.locator("[data-token]");
    const texts = await chips.evaluateAll((nodes) => nodes.map((node) => node.innerText.trim()));
    const used = new Set();
    for (const token of step.tokens) {
      const index = texts.findIndex((text, at) => text === token && !used.has(at));
      used.add(index);
      await chips.nth(index).click();
      await page.waitForTimeout(70);
    }
    await page.locator("[data-order-submit]").click();
  }
  await page.waitForTimeout(900);
  return true;
};

const watchCanvasResets = async (page, selector) => {
  return page.evaluate((sel) => {
    const canvas = document.querySelector(sel);
    if (!canvas) return false;
    window.__canvasResets = 0;
    const observer = new MutationObserver((records) => {
      records.forEach((record) => {
        if (record.attributeName === "width") window.__canvasResets += 1;
      });
    });
    observer.observe(canvas, { attributes: true, attributeFilter: ["width"] });
    window.__canvasObserver = observer;
    return true;
  }, selector);
};

const check = (name, ok, detail = "") => {
  report.checks.push({ name, ok, detail });
  if (!ok) report.failures.push(`${name}${detail ? ` — ${detail}` : ""}`);
  console.log(`${ok ? "PASS" : "FAIL"} · ${name}${detail ? ` · ${detail}` : ""}`);
};

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROME_PATH || undefined });

async function newPage(viewport, tag) {
  const ctx = await browser.newContext({ viewport, locale: "ko-KR", timezoneId: "Asia/Seoul" });
  const page = await ctx.newPage();
  page.on("pageerror", (error) => errors.push(`[${tag}] pageerror: ${error.message.slice(0, 200)}`));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const where = m.location?.()?.url || "";
    if (spaDocs.has(where)) return;
    if (/Failed to load resource/.test(m.text()) && !where) return;
    errors.push(`[${tag}] console: ${m.text().slice(0, 200)} @ ${where}`);
  });
  page.on("response", (r) => {
    if (r.status() < 400) return;
    if (r.request().resourceType() === "document" && r.status() === 404) {
      spaDocs.add(r.url());
      return;
    }
    errors.push(`[${tag}] http ${r.status()}: ${r.url().slice(0, 180)}`);
  });
  return page;
}

const closeNotices = async (page) => {
  await page.locator('button[aria-label*="Close notifications"], button[aria-label*="알림"]').first().click({ timeout: 1500 }).catch(() => {});
  await page.keyboard.press("Escape").catch(() => {});
  // 팝오버 바깥을 눌러 닫는다 — 화면 맨 위 제목(링크/버튼 아님)을 눌러 오작동을 막는다.
  await page.locator("h1").first().click({ force: true, timeout: 1200 }).catch(() => {});
  await page.waitForTimeout(300);
};

// 시작 CTA — 오픈 팝오버/스티키 헤더가 가로채도 키보드로 누를 수 있게.
const clickCta = async (page, locator) => {
  await locator.scrollIntoViewIfNeeded().catch(() => {});
  await page.waitForTimeout(250);
  try {
    await locator.click({ timeout: 4000 });
  } catch {
    await locator.focus().catch(() => {});
    await page.keyboard.press("Enter").catch(() => {});
  }
};

/* ───────────────────── 1. 방장: 방 만들기 ───────────────────── */
const host = await newPage({ width: 1440, height: 960 }, "host");
await host.goto(`${BASE}/escape`, { waitUntil: "domcontentloaded" });
await host.waitForTimeout(3000);
await closeNotices(host);
const createBtn = host.getByRole("button", { name: /방 만들기|Create Room/ }).first();
if (!(await createBtn.count().catch(() => 0))) {
  await host.reload({ waitUntil: "domcontentloaded" });
  await host.waitForTimeout(4000);
  await closeNotices(host);
}
await createBtn.click();
await host.waitForTimeout(1200);
const nameInput = host.locator('input[placeholder*="방탈출"]').first();
await nameInput.fill(`중계 검증 ${new Date().toISOString().slice(11, 19)}`);
await host.getByRole("button", { name: /방 만들고 대기실 열기|Open room/ }).first().click();
await host.waitForURL(/\/escape\/room\/[A-Z0-9]+/, { timeout: 20000 }).catch(() => {});
await host.waitForTimeout(3000);
const code = (host.url().match(/escape\/room\/([A-Z0-9]+)/) || [])[1] || "";
report.roomCode = code;
check("방장: 방 생성 후 대기실 진입", Boolean(code), host.url());

const startCta = host.getByRole("button", { name: /게임 시작|Start/ }).first();
check("방장: 대기실 상단 🚀 게임 시작 버튼 표시", (await startCta.count()) > 0);
await host.screenshot({ path: `${OUT}/01-host-waiting.png` });

/* ───────────────────── 2. 참가자: 입장 + 닉네임 ───────────────────── */
const player = await newPage({ width: 430, height: 900 }, "player");
await player.goto(`${BASE}/escape/room/${code}?e2e=1`, { waitUntil: "domcontentloaded" });
await player.waitForTimeout(4000);
const nickInput = player.locator('input[placeholder="예: 민지"]').first();
const nickCount = await nickInput.count();
if (nickCount) {
  await nickInput.fill("테스트선수");
  await nickInput.press("Enter");
  await player.waitForTimeout(2600);
  await nickInput.blur().catch(() => {});
  await player.waitForTimeout(900);
}
// 명단 반영은 DB 왕복이 있어 잠시 걸릴 수 있다 — 최대 15초 기다린다.
const nickApplied = await player
  .waitForFunction(() => (document.body.innerText || "").includes("테스트선수"), null, { timeout: 15000 })
  .then(() => true)
  .catch(() => false);
check("참가자: 닉네임이 명단에 반영", nickApplied, `nickInput=${nickCount}`);
await player.screenshot({ path: `${OUT}/02-player-waiting.png` });

/* ───────────────────── 3. 방장 시작 → 둘 다 미로 ───────────────────── */
await clickCta(host, startCta);
await host.waitForTimeout(7000);
const hostArena = await host.locator("[data-escape-arena] canvas").first().getAttribute("data-player-name").catch(() => null);
check("방장: 시작 후 내 미로 캔버스 표시(검은 화면 아님)", Boolean(hostArena), `playerName=${hostArena}`);
await host.screenshot({ path: `${OUT}/03-host-maze.png` });

// 참가자 화면: 미로가 떠야 위치를 보낼 수 있다.
await player.waitForFunction(() => Boolean(document.querySelector("[data-escape-arena] canvas")), null, { timeout: 20000 }).catch(() => {});
await player.waitForTimeout(1500);
const playerCanvas = player.locator("[data-escape-arena] canvas").first();
const playerNameOnCanvas = await playerCanvas.getAttribute("data-player-name").catch(() => null);
const pos0 = await playerCanvas.getAttribute("data-player-pos").catch(() => null);
check("참가자: 미로 캔버스 + 닉네임 라벨", Boolean(playerNameOnCanvas) && Boolean(pos0), `name=${playerNameOnCanvas} pos=${pos0}`);
await player.screenshot({ path: `${OUT}/04-player-maze.png` });

/* ───────────────────── 4. 이동 → 위치 변경 ───────────────────── */
// 키보드 입력이 닉네임 입력창에 잡히지 않게 포커스를 미로로 옮긴다.
await player.locator("[data-escape-arena]").first().click({ position: { x: 30, y: 30 } }).catch(() => {});
await player.waitForTimeout(300);
const doors = await player.evaluate(() => window.__escapeTest?.doors || []);
// 실제 학생처럼 키를 누르고 있는다(짧은 press 는 프레임 사이에 묻힐 수 있다).
const press = async (key, times = 4) => {
  for (let i = 0; i < times; i += 1) {
    await player.keyboard.down(key);
    await player.waitForTimeout(650);
    await player.keyboard.up(key);
    await player.waitForTimeout(150);
  }
};
// 문에 닿으면 미션 창이 뜬다 — 닫고 계속 움직여 좌표가 실제로 바뀌는지 본다.
for (const key of ["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft", "ArrowRight", "ArrowDown", "ArrowRight", "ArrowUp"]) {
  await press(key, 3);
  // 문 앞이면 미션을 풀어 문을 열고 들어간다(그 자체로 한 칸 이동).
  if (await player.locator("[data-escape-quiz]").count()) await solveVisibleMission(player);
  const now = await playerCanvas.getAttribute("data-player-pos");
  if (now && now !== pos0) break;
}
const pos1 = await playerCanvas.getAttribute("data-player-pos");
const moveDebug = await player.evaluate(() => ({
  state: window.__escapeTest?.state?.(),
  debug: window.__escapeTest?.debug?.(),
  quiz: Boolean(document.querySelector("[data-escape-quiz]")),
}));
check(
  "참가자: 키보드로 실제 이동(좌표 변화)",
  Boolean(pos1) && pos1 !== pos0,
  `${pos0} → ${pos1} · ${JSON.stringify(moveDebug).slice(0, 300)}`,
);
await watchCanvasResets(player, "[data-escape-arena] canvas");
await player.waitForTimeout(4000);
const playerResets = await player.evaluate(() => window.__canvasResets);
check("참가자: 미로 캔버스 깜박임 없음(4초간 재초기화 0회)", playerResets === 0, `resets=${playerResets}`);

/* ───────────────────── 7. 정리 — 방 닫기 ───────────────────── */
const hostAgain = await host.context().newPage();
await hostAgain.goto(`${BASE}/escape/room/${code}`, { waitUntil: "domcontentloaded" }).catch(() => {});
await hostAgain.waitForTimeout(4000);
const closeBtn = hostAgain.getByRole("button", { name: /방 닫기/ }).first();
if (await closeBtn.count()) {
  await closeBtn.click().catch(() => {});
  await hostAgain.waitForTimeout(1200);
}

check("콘솔 에러 0건", errors.length === 0, errors.slice(0, 3).join(" | "));
report.consoleErrors = errors;
report.info = info;
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
await browser.close();
console.log(`\n${report.failures.length ? "실패" : "전체 통과"} · checks=${report.checks.length} · room=${code} · consoleErrors=${errors.length}`);
process.exitCode = report.failures.length ? 1 : 0;
