// 중계 화면 전용 라이브 검증 — 이미 진행 중인 방 코드로
//  ① 참가자(브라우저 A)가 실제로 움직여 방 DB에 좌표를 남긴다
//  ② 중계(브라우저 B, /broadcast?channel=escape&code=)가 닉네임 라벨·좌표·문제 카드·상태를 받는지 확인
//  ③ 중계를 보는 동안 새 참가자(브라우저 B 다른 탭)가 움직이면 중계 좌표가 따라 바뀌는지 확인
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

const launch = () => chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROME_PATH || undefined });

async function joinAndMove(browser, viewport, tag) {
  const ctx = await browser.newContext({ viewport, locale: "ko-KR" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`[${tag}] ${e.message.slice(0, 160)}`));
  await page.goto(`${BASE}/escape/room/${CODE}?e2e=1`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(5500);
  const join = page.getByRole("button", { name: /늦게 합류|지금 합류/ }).first();
  if (await join.count()) await join.click().catch(() => {});
  await page.waitForTimeout(3500);
  await page.locator("[data-escape-arena]").first().click({ position: { x: 30, y: 30 } }).catch(() => {});

  // 문에 막히면 미션을 풀어 통과한다.
  const solve = async () => {
    const quiz = page.locator("[data-escape-quiz]").first();
    if (!(await quiz.count())) return false;
    const doorId = await quiz.getAttribute("data-escape-quiz");
    const stepIndex = Number(await quiz.getAttribute("data-mission-index")) || 0;
    const door = (await page.evaluate(() => window.__escapeTest?.doors || [])).find((entry) => entry.id === doorId);
    const step = door?.steps?.[stepIndex];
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
    await page.waitForTimeout(1000);
    return true;
  };

  const posOf = () => page.locator("[data-escape-arena] canvas").first().getAttribute("data-player-pos").catch(() => null);
  const startPos = await posOf();
  for (const key of ["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"]) {
    await page.keyboard.down(key);
    await page.waitForTimeout(600);
    await page.keyboard.up(key);
    await page.waitForTimeout(200);
    if (await page.locator("[data-escape-quiz]").count()) await solve();
    if ((await posOf()) !== startPos) break;
  }
  const movedPos = await posOf();
  const name = await page.locator("[data-escape-arena] canvas").first().getAttribute("data-player-name").catch(() => "");
  return { page, ctx, startPos, movedPos, name };
}

// ① 참가자 브라우저
const playerBrowser = await launch();
const first = await joinAndMove(playerBrowser, { width: 430, height: 900 }, "player");
check("참가자 이동", Boolean(first.movedPos) && first.movedPos !== first.startPos, `${first.startPos} → ${first.movedPos} (${first.name})`);
await first.page.close().catch(() => {});
await playerBrowser.close().catch(() => {});

// ② 중계 브라우저
const castBrowser = await launch();
const castCtx = await castBrowser.newContext({ viewport: { width: 1600, height: 900 }, locale: "ko-KR" });
const cast = await castCtx.newPage();
cast.on("pageerror", (e) => errors.push(`[cast] ${e.message.slice(0, 160)}`));
await cast.goto(`${BASE}/broadcast?channel=escape&code=${CODE}`, { waitUntil: "domcontentloaded" });
await cast.waitForTimeout(9000);

const readCast = () =>
  cast.evaluate(() => {
    const canvases = [...document.querySelectorAll("[data-escape-cast] canvas")];
    return {
      count: canvases.length,
      labels: canvases.map((canvas) => canvas.dataset.castLabels || ""),
      positions: canvases.map((canvas) => canvas.dataset.castPositions || ""),
      body: (document.body.innerText || "").replace(/\s+/g, " "),
    };
  });

const board = await readCast();
check("중계: 미로 캔버스 표시", board.count > 0, `canvases=${board.count}`);
check("중계: 닉네임 라벨 수신", board.labels.some((label) => label.includes(first.name || "테스트")), board.labels.join(" | ").slice(0, 90));
check("중계: 좌표 수신", board.positions.some((value) => value && value !== "{}"), board.positions[0]?.slice(0, 120) || "");
check("중계: 전체 통합/개인 추적 토글", /전체 통합/.test(board.body) && /개인 추적/.test(board.body));
check("중계: 전체 통합 헤더 배지", /전체 통합 · \d+명 달리는 중/.test(board.body), (board.body.match(/전체 통합 · \d+명 달리는 중/) || [""])[0]);
check("중계: 오른쪽 지금 푸는 문제 카드", /지금 푸는 문제|미로 이동 중|탈출 완료/.test(board.body));

// ③ 중계를 보는 동안 새 참가자가 움직이면 중계가 따라오는지(같은 브라우저의 다른 탭)
const second = await joinAndMove(castBrowser, { width: 420, height: 820 }, "player2");
await cast.waitForTimeout(3200);
const after = await readCast();
check(
  "중계: 새 참가자 이동이 실시간 반영",
  JSON.stringify(board.positions) !== JSON.stringify(after.positions),
  `${board.positions[0]?.slice(0, 60)} → ${after.positions[0]?.slice(0, 60)}`,
);
check("중계: 새 참가자 닉네임도 표시", after.labels.some((label) => label.includes(second.name || "게스트")), after.labels.join(" | ").slice(0, 90));

// 순위표에서 선수 클릭 → 개인 추적 + 문제 카드
const row = cast.locator("main button").filter({ hasText: /\d+\/25/ }).first();
if (await row.count()) {
  await row.click().catch(() => {});
  await cast.waitForTimeout(2500);
  const single = await cast.evaluate(() => (document.body.innerText || "").replace(/\s+/g, " "));
  check("중계: 선수 클릭 → 개인 추적 전환", /개인 추적/.test(single));
  await cast.screenshot({ path: `${OUT}/cast-single.png`, animations: "disabled" }).catch(() => {});
}

// 깜박임 0회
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

await cast.locator("text=🌐 전체 통합").first().click({ timeout: 3000 }).catch(() => {});
await cast.waitForTimeout(1800);
await cast.screenshot({ path: `${OUT}/cast-all.png`, animations: "disabled" }).catch(() => {});
await cast.locator("[data-escape-cast]").first().screenshot({ path: `${OUT}/cast-map.png`, animations: "disabled" }).catch(() => {});

const report = { code: CODE, checks, errors };
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
await castBrowser.close().catch(() => {});
console.log(`\n${checks.every((entry) => entry.ok) && !errors.length ? "전체 통과" : "실패"} · checks=${checks.length} · errors=${errors.length} · code=${CODE}`);
process.exitCode = checks.every((entry) => entry.ok) && !errors.length ? 0 : 1;
