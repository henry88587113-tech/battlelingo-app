// 뮤즈 12:23 추가 버그(배틀링고) — 로컬/라이브 공통 재현 검증.
// 실행: BASE=https://henry88587113-tech.github.io/battlelingo-app node scripts/verify-muse1216.mjs
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = (process.env.BASE || "http://127.0.0.1:8155/battlelingo-app").replace(/\/$/, "");
const OUT = process.env.OUT || "/workspace/work/bl-r2/captures-muse1216";
fs.mkdirSync(OUT, { recursive: true });

const report = { base: BASE, checks: [], failures: [] };
const check = (name, ok, detail = "") => {
  report.checks.push({ name, ok, detail });
  if (!ok) report.failures.push(`${name}${detail ? ` — ${detail}` : ""}`);
  console.log(`${ok ? "PASS" : "FAIL"} · ${name}${detail ? ` · ${detail}` : ""}`);
};

const browser = await chromium.launch({ args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 980 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon|Failed to load resource|401|403|permission|net::ERR/i.test(m.text())) errors.push(m.text());
});

const hudText = () => page.evaluate(() => {
  const t = document.body.innerText;
  const m = t.match(/(BLANK|ROUND|CHOICE|LISTEN|SPEED|ORDER|DICTATION|CONJUGATION|TIKI|IMAGE)\s*(\d+)\/(\d+)/);
  return m ? { label: m[1], index: Number(m[2]), total: Number(m[3]) } : null;
});

/* ─────────────── 1) 학습게임 새로고침 이어하기 (fill-blank) ─────────────── */
await page.goto(`${BASE}/korean-battle/fill-blank?level=beginner`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3500);
const firstHud = await hudText();
// 보기 버튼(문제 패널 안의 넓은 선택지) 하나를 누른다.
const choice = page.locator("button").filter({ hasText: /./ }).filter({ hasNotText: /난이도|한국어 배틀|새로 시작|다시/ });
const choiceButtons = await page.evaluate(() => {
  const list = [...document.querySelectorAll("button")].filter((b) => String(b.className).includes("px-4 py-3.5") && b.textContent.trim());
  if (!list.length) return 0;
  list[0].click();
  return list.length;
});
await page.waitForTimeout(1800);
const afterAnswer = await hudText();
await page.screenshot({ path: `${OUT}/01-fillblank-after-answer.png` });
check("빈칸 채우기에서 보기를 눌러 다음 문항으로 넘어간다", Boolean(afterAnswer) && afterAnswer.index === 2, `보기 ${choiceButtons}개 · ${firstHud?.index} → ${afterAnswer?.index}`);

const savedRaw = await page.evaluate(() => {
  const keys = Object.keys(localStorage).filter((k) => k.startsWith("bl.solo.session.v1."));
  return keys.map((k) => [k, localStorage.getItem(k)]);
});
const saved = savedRaw.length ? JSON.parse(savedRaw[0][1]) : null;
check("진행이 localStorage에 저장된다", Boolean(saved) && saved.index === 1, `key=${savedRaw[0]?.[0] || "없음"} · index=${saved?.index}`);

await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForTimeout(3500);
const restored = await hudText();
await page.screenshot({ path: `${OUT}/02-fillblank-after-refresh.png` });
check(
  "새로고침 뒤 같은 문항·점수로 이어진다",
  Boolean(restored) && restored.index === 2,
  `저장 index=${saved?.index} → 화면 ${restored?.index}/${restored?.total}`,
);

