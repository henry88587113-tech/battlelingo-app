// 중계 (2분할) SPLIT B 검증
//  · 방 안 '중계 (2분할)' 탭 오른쪽(SPLIT B)에 선택한 선수의 '지금 푸는 문제'가 뜨는지
//  · 선수 현황 행을 누르면 다른 선수의 문제로 즉시 바뀌는지
//  · 타이핑 문제 입력창에 wasd friend water 가 그대로 입력되는지
//  · 방 만들기 정원 입력칸이 마우스 휠로 바뀌지 않는지
// 실행: BASE=... node scripts/escape-cast-question-verify.mjs
// 검수 방은 스크립트가 끝나고 알려 주는 코드로 scripts/escape-room-delete.mjs 로 반드시 지운다.
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = (process.env.BASE || "http://127.0.0.1:8133/battlelingo-app").replace(/\/$/, "");
const OUT = process.env.OUT || "/workspace/work/battlelingo-app/captures-cast-question";
const SHOT = process.env.SHOT || "/workspace/downloads/battlelingo-cast-question-fix.png";
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(SHOT.replace(/\/[^/]+$/, ""), { recursive: true });

const browser = await chromium.launch({
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
  executablePath: process.env.CHROME_PATH || undefined,
});
const errors = [];
const checks = [];
const check = (name, ok, detail = "") => {
  checks.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} · ${name}${detail ? ` · ${detail}` : ""}`);
};

function newPage(viewport, tag) {
  return browser.newContext({ viewport, locale: "ko-KR", timezoneId: "Asia/Seoul" }).then(async (ctx) => {
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(`[${tag}] pageerror ${e.message.slice(0, 200)}`));
    page.on("crash", () => errors.push(`[${tag}] crash`));
    page.on("console", (m) => {
      if (m.type() === "error" && !/Failed to load resource|qrserver|qrcode/i.test(m.text())) {
        errors.push(`[${tag}] console ${m.text().slice(0, 200)}`);
      }
    });
    page.tag = tag;
    return page;
  });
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

async function openDoor(page, kind) {
  await page.waitForFunction(() => Boolean(window.__escapeTest), null, { timeout: 25000 }).catch(() => {});
  return page.evaluate((wanted) => {
    const test = window.__escapeTest;
    if (!test?.doors?.length) return null;
    const pool = test.doors.filter((door) => door.kind === wanted);
    const door = pool[0] || test.doors[0];
    if (!door) return null;
    test.open(door.id);
    return { id: door.id, kind: door.kind, steps: door.steps };
  }, kind).catch((err) => ({ error: String(err).slice(0, 120) }));
}

// ── 1) 방 만들기 + 정원 입력칸 휠 스크롤 확인 ───────────────────────
const host = await newPage({ width: 1360, height: 900 }, "host");
await login(host);
await host.goto(`${BASE}/escape`, { waitUntil: "domcontentloaded" });
await host.waitForTimeout(4000);
await host.getByRole("button", { name: /방 만들기/ }).first().click();
await host.waitForTimeout(1200);
await host.locator('input[placeholder*="방탈출"]').first().fill("중계2분할 검수");

const capInput = host.locator('input[type="number"]').first();
await capInput.click();
const capBefore = await capInput.inputValue();
const box = await capInput.boundingBox();
if (box) {
  await host.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await host.mouse.wheel(0, 240);
  await host.waitForTimeout(500);
  await host.mouse.wheel(0, -240);
  await host.waitForTimeout(400);
}
const capAfter = await capInput.inputValue();
check("정원 입력칸: 휠 스크롤로 숫자가 바뀌지 않음", capBefore === capAfter, `${capBefore} → ${capAfter}`);

await host.getByRole("button", { name: /방 만들고 대기실 열기/ }).first().click();
await host.waitForTimeout(7000);
const code = (host.url().match(/escape\/room\/([A-Z0-9]+)/) || [])[1] || "";
check("검수 방 생성", Boolean(code), code);

// ── 2) 게스트 1명 참가 ───────────────────────────────────────────
const guest = await newPage({ width: 1040, height: 760 }, "guest");
await guest.goto(`${BASE}/escape/room/${code}?e2e=1`, { waitUntil: "domcontentloaded" });
await guest.waitForTimeout(5200);
const join = guest.getByRole("button", { name: /참가하기/ }).first();
if (await join.count().catch(() => 0)) await join.click({ force: true }).catch(() => {});
await guest.waitForTimeout(2200);
const lobby = (await host.locator("body").innerText()).replace(/\n+/g, " | ");
check("게스트가 대기실에 들어옴", /2\/\d+명|1\/\d+명/.test(lobby) || lobby.includes("게스트"), lobby.slice(0, 120));

// ── 3) 시작 (방장 화면도 ?e2e=1 로 다시 열어 검수 손잡이를 켠다) ─────
await host.getByRole("button", { name: /게임 시작|지금 시작/ }).first().click().catch(() => {});
await host.waitForTimeout(6500);
await host.goto(`${BASE}/escape/room/${code}?e2e=1`, { waitUntil: "domcontentloaded" });
await host.waitForTimeout(6000);

// ── 4) 게스트 선수가 타이핑 문을 열어 둔다 (방장은 문을 열지 않아 대조군이 된다) ──
const DOOR_KIND = process.env.DOOR_KIND || "typing";
const doorGuest = await openDoor(guest, DOOR_KIND);
check(`게스트 선수가 ${DOOR_KIND} 문을 엶`, Boolean(doorGuest?.id), JSON.stringify(doorGuest?.id || doorGuest || null));
await guest.waitForTimeout(2600);

// ── 5) 타이핑 입력창에 wasd friend water ─────────────────────────
const typingInput = guest.locator('[data-testid="escape-quiz-typing-input"]').first();
const hasInput = await typingInput.count().catch(() => 0);
let typed = "";
if (hasInput) {
  await typingInput.click();
  await guest.keyboard.type("wasd friend water", { delay: 40 });
  await guest.waitForTimeout(400);
  typed = await typingInput.inputValue();
  check("타이핑 입력창에 'wasd friend water' 가 그대로 입력됨", typed === "wasd friend water", JSON.stringify(typed));
} else {
  const quizText = (await guest.locator("body").innerText().catch(() => "")).replace(/\n+/g, " | ");
  check("타이핑 입력창 존재", false, quizText.slice(0, 200));
}

// ── 6) 방 안 '중계 (2분할)' 탭 ────────────────────────────────────
await host.getByRole("button", { name: /중계 \(2분할\)/ }).first().click();
await host.waitForTimeout(4500);
const castShot = `${OUT}/01-방안-중계2분할.png`;
await host.screenshot({ path: castShot });

const panel = host.locator("section").filter({ hasText: "SPLIT B" }).first();
const panelText = (await panel.innerText().catch(() => "")).replace(/\n+/g, " | ");
// 그 문의 실제 문제 문장 — 게스트 화면의 퀴즈 카드가 들고 있는 data-prompt 를 그대로 쓴다.
const quizPrompt = await guest
  .locator('[data-testid="escape-quiz"]')
  .first()
  .getAttribute("data-prompt")
  .catch(() => "");
const questionKey = String(quizPrompt || "").replace(/\s+/g, " ").trim();
const answers = [questionKey].filter(Boolean);
const hit = answers.filter((answer) => panelText.includes(answer.slice(0, 12)));
check("오른쪽 SPLIT B 가 '지금 푸는 문제' 카드", panelText.includes("지금 푸는 문제"), panelText.slice(0, 200));
check("오른쪽에 '전체 선수 현황'만 보이지 않음", !/^\s*전체 선수 현황/.test(panelText.trim()), panelText.slice(0, 90));
check("오른쪽에 그 선수의 실제 문제 문장", hit.length >= 1, `doorGuest=${doorGuest?.id}`);

// ── 7) 선수 행 클릭 → 다른 선수로 전환(문을 안 연 선수는 미로 안내) → 다시 돌아오기 ──
const rows = host.locator("button").filter({ hasText: /탈출 중|탈출 완료/ });
const rowCount = await rows.count().catch(() => 0);
check("선수 현황 행 개수(2명 이상)", rowCount >= 2, `rows=${rowCount}`);
const rowTexts = [];
for (let i = 0; i < rowCount; i += 1) {
  rowTexts.push((await rows.nth(i).innerText().catch(() => "")).replace(/\n+/g, " "));
}
const guestName = ((rowTexts.find((text) => /게스트|GUEST/.test(text)) || "").match(/게스트[^\s]*|GUEST[^\s]*/) || [])[0] || "";
const otherIndex = rowTexts.findIndex((text) => !guestName || !text.includes(guestName));
check("전환할 다른 선수 행 찾기", otherIndex >= 0, `guest=${guestName} rows=${JSON.stringify(rowTexts).slice(0, 120)}`);
let otherText = "";
if (otherIndex >= 0) {
  await rows.nth(otherIndex).click({ force: true }).catch(() => {});
  await host.waitForTimeout(2600);
  otherText = (await panel.innerText().catch(() => "")).replace(/\n+/g, " | ");
  check("선수 행을 누르면 SPLIT B 대상이 바뀜", !answers.some((answer) => otherText.includes(answer.slice(0, 12))), otherText.slice(0, 160));
  // 문을 안 연 선수(방장)가 잡히면 문제 대신 미로 안내가 나온다 — "가장 가까운 문" 안내까지.
  check(
    "문을 안 연 선수는 미로/가장 가까운 문 안내",
    /미로를 달리는 중|가장 가까운 문|문제를 준비하는 중/.test(otherText),
    otherText.slice(0, 180),
  );
}
// 게스트 행을 다시 눌러 문제 화면으로 돌아오는지
let backText = "";
const guestIndex = rowTexts.findIndex((text) => guestName && text.includes(guestName));
if (guestIndex >= 0) {
  await rows.nth(guestIndex).click({ force: true }).catch(() => {});
  await host.waitForTimeout(2400);
  backText = (await panel.innerText().catch(() => "")).replace(/\n+/g, " | ");
}
check("다시 그 선수를 누르면 문제 화면으로 복귀", answers.some((answer) => backText.includes(answer.slice(0, 12))), backText.slice(0, 160));

const finalShot = `${OUT}/02-방안-중계2분할-전환후.png`;
await host.screenshot({ path: finalShot });
fs.copyFileSync(castShot, SHOT);

// ── 8) /broadcast 보드도 SPLIT B 가 문제 카드인지 ───────────────────
const boardInfo = {};
if (!process.env.SKIP_BOARD) {
  await guest.context().close().catch(() => {});
  await host.context().close().catch(() => {});
  const cast = await newPage({ width: 1600, height: 900 }, "board");
  await cast.goto(`${BASE}/broadcast?channel=escape&code=${code}`, { waitUntil: "domcontentloaded" });
  await cast.waitForTimeout(14000);
  const boardText = (await cast.locator("body").innerText()).replace(/\n+/g, " | ");
  boardInfo.hasLive = boardText.includes("지금 푸는 문제");
  boardInfo.hasQuestion = answers.some((answer) => boardText.includes(answer.slice(0, 12)));
  check("/broadcast SPLIT B '지금 푸는 문제' 카드", boardInfo.hasLive, boardText.slice(0, 160));
  check("/broadcast SPLIT B 에 실제 문제 문장", boardInfo.hasQuestion, "");
  const boardShot = `${OUT}/03-방송보드.png`;
  await cast.screenshot({ path: boardShot });
  boardInfo.shot = boardShot;
  await cast.context().close().catch(() => {});
}

console.log(JSON.stringify({ code, checks, typed, errors: errors.slice(0, 12), shots: [castShot, finalShot], board: boardInfo, copy: SHOT }, null, 1));
console.log(`\n❗ 검수 방 정리: node scripts/escape-room-delete.mjs ${code}`);
await browser.close();
