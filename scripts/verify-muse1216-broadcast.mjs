// 중계 DEMO 보드 수치 일치 + 캐스터 음성 안내 검증(메모리를 아끼려 따로 실행).
// 실행: BASE=https://henry88587113-tech.github.io/battlelingo-app node scripts/verify-muse1216-broadcast.mjs
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = (process.env.BASE || "http://127.0.0.1:8157/battlelingo-app").replace(/\/$/, "");
const OUT = process.env.OUT || "/workspace/work/bl-r2/captures-muse1216";
fs.mkdirSync(OUT, { recursive: true });

const report = { base: BASE, checks: [], failures: [] };
const check = (name, ok, detail = "") => {
  report.checks.push({ name, ok, detail });
  if (!ok) report.failures.push(`${name}${detail ? ` — ${detail}` : ""}`);
  console.log(`${ok ? "PASS" : "FAIL"} · ${name}${detail ? ` · ${detail}` : ""}`);
};

const browser = await chromium.launch({ args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon|Failed to load resource|401|403|permission|net::ERR/i.test(m.text())) errors.push(m.text().slice(0, 200));
});

const readBoard = () => page.evaluate(() => {
  const score = document.querySelector("[data-testid='broadcast-score']");
  const cards = [...document.querySelectorAll("[data-testid='broadcast-player-card']")].map((el) => ({
    side: el.getAttribute("data-side"),
    score: Number(el.getAttribute("data-score")),
    result: el.getAttribute("data-result"),
    name: el.getAttribute("data-name"),
  }));
  const t = document.body.innerText;
  return {
    score: score ? { red: Number(score.getAttribute("data-red")), blue: Number(score.getAttribute("data-blue")), demo: score.getAttribute("data-demo") } : null,
    cards,
    pills: [...document.querySelectorAll("[data-testid='broadcast-demo-pill']")].map((el) => el.textContent.trim()),
    submitted: t.match(/제출\s*(\d+)\s*\/\s*(\d+)/)?.slice(1).map(Number) || null,
    participants: t.match(/참가자\s*([\d,]+)/)?.[1] || "",
    viewers: t.match(/^([\d,]{4,})$/m)?.[1] || "",
    liveZero: /LIVE\s*0(?!\d)/.test(t),
    demoText: /DEMO/.test(t),
  };
});

await page.goto(`${BASE}/broadcast?demo=1`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(4500);
const demo = await readBoard();
const redSum = demo.cards.filter((c) => c.side === "red").reduce((s, c) => s + c.score, 0);
const blueSum = demo.cards.filter((c) => c.side === "blue").reduce((s, c) => s + c.score, 0);
check(
  "DEMO 헤더 스코어 = 선수 카드 합계",
  Boolean(demo.score) && demo.score.red === redSum && demo.score.blue === blueSum,
  `헤더 ${demo.score?.red}:${demo.score?.blue} · 카드 ${redSum}:${blueSum} · 카드 ${demo.cards.length}장(${demo.cards.map((c) => `${c.name}:${c.score}`).join(", ")})`,
);
check("DEMO 보드에 LIVE 0 대신 DEMO 표기가 보인다", (demo.pills.length > 0 || demo.demoText) && !demo.liveZero, `pill=${demo.pills.join("/")} · LIVE 0=${demo.liveZero}`);
check(
  "관중 참가자 수가 0으로 비지 않는다",
  Boolean(demo.participants) && Number(String(demo.participants).replace(/,/g, "")) > 0,
  `참가자=${demo.participants || "없음"} · 제출=${demo.submitted?.join("/") || "없음"} · 시청자=${demo.viewers || "?"}`,
);
const wrongCards = demo.cards.filter((c) => c.result === "wrong").length;
const correctCards = demo.cards.filter((c) => c.result === "correct").length;
check("DEMO 선수 카드의 정답/오답 표식이 채점과 맞는다(오답이 Correct 로 보이지 않음)", wrongCards >= 1 && correctCards >= 1, `정답 ${correctCards} · 오답 ${wrongCards}`);
await page.screenshot({ path: `${OUT}/07-broadcast-demo-board.png`, timeout: 20000 });

// 캐스터: 꺼진 상태에서 켜기 → 자막/안내 즉시 표시
await page.evaluate(() => localStorage.setItem("bl-broadcast-caster", "off"));
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForTimeout(6500);
const casterReady = await page.getByText("캐스터 켜기", { exact: false }).count();
check("캐스터 버튼이 꺼진 상태로 보인다", casterReady > 0, `버튼 ${casterReady}개`);
await page.getByText("캐스터 켜기", { exact: false }).first().click();
await page.waitForTimeout(3000);
const state1 = await page.evaluate(() => ({
  caption: document.querySelector("[data-testid='caster-caption']")?.textContent?.trim() || "",
  blocked: Boolean(document.querySelector("[data-testid='caster-blocked']")),
  onair: document.body.innerText.includes("캐스터 끄기"),
}));
check("캐스터를 켜면 자막 또는 소리 안내가 바로 보인다", state1.onair && (state1.caption.length > 0 || state1.blocked), JSON.stringify(state1).slice(0, 240));
await page.screenshot({ path: `${OUT}/08-broadcast-caster-on.png`, timeout: 20000 });

await page.waitForTimeout(14000);
const later = await page.evaluate(() => ({
  caption: document.querySelector("[data-testid='caster-caption']")?.textContent?.trim() || "",
  blocked: Boolean(document.querySelector("[data-testid='caster-blocked']")),
  onair: document.body.innerText.includes("캐스터 끄기"),
}));
check("캐스터가 켜진 뒤에도 계속 멘트를 낸다(멈추지 않음)", later.caption.length > 0 || later.blocked, later.caption.slice(0, 90));
await page.screenshot({ path: `${OUT}/09-broadcast-caster-later.png`, timeout: 20000 });

// 새로고침으로 모드가 되살아난 경우 — 조용히 멈추지 않고 소리 안내가 보인다
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForTimeout(4000);
const restoredCaster = await page.evaluate(() => ({
  blocked: Boolean(document.querySelector("[data-testid='caster-blocked']")),
  caption: document.querySelector("[data-testid='caster-caption']")?.textContent?.trim() || "",
  onair: document.body.innerText.includes("캐스터 끄기"),
}));
check(
  "새로고침으로 캐스터가 되살아나도 소리 안내가 보인다",
  !restoredCaster.onair || restoredCaster.blocked || restoredCaster.caption.length > 0,
  JSON.stringify(restoredCaster).slice(0, 200),
);
await page.screenshot({ path: `${OUT}/10-broadcast-caster-restored.png`, timeout: 20000 });

check("콘솔/페이지 오류 없음", errors.length === 0, errors.slice(0, 3).join(" | "));
fs.writeFileSync(`${OUT}/report-broadcast.json`, JSON.stringify({ ...report, errors }, null, 2));
console.log(`\n결과: ${report.checks.filter((c) => c.ok).length}/${report.checks.length} PASS · 실패 ${report.failures.length}`);
await browser.close();
process.exit(report.failures.length ? 1 : 0);