/* ─────────────── 2) 연습 미로 — 벽/바닥 대비 + 탭 이동 ─────────────── */
await page.goto(`${BASE}/escape/practice?e2e=1`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3000);
await page.getByTestId("escape-solo-start").click();
await page.waitForTimeout(4200);
const geo = await page.evaluate(() => {
  const canvas = document.querySelector("canvas");
  const test = window.__escapeTest;
  return {
    avatar: canvas.dataset.avatar,
    tile: Number(canvas.dataset.tile),
    pos: canvas.dataset.playerPos,
    map: test.map,
    state: test.state(),
  };
});
const [apx, apy] = String(geo.avatar).split(",").map(Number);
const [px, py] = String(geo.pos).split(",").map(Number);
const tile = geo.tile;
const contrast = await page.evaluate(({ apx, apy, tile, pos, walls }) => {
  const canvas = document.querySelector("canvas");
  const c2d = canvas.getContext("2d");
  const rect = canvas.getBoundingClientRect();
  const dpr = canvas.width / rect.width;
  const sample = (cx, cy) => {
    const d = c2d.getImageData(Math.round(cx * dpr) - 3, Math.round(cy * dpr) - 3, 6, 6).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += (d[i] + d[i + 1] + d[i + 2]) / 3;
    return sum / (d.length / 4);
  };
  const [px, py] = pos.split(",").map(Number);
  const dirs = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const out = { walls: [], floors: [], rect: { left: rect.left, top: rect.top }, dpr };
  for (const [name, [dx, dy]] of Object.entries(dirs)) {
    const cx = apx + dx * tile;
    const cy = apy + dy * tile;
    // 아바타 그림자·발광이 섞이지 않게 타일 중심에서 살짝 비켜 샘플링한다.
    const wx = cx + tile * 0.28;
    const wy = cy + tile * 0.28;
    const value = sample(wx, wy);
    const wall = walls[py + dy]?.[px + dx] !== 0;
    if (wall) out.walls.push(value);
    else out.floors.push(value);
  }
  return out;
}, { apx, apy, tile, pos: geo.pos, walls: geo.map.walls });
const avg = (list) => (list.length ? list.reduce((s, v) => s + v, 0) / list.length : null);
const wallAvg = avg(contrast.walls);
const floorAvg = avg(contrast.floors);
check(
  "미로 벽과 바닥이 한눈에 구분된다(벽이 밝고 바닥이 어둡다)",
  wallAvg != null && floorAvg != null && wallAvg - floorAvg >= 12,
  `벽=${wallAvg?.toFixed(1)}(${contrast.walls.length}) · 바닥=${floorAvg?.toFixed(1)}(${contrast.floors.length})`,
);
await page.screenshot({ path: `${OUT}/03-escape-practice-maze.png` });

const dirs = [
  { name: "up", dx: 0, dy: -1 },
  { name: "right", dx: 1, dy: 0 },
  { name: "down", dx: 0, dy: 1 },
  { name: "left", dx: -1, dy: 0 },
];
const target = dirs.find((d) => geo.map.walls[py + d.dy]?.[px + d.dx] === 0 && !geo.map.doors.some((door) => door.x === px + d.dx && door.y === py + d.dy));
let tapOk = false;
let tapDetail = "걸을 수 있는 이웃 칸 없음";
if (target) {
  await page.mouse.click(contrast.rect.left + apx + target.dx * tile, contrast.rect.top + apy + target.dy * tile);
  await page.waitForTimeout(700);
  const after = await page.evaluate(() => window.__escapeTest.state().pos);
  tapOk = after === `${px + target.dx},${py + target.dy}`;
  tapDetail = `${geo.pos} → ${after} (${target.name} 탭)`;
}
check("미로를 탭/클릭하면 그 칸으로 이동한다", tapOk, tapDetail);
await page.screenshot({ path: `${OUT}/04-escape-tap-move.png` });

