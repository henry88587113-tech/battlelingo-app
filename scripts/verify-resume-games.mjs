// 학습게임 이어하기 — 저장된 판(문제 순서 + 문항 번호)이 새로고침 뒤 그대로 복원되는지 8종 전부 확인.
import { chromium } from "playwright";
const BASE = (process.env.BASE || "https://henry88587113-tech.github.io/battlelingo-app").replace(/\/$/, "");
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 950 }, locale: "ko-KR" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

const hud = () => page.evaluate(() => {
  const m = document.body.innerText.match(/(BLANK|ROUND|CHOICE|LISTEN|SPEED|ORDER|DICTATION|CONJUGATION|TIKI|IMAGE|TOPIK)\s*(\d+)\/(\d+)/);
  return m ? { label: m[1], index: Number(m[2]), total: Number(m[3]) } : null;
});

const games = ["fill-blank", "typing", "sentence-order", "verb-typing", "listening", "listening-dictation", "image-click", "tikkitaka"];
let pass = 0;
for (const game of games) {
  await page.goto(`${BASE}/korean-battle/${game}?level=beginner`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4000);
  const session = await page.evaluate((game) => {
    const key = Object.keys(localStorage).find((k) => k.startsWith("bl.solo.session.v1.") && k.includes(`:${game}:`));
    return key ? { key, value: JSON.parse(localStorage.getItem(key)) } : null;
  }, game);
  const first = await hud();
  if (!session || !first) {
    console.log(`SKIP · ${game} · 저장/헤더 없음`);
    continue;
  }
  // 저장된 판의 문항 번호를 3번째로 올려 두고 새로고침 — 복원 경로만 정확히 검사한다.
  const want = Math.min(2, (session.value.ids?.length || 1) - 1);
  await page.evaluate(({ key, value, want }) => {
    localStorage.setItem(key, JSON.stringify({ ...value, index: want, score: 20, stats: { score: 20, correct: 2, total: 2, maxCombo: 2 } }));
  }, { key: session.key, value: session.value, want });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4000);
  const restored = await hud();
  const score = await page.evaluate(() => {
    const m = document.body.innerText.match(/(?:점수|SCORE)\D{0,4}([\d,]+)/i);
    return m ? Number(m[1].replace(/,/g, "")) : null;
  });
  const ok = restored && restored.index === want + 1;
  if (ok) pass += 1;
  console.log(`${ok ? "PASS" : "FAIL"} · ${game} · 저장 index=${want} → 화면 ${restored?.index}/${restored?.total} (${restored?.label}) · 점수=${score}`);
}
console.log(`\n${pass}/${games.length} PASS · errors: ${errors.length ? errors.slice(0, 2).join(" | ") : "none"}`);
await browser.close();
