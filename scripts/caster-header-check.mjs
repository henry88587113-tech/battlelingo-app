// /broadcast 상단 캐스터 버튼 점검 — 여러 화면폭에서 잘림·겹침·클릭 가능 여부와
// 캐스터를 켰을 때 자막·발화(TTS 요청)까지 한 번에 확인한다.
//   BASE=https://henry88587113-tech.github.io/battlelingo-app node scripts/caster-header-check.mjs
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE || "https://henry88587113-tech.github.io/battlelingo-app";
const OUT = process.env.OUT || "/workspace/work/bl_main/captures-caster";
const CLICK = process.env.CLICK !== "0";
fs.mkdirSync(OUT, { recursive: true });

const SIZES = [
  { name: "laptop-1280x800", width: 1280, height: 800 },
  { name: "tablet-1024x768", width: 1024, height: 768 },
  { name: "tablet-portrait-820x1180", width: 820, height: 1180 },
  { name: "phone-390x844", width: 390, height: 844 },
];

const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const out = { BASE, sizes: [] };

for (const size of SIZES) {
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
  const page = await ctx.newPage();
  const errors = [];
  const tts = [];
  page.on("pageerror", (e) => errors.push(`pageerror ${e.message.slice(0, 160)}`));
  page.on("response", (r) => {
    if (r.url().includes("/api/tts")) tts.push({ url: r.url().slice(0, 120), status: r.status() });
  });
  page.on("requestfailed", (r) => {
    if (r.url().includes("/api/tts")) tts.push({ url: r.url().slice(0, 120), failed: r.failure()?.errorText || "failed" });
  });

  await page.goto(`${BASE}/broadcast`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(11000);

  const header = await page.evaluate(() => {
    const head = document.querySelector("header");
    if (!head) return null;
    const vw = window.innerWidth;
    const buttons = [...head.querySelectorAll("button, a")].map((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const top = cx > 0 && cy > 0 && cx < vw && cy < window.innerHeight ? document.elementFromPoint(cx, cy) : null;
      return {
        text: (el.innerText || el.getAttribute("aria-label") || "").replace(/\n+/g, " ").trim().slice(0, 30),
        x: Math.round(r.left),
        w: Math.round(r.width),
        right: Math.round(r.right),
        visible: cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 && r.height > 0,
        clippedRight: r.right > vw + 1,
        outsideViewport: r.left < 0 || r.right > vw,
        clickable: Boolean(top && (top === el || el.contains(top))),
      };
    });
    const casterButtons = [...head.querySelectorAll("button[aria-pressed]")].map((el) => {
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const top = document.elementFromPoint(cx, cy);
      return {
        label: (el.innerText || "").replace(/\n+/g, " ").trim(),
        pressed: el.getAttribute("aria-pressed"),
        x: Math.round(r.left),
        right: Math.round(r.right),
        w: Math.round(r.width),
        visible: r.width > 0 && r.height > 0,
        clippedRight: r.right > vw + 1,
        clickable: Boolean(top && (top === el || el.contains(top))),
        hitTag: top ? `${top.tagName}${top.className ? "." + String(top.className).split(" ")[0] : ""}` : "",
      };
    });
    return {
      vw,
      headerText: (head.innerText || "").replace(/\n+/g, " | ").slice(0, 260),
      headerScrollW: head.scrollWidth,
      casterButtons,
      buttons: buttons.filter((b) => b.visible || b.w > 0),
    };
  });

  const shotWide = `${OUT}/${size.name}-header.png`;
  await page.screenshot({ path: shotWide, clip: { x: 0, y: 0, width: size.width, height: 90 }, fullPage: false }).catch(() => {});
  await page.screenshot({ path: `${OUT}/${size.name}-full.png` }).catch(() => {});

  const result = { size: size.name, header, errors, tts, shot: shotWide };

  if (CLICK) {
    const snap = async () =>
      page.evaluate(() => ({
        stored: window.localStorage.getItem("bl-broadcast-caster"),
        pressed: [...document.querySelectorAll("header button[aria-pressed]")].map((el) => `${(el.innerText || "").trim()}=${el.getAttribute("aria-pressed")}`),
        caption: (document.querySelector("header [data-no-i18n] .absolute.top-full")?.innerText || "").replace(/\n+/g, " ").slice(0, 160),
        headerText: (document.querySelector("header")?.innerText || "").replace(/\n+/g, " | ").slice(-160),
      }));

    result.click = {};
    // ① 큰 주 버튼(🔇 켜기 → 🎙️ 켜짐) 경로
    const primary = page.locator("header button[aria-pressed]").first();
    const onButton = page.locator("header button", { hasText: /캐스터 (켜기|끄기)/ }).first();
    result.click.primaryLabel = await onButton.innerText().catch(() => "");
    await onButton.click({ timeout: 5000 }).catch((e) => {
      result.click.primaryError = String(e.message).slice(0, 120);
    });
    await page.waitForTimeout(2200);
    result.click.afterPrimary = await snap();
    await page.screenshot({ path: `${OUT}/${size.name}-caster-on.png` }).catch(() => {});

    // ② 영어로 바꾸기
    await page.locator("header button", { hasText: "EN" }).first().click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(2200);
    result.click.afterEn = await snap();

    // ③ 다시 끄기
    await page.locator("header button", { hasText: /캐스터 (켜기|끄기)/ }).first().click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(1200);
    result.click.afterOff = await snap();

    result.click.tts = tts.slice(0, 6);
    result.click.primaryCount = await primary.count().catch(() => 0);
  }

  out.sizes.push(result);
  await ctx.close();
}

console.log(JSON.stringify(out, null, 1));
await browser.close();