const farTap = await page.evaluate(() => {
  const test = window.__escapeTest;
  const map = test.map;
  const [px, py] = test.state().pos.split(",").map(Number);
  const key = (x, y) => `${x},${y}`;
  const prev = new Map([[key(px, py), null]]);
  const queue = [[px, py]];
  while (queue.length) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= map.cols || ny >= map.rows) continue;
      if (map.walls[ny][nx] !== 0) continue;
      // 잠긴 문은 지나갈 수 없다(열려면 퀴즈가 열린다) — 경로 탐색에서 제외한다.
      if (map.doors.some((door) => door.x === nx && door.y === ny)) continue;
      if (prev.has(key(nx, ny))) continue;
      prev.set(key(nx, ny), key(x, y));
      queue.push([nx, ny]);
    }
  }
  let best = null;
  for (const k of prev.keys()) {
    const [x, y] = k.split(",").map(Number);
    const dist = Math.abs(x - px) + Math.abs(y - py);
    if (dist < 3 || dist > 6) continue;
    if (!best || dist > best.dist) best = { x, y, dist };
  }
  return { best, from: { px, py } };
});
let farOk = false;
let farDetail = "먼 칸 없음";
if (farTap.best) {
  const { px: sx, py: sy } = farTap.from;
  // 첫 탭으로 카메라가 움직였을 수 있으니 지금 화면의 아바타 픽셀·타일 크기를 다시 읽는다.
  const nowGeo = await page.evaluate(() => {
    const canvas = document.querySelector("canvas");
    const rect = canvas.getBoundingClientRect();
    return { avatar: canvas.dataset.avatar, tile: Number(canvas.dataset.tile), left: rect.left, top: rect.top };
  });
  const [nax, nay] = String(nowGeo.avatar).split(",").map(Number);
  await page.mouse.click(nowGeo.left + nax + (farTap.best.x - sx) * nowGeo.tile, nowGeo.top + nay + (farTap.best.y - sy) * nowGeo.tile);
  await page.waitForTimeout(1800);
  const afterFar = await page.evaluate(() => window.__escapeTest.state().pos);
  farOk = afterFar !== `${sx},${sy}`;
  farDetail = `${sx},${sy} → ${afterFar} (목표 ${farTap.best.x},${farTap.best.y})`;
}
check("먼 칸을 눌러도 경로를 따라 걸어간다", farOk, farDetail);
await page.screenshot({ path: `${OUT}/05-escape-tap-path.png` });

/* ─────────────── 3) 방 대기실 인원 즉시 표시 ─────────────── */
await page.goto(`${BASE}/escape`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3000);
await page.getByText("방 만들기", { exact: false }).first().click();
await page.waitForTimeout(1200);
const createBtn = page.getByText("방 만들고 대기실 열기", { exact: false }).first();
const hasCreate = await createBtn.count();
if (hasCreate) await createBtn.click();
await page.waitForURL(/escape\/room\//, { timeout: 20000 }).catch(() => {});
const capacitySeen = [];
for (let i = 0; i < 15; i += 1) {
  const text = await page.evaluate(() => {
    const el = document.querySelector("[data-testid='escape-room-capacity']");
    return el ? el.textContent.trim() : "";
  });
  if (text) capacitySeen.push(text);
  await page.waitForTimeout(100);
}
const roomCode = await page.evaluate(() => (location.hash || location.pathname).split("/").filter(Boolean).pop() || "");
await page.screenshot({ path: `${OUT}/06-room-lobby-count.png` });
check(
  "대기실 입장 직후 인원이 0/6으로 보이지 않는다",
  capacitySeen.length > 0 && capacitySeen.every((text) => !/^0\//.test(text)),
  `code=${roomCode} · 관측=${capacitySeen.slice(0, 8).join(" → ") || "없음"}`,
);

// 임시 방 정리 — 마지막 참가자가 나가면 방·대기실 기록이 지워진다.
await page.evaluate(() => {
  const btn = [...document.querySelectorAll("button")].find((b) => /^\s*나가기\s*$/.test(b.textContent || ""));
  btn?.click();
});
await page.waitForTimeout(2500);
await page.goto(`${BASE}/escape/room/${roomCode}`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
const closed = await page.evaluate(() => /방을 찾을 수 없습니다|방이 닫혔습니다/.test(document.body.innerText));
check("임시 검증 방을 정리한다(나가면 방이 사라짐)", Boolean(roomCode) && closed, `code=${roomCode} · ${closed ? "방 없음 확인" : "방이 남아 있음"}`);

check("콘솔/페이지 오류 없음", errors.length === 0, errors.slice(0, 3).join(" | "));

fs.writeFileSync(`${OUT}/report.json`, JSON.stringify({ ...report, errors }, null, 2));
console.log(`\n결과: ${report.checks.filter((c) => c.ok).length}/${report.checks.length} PASS · 실패 ${report.failures.length}`);
await browser.close();
process.exit(report.failures.length ? 1 : 0);
