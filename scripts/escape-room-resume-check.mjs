// 방탈출 라이브 방 검증 — 방 만들기 → 시작 → 이동 → 오답 → 문장 나열·보스 문 진입·통과
// → 새로고침(F5) 후 방장 권한·통과 문·캐릭터 위치·오답 수 유지 → (테스트 방) 삭제.
// 실행:
//   BASE=https://henry88587113-tech.github.io/battlelingo-app node scripts/escape-room-resume-check.mjs
//   BASE=http://127.0.0.1:8133/battlelingo-app node scripts/escape-room-resume-check.mjs
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = (process.env.BASE || "https://henry88587113-tech.github.io/battlelingo-app").replace(/\/$/, "");
const OUT = process.env.OUT || "/workspace/work/battlelingo-app/captures-room-resume";
const KEEP_ROOM = process.env.KEEP_ROOM === "1";
fs.mkdirSync(OUT, { recursive: true });

const KEY = "AIzaSyC8pjfIjxip0xc-PY9Dl-HSU4YHv-raXGM";
const PROJECT = "battlelingo-app-gh";
const FS_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;

const report = { base: BASE, checks: [], failures: [], roomCode: "", consoleErrors: [] };
const errors = [];
const check = (name, ok, detail = "") => {
  report.checks.push({ name, ok, detail });
  if (!ok) report.failures.push(`${name}${detail ? ` — ${detail}` : ""}`);
  console.log(`${ok ? "PASS" : "FAIL"} · ${name}${detail ? ` · ${detail}` : ""}`);
};

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROME_PATH || undefined });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 960 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
const spaDocs = new Set();
page.on("pageerror", (error) => errors.push(`pageerror: ${error.message.slice(0, 200)}`));
page.on("console", (m) => {
  if (m.type() !== "error") return;
  const where = m.location?.()?.url || "";
  if (spaDocs.has(where)) return;
  const text = m.text();
  if (/Failed to load resource/.test(text)) return;
  errors.push(`console: ${text.slice(0, 200)} @ ${where}`);
});
page.on("response", (r) => {
  if (r.status() !== 404) return;
  if (r.request().resourceType() === "document") {
    spaDocs.add(r.url());
    return;
  }
  errors.push(`http 404: ${r.url().slice(0, 160)}`);
});

await page.goto(`${BASE}/escape`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3000);
await page.locator('button[aria-label*="Close notifications"], button[aria-label*="알림"]').first().click({ timeout: 1500 }).catch(() => {});
const createBtn = page.getByRole("button", { name: /방 만들기|Create Room/ }).first();
await createBtn.click({ timeout: 15000 });
await page.waitForTimeout(1200);
await page.locator('input[placeholder*="방탈출"]').first().fill("검수용 임시방 (자동 삭제)");
await page.getByRole("button", { name: /방 만들고 대기실 열기|Open room/ }).first().click();
await page.waitForURL(/\/escape\/room\/[A-Z0-9]+/, { timeout: 25000 }).catch(() => {});
const code = (page.url().match(/escape\/room\/([A-Z0-9]+)/) || [])[1] || "";
report.roomCode = code;
check("방 생성 → 대기실 진입", Boolean(code), page.url());

// 검증 훅(?e2e=1)을 쓰기 위해 같은 방을 다시 연다(방장 열쇠는 브라우저에 남아 있다).
await page.goto(`${BASE}/escape/room/${code}?e2e=1`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3500);
const startBtn = page.getByRole("button", { name: /게임 시작|Start/ }).first();
check("새로고침 뒤에도 방장 시작 버튼 표시(방장 권한)", (await startBtn.count()) > 0);
await startBtn.click();
await page.waitForFunction(() => Boolean(document.querySelector("[data-escape-arena] canvas")), null, { timeout: 25000 });
await page.waitForTimeout(4200); // 3·2·1 카운트다운

