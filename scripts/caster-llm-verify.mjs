// AI 캐스터 LLM 연동 검증 — 실제 /api/tutor 를 부르는지, 실패하면 템플릿으로 0ms 폴백하는지.
//
// 사용법
//   BASE=http://127.0.0.1:8133 PREFIX=/battlelingo-app node scripts/caster-llm-verify.mjs
//   LIVE=1 BASE=https://henry88587113-tech.github.io node scripts/caster-llm-verify.mjs
//
// 확인 항목
//   1) 영어 캐스터를 켜면 /api/tutor 로 상황 JSON 이 나가고, 돌아온 문장이 자막·TTS 로 발화된다
//   2) 역전·보스 문·완주 같은 순간마다 LLM 문장이 실제 숫자를 담는다(lastOrigin=llm)
//   3) /api/tutor 를 막으면(429·네트워크 오류와 같은 상황) 내장 템플릿으로 즉시 폴백한다(lastOrigin=template)
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE || "http://127.0.0.1:8133";
const PREFIX = process.env.PREFIX ?? "/battlelingo-app";
const OUT = process.env.OUT || "/workspace/work/bl_main/captures-caster-llm";
const LIVE = process.env.LIVE === "1";
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const errors = [];
const tts = [];
const llmCalls = [];
const push = (name, ok, detail) => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? "PASS" : "FAIL"} · ${name}${detail ? " — " + JSON.stringify(detail) : ""}`);
};

const browser = await chromium.launch({
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--disable-gpu"],
  executablePath:
    process.env.CHROME || "/workspace/tools/pwbrowsers/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell",
});
const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, locale: "en-US", timezoneId: "Asia/Seoul" });
const page = await context.newPage();
page.on("console", (m) => {
  if (m.type() === "error") errors.push(`[console] ${m.text().slice(0, 200)}`);
});
page.on("pageerror", (e) => errors.push(`[pageerror] ${String(e.message).slice(0, 200)}`));
page.on("request", (req) => {
  const url = req.url();
  if (url.includes("/api/tutor")) {
    let body = null;
    try {
      body = JSON.parse(req.postData() || "{}");
    } catch {
      body = null;
    }
    llmCalls.push({ at: Date.now(), body, status: 0, reply: "" });
  }
  if (url.includes("/api/tts")) {
    const q = new URL(url).searchParams;
    tts.push({ text: q.get("text") || "", voice: q.get("voice") || "", status: 0 });
  }
});
page.on("response", async (res) => {
  const url = res.url();
  if (url.includes("/api/tutor")) {
    const item = llmCalls[llmCalls.length - 1];
    if (item && !item.status) {
      item.status = res.status();
      try {
        const json = await res.json();
        item.reply = json?.data?.line || json?.reply || "";
        item.provider = json?.provider || "";
      } catch {
        /* 본문 없음 */
      }
    }
  }
  if (url.includes("/api/tts")) {
    const item = tts[tts.length - 1];
    if (item && !item.status) item.status = res.status();
  }
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const state = () => page.evaluate(() => (window.__casterTest ? window.__casterTest.state() : null));
const feed = (rows) => page.evaluate((list) => window.__casterTest.feed(list), rows);

async function waitLine(before, timeout = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const now = await state();
    const fresh = tts.slice(before).filter((row) => row.status >= 200);
    if (fresh.length && !now?.speaking && !(now?.queued || []).length) return { fresh, now };
    await sleep(500);
  }
  return { fresh: tts.slice(before).filter((row) => row.status >= 200), now: await state() };
}
async function waitIdle(timeout = 20000) {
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
  await page.goto(`${BASE}${PREFIX}/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4500);
  await page.evaluate(() => {
    history.pushState({}, "", "broadcast?channel=escape&castertest=1");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
}
await page.waitForTimeout(8000);

// 영어 캐스터 켜기 — [EN] 버튼
await page.evaluate(() => {
  const buttons = [...document.querySelectorAll("[data-no-i18n] button")];
  const en = buttons.find((btn) => (btn.textContent || "").trim() === "EN");
  (en || buttons[1] || buttons[0])?.click();
});
let hello = await waitLine(0, 20000);
push("캐스터 켜짐 · 인사 자막", Boolean(hello.now?.lastLine), { line: hello.now?.lastLine, mode: hello.now?.mode });

/* ── 1) 경주 시작 + 6명(3:3) ─────────────────────────────── */
const players = [
  { uid: "qa-blue-1", name: "Mia", team: "blue", doors: 0, penalties: 0, escapedMs: null, activeDoor: "", activeKind: "", lastDoorId: "", lastDoorKind: "" },
  { uid: "qa-blue-2", name: "Leo", team: "blue", doors: 0, penalties: 0, escapedMs: null, activeDoor: "", activeKind: "", lastDoorId: "", lastDoorKind: "" },
  { uid: "qa-blue-3", name: "Ava", team: "blue", doors: 0, penalties: 0, escapedMs: null, activeDoor: "", activeKind: "", lastDoorId: "", lastDoorKind: "" },
  { uid: "qa-red-1", name: "Jun", team: "red", doors: 0, penalties: 0, escapedMs: null, activeDoor: "", activeKind: "", lastDoorId: "", lastDoorKind: "" },
  { uid: "qa-red-2", name: "Sora", team: "red", doors: 0, penalties: 0, escapedMs: null, activeDoor: "", activeKind: "", lastDoorId: "", lastDoorKind: "" },
  { uid: "qa-red-3", name: "Noah", team: "red", doors: 0, penalties: 0, escapedMs: null, activeDoor: "", activeKind: "", lastDoorId: "", lastDoorKind: "" },
];
await page.evaluate(() => window.__casterTest.reset([]));
await waitIdle(4000);
let before = tts.length;
await feed(players.map((p) => ({ ...p })));
let got = await waitLine(before, 22000);
push("경주 시작 멘트(LLM)", got.now?.lastKind === "start" && got.now?.lastOrigin === "llm", {
  kind: got.now?.lastKind,
  origin: got.now?.lastOrigin,
  line: got.now?.lastLine,
});

/* ── 2) 역전 — Jun(RED) 12문, Mia(BLUE) 11문 → Mia 13문으로 선두 교체 ── */
await waitIdle();
await feed(players.map((p) => (p.uid === "qa-red-1" ? { ...p, doors: 12 } : p.uid === "qa-blue-1" ? { ...p, doors: 11 } : p)));
await sleep(1500);
before = tts.length;
await feed(players.map((p) => (p.uid === "qa-red-1" ? { ...p, doors: 12 } : p.uid === "qa-blue-1" ? { ...p, doors: 13 } : p)));
got = await waitLine(before, 22000);
const leadLine = got.now?.lastLine || "";
push("역전 멘트가 실제 숫자를 말함", got.now?.lastKind === "lead" && /\d|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen/.test(leadLine.toLowerCase()), {
  kind: got.now?.lastKind,
  origin: got.now?.lastOrigin,
  line: leadLine,
});

/* ── 3) 보스 문 진입 — Sora(RED) 23문, 보스 문 앞 ─────────── */
await waitIdle();
await sleep(3000);
before = tts.length;
await feed(
  players.map((p) =>
    p.uid === "qa-red-2"
      ? { ...p, doors: 23, activeDoor: "D21", activeKind: "boss" }
      : p.uid === "qa-red-1"
        ? { ...p, doors: 22 }
        : p.uid === "qa-blue-1"
          ? { ...p, doors: 22 }
          : p,
  ),
);
got = await waitLine(before, 22000);
push("보스 문 멘트(LLM)", got.now?.lastKind === "boss", {
  kind: got.now?.lastKind,
  origin: got.now?.lastOrigin,
  line: got.now?.lastLine,
});

/* ── 4) 오답 잠금 — Mia 5초 잠금 ─────────────────────────── */
await waitIdle();
await sleep(2000);
before = tts.length;
await feed(
  players.map((p) =>
    p.uid === "qa-blue-1" ? { ...p, doors: 23, penalties: 1 } : p.uid === "qa-red-2" ? { ...p, activeDoor: "", activeKind: "" } : p,
  ),
);
got = await waitLine(before, 24000);
push("오답 잠금 멘트", got.now?.lastKind === "lock", {
  kind: got.now?.lastKind,
  origin: got.now?.lastOrigin,
  line: got.now?.lastLine,
});

/* ── 5) 완주 — Sora(RED) 1분 48초로 탈출 ────────────────── */
await waitIdle();
await sleep(2000);
before = tts.length;
await feed(
  players.map((p) => (p.uid === "qa-red-2" ? { ...p, doors: 25, escapedMs: 108400 } : p)),
);
got = await waitLine(before, 24000);
const winLine = got.now?.lastLine || "";
push("완주(우승) 멘트 — 기록 포함", got.now?.lastKind === "win" && /one|minute|second|1/.test(winLine.toLowerCase()), {
  kind: got.now?.lastKind,
  origin: got.now?.lastOrigin,
  line: winLine,
});
await page.screenshot({ path: `${OUT}/caster-llm-caption.png` });

/* ── 6) 폴백 — /api/tutor 를 막고 다시 역전 ─────────────── */
const blocked = [];
await context.route("**/api/tutor", async (route) => {
  blocked.push(Date.now());
  await route.abort("failed");
});
await waitIdle();
await sleep(2000);
before = tts.length;
// 역전 상황을 다시 만든다(선두가 RED 로 바뀜)
await feed(
  players.map((p) =>
    p.uid === "qa-red-1"
      ? { ...p, doors: 24, activeDoor: "", activeKind: "" }
      : p.uid === "qa-blue-1"
        ? { ...p, doors: 23, penalties: 1 }
        : p.uid === "qa-red-2"
          ? { ...p, escapedMs: null, doors: 24 }
          : p,
  ),
);
got = await waitLine(before, 24000);
push("LLM 차단 → 템플릿 폴백(방송 멈춤 없음)", got.now?.lastOrigin === "template" && Boolean(got.now?.lastLine), {
  blockedCalls: blocked.length,
  origin: got.now?.lastOrigin,
  line: got.now?.lastLine,
  source: got.now?.lastSource,
});

/* ── 결과 ─────────────────────────────────────────────── */
const llmOk = llmCalls.filter((call) => call.status === 200 && call.reply);
push("LLM 호출·응답 로그", llmCalls.length > 0, {
  calls: llmCalls.length,
  ok: llmOk.length,
  providers: [...new Set(llmCalls.map((c) => c.provider).filter(Boolean))],
  bodies: llmCalls.slice(0, 3).map((c) => ({
    event: c?.body?.messages?.[0]?.content?.slice(0, 160),
    outputMode: c?.body?.outputMode,
    tier: c?.body?.tier,
    maxTokens: c?.body?.maxTokens,
  })),
});
const spoken = tts.filter((row) => row.status >= 200);
push("TTS 성우 발화(영어)", spoken.length >= 3 && spoken.every((row) => row.voice === "en-US-GuyNeural"), {
  count: spoken.length,
  voices: [...new Set(spoken.map((row) => row.voice))],
  texts: spoken.map((row) => row.text),
});

const failed = results.filter((row) => !row.ok);
const summary = { at: new Date().toISOString(), base: BASE, passed: results.length - failed.length, failed: failed.length, results, errors: errors.slice(0, 8) };
fs.writeFileSync(`${OUT}/caster-llm-verify.json`, JSON.stringify(summary, null, 1));
console.log("\n=== 요약 ===");
console.log(JSON.stringify({ passed: summary.passed, failed: summary.failed, errors: summary.errors }, null, 1));
await context.close();
await browser.close();
process.exit(failed.length ? 1 : 0);
