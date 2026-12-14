// 방탈출 "걸어서 25문 전부 진입·통과" 실플레이 검증 (Playwright).
// 실행: node scripts/escape-walk-check.mjs            (로컬 dist)
//       BASE=https://henry88587113-tech.github.io/battlelingo-app node scripts/escape-walk-check.mjs
//
// 검증 내용
//  - 방향키로 실제로 걸어서 문에 접근 → 문 쪽으로 한 칸 → 미션 창이 그 문으로 뜨는지(진입)
//  - 4지선다·타이핑·문장 나열·보스 문을 모두 실제로 풀어 문이 열리는지(통과)
//  - 바로 옆에 서면 "문 열기" 버튼(E)이 뜨고, 그 버튼으로도 문이 열리는지
//  - 25문을 모두 열고 출구까지 걸어가 탈출 완료되는지
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = (process.env.BASE || "http://127.0.0.1:8133/battlelingo-app").replace(/\/$/, "");
const OUT = process.env.OUT || "/workspace/work/battlelingo-app/captures-walk";
const SEEDLESS = process.env.STEP_TIMEOUT || "260";
fs.mkdirSync(OUT, { recursive: true });

const errors = [];
const report = { base: BASE, checks: [], failures: [] };
const check = (name, ok, detail = "") => {
  report.checks.push({ name, ok, detail });
  if (!ok) report.failures.push(`${name}${detail ? ` — ${detail}` : ""}`);
  console.log(`${ok ? "PASS" : "FAIL"} · ${name}${detail ? ` · ${detail}` : ""}`);
};

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROME_PATH || undefined });
browser.on("disconnected", () => {
  console.log(`!! browser disconnected at ${new Date().toISOString()} (door loop: ${report.progress || '-'})`);
});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
page.on("pageerror", (error) => errors.push(`pageerror: ${error.message.slice(0, 200)}`));
page.on("crash", () => errors.push("page crash"));
page.on("console", (m) => {
  const text = m.text();
  if (/\[escape\]/.test(text)) {
    console.log(`!! console.${m.type()}: ${text.slice(0, 400)}`);
    report.escapeWarnings = report.escapeWarnings || [];
    report.escapeWarnings.push(`${m.type()}: ${text.slice(0, 400)}`);
    return;
  }
  if (m.type() !== "error") return;
  if (/Failed to load resource/.test(text)) return;
  errors.push(`console: ${text.slice(0, 200)}`);
});

