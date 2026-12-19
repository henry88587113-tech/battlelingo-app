// 실행: BASE=https://henry88587113-tech.github.io/battlelingo-app node scripts/verify-games.mjs ko,en
// (Playwright 설치 환경 필요. 로그인 계정은 아래 ADMIN 값)
import pw from "playwright";
const { chromium } = pw;
const BASE = process.env.BASE || "http://127.0.0.1:8132";
const GAMES = ["typing", "sentence-order", "verb-typing", "fill-blank", "listening", "listening-dictation", "image-click", "tikkitaka"];
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: "ko-KR" });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 160)); });
page.on("pageerror", (e) => errors.push("pageerror " + e.message.slice(0, 160)));
await page.goto(BASE + "/login", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(1400);
await page.fill("#login-email", (process.env.BATTLELINGO_ADMIN_EMAIL || ""));
await page.fill("#login-password", (process.env.BATTLELINGO_ADMIN_PASSWORD || ""));
await page.click('button[type="submit"]');
await page.waitForTimeout(2800);

const hud = async () => {
  const body = await page.locator("main").innerText();
  const m = body.match(/((?:TYPING|ORDER|VERB|BLANK|LISTENING|DICTATION|IMAGE|TIKKI|TOPIK)\s*\d+\s*\/\s*\d+)/);
  const score = body.match(/COMBO[\s\S]{0,30}?(\d+)/);
  return { progress: m ? m[1].replace(/\s+/g, "") : "", score: score ? score[1] : "" };
};

async function choices() {
  const labels = await page.locator("main button").evaluateAll((nodes) =>
    nodes
      .map((node, index) => {
        const rect = node.getBoundingClientRect();
        return { index, text: (node.innerText || "").replace(/\s+/g, " ").trim(), w: rect.width, h: rect.height, disabled: node.disabled };
      })
      .filter((row) => row.w >= 240 && row.h < 140 && row.text && !row.disabled),
  );
  return labels;
}

async function answerOne(game) {
  if (["typing", "verb-typing", "listening-dictation"].includes(game)) {
    const input = page.locator("main input").first();
    if (!(await input.count())) return "no-input";
    let value = "테스트";
    if (game === "typing") {
      const prompt = await page.locator("main .font-heading, main h3").first().innerText().catch(() => "");
      if (prompt.trim()) value = prompt.split("\n")[0].trim();
      else value = await page.locator("main p.font-heading, main h2").first().innerText().catch(() => "테스트");
    }
    await input.fill(value.slice(0, 160));
    await input.press("Enter");
    return "typed:" + value.slice(0, 20);
  }
  if (game === "sentence-order") {
    const blocks = await page.locator("main button").evaluateAll((nodes) =>
      nodes.map((node, index) => ({ index, text: (node.innerText || "").trim(), w: node.getBoundingClientRect().width, h: node.getBoundingClientRect().height }))
        .filter((row) => row.text && row.w > 40 && row.w < 240 && row.h < 70),
    );
    let clicked = 0;
    for (const row of blocks.slice(0, 8)) {
      await page.locator("main button").nth(row.index).click({ timeout: 2000 }).catch(() => {});
      clicked += 1;
      await page.waitForTimeout(90);
    }
    const submit = page.locator("main button").filter({ hasText: /제출/ }).first();
    if (await submit.count()) await submit.click().catch(() => {});
    return `chips:${clicked}`;
  }
  const rows = await choices();
  const pick = rows.find((row) => !/TOPIK|8종|예선|매치룸|제출|듣기|다시|나가기|다음|앱 설치|언어/.test(row.text));
  if (!pick) return "no-choice";
  await page.locator("main button").nth(pick.index).click({ timeout: 2500 }).catch(() => {});
  return "choice:" + pick.text.slice(0, 18);
}

const results = [];
for (const lang of (process.env.LANG_ONLY || "ko").split(",")) {
  const base = lang === "ko" ? "/korean-battle" : "/english-battle";
  for (const game of GAMES) {
    const beforeErr = errors.length;
    await page.goto(`${BASE}${base}/${game}?level=beginner`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2800);
    const counts = (await page.locator("main button").filter({ hasText: /TOPIK I|TOPIK II/ }).allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim()).join(" / ");
    const h0 = await hud();
    const acts = [];
    for (let i = 0; i < 3; i += 1) {
      acts.push(await answerOne(game));
      await page.waitForTimeout(1300);
    }
    const h1 = await hud();
    results.push({ lang, game, counts, h0, h1, acts, advanced: h0.progress !== h1.progress, errs: errors.length - beforeErr });
  }
}
for (const row of results) console.log(JSON.stringify(row));
console.log("TOTAL ERRORS", [...new Set(errors)].slice(0, 12));
await browser.close();
