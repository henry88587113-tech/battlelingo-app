// 방탈출 중계 보드(좌우 2분할 + 스폰서 배너) 라이브 검증 — 검수 방을 잠깐 만들고 캡처한 뒤 지운다.
//   BASE=https://henry88587113-tech.github.io/battlelingo-app node scripts/escape-split-verify.mjs
//   (로컬: bash scripts/run-local-pages.sh node /workspace/battlelingo-app/scripts/escape-split-verify.mjs)
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE || "http://127.0.0.1:8133/battlelingo-app";
const OUT = process.env.OUT || "/workspace/work/battlelingo-app/captures-split";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const errors = [];
const log = [];

async function newPage(viewport, tag) {
  const ctx = await browser.newContext({ viewport, locale: "ko-KR", timezoneId: "Asia/Seoul" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`[${tag}] pageerror ${e.message.slice(0, 220)}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource|qrcode|qrserver/i.test(m.text())) {
      errors.push(`[${tag}] console ${m.text().slice(0, 220)}`);
    }
  });
  return page;
}

async function login(page) {
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.locator("#login-email").waitFor({ state: "visible", timeout: 25000 }).catch(() => {});
  if (!(await page.locator("#login-email").count())) return page.url();
  await page.locator("#login-email").fill((process.env.BATTLELINGO_ADMIN_EMAIL || ""));
  await page.locator("#login-password").fill((process.env.BATTLELINGO_ADMIN_PASSWORD || ""));
  await page.click('button[type="submit"]');
  await page.waitForTimeout(4500);
  return page.url();
}

// 1) 방 만들기
const host = await newPage({ width: 1400, height: 950 }, "host");
log.push({ login: await login(host) });
await host.goto(`${BASE}/escape`, { waitUntil: "domcontentloaded" });
await host.waitForTimeout(4500);
await host.getByRole("button", { name: /방 만들기/ }).first().click();
await host.waitForTimeout(1500);
await host.locator('input[placeholder*="방탈출"]').first().fill("중계 2분할 검수");
await host.getByRole("button", { name: /방 만들고 대기실 열기/ }).first().click();
await host.waitForTimeout(7000);
const code = (host.url().match(/escape\/room\/([A-Z0-9]+)/) || [])[1] || "";
log.push({ code, url: host.url() });

// 2) 게스트 3명 참가
const guests = [];
for (let i = 0; i < 3; i += 1) {
  const guest = await newPage({ width: 1280, height: 900 }, `guest${i + 1}`);
  await guest.goto(`${BASE}/escape/room/${code}`, { waitUntil: "domcontentloaded" });
  await guest.waitForTimeout(5000);
  const join = guest.getByRole("button", { name: /참가하기/ }).first();
  if (await join.count().catch(() => 0)) {
    await join.click({ force: true }).catch(() => {});
    await guest.waitForTimeout(2200);
  }
  guests.push(guest);
}
await host.waitForTimeout(1500);

// 3) 시작 + 이동(문 앞에 서면 지금 푸는 문제가 생긴다)
const start = host.getByRole("button", { name: /시작 \(3·2·1\)/ }).first();
if (await start.count().catch(() => 0)) await start.click().catch(() => {});
await host.waitForTimeout(7000);
const KEYS = ["ArrowRight", "ArrowDown", "ArrowDown", "ArrowRight", "ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"];
for (let i = 0; i < 40; i += 1) {
  await host.keyboard.press(KEYS[i % KEYS.length]).catch(() => {});
  for (const guest of guests) await guest.keyboard.press(KEYS[(i + 3) % KEYS.length]).catch(() => {});
  await host.waitForTimeout(220);
}
await host.waitForTimeout(2500);
log.push({ hostText: (await host.locator("body").innerText()).replace(/\n+/g, " | ").slice(0, 200) });

// 4) 중계 보드 — 1920x1080 (보드 원본) + 16:9 창(1440x810)
const cast = await newPage({ width: 1920, height: 1080 }, "cast");
await cast.goto(`${BASE}/broadcast?channel=escape&code=${code}`, { waitUntil: "domcontentloaded" });
await cast.waitForTimeout(14000);
const shotFull = `${OUT}/00-방송보드-1920.png`;
await cast.screenshot({ path: shotFull });

await cast.getByRole("button", { name: /풀스크린 송출/ }).click();
await cast.waitForTimeout(2500);
const shotBoard = `${OUT}/01-좌우2분할-스폰서-풀스크린.png`;
await cast.screenshot({ path: shotBoard });
const boardText = (await cast.locator("body").innerText()).replace(/\n+/g, " | ");
log.push({
  board: {
    hasLeftToggle: boardText.includes("전체 통합") && boardText.includes("개인 추적"),
    hasRightQuestion: boardText.includes("지금 푸는 문제"),
    hasSponsor: boardText.includes("공식 스폰서"),
    hasRank: boardText.includes("실시간 순위"),
    hasTicker: boardText.includes("실시간 중계"),
  },
});

// 개인 추적 + 선수 전환
const chips = cast.locator("button", { hasText: /게스트|선수/ });
if (await chips.count().catch(() => 0)) {
  await chips.nth(1).click({ force: true }).catch(() => {});
  await cast.waitForTimeout(1800);
}
const shotTrack = `${OUT}/02-개인추적-오른쪽문제.png`;
await cast.screenshot({ path: shotTrack });

await cast.keyboard.press("Escape");
await cast.waitForTimeout(1200);

// 5) 16:9 창(1440x810)에서 한눈에 보이는지 — 메모리를 아끼기 위해 검수용 페이지는 먼저 닫는다.
for (const page of [host, ...guests]) {
  await page.context().close().catch(() => {});
}
await cast.context().close().catch(() => {});
const wide = await newPage({ width: 1440, height: 810 }, "wide");
await wide.goto(`${BASE}/broadcast?channel=escape&code=${code}`, { waitUntil: "domcontentloaded" });
await wide.waitForTimeout(13000);
const shot169 = `${OUT}/03-1440x810-한눈에.png`;
await wide.screenshot({ path: shot169 });

console.log(JSON.stringify({ log, errors: errors.slice(0, 10), code, shots: [shotFull, shotBoard, shotTrack, shot169] }, null, 1));
await browser.close();