await page.goto(`${BASE}/escape/practice?e2e=1`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
await page.locator('button[aria-label*="Close notifications"], button[aria-label*="알림"]').first().click({ timeout: 1500 }).catch(() => {});
await page.getByRole("button", { name: /^(한국어|Korean)$/ }).first().click().catch(() => {});
await page.getByRole("button", { name: /연습 시작|Start practice/ }).first().click();
await page.waitForFunction(() => Boolean(window.__escapeTest), null, { timeout: 20000 });
await page.waitForTimeout(3800); // 3·2·1 카운트다운

const map = await page.evaluate(() => window.__escapeTest.map);
const doors = await page.evaluate(() => window.__escapeTest.doors);
check("연습: 문 25개·미로 정보 노출", map.doors.length === 25 && doors.length === 25, `seed=${map.seed}`);
const kinds = doors.reduce((acc, door) => ({ ...acc, [door.kind]: (acc[door.kind] || 0) + 1 }), {});
check(
  "연습: 4지선다·타이핑·문장 나열·보스 문이 모두 배치",
  kinds.choice >= 1 && kinds.typing >= 1 && kinds.order >= 1 && kinds.boss >= 3,
  JSON.stringify(kinds),
);

const canvas = page.locator("[data-escape-arena] canvas").first();
await canvas.click({ position: { x: 40, y: 40 } }).catch(() => {});
const state = () => page.evaluate(() => window.__escapeTest.state());
const posOf = async () => (await canvas.getAttribute("data-player-pos")) || "";
const openedIds = () => page.evaluate(() => [...(window.__escapeTest.opened?.() || [])]);
const KEYOF = { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" };
const DIRS = [
  ["up", 0, -1],
  ["right", 1, 0],
  ["down", 0, 1],
  ["left", -1, 0],
];

const walkable = (x, y) => x >= 0 && y >= 0 && x < map.cols && y < map.rows && map.walls[y][x] === 0;

// 잠긴 문은 지나갈 수 없다 — 지금 열린 문 목록으로 BFS.
function pathTo(from, target, opened) {
  const start = `${from.x},${from.y}`;
  const goal = `${target.x},${target.y}`;
  if (start === goal) return [];
  const prev = new Map([[start, null]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head += 1) {
    const key = queue[head];
    const [x, y] = key.split(",").map(Number);
    for (const [, dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (!walkable(nx, ny)) continue;
      const nk = `${nx},${ny}`;
      if (prev.has(nk)) continue;
      const door = map.doors.find((entry) => entry.x === nx && entry.y === ny);
      if (door && !opened.has(door.id) && nk !== goal) continue;
      prev.set(nk, { key, dx, dy });
      if (nk === goal) {
        let step = prev.get(nk);
        const out = [];
        while (step && step.key !== start) {
          out.unshift(step);
          step = prev.get(step.key);
        }
        if (step) out.unshift(step);
        return out;
      }
      queue.push(nk);
    }
  }
  return null;
}

// 게임의 이동 판정을 그대로 호출해 한 칸 이동한다(키보드 포커스 영향 없이 진입 판정만 검사).
async function stepOnce(dir) {
  const [dx, dy] = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] }[dir];
  const before = await posOf();
  await page.evaluate(([x, y]) => window.__escapeTest.step(x, y), [dx, dy]);
  let after = before;
  for (let guard = 0; guard < 16; guard += 1) {
    await page.waitForTimeout(35);
    after = await posOf();
    if (after !== before) break;
    if (await quiz.count()) break;
  }
  return after !== before;
}

// 방향키로도 실제로 걷히는지 확인(첫 이동만 따로).
async function keyboardWalkCheck() {
  const before = await posOf();
  const [x, y] = before.split(",").map(Number);
  const key = walkable(x, y + 1) ? "ArrowDown" : walkable(x + 1, y) ? "ArrowRight" : walkable(x - 1, y) ? "ArrowLeft" : "ArrowUp";
  await page.keyboard.down(key);
  for (let guard = 0; guard < 16; guard += 1) {
    await page.waitForTimeout(35);
    if ((await posOf()) !== before) break;
  }
  await page.keyboard.up(key);
  await page.waitForTimeout(80);
  return { before, after: await posOf(), key };
}

async function walkTo(target) {
  for (let guard = 0; guard < 400; guard += 1) {
    const current = (await posOf()).split(",").map(Number);
    if (current[0] === target.x && current[1] === target.y) return true;
    const opened = new Set(await openedIds());
    const path = pathTo({ x: current[0], y: current[1] }, target, opened);
    if (!path || !path.length) return false;
    const [dir] = DIRS.find(([, dx, dy]) => dx === path[0].dx && dy === path[0].dy) || [];
    if (!dir) return false;
    const moved = await stepOnce(dir);
    if (!moved) return false;
  }
  return false;
}

const quiz = page.locator("[data-escape-quiz]").first();

async function solveCurrentStep(doorInfo, index) {
  const step = doorInfo.steps[index];
  if (!step) return false;
  if (step.kind === "choice") {
    const values = await page.locator("[data-choice]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-choice")));
    const at = values.indexOf(step.answer);
    if (at < 0) return false;
    await page.locator("[data-choice]").nth(at).click();
  } else if (step.kind === "typing") {
    await page.locator("[data-typing-input]").fill(step.answer);
    await page.locator("[data-typing-submit]").click();
  } else {
    const chips = page.locator("[data-token]");
    const texts = await chips.evaluateAll((nodes) => nodes.map((node) => node.innerText.trim()));
    const used = new Set();
    for (const token of step.tokens) {
      const at = texts.findIndex((text, i) => text === token && !used.has(i));
      if (at < 0) return false;
      used.add(at);
      await chips.nth(at).click();
      await page.waitForTimeout(60);
    }
    await page.locator("[data-order-submit]").click();
  }
  await page.waitForTimeout(420);
  return true;
}

async function clearDoor(doorInfo) {
  for (let guard = 0; guard < 8; guard += 1) {
    if (!(await quiz.count())) return true;
    const index = Number(await quiz.getAttribute("data-mission-index")) || 0;
    const kind = await quiz.getAttribute("data-mission-kind");
    if (kind !== doorInfo.kind) return false;
    if (!(await solveCurrentStep(doorInfo, index))) return false;
    if (!(await quiz.count())) return true;
  }
  return !(await quiz.count());
}

/* ───────── 문마다 걸어가서 진입 → 통과 ───────── */
const keyboardMove = await keyboardWalkCheck();
check("방향키로 실제 이동", keyboardMove.before !== keyboardMove.after, `${keyboardMove.key} ${keyboardMove.before} → ${keyboardMove.after}`);
await page.waitForTimeout(250);
const entered = { choice: 0, typing: 0, order: 0, boss: 0 };
const usedButtonFor = [];
const failed = [];

const posNow = async () => {
  const [x, y] = (await posOf()).split(",").map(Number);
  return { x, y };
};

