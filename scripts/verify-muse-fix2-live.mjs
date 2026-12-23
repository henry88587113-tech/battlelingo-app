// 2026-12-24 뮤즈 FAIL #1 최종 라이브 검증 — /broadcast?code=RN2Z7U
//  · 신선한 비로그인(incognito) 컨텍스트로 모바일 390×844 · 데스크톱 1280×720 · 1440×900 각 3회 연속
//  · 490 : 240 · 한국어 1팀 승리! · 5게임 기록지 가 실제로 화면에 보이는지(가시성 포함) 확인
//  · 덤: 소문자 code · 끝 슬래시 · SW 워밍 새로고침 · 모바일 '목록' 닫고 '직접 선택한 방' 카드로 재열기
import { chromium } from "playwright";
import fs from "node:fs";

const OUT = process.env.OUT || "/workspace/battlelingo-app/captures-muse-fix2";
fs.mkdirSync(OUT, { recursive: true });
const TARGET = process.env.TARGET || "https://battlelingo.com/broadcast?code=RN2Z7U";

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const report = { url: TARGET, startedAt: new Date().toISOString(), runs: [], extras: [], pass: true };

async function probe(page) {
  return page.evaluate(() => {
    const visible = (needle) => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if (!node.textContent.includes(needle)) continue;
        const el = node.parentElement;
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        if (style.visibility === "hidden" || style.display === "none" || Number(style.opacity) === 0) continue;
        if (rect.width < 1 || rect.height < 1) continue;
        // 뷰포트 안에 실제로 걸리는지(가려진 목록 텍스트와 구분)
        if (rect.bottom < 0 || rect.top > innerHeight || rect.right < 0 || rect.left > innerWidth) continue;
        const x = Math.min(Math.max(rect.left + 2, 0), innerWidth - 1);
        const y = Math.min(Math.max(rect.top + 2, 0), innerHeight - 1);
        if (document.elementFromPoint(x, y)) return true;
      }
      return false;
    };
    const text = document.body.innerText;
    return {
      url: location.href,
      win490: visible("490"),
      win240: visible("240"),
      winVictory: visible("한국어 1팀 승리"),
      winSheet: visible("5게임 릴레이 공식 기록지"),
      has490: text.includes("490"),
      has240: text.includes("240"),
      hasVictory: text.includes("한국어 1팀 승리"),
      hasSheet: /5게임 릴레이 공식 기록지/.test(text),
      hasWalletLoading: text.includes("방 정보를 불러오는 중") && !text.includes("한국어 1팀 승리"),
      overlayBoard: Boolean(document.querySelector(".fixed.inset-0.z-\\[60\\]")),
    };
  });
}

async function waitForScoreboard(page, ms = 10000) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < ms) {
    try {
      last = await probe(page);
      if (last.win490 && last.win240 && last.winVictory && last.winSheet) {
        return { ok: true, waitedMs: Date.now() - started, state: last };
      }
    } catch {
      /* 페이지 전환 중 */
    }
    await page.waitForTimeout(400);
  }
  return { ok: false, waitedMs: Date.now() - started, state: last };
}

async function freshRun(label, viewport, url, shot) {
  const ctx = await browser.newContext({
    viewport,
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
    isMobile: viewport.width < 600,
    hasTouch: viewport.width < 600,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 160)));
  await page.goto(url, { waitUntil: "domcontentloaded" });
  const res = await waitForScoreboard(page, 10000);
  if (shot) await page.screenshot({ path: `${OUT}/${shot}.png` });
  const bundle = await page.evaluate(() => {
    const s = [...document.scripts].map((x) => x.src).find((x) => x.includes("/assets/index-"));
    return s ? s.split("/").pop() : "";
  });
  const out = { label, viewport, url: page.url(), bundle, ok: res.ok, waitedMs: res.waitedMs, state: res.state, errors };
  if (!res.ok) report.pass = false;
  console.log(`${res.ok ? "PASS" : "FAIL"} · ${label} · ${res.waitedMs}ms · ${JSON.stringify(res.state)}`);
  await ctx.close();
  return out;
}

