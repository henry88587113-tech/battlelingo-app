// 배틀링고 라이브 — ① 순위표 오답 수 즉시 동기화 ② 공지 배너가 상단 통계를 가리지 않는지 ③ 임시 방 정리.
// 실행: BASE=https://henry88587113-tech.github.io/battlelingo-app OUT=... node scripts/verify-recheck2-room.mjs
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = (process.env.BASE || "https://henry88587113-tech.github.io/battlelingo-app").replace(/\/$/, "");
const OUT = process.env.OUT || "/workspace/work/bl-r2/captures-recheck2-live";
fs.mkdirSync(OUT, { recursive: true });

const report = { base: BASE, checks: [], failures: [] };
const check = (name, ok, detail = "") => {
  report.checks.push({ name, ok, detail });
  if (!ok) report.failures.push(`${name}${detail ? ` — ${detail}` : ""}`);
  console.log(`${ok ? "PASS" : "FAIL"} · ${name}${detail ? ` · ${detail}` : ""}`);
};

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 950 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource|401|403|permission/i.test(m.text())) errors.push(m.text()); });

await page.goto(`${BASE}/escape?e2e=1`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(4500);

// ── ② 공지 배너 위치(화면을 덮지 않는지) ─────────────────────
const banner = await page.evaluate(() => {
  const el = document.querySelector("[data-flash-banner]");
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const style = getComputedStyle(el.parentElement);
  return { top: r.top, bottom: r.bottom, height: r.height, position: style.position };
});
check("공지 배너가 화면 고정(fixed) 오버레이가 아니라 본문 흐름에 있다", !banner || !["fixed", "absolute"].includes(banner.position), banner ? `position=${banner.position}` : "배너 없음(공지 없음)");

// ── 임시 방 만들기(개인전) ─────────────────────────────────────
await page.getByText("방 만들기", { exact: false }).first().click();
await page.waitForTimeout(1200);
await page.getByText("개인전", { exact: false }).first().click();
await page.waitForTimeout(400);
await page.getByText("방 만들고 대기실 열기", { exact: false }).first().click();
await page.waitForFunction(() => /\/escape\/room\//.test(window.location.pathname), { timeout: 30000 }).catch(() => {});
const roomUrl = page.url();
const roomCode = (roomUrl.match(/room\/([A-Z0-9]+)/i) || [])[1] || "";
check("임시 방 생성", Boolean(roomCode), roomCode);
await page.screenshot({ path: `${OUT}/01-room-lobby.png` });

// 검수 훅(__escapeTest)은 주소에 e2e=1이 있어야 열린다 — 방 주소로 다시 연다(방장 권한은 방 기록으로 유지).
await page.goto(`${BASE}/escape/room/${roomCode}?e2e=1`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3000);

// 방장도 참가자로 자동 입장한다 — 시작 버튼이 열릴 때까지(참가자 1명 이상) 기다린다.
await page.waitForFunction(() => !document.querySelector('[data-testid="escape-start-blocked"]') || /참가자/.test(document.body.innerText) === false, { timeout: 25000 }).catch(() => {});
for (let i = 0; i < 20; i += 1) {
  const blocked = await page.locator('[data-testid="escape-start-blocked"]').count();
  const players = await page.evaluate(() => (document.body.innerText.match(/(\d+)\s*\/\s*\d+명/) || [])[0] || "");
  const joined = players && !/^0\s*\//.test(players);
  if (!blocked || joined) break;
  await page.waitForTimeout(800);
}

// 시작
const startBtn = page.locator('[data-testid="escape-start-cta"]');
await startBtn.waitFor({ state: "visible", timeout: 25000 }).catch(() => {});
const canStart = await startBtn.isEnabled().catch(() => false);
if (canStart) await startBtn.click();
else {
  const blocked = await page.locator('[data-testid="escape-start-blocked"]').innerText().catch(() => "");
  check("방장 시작 버튼 사용 가능", false, blocked);
}
await page.waitForSelector("[data-escape-board]", { timeout: 40000 }).catch(() => {});
await page.waitForFunction(() => window.__escapeTest && window.__escapeTest.state().started, { timeout: 30000 }).catch(() => {});
await page.waitForTimeout(800);

// HUD·배너 겹침 확인(맨 위로 올려 배너가 보이는 상태에서 잰다)
await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
await page.waitForTimeout(400);
const overlap = await page.evaluate(() => {
  const hud = document.querySelector("[data-escape-hud]");
  const banner = document.querySelector("[data-flash-banner]");
  if (!hud) return { hud: null };
  const h = hud.getBoundingClientRect();
  const b = banner ? banner.getBoundingClientRect() : null;
  const covered = b ? !(b.bottom <= h.top || b.top >= h.bottom) : false;
  return { hud: { top: h.top, bottom: h.bottom, height: h.height }, banner: b ? { top: b.top, bottom: b.bottom } : null, covered };
});
check("상단 통계(HUD)가 공지 배너에 가려지지 않는다", !overlap.covered, JSON.stringify(overlap));

// ── ① 오답 직후 순위표 동기화 ─────────────────────────────────
const doors = await page.evaluate(() => window.__escapeTest.doors);
const choiceDoor = doors.find((d) => (d.steps || []).some((s) => s.kind === "choice"));
check("4지선다 문을 찾음", Boolean(choiceDoor), choiceDoor ? choiceDoor.id : "없음");

const hudPenalty = () => page.evaluate(() => {
  const hud = document.querySelector("[data-escape-hud]");
  const cells = hud ? hud.querySelectorAll(":scope > div") : [];
  return cells.length >= 3 ? (cells[2].innerText || "").replace(/\s+/g, " ").trim() : "";
});
const boardText = () => page.evaluate(() => {
  const lists = [...document.querySelectorAll("ul")];
  const row = lists.map((ul) => [...ul.children].find((li) => /오답|miss/i.test(li.innerText))).filter(Boolean)[0];
  return row ? row.innerText.replace(/\s+/g, " ").trim() : "";
});

if (choiceDoor) {
  await page.evaluate((id) => window.__escapeTest.open(id), choiceDoor.id);
  await page.waitForTimeout(700);
  const before = { hud: await hudPenalty(), board: await boardText() };
  // 정답이 아닌 보기를 누른다(오답 유도)
  const answers = await page.evaluate(() => {
    const q = document.querySelector('[data-testid="escape-quiz"]');
    return q ? [...q.querySelectorAll("button")].map((b) => b.innerText.trim()) : [];
  });
  const wrongPick = await page.evaluate((id) => {
    const door = window.__escapeTest.doors.find((d) => d.id === id);
    const step = (door.steps || []).find((s) => s.kind === "choice");
    return step ? step.answer : "";
  }, choiceDoor.id);
  // 보기 버튼은 정답 글자와 다른 것 하나
  const quizButtons = page.locator('[data-testid="escape-quiz"] button');
  const n = await quizButtons.count();
  let clicked = false;
  for (let i = 0; i < n; i += 1) {
    const txt = (await quizButtons.nth(i).innerText().catch(() => "")).trim();
    if (!txt) continue;
    // 보기 버튼 글자는 "1\n보기내용" 처럼 번호가 붙는다 → 정답 글자가 들어 있으면 정답 버튼이다.
    if (wrongPick && txt.includes(wrongPick)) continue;
    if (txt.length > 40) continue;
    await quizButtons.nth(i).click().catch(() => {});
    clicked = true;
    break;
  }
  check("오답 보기를 눌렀다", clicked, `answer=${wrongPick} buttons=${JSON.stringify(answers).slice(0, 120)}`);
  await page.waitForTimeout(180); // 서버 3초 스냅샷을 기다리지 않는지 보는 핵심 구간
  const during = { hud: await hudPenalty(), board: await boardText() };
  await page.screenshot({ path: `${OUT}/02-wrong-immediate.png` });

  const hudNum = Number((during.hud.match(/(\d+)/) || [])[1] || -1);
  const boardNum = Number((during.board.match(/(\d+)\s*$/m) || during.board.match(/오답\s*(\d+)/) || [])[1] ?? -1);
  check("오답 직후(0.2초) 상단 통계에 오답 1이 표시된다", hudNum >= 1, `'${during.hud}' (before '${before.hud}')`);
  check("같은 시점에 순위표 오답 수도 1로 맞는다(지연 없음)", boardNum === hudNum, `hud=${hudNum} board=${boardNum} row='${during.board}'`);
  await page.waitForTimeout(2600);
  const later = { hud: await hudPenalty(), board: await boardText() };
  check("수 초 뒤에도 두 숫자가 같다", Number((later.hud.match(/(\d+)/) || [])[1]) === Number((later.board.match(/오답\s*(\d+)/) || [])[1]), `hud='${later.hud}' board='${later.board}'`);
}

// ── ③ 임시 방 정리 ───────────────────────────────────────────
const closeBtn = page.getByText("방 닫기", { exact: true });
if (await closeBtn.count()) {
  await closeBtn.first().click().catch(() => {});
  await page.waitForTimeout(2500);
}
const afterClose = await page.evaluate(() => document.body.innerText);
check("방 닫기 처리(닫힘 안내 또는 방 없음)", /방이 닫|종료|닫혔|방을 찾을 수 없습니다/.test(afterClose), afterClose.slice(0, 80).replace(/\n/g, " "));
await page.goto(`${BASE}/escape/room/${roomCode}`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3500);
const deleted = await page.evaluate(() => document.body.innerText);
check("닫은 임시 방이 다시 열리지 않는다(삭제 확인)", /찾을 수 없습니다|방이 닫혔|방을 찾을 수/.test(deleted), deleted.slice(0, 120).replace(/\n/g, " "));

check("콘솔 오류 없음", errors.length === 0, errors.slice(0, 3).join(" | "));

fs.writeFileSync(`${OUT}/report-room.json`, JSON.stringify({ ...report, roomCode }, null, 2));
console.log(`\n${report.checks.filter((c) => c.ok).length}/${report.checks.length} PASS · room ${roomCode}`);
await browser.close();
process.exit(report.failures.length ? 1 : 0);