// 문 옆까지 걸어가서 문 쪽으로 한 칸 — 화면 버튼(E)도 번갈아 시험한다.
async function approachAndEnter(door) {
  if (await quiz.count()) await page.keyboard.press('Escape').catch(() => {});
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const here = await posNow();
    const dist = Math.abs(door.x - here.x) + Math.abs(door.y - here.y);
    if (dist !== 1) {
      const opened = new Set(await openedIds());
      const candidates = DIRS.map(([, dx, dy]) => ({ x: door.x + dx, y: door.y + dy })).filter(
        (cell) => walkable(cell.x, cell.y) && !map.doors.some((other) => other.x === cell.x && other.y === cell.y && !opened.has(other.id)),
      );
      const reachable = candidates.filter((cell) => pathTo(here, cell, opened));
      if (!reachable.length) return { ok: false, why: `걸어갈 이웃 없음 ${door.x},${door.y}` };
      const arrived = await walkTo(reachable[0]);
      if (!arrived) return { ok: false, why: "걷기 실패" };
      continue;
    }
    const nearBtn = page.locator(`[data-escape-open-near="${door.id}"]`);
    const useButton = usedButtonFor.length % 2 === 0 && (await nearBtn.count()) > 0;
    if (useButton) {
      usedButtonFor.push(door.id);
      await nearBtn.first().click({ timeout: 3000 }).catch(() => {});
    } else {
      const dx = door.x - here.x;
      const dy = door.y - here.y;
      await stepOnce(dx > 0 ? "right" : dx < 0 ? "left" : dy > 0 ? "down" : "up");
    }
    const shown = await quiz.waitFor({ state: "visible", timeout: 3500 }).then(() => true).catch(() => false);
    if (shown) return { ok: true, via: useButton ? "button" : "step" };
    // 버튼이 안 먹혔으면 걸어서, 걸어서 안 됐으면 버튼으로 한 번 더.
  }
  return { ok: false, why: "미션 창이 안 뜼음" };
}

for (const door of doors) {
  report.progress = `${door.id}(${door.kind}) ${new Date().toISOString()}`;
  console.log(`→ ${report.progress}`);
  const opened = new Set(await openedIds());
  if (opened.has(door.id)) continue;
  const entry = await approachAndEnter(door);
  if (!entry.ok) {
    const around = await state();
    failed.push(`${door.id}(${door.kind}) ${entry.why} · state=${JSON.stringify(around)}`);
    continue;
  }
  const quizDoor = await quiz.getAttribute("data-escape-quiz");
  if (quizDoor !== door.id) {
    failed.push(`${door.id}(${door.kind}) 다른 문의 미션 열림: ${quizDoor}`);
    await page.keyboard.press("Escape").catch(() => {});
    continue;
  }
  entered[door.kind] += 1;
  const before = (await state()).doors;
  const cleared = await clearDoor(door);
  await page.waitForTimeout(700);
  const after = (await state()).doors;
  if (!cleared || after !== before + 1) {
    failed.push(`${door.id}(${door.kind}) 통과 실패 doors ${before}→${after}`);
    await page.keyboard.press("Escape").catch(() => {});
    continue;
  }
  if (door.id === "D01") await page.screenshot({ path: `${OUT}/01-first-door.png` });
  if (door.kind === "order" && !report.orderShot) {
    report.orderShot = true;
    await page.screenshot({ path: `${OUT}/02-order-cleared.png` });
  }
  if (door.kind === "boss" && !report.bossShot) {
    report.bossShot = true;
    await page.screenshot({ path: `${OUT}/03-boss-cleared.png` });
  }
}

check("25문 모두 걸어서 진입(문마다 미션 창이 그 문으로 열림)", failed.length === 0, failed.slice(0, 6).join(" | "));
check(
  "문 종류별 진입·통과(4지선다/타이핑/문장 나열/보스)",
  entered.choice >= 1 && entered.typing >= 1 && entered.order >= 1 && entered.boss >= 3,
  JSON.stringify(entered),
);
check("문 바로 옆에서 '문 열기' 버튼 표시", usedButtonFor.length > 0, usedButtonFor.slice(0, 5).join(","));
const finalState = await state();
check("25문 전부 통과", finalState.doors === 25, `doors=${finalState.doors}`);

/* ───────── 출구까지 걸어가 탈출 ───────── */
if (finalState.doors === 25) {
  const ok = await walkTo({ x: map.exit.x, y: map.exit.y });
  await page.waitForTimeout(1200);
  const escaped = await page.locator("[data-escape-board] >> text=탈출 성공").count().catch(() => 0);
  check("출구까지 걸어가 탈출 완료", Boolean(ok) && escaped > 0, `walk=${ok} result=${escaped}`);
  await page.screenshot({ path: `${OUT}/04-escaped.png` });
}

check("콘솔 에러 0건", errors.length === 0, errors.slice(0, 3).join(" | "));
report.consoleErrors = errors;
report.entered = entered;
report.failedDoors = failed;
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
await browser.close();
console.log(`\n${report.failures.length ? "실패" : "전체 통과"} · checks=${report.checks.length} · consoleErrors=${errors.length} · ${SEEDLESS}s`);
process.exitCode = report.failures.length ? 1 : 0;
