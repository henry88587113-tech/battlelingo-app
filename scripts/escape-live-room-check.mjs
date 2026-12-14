// 방탈출 실시간 중계 라이브 검증 (Playwright)
//  - 방장 화면: 방 만들기 → 대기실 상단 🚀 게임 시작 → 3·2·1 → 내 미로 정상 표시
//  - 참가자: 닉네임 입력 → 이동 → 위치가 방 DB로 동기화
//  - 중계 화면(/broadcast?channel=escape&code=): 닉네임 라벨·위치 이동·퀴즈 중·5초 잠금·문 수 반영
//
// 실행: cd /workspace/tools && BASE=https://henry88587113-tech.github.io/battlelingo-app node escape-live-room-check.mjs
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = (process.env.BASE || "https://henry88587113-tech.github.io/battlelingo-app").replace(/\/$/, "");
const OUT = process.env.OUT || "/workspace/work/battlelingo-app/captures-live-room";
fs.mkdirSync(OUT, { recursive: true });

const errors = [];
const info = [];
const report = { base: BASE, checks: [], failures: [], roomCode: "" };
const spaDocs = new Set();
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
  await player.waitForTimeout(1800);
  await nickInput.blur().catch(() => {});
  await player.waitForTimeout(900);
}
const playerBody = await player.locator("body").innerText();
check(
  "참가자: 닉네임이 명단에 반영",
  /테스트선수/.test(playerBody),
  `nickInput=${nickCount} text=${playerBody.replace(/\s+/g, " ").slice(0, 120)}`,
);
await player.screenshot({ path: `${OUT}/02-player-waiting.png` });

/* ───────────────────── 3. 방장 시작 → 둘 다 미로 ───────────────────── */
await clickCta(host, startCta);
await host.waitForTimeout(5200);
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
const press = async (key, times = 4) => {
  for (let i = 0; i < times; i += 1) {
    await player.keyboard.press(key);
    await player.waitForTimeout(240);
  }
};
// 문에 닿으면 미션 창이 뜬다 — 닫고 계속 움직여 좌표가 실제로 바뀌는지 본다.
const clearQuiz = async () => {
  if (await player.locator("[data-escape-quiz]").count()) {
    await player.locator("[data-escape-quiz]").first().press("Escape").catch(() => {});
    await player.waitForTimeout(350);
  }
};
for (const key of ["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft", "ArrowRight", "ArrowDown", "ArrowRight", "ArrowUp"]) {
  await press(key, 2);
  await clearQuiz();
  const now = await playerCanvas.getAttribute("data-player-pos");
  if (now && now !== pos0) break;
}
const pos1 = await playerCanvas.getAttribute("data-player-pos");
check("참가자: 키보드로 실제 이동(좌표 변화)", Boolean(pos1) && pos1 !== pos0, `${pos0} → ${pos1}`);
await watchCanvasResets(player, "[data-escape-arena] canvas");
await player.waitForTimeout(4000);
const playerResets = await player.evaluate(() => window.__canvasResets);
check("참가자: 미로 캔버스 깜박임 없음(4초간 재초기화 0회)", playerResets === 0, `resets=${playerResets}`);

/* ───────────────────── 5. 중계 화면 ───────────────────── */
await player.waitForTimeout(1600); // 위치 동기화(1.2s)
const cast = await newPage({ width: 1600, height: 900 }, "cast");
await cast.goto(`${BASE}/broadcast?channel=escape&code=${code}`, { waitUntil: "domcontentloaded" });
await cast.waitForTimeout(9000);
await closeNotices(cast);
const castCanvas = cast.locator("[data-escape-cast] canvas").first();
// 중계 보드가 방을 읽어 캔버스를 그릴 때까지 기다린다(최대 40초).
await cast
  .waitForFunction(
    () => {
      const canvas = document.querySelector("[data-escape-cast] canvas");
      const positions = canvas?.dataset?.castPositions || "";
      return Boolean(canvas) && positions !== "" && positions !== "{}";
    },
    null,
    { timeout: 40000 },
  )
  .catch(() => {});
const labels = await castCanvas.getAttribute("data-cast-labels").catch(() => "");
const positionsA = await castCanvas.getAttribute("data-cast-positions").catch(() => "");
await cast.screenshot({ path: `${OUT}/05-cast-board.png`, animations: "disabled" }).catch(() => {});
check("중계: 선수 닉네임 라벨", String(labels || "").includes("테스트선수"), `labels=${labels}`);
check("중계: 선수 좌표 수신", Boolean(positionsA) && positionsA !== "{}", String(positionsA).slice(0, 120));

