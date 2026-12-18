// AI 캐스터(한·영) 검증 — 3단 선택 · 실시간 멘트 · 큐/쿨다운 · 끄기 시 발화 0회
//
// 사용법
//   BASE=http://127.0.0.1:8133 node scripts/caster-verify.mjs
//   LIVE=1 PREFIX="" BASE=https://henry88587113-tech.github.io node scripts/caster-verify.mjs
//
// 검증 방식
//   · 실제 배포 번들을 그대로 띄우고, 중계 데이터만 window.__casterTest.feed() 로 넣는다.
//     (Firestore 실데이터를 건드리지 않고 '감지 → 멘트 생성 → 큐 → 음성' 경로를 그대로 태운다)
//   · 음성은 younggo-voice-api 로 나간 요청을 세어 확인한다(문장·성우·rate·pitch·HTTP 상태 포함).
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE || "http://127.0.0.1:8133";
const PREFIX = process.env.PREFIX ?? "/battlelingo-app";
const OUT = process.env.OUT || "/workspace/work/battlelingo-app/captures-caster";
const LIVE = process.env.LIVE === "1";
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const errors = [];
const bad = [];
const tts = [];
let mark = 0;

const CHROME_CANDIDATES = [
  "/workspace/tools/pwbrowsers/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell",
  "/workspace/tools/pwbrowsers/chromium-1255/chrome-linux64/chrome",
];
const browser = await chromium.launch({
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--disable-gpu", "--js-flags=--max-old-space-size=1536"],
  executablePath: process.env.CHROME || CHROME_CANDIDATES[0],
});
const ctx = await browser.newContext({ viewport: { width: 1680, height: 960 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();

page.on("console", (m) => {
  if (m.type() === "error") errors.push(`[console] ${m.text().slice(0, 240)}`);
});
page.on("pageerror", (e) => errors.push(`[pageerror] ${String(e.message).slice(0, 240)}`));
page.on("request", (req) => {
  const url = req.url();
  if (!url.includes("younggo-voice-api")) return;
  const query = new URL(url).searchParams;
  tts.push({ at: Date.now(), text: query.get("text") || "", voice: query.get("voice") || "", rate: query.get("rate") || "", pitch: query.get("pitch") || "", status: 0 });
});
page.on("response", (res) => {
  const url = res.url();
  if (url.includes("younggo-voice-api")) {
    const item = tts[tts.length - 1];
    if (item && !item.status) {
      item.status = res.status();
      item.type = res.headers()["content-type"] || "";
    }
  } else if (res.status() >= 400) {
    bad.push(`${res.status()} ${url.slice(0, 120)}`);
  }
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ok200 = (list) => list.filter((row) => row.status >= 200);
const state = () => page.evaluate(() => (window.__casterTest ? window.__casterTest.state() : null));
const feed = (rows, status) =>
  page.evaluate(
    ([list, st]) => {
      window.__casterTest.feed(list);
      if (st != null) window.__casterTest.status(st);
    },
    [rows, status ?? null],
  );
const push = (name, ok, detail) => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? "PASS" : "FAIL"} · ${name}${detail ? " — " + (typeof detail === "string" ? detail : JSON.stringify(detail)) : ""}`);
};

/** 새 음성이 실제로 나갈 때까지(또는 끝날 때까지) 기다린다 */
async function waitSpoken(before, timeout = 16000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const now = await state();
    const fresh = ok200(tts.slice(before));
    if (fresh.length && !now?.speaking && !(now?.queued || []).length) return { fresh, now };
    await sleep(500);
  }
  return { fresh: ok200(tts.slice(before)), now: await state() };
}

/** 큐가 빌 때까지(다음 입력 전 정리) */
async function waitIdle(timeout = 14000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const now = await state();
    if (now && !now.speaking && !(now.queued || []).length) return now;
    await sleep(400);
  }
  return state();
}

/** 중계화면을 연다 — 라이브(GitHub Pages)에서는 딥링크가 404.html 로 떨어지므로 앱 안에서 이동한다 */
async function openBroadcast(pg, query = "?channel=escape") {
  if (LIVE) {
    await pg.goto(`${BASE}${PREFIX}/`, { waitUntil: "domcontentloaded" });
    await pg.waitForTimeout(4500);
    await pg.evaluate((q) => {
      history.pushState({}, "", "broadcast" + q);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }, query);
    await pg.waitForTimeout(5000);
  } else {
    await pg.goto(`${BASE}${PREFIX}/broadcast${query}`, { waitUntil: "domcontentloaded" });
    await pg.waitForTimeout(6000);
  }
}

await openBroadcast(page, "?channel=escape&castertest=1");
await page.waitForTimeout(2000);

/* ───────────────────── 1) 3개 버튼이 보인다 ───────────────────── */
const buttons = page.locator('[data-no-i18n] button[aria-pressed]');
const count = await buttons.count();
const labels = [];
for (let i = 0; i < count; i += 1) labels.push((await buttons.nth(i).innerText()).replace(/\s+/g, " ").trim());
const pressed = [];
for (let i = 0; i < count; i += 1) pressed.push(await buttons.nth(i).getAttribute("aria-pressed"));
push("3단 선택 버튼(끄기/한국어/영어)", count === 3 && labels.join("|").includes("한국어") && labels.join("|").includes("영어"), { labels, pressed });
const headerBox = await page.locator("header").first().boundingBox();
if (headerBox) await page.screenshot({ path: `${OUT}/01-header-caster.png`, clip: headerBox });

/* ───────────────────── 2) 한국어 캐스터 ───────────────────── */
mark = tts.length;
await page.getByRole("button", { name: /한국어/ }).first().click();
const koWait = await waitSpoken(mark, 18000);
push(
  "한국어 켜기 → 인사 멘트 생성·재생(성우 인준 · +12% · +4Hz)",
  koWait.fresh.length >= 1 &&
    koWait.fresh[0].voice === "ko-KR-InJoonNeural" &&
    koWait.fresh[0].rate === "+12%" &&
    koWait.fresh[0].pitch === "+4Hz" &&
    koWait.fresh[0].status === 200,
  { requests: koWait.fresh, mode: koWait.now?.mode },
);
push("한국어 모드 상태(ko)", koWait.now?.mode === "ko", { mode: koWait.now?.mode });
await page.screenshot({ path: `${OUT}/02-ko-intro.png` });

const P1 = { uid: "t1", name: "민서", doors: 0, penalties: 0, escapedMs: null, activeDoor: "", activeKind: "", lastDoorId: "", lastDoorKind: "" };
const P2 = { uid: "t2", name: "지훈", doors: 0, penalties: 0, escapedMs: null, activeDoor: "", activeKind: "", lastDoorId: "", lastDoorKind: "" };

/**
 * 중계 데이터를 한 단계 밀어 넣고 결과를 본다.
 * expect: 기대하는 멘트 종류 / quiet: 이번엔 아무 멘트도 나면 안 됨 / settle: 입력 전 대기(쿨다운 비우기)
 */
async function step(name, rows, { expect = null, quiet = false, settle = 0, status = "live", shot } = {}) {
  await waitIdle();
  if (settle) await sleep(settle);
  const before = tts.length;
  await feed(rows, status);
  const { fresh, now } = await waitSpoken(before, quiet ? 7000 : 16000);
  const kindOk = !expect || now?.lastKind === expect;
  const ok = quiet ? fresh.length === 0 : fresh.length >= 1 && kindOk;
  push(`멘트 · ${name}`, ok, {
    sent: fresh.map((row) => row.text),
    lastKind: now?.lastKind,
    line: now?.lastLine,
    spoken: now?.spoken,
    skipped: now?.skipped,
    tracked: now?.tracked,
  });
  if (shot) await page.screenshot({ path: `${OUT}/${shot}` });
  return fresh;
}

await page.evaluate(() => window.__casterTest.reset());
await waitIdle(4000);
await step("경기 시작", [P1, P2], { expect: "start", shot: "03-ko-start.png" });
await step("첫 선두(민서 2문) — 멘트 없이 기준선만", [{ ...P1, doors: 2 }, P2], { quiet: true });
await step("선두 교체(지훈 7문 역전)", [{ ...P1, doors: 5 }, { ...P2, doors: 7 }], { expect: "lead", settle: 12000, shot: "04-ko-lead.png" });
await step("보스 문 진입", [{ ...P1, doors: 6, activeDoor: "B1", activeKind: "boss" }, { ...P2, doors: 7 }], { expect: "boss", shot: "05-ko-boss.png" });
await step("오답 1.5초 잠금", [{ ...P1, doors: 6, penalties: 1 }, { ...P2, doors: 7 }], { expect: "lock", shot: "06-ko-lock.png" });
await step("보스 문 돌파", [{ ...P1, doors: 6, penalties: 1, lastDoorId: "B1", lastDoorKind: "boss" }, { ...P2, doors: 7 }], { expect: "bossCleared", settle: 7500 });
await step("탈출·우승", [{ ...P1, doors: 25, escapedMs: 95000, penalties: 1, lastDoorId: "B1", lastDoorKind: "boss" }, { ...P2, doors: 7 }], { expect: "win", shot: "07-ko-win.png" });
await step("추가 탈출", [{ ...P1, doors: 25, escapedMs: 95000, penalties: 1, lastDoorId: "B1", lastDoorKind: "boss" }, { ...P2, doors: 25, escapedMs: 128000 }], { expect: "escape", settle: 5000 });

/* ───────────────────── 3) 영어 캐스터 ───────────────────── */
mark = tts.length;
await page.getByRole("button", { name: /^🎙️?\s*영어$/ }).first().click();
const enWait = await waitSpoken(mark, 18000);
push(
  "영어 켜기 → 인사 멘트(영어 성우 Guy · +12% · +2Hz)",
  enWait.fresh.length >= 1 &&
    enWait.fresh[0].voice === "en-US-GuyNeural" &&
    enWait.fresh[0].rate === "+12%" &&
    enWait.fresh[0].pitch === "+2Hz" &&
    enWait.fresh[0].status === 200,
  { requests: enWait.fresh, mode: enWait.now?.mode },
);
await page.screenshot({ path: `${OUT}/08-en-intro.png` });

await waitIdle(4000);
mark = tts.length;
// 영어 모드에서 새 기준선을 넣어 '경기 시작'부터 다시 본다(실데이터 행이 섮이지 않게 한 번에 넘긴다)
await page.evaluate(([a, b]) => window.__casterTest.reset([a, b]), [P1, P2]);
{
  const fresh = await waitSpoken(mark, 16000);
  const now = fresh.now;
  push("멘트 · 영어 · 경기 시작", fresh.fresh.length >= 1 && now?.lastKind === "start", {
    sent: fresh.fresh.map((row) => row.text),
    lastKind: now?.lastKind,
    line: now?.lastLine,
  });
}
await page.screenshot({ path: `${OUT}/09-en-start.png` });
await step("영어 · 첫 선두(지훈 4문) — 멘트 없이 기준선만", [{ ...P1, doors: 1 }, { ...P2, doors: 4 }], { quiet: true });
await step("영어 · 선두 교체(민서 6문 역전)", [{ ...P1, doors: 6 }, { ...P2, doors: 4 }], { expect: "lead", settle: 12000, shot: "10-en-lead.png" });
const enLines = ok200(tts.slice(mark)).map((row) => row.text);
push(
  "영어 모드 문장이 모두 영어(성우 Guy)로 나감",
  enLines.length >= 2 && enLines.every((text) => row0(text)) && ok200(tts.slice(mark)).every((row) => row.voice === "en-US-GuyNeural"),
  { lines: enLines.slice(-4) },
);
function row0(text) {
  // 선수 이름(한글)은 고유명사라 그대로 둔다 — 문장 뼈대에 한글이 없어야 한다.
  return !/[가-힣]/.test(String(text).replace(/민서|지훈/g, ""));
}

/* ───────────────────── 4) 큐·쿨다운(목소리 겹침 방지) ───────────────────── */
await page.evaluate(() => window.__casterTest.reset());
await waitIdle(6000);
await feed([P1, P2], "live");
await sleep(3000);
const burstMark = tts.length;
// 같은 순간(오답·선두 교체)을 6번 연달아 밀어 넣어도 멘트가 쏟아지지 않아야 한다
for (let i = 0; i < 6; i += 1) {
  await feed([{ ...P1, doors: 1 + i, penalties: i + 1 }, { ...P2, doors: 0 }], "live");
  await sleep(160);
}
const burstWait = await waitSpoken(burstMark, 14000);
push("1회 1멘트 큐 + 쿨다운(연속 6회 입력 → 멘트 3건 이하)", burstWait.fresh.length <= 3, {
  sent: burstWait.fresh.map((row) => row.text),
  spoken: burstWait.now?.spoken,
  skipped: burstWait.now?.skipped,
  queued: burstWait.now?.queued,
});
push("동시 발화 없음(대기 큐 1건 이하 유지)", (burstWait.now?.queued || []).length <= 1, { queued: burstWait.now?.queued });

/* ───────────────────── 5) 캐스터 끄기 → 발화 0회 ───────────────────── */
await page.getByRole("button", { name: /캐스터 끄기/ }).first().click();
await page.waitForTimeout(1500);
const offState = await state();
const offMark = tts.length;
await page.evaluate(() => window.__casterTest.reset());
await feed([P1, P2], "live");
await sleep(3000);
for (let i = 1; i <= 5; i += 1) {
  await feed(
    [
      { ...P1, doors: i * 3, penalties: i === 3 ? 2 : 0, activeDoor: i === 4 ? "B2" : "", activeKind: i === 4 ? "boss" : "" },
      { ...P2, doors: i * 2 },
    ],
    "live",
  );
  await sleep(1200);
}
await feed([{ ...P1, doors: 25, escapedMs: 88000 }, { ...P2, doors: 14 }], "live");
await sleep(8000);
const offRequests = tts.slice(offMark);
const offAfter = await state();
push(
  "캐스터 끄기 → 발화 0회(모드 off · 자막 없음)",
  offState?.mode === "off" && offRequests.length === 0 && offAfter?.spoken === offState?.spoken && !offAfter?.caption,
  { mode: offState?.mode, requests: offRequests.length, spokenBefore: offState?.spoken, spokenAfter: offAfter?.spoken, caption: offAfter?.caption },
);
await page.screenshot({ path: `${OUT}/11-off.png` });

/* ───────────────────── 6) 모바일 폭에서도 3버튼 ───────────────────── */
await page.setViewportSize({ width: 390, height: 844 });
await openBroadcast(page, "?channel=escape");
await page.waitForTimeout(3000);
const mCount = await page.locator('[data-no-i18n] button[aria-pressed]').count();
push("모바일(390px)에서도 3버튼 표시", mCount === 3, { count: mCount });
await page.screenshot({ path: `${OUT}/12-mobile-header.png`, clip: { x: 0, y: 0, width: 390, height: 110 } });

/* ───────────────────── 7) 콘솔 에러 ───────────────────── */
push("콘솔 에러 0건", errors.length === 0, errors.slice(0, 6));
push("캐스터 음성 API 4xx/5xx 없음", !bad.some((row) => row.includes("younggo-voice-api")), bad.slice(0, 4));

const summary = {
  base: BASE,
  live: LIVE,
  passed: results.filter((row) => row.ok).length,
  total: results.length,
  results,
  ttsTotal: tts.length,
  ttsSample: tts.slice(-6),
  badResponses: bad,
  errors,
};
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(summary, null, 2));
console.log(`\n=== ${summary.passed}/${summary.total} PASS · TTS ${tts.length}건 · errors ${errors.length} · 4xx ${bad.length}`);
await browser.close();
process.exit(summary.passed === summary.total ? 0 : 1);