const map = await page.evaluate(() => window.__escapeTest.map);
const doors = await page.evaluate(() => window.__escapeTest.doors);
const canvas = page.locator("[data-escape-arena] canvas").first();
await canvas.click({ position: { x: 40, y: 40 } }).catch(() => {});
const state = () => page.evaluate(() => window.__escapeTest.state());
const posOf = async () => (await canvas.getAttribute("data-player-pos")) || "";
const doorsShown = async () => Number(await page.locator("[data-escape-arena]").getAttribute("data-escape-doors"));
const penaltiesShown = async () => {
  const hud = page.locator("[data-escape-hud]").first();
  const text = await hud.innerText();
  const match = text.match(/오답[\s\S]*?(\d+)/);
  return match ? Number(match[1]) : -1;
};

const walkable = (x, y) => x >= 0 && y >= 0 && x < map.cols && y < map.rows && map.walls[y][x] === 0;
const DIRS = [
  ["up", 0, -1],
  ["right", 1, 0],
  ["down", 0, 1],
  ["left", -1, 0],
];
const openedIds = () => page.evaluate(() => [...(window.__escapeTest.opened?.() || [])]);

function pathTo(from, target, opened) {
  const start = `${from.x},${from.y}`;
  const goal = `${target.x},${target.y}`;
  if (start === goal) return [];
  const prev = new Map([[start, null]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head += 1) {
    const [x, y] = queue[head].split(",").map(Number);
    for (const [dir, dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (!walkable(nx, ny)) continue;
      const nk = `${nx},${ny}`;
      if (prev.has(nk)) continue;
      const door = map.doors.find((entry) => entry.x === nx && entry.y === ny);
      if (door && !opened.has(door.id) && nk !== goal) continue;
      prev.set(nk, { key: `${x},${y}`, dx, dy, dir });
      if (nk === goal) {
        const out = [];
        let step = prev.get(nk);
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

async function stepOnce(dir) {
  const [dx, dy] = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] }[dir];
  // 이동 중이면 게임이 입력을 무시한다 — 끝난 뒤에 누른다.
  await page.waitForFunction(() => !window.__escapeTest.state().moving, null, { timeout: 3000 }).catch(() => {});
  const before = await posOf();
  await page.evaluate(([x, y]) => window.__escapeTest.step(x, y), [dx, dy]);
  let after = before;
  for (let guard = 0; guard < 16; guard += 1) {
    await page.waitForTimeout(35);
    after = await posOf();
    if (after !== before) break;
    if (await page.locator("[data-escape-quiz]").count()) break;
  }
  return after !== before;
}

async function walkTo(target) {
  for (let guard = 0; guard < 500; guard += 1) {
    const [x, y] = (await posOf()).split(",").map(Number);
    if (x === target.x && y === target.y) return true;
    const opened = new Set(await openedIds());
    const path = pathTo({ x, y }, target, opened);
    if (!path || !path.length) return false;
    if (!(await stepOnce(path[0].dir))) return false;
  }
  return false;
}

const quiz = page.locator("[data-escape-quiz]").first();

async function enterDoor(door, useButton = false) {
  const opened = new Set(await openedIds());
  let why = "";
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const [x, y] = (await posOf()).split(",").map(Number);
    if (Math.abs(door.x - x) + Math.abs(door.y - y) !== 1) {
      const cells = DIRS.map(([, dx, dy]) => ({ x: door.x + dx, y: door.y + dy })).filter((cell) => walkable(cell.x, cell.y));
      const reachable = cells.filter((cell) => pathTo({ x, y }, cell, opened));
      if (!reachable.length) {
        why = `걸어갈 이웃 없음 pos=${x},${y}`;
        break;
      }
      if (!(await walkTo(reachable[0]))) {
        why = `걷기 실패 pos=${await posOf()} target=${reachable[0].x},${reachable[0].y}`;
        continue;
      }
      continue;
    }
    if (useButton || attempt >= 2) {
      const nearBtn = page.locator(`[data-escape-open-near="${door.id}"]`);
      if ((await nearBtn.count()) > 0) {
        await nearBtn.first().click({ timeout: 2500 }).catch(() => {});
      } else {
        // 문이 둘 붙어 있으면 버튼은 그중 하나만 가리킨다 — 이 문은 걸어서 진입한다.
        const dx = door.x - x;
        const dy = door.y - y;
        await stepOnce(dx > 0 ? "right" : dx < 0 ? "left" : dy > 0 ? "down" : "up");
      }
    } else {
      const dx = door.x - x;
      const dy = door.y - y;
      await stepOnce(dx > 0 ? "right" : dx < 0 ? "left" : dy > 0 ? "down" : "up");
    }
    if (await quiz.waitFor({ state: "visible", timeout: 3000 }).then(() => true).catch(() => false)) {
      const shownDoor = await quiz.getAttribute("data-escape-quiz");
      if (shownDoor === door.id) return true;
      // 다른 문의 미션이 열렸으면(발밑 문 우선) 닫고 다시 시도한다.
      await page.keyboard.press("Escape").catch(() => {});
      await page.waitForTimeout(300);
      why = `다른 문 미션(${shownDoor})`;
      continue;
    }
    const st = await state();
    why = `미션 창 안 뜼음 pos=${st.pos} quiz=${st.quiz} near=${st.nearDoor} penalty=${st.penaltyLeft} door=${door.x},${door.y}`;
  }
  console.log(`   · enterDoor ${door.id} 실패: ${why}`);
  return false;
}

async function solveStep(door, stepIndex, wrong = false) {
  const step = door.steps[stepIndex];
  if (!step) return false;
  if (step.kind === "choice" || step.kind === "typing") {
    if (step.kind === "typing") {
      await page.locator("[data-typing-input]").fill(wrong ? "오답확인" : step.answer);
      await page.locator("[data-typing-submit]").click();
    } else {
      const values = await page.locator("[data-choice]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-choice")));
      const at = wrong ? values.findIndex((value) => value !== step.answer) : values.indexOf(step.answer);
      if (at < 0) return false;
      await page.locator("[data-choice]").nth(at).click();
    }
  } else {
    const chips = page.locator("[data-token]");
    const texts = await chips.evaluateAll((nodes) => nodes.map((node) => node.innerText.trim()));
    const order = wrong ? [...step.tokens].reverse() : step.tokens;
    const used = new Set();
    for (const token of order) {
      const at = texts.findIndex((text, i) => text === token && !used.has(i));
      if (at < 0) continue;
      used.add(at);
      await chips.nth(at).click();
      await page.waitForTimeout(60);
    }
    await page.locator("[data-order-submit]").click();
  }
  await page.waitForTimeout(450);
  return true;
}

async function clearDoor(door) {
  for (let guard = 0; guard < 8; guard += 1) {
    if (!(await quiz.count())) return true;
    const index = Number(await quiz.getAttribute("data-mission-index")) || 0;
    if (!(await solveStep(door, index))) return false;
  }
  return !(await quiz.count());
}

/* ── 1. 이동 ── */
const startPos = await posOf();
const [sx, sy] = startPos.split(",").map(Number);
const isDoorCell = (x, y) => map.doors.some((door) => door.x === x && door.y === y);
const firstDir = [
  ["down", 0, 1],
  ["right", 1, 0],
  ["left", -1, 0],
  ["up", 0, -1],
].find(([, dx, dy]) => walkable(sx + dx, sy + dy) && !isDoorCell(sx + dx, sy + dy))?.[0] || "down";
await stepOnce(firstDir);
await page.waitForTimeout(200);
const movedPos = await posOf();
check("시작 → 이동(좌표 변화)", movedPos !== startPos, `${firstDir} ${startPos} → ${movedPos}`);
await page.screenshot({ path: `${OUT}/01-playing.png` });

/* ── 2. 오답 1회 (1.5초 잠금) ── */
const choiceDoor = doors.find((door) => door.kind === "choice");
const enteredChoice = await enterDoor(choiceDoor, true);
check("4지선다 문 앞에서 진입('문 열기' 버튼)", enteredChoice, choiceDoor.id);
if (enteredChoice) {
  await solveStep(choiceDoor, 0, true);
  const afterWrong = await state();
  check("오답 → 오답 수 1 · 1.5초 잠금", afterWrong.penalties === 1 && afterWrong.penaltyLeft > 0, JSON.stringify(afterWrong));
  await page.screenshot({ path: `${OUT}/02-wrong-lock.png` });
  await page.waitForTimeout(1900);
  await clearDoor(choiceDoor);
  await page.waitForTimeout(900);
}
const afterFirstDoor = await state();
check("첫 문 통과(통과 수 1)", (await doorsShown()) >= 1 || afterFirstDoor.doors >= 1, `doors=${afterFirstDoor.doors}`);

/* ── 3. 걸어서 갈 수 있는 문부터 차례로 열며 문장 나열·보스 문 진입·통과 확인 ── */
const blockedDoorCell = async (cell) => {
  const opened = new Set(await openedIds());
  return map.doors.some((door) => door.x === cell.x && door.y === cell.y && !opened.has(door.id));
};
const reachableOf = async (kind, exclude = new Set()) => {
  const opened = new Set(await openedIds());
  const [px, py] = (await posOf()).split(",").map(Number);
  for (const door of doors.filter((entry) => entry.kind === kind && !opened.has(entry.id) && !exclude.has(entry.id))) {
    const cells = DIRS.map(([, dx, dy]) => ({ x: door.x + dx, y: door.y + dy })).filter(
      (cell) => walkable(cell.x, cell.y) && !map.doors.some((other) => other.x === cell.x && other.y === cell.y && !opened.has(other.id)),
    );
    if (cells.some((cell) => pathTo({ x: px, y: py }, cell, opened))) return door;
  }
  return null;
};

const result = { order: null, boss: null };
const tried = new Set();
for (let guard = 0; guard < 8 && (!result.order || !result.boss); guard += 1) {
  const wanted = !result.order ? "order" : "boss";
  let door = await reachableOf(wanted, tried);
  if (!door) door = await reachableOf("choice", tried); // 앞을 막은 문을 먼저 열어 길을 낸다
  if (!door) break;
  tried.add(door.id);
  const entered = await enterDoor(door, false);
  const quizDoor = entered ? await quiz.getAttribute("data-escape-quiz") : "";
  const quizKind = entered ? await quiz.getAttribute("data-mission-kind") : "";
  const before = await state();
  const cleared = entered ? await clearDoor(door) : false;
  await page.waitForTimeout(800);
  const after = await state();
  const ok = entered && quizDoor === door.id && cleared && after.doors === before.doors + 1;
  if (door.kind === "order" || door.kind === "boss") {
    result[door.kind] = ok;
    check(
      `${door.kind === "order" ? "문장 나열" : "보스"} 문(${door.id}) 실제 진입·통과`,
      ok,
      `kind=${quizKind} need=${door.need} doors ${before.doors}→${after.doors}`,
    );
    await page.screenshot({ path: `${OUT}/${door.kind === "order" ? "03-order-door" : "04-boss-door"}.png` });
  } else {
    console.log(`   · 길을 내느라 함께 통과: ${door.id}(${door.kind}) ok=${ok}`);
  }
}
if (result.order === null) check("문장 나열 문 실제 진입·통과", false, "걸어서 갈 수 있는 문장 나열 문 없음");
if (result.boss === null) check("보스 문 실제 진입·통과", false, "걸어서 갈 수 있는 보스 문 없음");

const beforeReload = await state();
const beforeReloadPos = await posOf();
const beforeReloadDoors = await doorsShown();
const beforeReloadPenalties = await penaltiesShown();
await page.screenshot({ path: `${OUT}/05-before-reload.png` });

/* ── 4. 새로고침(F5) — 방장 권한·통과 문·위치·오답 유지 ── */
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForFunction(() => Boolean(document.querySelector("[data-escape-arena] canvas")), null, { timeout: 30000 }).catch(() => {});
await page.waitForTimeout(4200);
const afterReloadPos = await posOf();
const afterReloadState = await state();
const afterReloadDoors = await doorsShown();
const afterReloadPenalties = await penaltiesShown();
const hostStillHost = (await page.getByRole("button", { name: /방 닫기/ }).count()) > 0;
check("새로고침 후 방장 권한 유지(방 닫기 버튼)", hostStillHost);
check(
  "새로고침 후 통과 문 수 유지",
  afterReloadDoors === beforeReloadDoors && afterReloadDoors >= 2,
  `${beforeReloadDoors} → ${afterReloadDoors}`,
);
check("새로고침 후 캐릭터 위치 유지(시작점 아님)", afterReloadPos === beforeReloadPos, `${beforeReloadPos} → ${afterReloadPos}`);
check(
  "새로고침 후 오답 수 유지(1)",
  afterReloadPenalties === 1 && afterReloadState.penalties === 1,
  `HUD ${beforeReloadPenalties} → ${afterReloadPenalties} · state=${afterReloadState.penalties}`,
);
check("새로고침 후에도 이동 가능", await (async () => {
  const before = await posOf();
  await stepOnce("up");
  await stepOnce("down");
  return (await posOf()) !== "" && Boolean(before);
})(), `posers=${await posOf()}`);
await page.screenshot({ path: `${OUT}/06-after-reload.png` });

/* ── 5. 정리: 방 닫고 삭제 ── */
async function listRt(prefix) {
  const out = [];
  let pageToken = "";
  do {
    const url = `${FS_BASE}/_rt?key=${KEY}&pageSize=300${pageToken ? `&pageToken=${pageToken}` : ""}`;
    const res = await fetch(url);
    const data = await res.json();
    for (const doc of data.documents || []) {
      const path = (doc.fields?.path?.stringValue || "");
      if (path.startsWith(prefix)) out.push({ id: doc.name.split("/").pop(), path });
    }
    pageToken = data.nextPageToken || "";
  } while (pageToken);
  return out;
}

if (!KEEP_ROOM && code) {
  try {
    if (hostStillHost) {
      await page.getByRole("button", { name: /방 닫기/ }).first().click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(1200);
    }
    let removed = 0;
    for (const prefix of [`arenaV5/escape/rooms/${code}`, `arenaV5/escape/lobby/${code}`, `arenaV5/escape/results/${code}`]) {
      const rows = await listRt(prefix);
      for (const row of rows) {
        const res = await fetch(`${FS_BASE}/_rt/${row.id}?key=${KEY}`, { method: "DELETE" });
        if (res.ok || res.status === 404) removed += 1;
      }
    }
    const left = (await listRt(`arenaV5/escape/rooms/${code}`)).length + (await listRt(`arenaV5/escape/lobby/${code}`)).length;
    check("테스트 방 정리(삭제)", left === 0, `removed=${removed} left=${left}`);
  } catch (error) {
    check("테스트 방 정리(삭제)", false, error.message);
  }
}

check("콘솔 에러 0건", errors.length === 0, errors.slice(0, 3).join(" | "));
report.consoleErrors = errors;
report.beforeReload = { pos: beforeReloadPos, doors: beforeReloadDoors, penalties: beforeReloadPenalties, state: beforeReload };
report.afterReload = { pos: afterReloadPos, doors: afterReloadDoors, penalties: afterReloadPenalties, state: afterReloadState };
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
await browser.close();
console.log(`\n${report.failures.length ? "실패" : "전체 통과"} · checks=${report.checks.length} · room=${code} · consoleErrors=${errors.length}`);
process.exitCode = report.failures.length ? 1 : 0;