// 방장/참가자가 더 움직이면 중계 좌표도 따라 바뀌어야 한다.
for (const key of ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"]) {
  await press(key, 3);
  await clearQuiz();
}
await player.waitForTimeout(2600);
const positionsB = await castCanvas.getAttribute("data-cast-positions").catch(() => "");
check("중계: 이동한 위치가 실시간 반영", Boolean(positionsB) && positionsB !== positionsA, `${String(positionsA).slice(0, 60)} → ${String(positionsB).slice(0, 60)}`);
// 깜박임 검증 — 4초 동안 캔버스가 다시 초기화(canvas.width 재설정)되지 않아야 한다.
await watchCanvasResets(cast, "[data-escape-cast] canvas");
await cast.waitForTimeout(4000);
const castResets = await cast.evaluate(() => window.__canvasResets);
check("중계: 캔버스 깜박임 없음(4초간 재초기화 0회)", castResets === 0, `resets=${castResets}`);
await cast.screenshot({ path: `${OUT}/06-cast-board-moved.png`, animations: "disabled" }).catch(() => {});

/* ───────────────────── 6. 퀴즈 중 / 5초 잠금 상태 ───────────────────── */
const doorList = doors.length ? doors : await player.evaluate(() => window.__escapeTest?.doors || []);
const target = doorList[0];
if (target) {
  await player.evaluate((id) => window.__escapeTest.open(id), target.id);
  await player.waitForTimeout(2600);
  const boardText = await cast.locator("body").innerText();
  check("중계: '퀴즈 푸는 중' 상태 표시", /퀴즈|Solving/.test(boardText), boardText.match(/[^\n]*(퀴즈|Solving)[^\n]*/)?.[0]?.slice(0, 60) || "");
  await cast.screenshot({ path: `${OUT}/07-cast-quiz.png`, animations: "disabled" }).catch(() => {});

  // 일부러 틀린 답 → 5초 잠금
  const step = target.steps[0];
  if (step.kind === "choice") {
    const wrong = await player.locator("[data-choice]").evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-choice")));
    const pick = wrong.find((value) => value !== step.answer) || wrong[0];
    await player.locator("[data-choice]").nth(wrong.indexOf(pick)).click();
  } else if (step.kind === "typing") {
    await player.locator("[data-typing-input]").fill("오답");
    await player.locator("[data-typing-submit]").click();
  } else {
    const chips = player.locator("[data-token]");
    const count = await chips.count();
    for (let i = 0; i < count; i += 1) {
      await chips.nth(count - 1 - i).click();
      await player.waitForTimeout(60);
    }
    await player.locator("[data-order-submit]").click();
  }
  await player.waitForTimeout(2600);
  const lockedText = await cast.locator("body").innerText();
  check("중계: '문 잠김' 카운트다운 표시", /잠김|Locked/.test(lockedText), lockedText.match(/[^\n]*(잠김|Locked)[^\n]*/)?.[0]?.slice(0, 60) || "");
  await cast.screenshot({ path: `${OUT}/08-cast-locked.png`, animations: "disabled" }).catch(() => {});

  // 잠금이 풀린 뒤 정답 → 문 열림 → 문 수/티커 반영
  await player.waitForTimeout(5600);
  if (step.kind === "choice") {
    const values = await player.locator("[data-choice]").evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-choice")));
    await player.locator("[data-choice]").nth(values.indexOf(step.answer)).click();
  } else if (step.kind === "typing") {
    await player.locator("[data-typing-input]").fill(step.answer);
    await player.locator("[data-typing-submit]").click();
  } else {
    const chips = player.locator("[data-token]");
    const texts = await chips.evaluateAll((nodes) => nodes.map((n) => n.innerText.trim()));
    const used = new Set();
    for (const token of step.tokens) {
      const index = texts.findIndex((text, at) => text === token && !used.has(at));
      used.add(index);
      await chips.nth(index).click();
      await player.waitForTimeout(60);
    }
    await player.locator("[data-order-submit]").click();
  }
  await player.waitForTimeout(3200);
  const afterText = await cast.locator("body").innerText();
  check("중계: 문 통과 수 반영(1/25 이상)", /1\s*\/\s*25|문 1\/25|1\/25/.test(afterText), "");
  check("중계 티커: 문 열림/탈출 멘트", /문을 열었습니다|탈출 성공|opens|escapes/.test(afterText), "");
  await cast.screenshot({ path: `${OUT}/09-cast-door-opened.png`, animations: "disabled" }).catch(() => {});
}

/* ───────────────────── 7. 정리 — 방 닫기 ───────────────────── */
const closeBtn = host.getByRole("button", { name: /방 닫기/ }).first();
if (await closeBtn.count()) {
  await closeBtn.click().catch(() => {});
  await host.waitForTimeout(1200);
}

check("콘솔 에러 0건", errors.length === 0, errors.slice(0, 3).join(" | "));
report.consoleErrors = errors;
report.info = info;
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
await browser.close();
console.log(`\n${report.failures.length ? "실패" : "전체 통과"} · checks=${report.checks.length} · room=${code} · consoleErrors=${errors.length}`);
process.exitCode = report.failures.length ? 1 : 0;
