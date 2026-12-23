// RTDB 단일 통로 — CDP 네트워크 스로틀링 기반 "가상 한국 vs 나이지리아" 실전 E2E
//
//   NODE_PATH=/workspace/tools/node_modules node scripts/e2e-rtdb-slownet.mjs
//   (로컬 vite dev 서버 필요:  node ./node_modules/vite/bin/vite.js --port 5178 --host 127.0.0.1)
//
// · 한국 탭:   CDP Network.emulateNetworkConditions latency 20ms · 5Mbps
// · 나이지리아 탭: latency 3000ms · Slow 3G(50KB/s) + 경기 중 offline→online 재연결
// · 16:9 중계 탭: buildBroadcastModel 로 같은 RTDB 점수 트리를 읽어 스코어보드 렌더
// 격리: 방 코드 QA+임의 4자리. RTDB 에뮬레이션 문서(_rt/arenaV5/…)는 실행 후 전부 삭제한다.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE || "http://127.0.0.1:5178";
const CODE = (process.env.CODE || `QE2E${Math.floor(1000 + Math.random() * 8999)}`).slice(0, 12);
const OUT = process.env.OUT || "/workspace/battlelingo-app/captures-rtdb-e2e";
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PAGE_KEY = "AIzaSyC8pjfIjxip0xc-PY9Dl-HSU4YHv-raXGM";
const PROJECT = "battlelingo-app-gh";
const FS_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const REFERER = "https://battlelingo.com/";

// E2E 전용 임시 Firebase Auth 계정(익명 로그인이 꺼져 있어 signedIn 토큰이 필요) — 종료 후 삭제한다.
async function createTempAuthUser() {
  const email = `e2e-rtdb-${Date.now().toString(36)}@battlelingo.test`;
  const password = `Qa#${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${PAGE_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Referer: REFERER },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const j = await r.json();
  if (!j.idToken) throw new Error(`auth signUp failed: ${JSON.stringify(j).slice(0, 200)}`);
  return { email, password, idToken: j.idToken, localId: j.localId };
}

async function cleanupRtdb(code, authUser) {
  try {
    const auth = `Bearer ${authUser.idToken}`;
    const enc = (p) => encodeURIComponent(String(p).replace(/^\/+|\/+$/g, ""));
    const prefixes = ["arenaV5/live", "arenaV5/rooms", "arenaV5/lobby", "arenaV5/broadcast"].map((root) => enc(`${root}/${code}`));
    let removed = 0;
    for (const prefix of prefixes) {
      const r = await fetch(`${FS_BASE}:runQuery`, {
        method: "POST",
        headers: { Authorization: auth, "Content-Type": "application/json", Referer: REFERER },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: "_rt" }],
            where: {
              compositeFilter: {
                op: "AND",
                filters: [
                  { fieldFilter: { field: { fieldPath: "p" }, op: "GREATER_THAN_OR_EQUAL", value: { stringValue: prefix } } },
                  { fieldFilter: { field: { fieldPath: "p" }, op: "LESS_THAN_OR_EQUAL", value: { stringValue: `${prefix}\uf8ff` } } },
                ],
              },
            },
          },
        }),
      });
      const rows = await r.json();
      for (const row of rows || []) {
        const name = row?.document?.name;
        if (!name) continue;
        const del = await fetch(`https://firestore.googleapis.com/v1/${name}`, {
          method: "DELETE",
          headers: { Authorization: auth, Referer: REFERER },
        });
        if (del.ok) removed += 1;
      }
    }
    // 임시 Auth 계정 삭제(클린업)
    const delAcc = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${PAGE_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Referer: REFERER },
      body: JSON.stringify({ idToken: authUser.idToken }),
    });
    return { cleaned: removed, authDeleted: delAcc.ok };
  } catch (error) {
    return { cleaned: 0, error: error?.message || String(error) };
  }
}

