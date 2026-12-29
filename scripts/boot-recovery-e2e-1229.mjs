// 2026-12-29 🚨 무한 로딩(느린 망·옛 조각 404) 복구 — 실제 Playwright 재현 테스트
//   node scripts/boot-recovery-e2e-1229.mjs
//
// 로컬 dist(빌드 산출물)를 정적 서버로 띄우고 실제 브라우저로 확인한다:
//  S1 느린 망(CDP 50KB/s · RTT 1500ms): 12초가 지나도 자동 새로고침하지 않고, 다운로드가 끝나면 화면이 뜬다.
//  S2 메인 번들이 16초 늦게 도착: 12초 안내([계속 기다리기/🧹 캐시 비우고 다시 열기/👉 새로고침])만 띄우고
//     새로고침 없이 기다리면 그대로 열린다.
//  S3 옛 조각 404(첫 요청만 404): 캐시·SW 를 비우고 _blcb 새 주소로 1회 자동 복구 → 다시 연다.
//  S4 조각이 계속 404: 두 번째는 자동 반복하지 않고 오류 화면 + [다시 시도][🔄 새로고침] 버튼을 보여 준다.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = process.env.BOOT_DIST || path.join(ROOT, "dist");
const OUT = process.env.OUT || "/workspace/downloads/battlelingo-boot-e2e-1229";
fs.mkdirSync(OUT, { recursive: true });

const PW_MODULE = process.env.PW_MODULE || "/workspace/tools/node_modules/playwright/index.mjs";
const EXEC =
  process.env.PW_CHROME ||
  "/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml",
  ".mp3": "audio/mpeg",
};

