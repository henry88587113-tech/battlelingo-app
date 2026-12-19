/**
 * verify-routes.mjs — 배틀링고 정적 배포판 전 화면 점검.
 *
 * 사용:
 *   BASE=http://127.0.0.1:8099 node verify-routes.mjs
 *   (playwright 가 있는 younggo-academy/scripts 에서 실행)
 */
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE || "http://127.0.0.1:8099";
const OUT = process.env.OUT || "/workspace/battlelingo-app/captures-local";
const ADMIN_EMAIL = (process.env.BATTLELINGO_ADMIN_EMAIL || "");
const ADMIN_PASSWORD = (process.env.BATTLELINGO_ADMIN_PASSWORD || "");
const USER_ID = "ad0000000000000000000001";

fs.mkdirSync(OUT, { recursive: true });

const ROUTES = [
  "/",
  "/tournaments",
  "/korean-battle",
  "/korean-battle/topik",
  "/korean-battle/preliminary",
  "/korean-battle/rooms",
  "/english-battle",
  "/english-battle/preliminary",
  "/english-battle/rooms",
  "/english-battle/tournament",
  "/games",
  "/games/typing",
  "/games/sentence-order",
  "/games/verb-typing",
  "/games/fill-blank",
  "/games/listening",
  "/games/listening-dictation",
  "/games/image-click",
  "/games/tikkitaka",
  "/practice",
  "/rankings",
  "/rooms",
  "/team-register",
  "/quiz",
  "/mypage",
  "/community",
  "/community/board",
  "/community/challenges",
  "/community/chat",
  "/community/rooms",
  "/announcements",
  "/admin",
  "/admin/members",
  "/admin/rooms",
  "/admin/questions",
  "/admin/announcements",
  "/admin/broadcast",
  "/admin/control",
  "/admin/stats",
  "/admin/member-history",
  "/1219",
  "/q",
  "/faq",
  "/login",
  "/register",
  "/forgot-password",
];

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
await ctx.addInitScript(
  ([userId, email, password]) => {
    try {
      const db = JSON.parse(localStorage.getItem("bl.localdb.v1") || "null");
      if (!db || !db.User) {
        localStorage.setItem(
          "bl.localdb.v1",
          JSON.stringify({
            User: {
              [userId]: {
                id: userId,
                email,
                full_name: "운영진",
                role: "admin",
                language: "ko",
                created_date: new Date().toISOString(),
              },
            },
            _Auth: { [email]: { id: email, password } },
          }),
        );
      }
      localStorage.setItem(
        "bl.session.v1",
        JSON.stringify({ token: "bl.tok.smoke", userId, email, role: "admin" }),
      );
    } catch (e) {
      /* noop */
    }
  },
  [USER_ID, ADMIN_EMAIL, ADMIN_PASSWORD],
);

const page = await ctx.newPage();
const results = [];
let current = { errors: [] };
page.on("console", (m) => {
  if (m.type() === "error") current.errors.push(`[console] ${m.text().slice(0, 260)}`);
});
page.on("pageerror", (e) => current.errors.push(`[pageerror] ${e.message.slice(0, 260)}`));
page.on("response", (r) => {
  if (r.status() >= 400 && !r.url().includes("favicon")) current.errors.push(`[http ${r.status()}] ${r.url().slice(0, 140)}`);
});

for (const route of ROUTES) {
  current = { errors: [] };
  try {
    await page.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded", timeout: 40000 });
  } catch (e) {
    current.errors.push(`[goto] ${e.message.slice(0, 160)}`);
  }
  await page.waitForTimeout(3200);
  const title = await page.title().catch(() => "");
  const bodyText = await page.locator("body").innerText().catch(() => "");
  const text = bodyText.slice(0, 220).replace(/\n+/g, " | ");
  const hasError = /Something went wrong|Try again|Go back/.test(bodyText);
  const name = route.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "") || "root";
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: false }).catch(() => {});
  results.push({ route, url: page.url(), title, text, hasError, errors: [...new Set(current.errors)].slice(0, 6) });
}

await browser.close();
console.log(JSON.stringify(results, null, 2));