const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const context = await browser.newContext({ locale: "ko-KR", timezoneId: "Asia/Seoul" });
const errs = [];
const authUser = await createTempAuthUser();
async function open(role, viewport) {
  const page = await context.newPage();
  await page.setViewportSize(viewport);
  page.on("pageerror", (e) => errs.push(`[${role}] pageerror ${String(e.message).slice(0, 200)}`));
  // Firebase 웹 API 키는 https://battlelingo.com/ 출처만 허용 → 로컬 하네스 요청에 같은 Referer 를 붙인다.
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setExtraHTTPHeaders", { headers: { Referer: "https://battlelingo.com/" } });
  const q = new URLSearchParams({ role, code: CODE, email: authUser.email, password: authUser.password });
  await page.goto(`${BASE}/e2e-rtdb-slownet.html?${q.toString()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => window.__e2e?.ready === true, null, { timeout: 60000 });
  await page.waitForFunction(() => window.__e2e?.state?.log?.some((line) => /signed in|sign-in failed/.test(line)), null, { timeout: 30000 });
  return { page, cdp };
}

const report = { code: CODE, at: new Date().toISOString(), steps: [], table: {}, assertions: {}, screenshots: [] };
const assertion = (name, ok, detail = "") => {
  report.assertions[name] = { ok: Boolean(ok), detail };
  if (!ok) report.failed = true;
};

let kr, ng, cast;
try {
  kr = await open("kr", { width: 390, height: 844 });
  ng = await open("ng", { width: 390, height: 844 });
  cast = await open("cast", { width: 1600, height: 900 });
  const cdpKr = kr.cdp;
  const cdpNg = ng.cdp;
  kr = kr.page;
  ng = ng.page;
  cast = cast.page;

  // 한국: 20ms · 정상 대역폭 / 나이지리아: 3000ms · Slow 3G (50KB/s)
  await cdpKr.send("Network.emulateNetworkConditions", {
    offline: false, latency: 20, downloadThroughput: 5 * 1024 * 1024, uploadThroughput: 1024 * 1024, connectionType: "wifi",
  });
  const NG_SLOW = { offline: false, latency: 3000, downloadThroughput: 50 * 1024, uploadThroughput: 50 * 1024, connectionType: "cellular3g" };
  await cdpNg.send("Network.emulateNetworkConditions", NG_SLOW);
  report.steps.push("throttle: KR latency=20ms/5Mbps · NG latency=3000ms/50KB/s(Slow 3G)");

  // 한국 팀 시작(빠른 망)
  await kr.evaluate(() => window.__e2e.startKR());
  // 나이지리아: 오프라인 상태에서 R1~2 → RTDB 실패 → localStorage 큐 적재
  await cdpNg.send("Network.emulateNetworkConditions", { ...NG_SLOW, offline: true });
  await sleep(400);
  const offlineBefore = await ng.evaluate(() => ({ onLine: navigator.onLine, connected: window.__e2e.state.connected }));
  await ng.evaluate(() => window.__e2e.startNGAway());
  await ng.waitForFunction(() => ["offline-queued", "error"].includes(window.__e2e.state.phase), null, { timeout: 60000 });
  const queued = await ng.evaluate(() => ({ phase: window.__e2e.state.phase, ...window.__e2e.pendingState(), banner: document.getElementById("conn-banner").className, connected: window.__e2e.state.connected }));
  report.steps.push(`NG offline: onLine=${offlineBefore.onLine} connected=${offlineBefore.connected} → queue=${JSON.stringify({ minaah: queued.minaah, sulli: queued.sulli })}`);
  report.assertions.ngOfflineBanner = { ok: /show/.test(queued.banner) && queued.connected === false, detail: `bannerClass="${queued.banner}" connected=${queued.connected}` };
  await ng.screenshot({ path: path.join(OUT, "ng-offline-banner.png") }).then(() => report.screenshots.push("ng-offline-banner.png"));

  // 재연결 → 큐 자동 재전송(RTDB 단일 통로) → R3~R5 (3초 지연)
  await cdpNg.send("Network.emulateNetworkConditions", NG_SLOW);
  const onlineAfter = await ng.evaluate(() => new Promise((r) => setTimeout(() => r({ onLine: navigator.onLine, connected: window.__e2e.state.connected, banner: document.getElementById("conn-banner").className }), 350)));
  report.steps.push(`NG online 복귀: onLine=${onlineAfter.onLine} connected=${onlineAfter.connected}`);
  report.assertions.ngBannerRecovered = { ok: onlineAfter.connected === true && !/show/.test(onlineAfter.banner), detail: `bannerClass="${onlineAfter.banner}"` };

  await ng.evaluate(() => window.__e2e.startNGOnline());
  await ng.waitForFunction(() => ["ng-done", "error"].includes(window.__e2e.state.phase), null, { timeout: 240000 });
  const ngPhase = await ng.evaluate(() => window.__e2e.state.phase);
  assertion("ngDone", ngPhase === "ng-done", ngPhase);
  await kr.waitForFunction(() => ["kr-done", "error"].includes(window.__e2e.state.phase), null, { timeout: 60000 });
  const krPhase = await kr.evaluate(() => window.__e2e.state.phase);
  assertion("krDone", krPhase === "kr-done", krPhase);

  // 종료 확정: KR 탭(호스트/운영진) → RTDB 트리에서 전원·전 라운드 점수를 읽어 GameScore·MatchRoom·BracketMatch 1회 일괄 저장
  const snap = await kr.evaluate(() => window.__e2e.finalize());
  report.snapshot = {
    treeBefore: snap.treeBefore,
    treeAfter: snap.treeAfter,
    sullyRowsBeforeFinalize: snap.sullyRowsBeforeFinalize,
    gameScores: snap.gameScores.length,
    room: { red: snap.room.red_score, blue: snap.room.blue_score, winner: snap.room.winner, status: snap.room.status },
    match: { a: snap.match.team_score_a, b: snap.match.team_score_b, scores_a: snap.match.scores_a, scores_b: snap.match.scores_b, winner: snap.match.winner, result: snap.match.result, status: snap.match.status },
  };

  // 참가자 폰(한국 탭·나이지리아 탭) 각자 RTDB 트리를 네트워크로 다시 읽어 스코어보드 계산
  const krState = await kr.evaluate((s) => window.__e2e.phoneState(s), snap);
  const ngState = await ng.evaluate((s) => window.__e2e.phoneState(s), snap);
  // 16:9 중계
  const castState = await cast.evaluate((s) => window.__e2e.renderBroadcast(s), snap);

  const cardSumOf = (side) => Object.values(side.byEmail).reduce((a, b) => a + b, 0);
  report.table = {
    rtdbTree: snap.treeAfter,
    krPhone: { red: krState.board.red.total, blue: krState.board.blue.total, redCards: cardSumOf(krState.board.red), blueCards: cardSumOf(krState.board.blue) },
    ngPhone: { red: ngState.board.red.total, blue: ngState.board.blue.total, redCards: cardSumOf(ngState.board.red), blueCards: cardSumOf(ngState.board.blue) },
    broadcast169: { red: castState.red, blue: castState.blue, redCards: castState.redCards, blueCards: castState.blueCards, sheet: castState.sheet, winnerSide: castState.winnerSide },
    firestore: { matchRoom: { red: snap.room.red_score, blue: snap.room.blue_score }, bracket: { a: snap.match.team_score_a, b: snap.match.team_score_b } },
    suli: {
      rowsBeforeFinalize: snap.sullyRowsBeforeFinalize,
      rowsAfter: snap.gameScores.filter((r) => r.player_email === "nigerianseolli@gmail.com").length,
      queueLeft: ngState.queueLeft,
    },
  };

  const eq = (a, b) => a === b;
  assertion("rtdbTree_490_470", eq(snap.treeAfter.red, 490) && eq(snap.treeAfter.blue, 470) && snap.treeAfter.rows === 20, JSON.stringify(snap.treeAfter));
  assertion("krPhone_equalsTree", eq(krState.board.red.total, 490) && eq(krState.board.blue.total, 470) && eq(cardSumOf(krState.board.red), 490) && eq(cardSumOf(krState.board.blue), 470), JSON.stringify(report.table.krPhone));
  assertion("ngPhone_equalsTree", eq(ngState.board.red.total, 490) && eq(ngState.board.blue.total, 470) && eq(cardSumOf(ngState.board.red), 490) && eq(cardSumOf(ngState.board.blue), 470), JSON.stringify(report.table.ngPhone));
  assertion("broadcast169_equalsTree", eq(castState.red, 490) && eq(castState.blue, 470) && eq(castState.redCards, 490) && eq(castState.blueCards, 470), JSON.stringify(report.table.broadcast169));
  assertion("firestore_equalsTree", eq(snap.room.red_score, 490) && eq(snap.room.blue_score, 470) && eq(snap.match.team_score_a, 490) && eq(snap.match.team_score_b, 470), JSON.stringify(report.table.firestore));
  assertion("sulliZeroRowFixed", snap.sullyRowsBeforeFinalize === 0 && report.table.suli.rowsAfter === 5, `before=${snap.sullyRowsBeforeFinalize} after=${report.table.suli.rowsAfter}`);
  assertion("queueEmptiedAfterReconnect", ngState.queueLeft.minaah === 0 && ngState.queueLeft.sulli === 0 && queued.minaah >= 1 && queued.sulli >= 1, JSON.stringify(ngState.queueLeft));
  assertion("matchResultNormal", snap.match.result === "NORMAL" && snap.match.status === "finished" && snap.match.winner === "한국어 1팀", JSON.stringify(snap.match));

  await sleep(300);
  await ng.screenshot({ path: path.join(OUT, "ng-online-recovered.png") }).then(() => report.screenshots.push("ng-online-recovered.png"));
  await kr.screenshot({ path: path.join(OUT, "kr-phone-final.png") }).then(() => report.screenshots.push("kr-phone-final.png"));
  await cast.screenshot({ path: path.join(OUT, "cast-169-final.png") }).then(() => report.screenshots.push("cast-169-final.png"));
  report.pageErrors = errs.slice(0, 10);
  assertion("noPageErrors", errs.length === 0, errs.slice(0, 3).join(" | "));
} catch (error) {
  report.error = error?.message || String(error);
  report.failed = true;
  try {
    if (ng) await ng.screenshot({ path: path.join(OUT, "error-ng.png") });
    if (kr) await kr.screenshot({ path: path.join(OUT, "error-kr.png") });
    if (ng) report.ngLog = await ng.evaluate(() => window.__e2e?.state?.log?.slice(-20));
    if (kr) report.krLog = await kr.evaluate(() => window.__e2e?.state?.log?.slice(-20));
  } catch { /* ignore */ }
} finally {
  report.cleanup = await cleanupRtdb(CODE, authUser);
  fs.writeFileSync(path.join(OUT, "result.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
  process.exit(report.failed ? 1 : 0);
}
