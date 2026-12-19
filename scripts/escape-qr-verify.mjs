// 방탈출 중계화면 — QR 대형화·확대 모달 + 대기실 문구 + 문 열기 즉시 SPLIT B 반영 라이브 검증.
//   로컬: TAG=loc OUT=... bash scripts/run-local-check.sh node scripts/escape-qr-verify.mjs
//   라이브: TAG=live BASE=https://henry88587113-tech.github.io/battlelingo-app node scripts/escape-qr-verify.mjs
// 검수 방은 끝난 뒤 `node scripts/escape-room-delete.mjs CODE` 로 지운다(보고에 코드 남김).
// 메모리 절약: 페이지 2장(선수=방장 / 중계)만 연다. 방장이 곧 선수라 한 페이지로 충분하다.
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE || "http://127.0.0.1:8133/battlelingo-app";
const OUT = process.env.OUT || "/workspace/work/bl_main/captures-qr";
const TAG = process.env.TAG || "local";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"] });
const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const errors = [];
const shots = [];
const report = { BASE, TAG, steps: {} };

async function openPage(viewport, tag) {
  const page = await ctx.newPage();
  await page.setViewportSize(viewport);
  page.on("pageerror", (e) => errors.push(`[${tag}] pageerror ${e.message.slice(0, 200)}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource|qrserver|firebase|favicon/i.test(m.text())) {
      errors.push(`[${tag}] console ${m.text().slice(0, 200)}`);
    }
  });
  return page;
}

const bodyText = (page) => page.locator("body").innerText().then((t) => t.replace(/\n+/g, " | "));

async function openBoard(page, url, waitMs) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(waitMs);
    const text = await page.locator("body").innerText().catch(() => "");
    if (/중계 센터/.test(text) && !/Something went wrong/i.test(text)) return true;
  }
  return false;
}

try {
  // ── 1) 방 만들기 (방장 = 선수) ─────────────────────────────────
  const player = await openPage({ width: 1180, height: 820 }, "player");
  await player.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await player.locator("#login-email").waitFor({ state: "visible", timeout: 25000 }).catch(() => {});
  if (await player.locator("#login-email").count()) {
    await player.locator("#login-email").fill((process.env.BATTLELINGO_ADMIN_EMAIL || ""));
    await player.locator("#login-password").fill((process.env.BATTLELINGO_ADMIN_PASSWORD || ""));
    await player.click('button[type="submit"]');
    await player.waitForTimeout(4500);
  }
  await player.goto(`${BASE}/escape`, { waitUntil: "domcontentloaded" });
  await player.waitForTimeout(4500);
  await player.getByRole("button", { name: /방 만들기/ }).first().click();
  await player.waitForTimeout(1500);
  await player.locator('input[placeholder*="방탈출"]').first().fill(`${TAG} QR검수`);
  await player.getByRole("button", { name: /방 만들고 대기실 열기/ }).first().click();
  await player.waitForTimeout(7000);
  const code = (player.url().match(/escape\/room\/([A-Z0-9]+)/) || [])[1] || "";
  report.code = code;
  report.roomUrl = player.url();
  if (!code) throw new Error(`no room code (${player.url()})`);
  // 검수 훅(window.battlelingoEscape)은 ?e2e=1 에서만 열린다 — 같은 방을 훅이 켜진 주소로 다시 연다.
  await player.goto(`${BASE}/escape/room/${code}?e2e=1`, { waitUntil: "domcontentloaded" });
  await player.waitForTimeout(4500);
  report.e2eReady = await player.evaluate(() => Boolean(window.battlelingoEscape)).catch(() => false);

  // ── 2) 시작 전 중계 — 대기실 문구 + 큼직한 QR 카드 ─────────────
  const cast = await openPage({ width: 1440, height: 810 }, "cast");
  await openBoard(cast, `${BASE}/broadcast?channel=escape&code=${code}`, 12000);
  // 다른 라이브 방으로 10초마다 넘어가는 자동 순환을 끈다(검수 방 고정).
  const rotate = cast.locator('label:has-text("자동 순환") input[type="checkbox"]').first();
  if (await rotate.count().catch(() => 0)) {
    if (await rotate.isChecked().catch(() => false)) await rotate.uncheck({ force: true }).catch(() => {});
    await cast.waitForTimeout(600);
  }
  report.rotateChecked = await rotate.isChecked().catch(() => null);
  // 보드가 내 방을 고정했는지 확인 — 아니면 code 파라미터로 다시 고른다.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const shown = await cast.evaluate(() => (document.body.innerText.match(/CODE ([A-Z0-9]{6})/) || [])[1] || "");
    report.boardCode = shown;
    if (!shown || shown === code) break;
    await openBoard(cast, `${BASE}/broadcast?channel=escape&code=${code}`, 9000);
  }

  const waitingText = await bodyText(cast);
  report.steps.waiting = {
    hasLobbyText: waitingText.includes("대기실 · 경기 시작을 기다리는 중"),
    hasRunningMaze: waitingText.includes("미로를 달리는 중"),
    splitBState: (await cast.locator("[data-escape-question-state]").first().getAttribute("data-escape-question-state").catch(() => "")) || "",
    splitALobby: /대기실 \d+명/.test(waitingText),
    splitBLobby: waitingText.includes("대기실 · 경기 시작 전"),
  };
  const shotWaiting = `${OUT}/01-대기실-큰QR.png`;
  await cast.screenshot({ path: shotWaiting });
  shots.push(shotWaiting);

  // QR 카드 크기 — 화면 표시 px / 1920 캔버스 px(스케일 전)
  const qrCard = cast.locator('button[title="눌러서 QR 크게 보기"]').first();
  const qrImg = qrCard.locator("img").first();
  report.steps.qrCard = {
    cardVisible: await qrCard.isVisible().catch(() => false),
    imgScreen: await qrImg
      .evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { w: Math.round(r.width), h: Math.round(r.height), natural: el.naturalWidth };
      })
      .catch(() => null),
    canvas: await cast
      .evaluate(() => {
        const el = document.querySelector("button[title='눌러서 QR 크게 보기'] img");
        if (!el) return null;
        const r = el.getBoundingClientRect();
        let scale = 1;
        let node = el;
        while (node && node !== document.body) {
          const m = getComputedStyle(node).transform;
          if (m && m.startsWith("matrix(")) scale *= Number(m.slice(7, -1).split(",")[0]) || 1;
          node = node.parentElement;
        }
        return { screenW: Math.round(r.width), canvasW: Math.round(r.width / scale), scale: Number(scale.toFixed(3)) };
      })
      .catch(() => null),
  };

  // ── 3) QR 카드 클릭 → 중앙 초대형 모달 → ESC 닫기 ────────────────
  await qrCard.click({ force: true });
  await cast.waitForTimeout(1200);
  const modal = cast.locator('[role="dialog"][aria-label="관중 참여 QR"]').first();
  report.steps.qrModal = {
    opened: await modal.isVisible().catch(() => false),
    qrScreen: await cast
      .evaluate(() => {
        const el = document.querySelector('[role="dialog"] img[alt*="크게"]');
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { w: Math.round(r.width), h: Math.round(r.height), natural: el.naturalWidth };
      })
      .catch(() => null),
  };
  const shotModal = `${OUT}/02-QR-확대모달.png`;
  await cast.screenshot({ path: shotModal });
  shots.push(shotModal);
  await cast.keyboard.press("Escape");
  await cast.waitForTimeout(900);
  report.steps.qrModal.closedByEsc = !(await modal.isVisible().catch(() => false));

  // ── 4) 시작 → 문에 닿아 문제 열기 → SPLIT B 즉시 반영 측정 ───────
  const start = player.getByRole("button", { name: /시작 \(3·2·1\)/ }).first();
  const hasStart = await start.count().catch(() => 0);
  if (hasStart) await start.click().catch(() => {});
  await player.waitForTimeout(6500);
  report.steps.started = { startButton: Boolean(hasStart) };

  await player.evaluate(() => {
    window.__quizOpenAt = 0;
    window.__quizDoor = "";
    const tick = () => {
      const q = window.battlelingoEscape?.state?.()?.quiz;
      if (q && !window.__quizOpenAt) {
        window.__quizOpenAt = Date.now();
        window.__quizDoor = q.id;
      }
      if (!window.__quizOpenAt) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  let walk = 0;
  for (let i = 0; i < 200; i += 1) {
    if (await player.evaluate(() => window.__quizOpenAt || 0)) break;
    const next = await player.evaluate(() => {
      const api = window.battlelingoEscape;
      if (!api) return null;
      const lvl = api.level();
      const st = api.state();
      const door = lvl.doors.find((d) => !st.opened.includes(d.id));
      return door ? { dir: api.nextStep({ x: door.x, y: door.y }), id: door.id } : null;
    });
    if (!next || !next.dir) break;
    await player.evaluate((dir) => window.battlelingoEscape.move(dir), next.dir);
    walk += 1;
    await player.waitForTimeout(220);
  }
  const playerOpen = await player.evaluate(() => ({
    at: window.__quizOpenAt || 0,
    door: window.__quizDoor || "",
    prompt: window.battlelingoEscape?.state?.()?.quiz?.prompt || "",
    e2e: Boolean(window.battlelingoEscape),
  }));
  report.steps.doorOpen = { walkSteps: walk, playerOpenAt: playerOpen.at, door: playerOpen.door, prompt: playerOpen.prompt.slice(0, 70), e2e: playerOpen.e2e };

  const castSee = await cast
    .evaluate(
      (doorId) =>
        new Promise((resolve) => {
          const started = Date.now();
          const timer = setInterval(() => {
            const node = document.querySelector("[data-escape-question-door]");
            const door = node?.getAttribute("data-escape-question-door") || "";
            if (doorId && door === doorId) {
              clearInterval(timer);
              resolve({ at: Date.now(), door, text: (node.innerText || "").replace(/\n+/g, " | ").slice(0, 240) });
            } else if (Date.now() - started > 12000) {
              clearInterval(timer);
              resolve({ at: 0, door, text: "" });
            }
          }, 70);
        }),
      playerOpen.door,
    )
    .catch((e) => ({ at: 0, door: "", text: `eval-error ${e.message}` }));

  report.steps.splitB = {
    door: playerOpen.door,
    seenDoor: castSee.door,
    delayMs: playerOpen.at && castSee.at ? castSee.at - playerOpen.at : null,
    seenText: (castSee.text || "").slice(0, 200),
    promptShown: Boolean(playerOpen.prompt && (castSee.text || "").includes(playerOpen.prompt.slice(0, 16))),
  };
  await cast.waitForTimeout(1000);
  const shotLive = `${OUT}/03-문열기-즉시-SPLITB.png`;
  await cast.screenshot({ path: shotLive });
  shots.push(shotLive);

  // ── 5) 1920 원본 보드 — 메모리 때문에 중계 탭을 닫고 새로 연다 ──
  await cast.close().catch(() => {});
  const castBig = await openPage({ width: 1920, height: 1080 }, "castBig");
  await openBoard(castBig, `${BASE}/broadcast?channel=escape&code=${code}`, 12000);
  const shotBig = `${OUT}/04-1920-원본보드.png`;
  await castBig.screenshot({ path: shotBig });
  shots.push(shotBig);
  await castBig.close().catch(() => {});
} catch (fatal) {
  report.fatal = String(fatal?.message || fatal).slice(0, 600);
}

report.errors = errors.slice(0, 12);
report.shots = shots;
console.log(JSON.stringify(report, null, 1));
await browser.close();