// ── 본 검증: 모바일 390×844 · 데스크톱 1280×720 · 1440×900 각각 신선한 컨텍스트 3회 연속 ──
for (const [tag, viewport] of [
  ["mobile-390", { width: 390, height: 844 }],
  ["desktop-1280", { width: 1280, height: 720 }],
  ["desktop-1440", { width: 1440, height: 900 }],
]) {
  for (let i = 1; i <= 3; i += 1) {
    const run = await freshRun(`${tag}-run${i}`, viewport, TARGET, `after-${tag}-run${i}`);
    report.runs.push(run);
  }
}

// ── 덤 검증 ──
// 1) 소문자 code (모바일)
report.extras.push(await freshRun("lowercase-code-mobile", { width: 390, height: 844 }, "https://battlelingo.com/broadcast?code=rn2z7u", "after-mobile-390-lowercase"));
// 2) 끝 슬래시 (데스크톱·모바일)
report.extras.push(await freshRun("trailing-slash-desktop", { width: 1280, height: 720 }, "https://battlelingo.com/broadcast/?code=RN2Z7U", "after-desktop-1280-trailing-slash"));
report.extras.push(await freshRun("trailing-slash-mobile", { width: 390, height: 844 }, "https://battlelingo.com/broadcast/?code=RN2Z7U", "after-mobile-390-trailing-slash"));

// 3) 워밍 새로고침(서비스워커 등록 후 reload) — 같은 컨텍스트에서 2번째 로드
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "ko-KR", timezoneId: "Asia/Seoul", isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(TARGET, { waitUntil: "domcontentloaded" });
  const first = await waitForScoreboard(page, 10000);
  await page.waitForTimeout(1500);
  await page.reload({ waitUntil: "domcontentloaded" });
  const second = await waitForScoreboard(page, 10000);
  const sw = await page.evaluate(async () => {
    try {
      const regs = await navigator.serviceWorker?.getRegistrations?.();
      return regs ? regs.length : -1;
    } catch {
      return -2;
    }
  });
  await page.screenshot({ path: `${OUT}/after-mobile-390-warm-reload.png` });
  const ok = first.ok && second.ok;
  if (!ok) report.pass = false;
  report.extras.push({ label: "mobile-warm-reload", ok, swRegistrations: sw, first: { ok: first.ok, waitedMs: first.waitedMs }, second: { ok: second.ok, waitedMs: second.waitedMs, state: second.state } });
  console.log(`${ok ? "PASS" : "FAIL"} · mobile-warm-reload · sw=${sw} · second=${JSON.stringify(second.state)}`);

  // 4) 모바일 보드에서 '목록'으로 닫고 → '직접 선택한 방' 카드로 다시 열기
  const listBtn = page.getByRole("button", { name: /목록/ }).first();
  await listBtn.click().catch(() => {});
  await page.waitForTimeout(800);
  const listState = await page.evaluate(() => {
    const text = document.body.innerText;
    return { hasSelectedCard: text.includes("직접 선택한 방"), hasCode: text.includes("RN2Z7U") };
  });
  await page.screenshot({ path: `${OUT}/after-mobile-390-list-card.png` });
  const cardBtn = page.getByRole("button", { name: /직접 선택한 방|RN2Z7U/ }).first();
  await cardBtn.click().catch(() => {});
  await page.waitForTimeout(400);
  const reopened = await waitForScoreboard(page, 10000);
  await page.screenshot({ path: `${OUT}/after-mobile-390-reopen.png` });
  const reopenOk = listState.hasSelectedCard && reopened.ok;
  if (!reopenOk) report.pass = false;
  report.extras.push({ label: "mobile-list-reopen", ok: reopenOk, listState, reopened: reopened.ok });
  console.log(`${reopenOk ? "PASS" : "FAIL"} · mobile-list-reopen · ${JSON.stringify(listState)} · reopened=${reopened.ok}`);
  await ctx.close();
}

await browser.close();
report.finishedAt = new Date().toISOString();
fs.writeFileSync(`${OUT}/verify-report.json`, JSON.stringify(report, null, 2));
const passed = report.runs.filter((r) => r.ok).length;
console.log(`\nRUNS ${passed}/${report.runs.length} PASS · extras ${report.extras.filter((e) => e.ok).length}/${report.extras.length} PASS · overall ${report.pass ? "PASS" : "FAIL"}`);
process.exit(report.pass ? 0 : 1);