function startServer() {
  const server = http.createServer((req, res) => {
    try {
      const url = new URL(req.url, "http://127.0.0.1");
      const p = decodeURIComponent(url.pathname);
      const cands = [path.join(DIST, p), path.join(DIST, `${p}.html`), path.join(DIST, p, "index.html")];
      let file = cands.find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
      let status = 200;
      if (!file) {
        const fallback = path.join(DIST, "404.html");
        file = fs.existsSync(fallback) ? fallback : path.join(DIST, "index.html");
        status = 404;
      }
      res.writeHead(status, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" });
      fs.createReadStream(file).pipe(res);
    } catch (error) {
      res.writeHead(500);
      res.end(String(error));
    }
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

const results = [];
const record = (name, ok, detail) => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  if (!fs.existsSync(path.join(DIST, "index.html"))) throw new Error("dist/index.html 없음 — 먼저 vite build");
  const assets = fs.readdirSync(path.join(DIST, "assets"));
  const faqChunk = assets.find((name) => /^faq-.*\.js$/.test(name));
  const mainChunk = assets.find((name) => /^index-.*\.js$/.test(name) && fs.statSync(path.join(DIST, "assets", name)).size > 1_000_000);
  if (!faqChunk || !mainChunk) throw new Error("dist/assets 에서 faq/index 청크를 찾지 못했습니다");
  console.log("dist assets — main:", mainChunk, "· faq:", faqChunk);

  const server = await startServer();
  const base = `http://127.0.0.1:${server.address().port}`;
  const pw = await import(PW_MODULE);
  const { chromium } = pw.default || pw;
  const browser = await chromium.launch({
    executablePath: EXEC,
    args: ["--no-sandbox", "--mute-audio", "--disable-dev-shm-usage"],
  });

  try {
    /* ── S1 느린 망(CDP 50KB/s · RTT 1500ms) — 자동 새로고침 없이 끝까지 받아 연다 ── */
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
      const page = await ctx.newPage();
      let navs = 0;
      const navLog = [];
      const docNavs = [];
      const consoleLog = [];
      page.on("console", (m) => {
        const t = m.text();
        if (/bootRecovery|다시 불러오는|캐시를 비우고|import|chunk/i.test(t)) consoleLog.push(t.slice(0, 120));
      });
      page.on("request", (req) => {
        if (req.isNavigationRequest() && req.resourceType() === "document") docNavs.push(req.url());
      });
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: 1500,
        downloadThroughput: 50 * 1024, // 50KB/s (~2G)
        uploadThroughput: 20 * 1024,
      });
      const t0 = Date.now();
      await page.goto(`${base}/`, { waitUntil: "commit", timeout: 30000 });
      let midSplash = "";
      let midAt = 0;
      // 14초 시점: 아직 스피너인지(자동 새로고침이면 이 시점에 navigation 이 2회 이상이 된다)
      while (Date.now() - t0 < 14000) {
        await sleep(500);
        const gone = await page.evaluate(() => !document.getElementById("boot-splash")).catch(() => false);
        if (gone) break;
      }
      midAt = Math.round((Date.now() - t0) / 1000);
      midSplash = await page.evaluate(() => {
        const sub = document.getElementById("boot-sub");
        return sub ? sub.textContent : "";
      }).catch(() => "(evaluate-fail)");
      const navsAt14 = docNavs.length;
      // 다운로드 완료까지(최대 90초)
      let booted = false;
      let bootAt = 0;
      while (Date.now() - t0 < 90000) {
        await sleep(1000);
        const state = await page.evaluate(() => ({
          splash: Boolean(document.getElementById("boot-splash")),
          rootLen: document.getElementById("root")?.innerText?.trim().length || 0,
        })).catch(() => ({ splash: true, rootLen: 0 }));
        if (!state.splash) {
          booted = true;
          bootAt = Math.round((Date.now() - t0) / 1000);
          break;
        }
      }
      const navsEnd = docNavs.length;
      await page.screenshot({ path: path.join(OUT, "s1-slow3g-booted-390.png") }).catch(() => {});
      record(
        "S1 느린 망(2G급 50KB/s·1.5s RTT) — 자동 새로고침 없이 1회 내비게이션으로 부팅 완료",
        booted && navsEnd === 1,
        `booted=${booted}@${bootAt}s · 문서요청=${navsEnd} (14s시점 문서요청=${navsAt14}, splash문구="${midSplash}", ${midAt}s) · docNavs=${JSON.stringify(docNavs)} · console=${JSON.stringify(consoleLog.slice(0, 6))}`,
      );
      await ctx.close();
    }

    /* ── S2 메인 번들 16초 지연 — 느린 연결 안내 + 버튼만 띄우고 새로고침하지 않는다 ── */
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
      const page = await ctx.newPage();
      const consoleLog = [];
      const docNavs = [];
      page.on("console", (m) => {
        const t = m.text();
        if (/bootRecovery|다시 불러오는|캐시를 비우고|import|chunk/i.test(t)) consoleLog.push(t.slice(0, 120));
      });
      page.on("request", (req) => {
        if (req.isNavigationRequest() && req.resourceType() === "document") docNavs.push(req.url());
      });
      let release;
      const gate = new Promise((resolve) => (release = resolve));
      await page.route(`**/assets/${mainChunk}`, async (route) => {
        await gate;
        await route.continue().catch(() => {});
      });
      const t0 = Date.now();
      await page.goto(`${base}/`, { waitUntil: "commit", timeout: 30000 });
      // 12초 안내 패널이 뜰 때까지(최대 20초)
      let help = null;
      while (Date.now() - t0 < 22000) {
        await sleep(500);
        help = await page.evaluate(() => {
          const sub = document.getElementById("boot-sub")?.textContent || "";
          const hasWait = Boolean(document.querySelector("#boot-wait"));
          const hasClean = Boolean(document.querySelector("#boot-clean2"));
          const hasRetry = Boolean(document.querySelector("#boot-retry2"));
          return { sub, hasWait, hasClean, hasRetry };
        }).catch(() => null);
        if (help?.hasWait) break;
      }
      const navsAtHelp = docNavs.length;
      const waitMs = Date.now() - t0;
      await page.screenshot({ path: path.join(OUT, "s2-slow-help-390.png") }).catch(() => {});
      let dismissed = false;
      if (help?.hasWait) {
        await page.click("#boot-wait").catch(() => {});
        await sleep(300);
        dismissed = await page.evaluate(() => !document.querySelector("#boot-wait")).catch(() => false);
      }
      release();
      let booted = false;
      const t1 = Date.now();
      while (Date.now() - t1 < 30000) {
        await sleep(500);
        booted = await page.evaluate(() => !document.getElementById("boot-splash")).catch(() => false);
        if (booted) break;
      }
      const navsEnd = docNavs.length;
      record(
        "S2 번들 16초 지연 — 12초 느린 연결 안내(계속 기다리기/캐시 비우고 다시 열기/새로고침) · 자동 새로고침 0회 · 기다리면 그대로 열림",
        Boolean(help?.hasWait && help?.hasClean && help?.hasRetry) && dismissed && booted && navsEnd === 1 && navsAtHelp === 1,
        `안내 @${Math.round(waitMs / 1000)}s wait=${help?.hasWait} clean=${help?.hasClean} retry=${help?.hasRetry} 닫힘=${dismissed} booted=${booted} 문서요청=${navsEnd} sub="${help?.sub}" docNavs=${JSON.stringify(docNavs)} console=${JSON.stringify(consoleLog.slice(0, 6))}`,
      );
      await ctx.close();
    }

    /* ── S3 옛 조각 404(첫 요청만) — 캐시 비우고 _blcb 새 주소로 1회 자동 복구 ── */
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
      const page = await ctx.newPage();
      const navUrls = [];
      page.on("framenavigated", (frame) => {
        if (frame === page.mainFrame()) navUrls.push(frame.url());
      });
      let failNext = false;
      let chunkHits = 0;
      await page.route(`**/assets/${faqChunk}`, async (route) => {
        chunkHits += 1;
        if (failNext) {
          failNext = false; // 딱 한 번만 옛 조각 404
          await route.fulfill({ status: 404, contentType: "text/plain", body: "not found (stale chunk)" });
        } else {
          await route.continue().catch(() => {});
        }
      });
      // ① 먼저 정상으로 열어 FAQ 화면을 확인하고 캐시에 표식을 심는다
      await page.goto(`${base}/faq`, { waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => {});
      let firstOk = false;
      for (let i = 0; i < 40 && !firstOk; i += 1) {
        await sleep(500);
        firstOk = await page.evaluate(() => Boolean(document.querySelector(".blfaq"))).catch(() => false);
      }
      const seeded = await page.evaluate(() => caches.open("qa-boot-probe").then((c) => c.put("/qa-probe", new Response("x"))).then(() => true)).catch(() => false);
      const navsBefore = navUrls.length;
      // ② 새 배포 직후처럼 지금 열린 페이지의 조각을 404 로 만든 뒤 다시 불러온다
      failNext = true;
      await page.reload({ waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => {});
      let recovered = false;
      const t0 = Date.now();
      while (Date.now() - t0 < 25000) {
        await sleep(500);
        const state = await page.evaluate(() => ({
          faq: Boolean(document.querySelector(".blfaq")),
          errorText: document.body.innerText.includes("화면을 불러오지 못했어요"),
          href: location.href,
        })).catch(() => null);
        if (state?.faq) {
          recovered = true;
          break;
        }
      }
      const probeGone = await page
        .evaluate(async () => !(await caches.keys()).includes("qa-boot-probe"))
        .catch(() => false);
      const newNavs = navUrls.slice(navsBefore);
      const sawBlcb = newNavs.some((u) => u.includes("_blcb="));
      const finalHref = page.url();
      await page.screenshot({ path: path.join(OUT, "s3-stale-chunk-recovered-390.png") }).catch(() => {});
      record(
        "S3 옛 조각 404 — 캐시를 비우고 _blcb 새 주소로 자동 복구해 다시 연다(최종 주소에는 _blcb 없음)",
        firstOk && seeded && recovered && sawBlcb && probeGone && !finalHref.includes("_blcb="),
        `첫정상=${firstOk} · 404재현후복구=${recovered} · _blcb이동=${sawBlcb} · 캐시비움=${probeGone} · chunkHits=${chunkHits} · navs=${JSON.stringify(newNavs)}`,
      );
      await ctx.close();
    }

    /* ── S4 조각이 계속 404 — 자동 반복 없이 오류 화면 + 버튼 2개 ── */
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
      const page = await ctx.newPage();
      const docNavs = [];
      page.on("request", (req) => {
        if (req.isNavigationRequest() && req.resourceType() === "document") docNavs.push(req.url());
      });
      await page.route(`**/assets/${faqChunk}`, (route) => route.fulfill({ status: 404, contentType: "text/plain", body: "always 404" }));
      await page.goto(`${base}/faq`, { waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => {});
      let state = null;
      const t0 = Date.now();
      while (Date.now() - t0 < 20000) {
        await sleep(500);
        state = await page.evaluate(() => ({
          errorText: document.body.innerText.includes("화면을 불러오지 못했어요") || document.body.innerText.includes("잠깐 문제가 생겼어요"),
          buttons: [...document.querySelectorAll("button")].map((b) => b.innerText.trim()).filter(Boolean),
        })).catch(() => null);
        if (state?.errorText) break;
      }
      const revisitCount = docNavs.filter((u) => u.includes("/faq")).length;
      await page.screenshot({ path: path.join(OUT, "s4-chunk-404-error-screen-390.png") }).catch(() => {});
      record(
        "S4 조각 계속 404 — 자동 새로고침 반복 없이(문서 요청 2회 이내) 오류 화면 + [다시 시도][새로고침] 버튼",
        Boolean(state?.errorText) && revisitCount <= 2 && state.buttons.some((b) => b.includes("다시 시도")) && state.buttons.some((b) => b.includes("새로고침")),
        `오류화면=${state?.errorText} · /faq 문서요청 ${revisitCount}회 · 버튼=${JSON.stringify(state?.buttons)} · docNavs=${JSON.stringify(docNavs)}`,
      );
      await ctx.close();
    }
  } finally {
    await browser.close().catch(() => {});
    server.close();
  }

  const pass = results.filter((row) => row.ok).length;
  console.log(`\n결과: ${pass}/${results.length} PASS`);
  fs.writeFileSync(path.join(OUT, "result.json"), JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
  process.exit(pass === results.length ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
