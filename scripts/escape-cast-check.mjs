// 중계 화면 전용 라이브 검증 — 이미 진행 중인 방 코드로
//  ① 같은 브라우저의 다른 탭이 참가자로 접속해 실제로 움직인다
//  ② 중계(/broadcast?channel=escape&code=)가 닉네임 라벨·좌표·상태를 실시간으로 받는지 확인
// 실행: cd /workspace/tools && CODE=XXXXXX node escape-cast-check.mjs
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = (process.env.BASE || "https://henry88587113-tech.github.io/battlelingo-app").replace(/\/$/, "");
const CODE = process.env.CODE || "";
const OUT = process.env.OUT || "/workspace/work/battlelingo-app/captures-live-cast";
fs.mkdirSync(OUT, { recursive: true });

const errors = [];
const checks = [];
const check = (name, ok, detail = "") => {
  checks.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} · ${name}${detail ? ` · ${detail}` : ""}`);
};

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROME_PATH || undefined });

const playerCtx = await browser.newContext({ viewport: { width: 430, height: 900 }, locale: "ko-KR" });
const player = await playerCtx.newPage();
player.on("pageerror", (e) => errors.push(`[player] ${e.message.slice(0, 160)}`));

// 참가자: 늦게 합류
await player.goto(`${BASE}/escape/room/${CODE}?e2e=1`, { waitUntil: "domcontentloaded" });
await player.waitForTimeout(6000);
const join = player.getByRole("button", { name: /늦게 합류|지금 합류/ }).first();
if (await join.count()) await join.click().catch(() => {});
await player.waitForTimeout(4000);
await player.locator("[data-escape-arena]").first().click({ position: { x: 30, y: 30 } }).catch(() => {});

// 좌표를 바꿀 때까지 여러 방향으로 이동
// 문 앞이면 미션을 풀어 문을 열고 들어간다(한 칸 이동).
const solveVisibleMission = async () => {
  const quiz = player.locator("[data-escape-quiz]").first();
  if (!(await quiz.count())) return false;
  const doorId = await quiz.getAttribute("data-escape-quiz");
  const stepIndex = Number(await quiz.getAttribute("data-mission-index")) || 0;
  const target = (await player.evaluate(() => window.__escapeTest?.doors || [])).find((door) => door.id === doorId);
  const step = target?.steps?.[stepIndex];
  if (!step) return false;
  if (step.kind === "choice") {
    const values = await player.locator("[data-choice]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-choice")));
    const index = values.indexOf(step.answer);
    if (index < 0) return false;
    await player.locator("[data-choice]").nth(index).click();
  } else if (step.kind === "typing") {
    await player.locator("[data-typing-input]").fill(step.answer);
    await player.locator("[data-typing-submit]").click();
  } else {
    const chips = player.locator("[data-token]");
    const texts = await chips.evaluateAll((nodes) => nodes.map((node) => node.innerText.trim()));
    const used = new Set();
    for (const token of step.tokens) {
      const index = texts.findIndex((text, at) => text === token && !used.has(at));
      used.add(index);
      await chips.nth(index).click();
      await player.waitForTimeout(70);
    }
    await player.locator("[data-order-submit]").click();
  }
  await player.waitForTimeout(1100);
  return true;
};

const canvas = player.locator("[data-escape-arena] canvas").first();
const posOf = () => canvas.getAttribute("data-player-pos").catch(() => null);
const startPos = await posOf();
for (const key of ["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight", "ArrowDown", "ArrowLeft"]) {
  await player.keyboard.press(key);
  await player.waitForTimeout(420);
  if (await player.locator("[data-escape-quiz]").count()) await solveVisibleMission();
  if ((await posOf()) !== startPos) break;
}
const movedPos = await posOf();
check("참가자 이동", Boolean(movedPos) && movedPos !== startPos, `${startPos} → ${movedPos}`);

// 중계: 별도 컨텍스트(탭)로 열람
const castCtx = await browser.newContext({ viewport: { width: 1600, height: 900 }, locale: "ko-KR" });
const cast = await castCtx.newPage();
cast.on("pageerror", (e) => errors.push(`[cast] ${e.message.slice(0, 160)}`));
await cast.goto(`${BASE}/broadcast?channel=escape&code=${CODE}`, { waitUntil: "domcontentloaded" });
await cast.waitForTimeout(9000);

const readCast = () =>
  cast.evaluate(() => {
    const canvases = [...document.querySelectorAll("[data-escape-cast] canvas")];
    return {
      count: canvases.length,
      labels: canvases.map((c) => c.dataset.castLabels || ""),
      positions: canvases.map((c) => c.dataset.castPositions || ""),
      body: (document.body.innerText || "").replace(/\s+/g, " ").slice(0, 400),
    };
  });

const first = await readCast();
check("중계: 미로 캔버스 표시", first.count > 0, `canvases=${first.count}`);
check("중계: 닉네임 라벨 수신", first.labels.some((label) => label.includes("테스트") || label.length > 0), first.labels.join(" | ").slice(0, 80));
check("중계: 좌표 수신", first.positions.some((value) => value && value !== "{}"), first.positions[0]?.slice(0, 100) || "");

// 플레이어를 더 움직여 중계가 따라오는지
for (const key of ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "ArrowDown", "ArrowRight"]) {
  await player.keyboard.press(key);
  await player.waitForTimeout(420);
  if (await player.locator("[data-escape-quiz]").count()) await solveVisibleMission();
}
await player.waitForTimeout(3200);
const second = await readCast();
check(
  "중계: 이동 위치 실시간 반영",
  JSON.stringify(first.positions) !== JSON.stringify(second.positions),
  `${first.positions[0]?.slice(0, 60)} → ${second.positions[0]?.slice(0, 60)}`,
);

// 깜박임: 4초 동안 캔버스 재초기화가 0회
const resets = await cast.evaluate(async () => {
  const canvases = [...document.querySelectorAll("[data-escape-cast] canvas")];
  const counts = canvases.map(() => 0);
  const observers = canvases.map((canvas, index) => {
    const observer = new MutationObserver((records) => {
      records.forEach((record) => {
        if (record.attributeName === "width") counts[index] += 1;
      });
    });
    observer.observe(canvas, { attributes: true, attributeFilter: ["width"] });
    return observer;
  });
  await new Promise((resolve) => setTimeout(resolve, 4000));
  observers.forEach((observer) => observer.disconnect());
  return counts;
});
check("중계: 캔버스 깜박임 없음(4초 재초기화 0회)", resets.every((count) => count === 0), `resets=${JSON.stringify(resets)}`);

// 상태 카드: 미로 탐색/퀴즈/잠금/탈출 중 하나가 보여야 한다
check("중계: 선수 상태 배지 표시", /미로 탐색|퀴즈|잠김|탈출/.test(second.body), (second.body.match(/미로 탐색|퀴즈 푸는 중|문 잠김|탈출 성공/) || [""])[0]);

await cast.screenshot({ path: `${OUT}/cast-board.png`, animations: "disabled" }).catch(() => {});
const panel = cast.locator("[data-escape-cast]").first();
await panel.screenshot({ path: `${OUT}/cast-panel.png`, animations: "disabled" }).catch(() => {});
await player.screenshot({ path: `${OUT}/player-maze.png`, animations: "disabled" }).catch(() => {});

// 새 레이아웃: 전체 통합/개인 추적 토글 + 오른쪽 '지금 푸는 문제' 카드
const bodyText = await cast.evaluate(() => (document.body.innerText || "").replace(/\s+/g, " "));
check("중계: 전체 통합/개인 추적 토글", /전체 통합/.test(bodyText) && /개인 추적/.test(bodyText));
check("중계: 전체 통합 헤더 배지", /전체 통합 · \d+명 달리는 중/.test(bodyText), (bodyText.match(/전체 통합 · \d+명 달리는 중/) || [""])[0]);
check("중계: 오른쪽 지금 푸는 문제 카드", /지금 푸는 문제|미로 이동 중|탈출 완료/.test(bodyText));

// 순위표에서 선수를 클릭 → 개인 추적 전환 + 문제 카드 갱신
const row = cast.locator("main button").filter({ hasText: /0\/25|1\/25|2\/25|3\/25/ }).first();
if (await row.count()) {
  await row.click().catch(() => {});
  await cast.waitForTimeout(2500);
  const after = await cast.evaluate(() => (document.body.innerText || "").replace(/\s+/g, " "));
  check("중계: 선수 클릭 → 개인 추적 전환", /개인 추적/.test(after) && /지금 푸는 문제|미로 이동 중|탈출 완료/.test(after));
  await cast.screenshot({ path: `${OUT}/cast-single.png`, animations: "disabled" }).catch(() => {});
}

await cast.locator("text=🌐 전체 통합").first().click({ timeout: 3000 }).catch(() => {});
await cast.waitForTimeout(1500);
await cast.screenshot({ path: `${OUT}/cast-all.png`, animations: "disabled" }).catch(() => {});

const report = { code: CODE, checks, errors };
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
await browser.close();
console.log(`\n${checks.every((entry) => entry.ok) ? "전체 통과" : "실패"} · checks=${checks.length} · errors=${errors.length} · code=${CODE}`);
process.exitCode = checks.every((entry) => entry.ok) && !errors.length ? 0 : 1;
