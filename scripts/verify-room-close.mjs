import { chromium } from "playwright";
const BASE = (process.env.BASE || "https://henry88587113-tech.github.io/battlelingo-app").replace(/\/$/, "");
const OUT = "/workspace/work/bl-r2/captures-recheck2-live";
const b = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 950 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const p = await ctx.newPage();
const results = [];
const check = (n, ok, d = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"} · ${n}${d ? ` · ${d}` : ""}`); };

await p.goto(`${BASE}/escape?e2e=1`, { waitUntil: "domcontentloaded" });
await p.waitForTimeout(3500);
await p.getByText("방 만들기", { exact: false }).first().click();
await p.waitForTimeout(900);
await p.getByText("개인전", { exact: false }).first().click();
await p.getByText("방 만들고 대기실 열기", { exact: false }).first().click();
await p.waitForFunction(() => /\/escape\/room\//.test(window.location.pathname), { timeout: 30000 });
const code = (p.url().match(/room\/([A-Z0-9]+)/i) || [])[1];
console.log("room", code);
await p.waitForTimeout(3500);
const storageKeys = await p.evaluate(() => Object.keys(localStorage).filter((k) => /escape/i.test(k)).slice(0, 10));
console.log("storage", JSON.stringify(storageKeys));

// 참가자 자동 입장 대기
for (let i = 0; i < 15; i += 1) {
  const blocked = await p.locator('[data-testid="escape-start-blocked"]').count();
  if (!blocked) break;
  await p.waitForTimeout(800);
}
const startBtn = p.locator('[data-testid="escape-start-cta"]');
await startBtn.waitFor({ state: "visible", timeout: 20000 });
await startBtn.click();
await p.waitForSelector("[data-escape-board]", { timeout: 40000 });
check("임시 방 시작", true, code);

// 방 닫기
const closeBtn = p.getByRole("button", { name: "방 닫기" });
await p.waitForTimeout(4000);
check("방 닫기 버튼 있음", (await closeBtn.count()) > 0);
await closeBtn.first().click();
await p.waitForTimeout(4000);
const afterClose = await p.evaluate(() => ({ url: location.href, text: document.body.innerText.slice(0, 200) }));
await p.screenshot({ path: `${OUT}/03-room-closed.png` });
const fullAfter = await p.evaluate(() => document.body.innerText);
check("방 닫기 뒤 '방이 닫혔습니다' 안내가 뜬다", /방이 닫혔습니다/.test(fullAfter), fullAfter.slice(0, 80).replace(/\n/g, " "));

await p.goto(`${BASE}/escape/room/${code}`, { waitUntil: "domcontentloaded" });
await p.waitForTimeout(4000);
const reopened = await p.evaluate(() => document.body.innerText);
await p.screenshot({ path: `${OUT}/04-room-reopen.png` });
check("닫은 임시 방은 다시 열리지 않는다(닫힘 상태 복원)", /방이 닫혔습니다|찾을 수 없습니다/.test(reopened), reopened.slice(0, 140).replace(/\n/g, " "));

console.log(`\n${results.filter(Boolean).length}/${results.length} PASS`);
await b.close();
