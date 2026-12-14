// 대회 경기(3:3 매치룸) 캐스터 검증 — 시작 · 역전 · 종료(승리) 멘트
//
// 사용법
//   BASE=http://127.0.0.1:8133 node scripts/caster-verify-match.mjs
//   LIVE=1 PREFIX="" BASE=https://henry88587113-tech.github.io/battlelingo-app node scripts/caster-verify-match.mjs
//
// 검증 방식 — 방탈출 검증(caster-verify.mjs)과 같다. 배포 번들을 띄우고 경기 데이터만
// window.__casterTest.match() 로 바꿔 '감지 → 멘트 → 음성' 경로를 실제로 태운다.
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE || "http://127.0.0.1:8133";
const PREFIX = process.env.PREFIX ?? "/battlelingo-app";
const OUT = process.env.OUT || "/workspace/work/battlelingo-app/captures-caster";
const LIVE = process.env.LIVE === "1";
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const errors = [];
const tts = [];
const push = (name, ok, detail) => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? "PASS" : "FAIL"} · ${name}${detail ? " — " + JSON.stringify(detail) : ""}`);
};

const browser = await chromium.launch({
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--disable-gpu"],
  executablePath:
    process.env.CHROME || "/workspace/tools/pwbrowsers/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell",
});
const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 }, locale: "ko-KR", timezoneId: "Asia/Seoul" })).newPage();
page.on("console", (m) => {
  if (m.type() === "error") errors.push(`[console] ${m.text().slice(0, 200)}`);
});
page.on("pageerror", (e) => errors.push(`[pageerror] ${String(e.message).slice(0, 200)}`));
page.on("request", (req) => {
  if (!req.url().includes("younggo-voice-api")) return;
  const q = new URL(req.url()).searchParams;
  tts.push({ text: q.get("text") || "", voice: q.get("voice") || "", rate: q.get("rate") || "", pitch: q.get("pitch") || "", status: 0 });
});
page.on("response", (res) => {
  if (!res.url().includes("younggo-voice-api")) return;
  const item = tts[tts.length - 1];
  if (item && !item.status) item.status = res.status();
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const state = () => page.evaluate(() => (window.__casterTest ? window.__casterTest.state() : null));
const setMatch = (value) => page.evaluate((v) => window.__casterTest.match(v), value);

async function waitLine(before, timeout = 16000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const now = await state();
    const fresh = tts.slice(before).filter((row) => row.status >= 200);
    if (fresh.length && !now?.speaking && !(now?.queued || []).length) return { fresh, now };
    await sleep(500);
  }
  return { fresh: tts.slice(before).filter((row) => row.status >= 200), now: await state() };
}
async function waitIdle(timeout = 14000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const now = await state();
    if (now && !now.speaking && !(now.queued || []).length) return now;
    await sleep(400);
  }
  return state();
}

if (LIVE) {
  await page.goto(`${BASE}${PREFIX}/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4500);
  await page.evaluate(() => {
    history.pushState({}, "", "broadcast?channel=escape&castertest=1");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
} else {
  await page.goto(`${BASE}${PREFIX}/broadcast?channel=escape&castertest=1`, { waitUntil: "domcontentloaded" });
}
await page.waitForTimeout(7000);

// 한국어 캐스터 켜기
await page.evaluate(() => {
  [...document.querySelectorAll('[data-no-i18n] button[aria-pressed]')][1].click();
});
await waitLine(0, 18000);

// 대회 경기 3:3 — 시작
await page.evaluate(() => window.__casterTest.reset());
await waitIdle(3000);
let before = tts.length;
await setMatch({ status: "live", red: 0, blue: 0, redTeam: "블루킷", blueTeam: "레드문" });
let got = await waitLine(before);
push("대회 경기 시작 멘트", got.fresh.length >= 1 && got.now?.lastKind === "matchStart", {
  sent: got.fresh.map((row) => row.text),
  matchStatus: got.now?.matchStatus,
});

// 한쪽이 앞서감(첫 리드 — 역전 아님)
await waitIdle();
before = tts.length;
await setMatch({ status: "live", red: 2, blue: 1, redTeam: "블루킷", blueTeam: "레드문" });
await sleep(3500);
let after = await state();
push("첫 리드에서는 멘트 없음(기준선만)", tts.slice(before).filter((row) => row.status >= 200).length === 0 && after?.matchSide === "red", {
  side: after?.matchSide,
  sent: tts.slice(before).filter((row) => row.status >= 200).map((row) => row.text),
});

// 역전
await sleep(12000); // matchLead 쿨다운(12초) 비우기
before = tts.length;
await setMatch({ status: "live", red: 2, blue: 4, redTeam: "블루킷", blueTeam: "레드문" });
got = await waitLine(before);
push("대회 경기 역전 멘트", got.fresh.length >= 1 && got.now?.lastKind === "matchLead", {
  sent: got.fresh.map((row) => row.text),
  side: got.now?.matchSide,
});

// 종료
await waitIdle();
before = tts.length;
await setMatch({ status: "finished", red: 2, blue: 4, redTeam: "블루킷", blueTeam: "레드문" });
got = await waitLine(before);
push("대회 경기 종료(승리) 멘트", got.fresh.length >= 1 && got.now?.lastKind === "victory", {
  sent: got.fresh.map((row) => row.text),
});
await page.screenshot({ path: `${OUT}/20-match-victory.png` });

push("콘솔 에러 0건", errors.length === 0, errors.slice(0, 4));
const summary = {
  base: BASE,
  live: LIVE,
  passed: results.filter((row) => row.ok).length,
  total: results.length,
  results,
  tts: tts.filter((row) => row.status >= 200),
  errors,
};
fs.writeFileSync(`${OUT}/report-match.json`, JSON.stringify(summary, null, 2));
console.log(`\n=== ${summary.passed}/${summary.total} PASS · TTS ${summary.tts.length}건 · errors ${errors.length}`);
await browser.close();
process.exit(summary.passed === summary.total ? 0 : 1);
