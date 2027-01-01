// 2026-12-31 🛠️ 뮤즈 자동검수 FAIL 31건 — 배틀링고 5건 수리 회귀 테스트 (SW 2026-12-31-muse31.1)
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/muse31-bl-tests.mjs
//
//  #1 즉시 1판 → [바로 AI와 연습] 비로그인 클릭 → 무반응 대신 로그인 안내(error) 표시 + 7개 언어 문구
//  #2 한국어 티키타카 '생일 축하해' — '생일은 내일이야' 보기 제거 + 오늘이 생일이라는 맥락 고정
//  #3 한국어 티키타카 '친구가 숙제를 도와줬습니다' — '숙제가 어려워' 보기 교체
//  #4 English Battle Fill in the Blank (Beginner) 'I have ___ apple.' — the 보기 제거(a/many/much)
//  #5 English Battle Beginner 'The cat is ___ the sofa.' — 영어 문제문에 한국어 괄호 누출 제거(뜻 단서는 hint/prompt_en 에 유지)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");
const root = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

const { QUESTION_BANK } = await import("@/lib/questionBank");
const { ENGLISH_BANK } = await import("@/lib/englishBank");
const { ENGLISH_BEGINNER_BANK } = await import("@/lib/englishBeginnerBank");

test("#1 비로그인 [바로 AI와 연습] — 조용히 아무 일도 안 하지 않고 로그인 안내를 보여 준다", () => {
  const launcher = src("components/rooms/QuickMatchLauncher.jsx");
  // startInstantAi: !currentUser?.id → setNeedLogin(true) + setError(안내)
  const block = launcher.slice(launcher.indexOf("const startInstantAi"), launcher.indexOf("const cancelSearch"));
  assert.match(block, /if \(!currentUser\?\.id\) \{/);
  assert.match(block, /setNeedLogin\(true\);/);
  assert.match(block, /setError\(t\("AI 라이벌 연습은 로그인 후 바로 시작할 수 있어요\. 아래 \[로그인하고 빠른 대전 시작\]을 눌러 주세요\."\)\);/);
  assert.match(launcher, /data-testid="quick-match-error"/);
  assert.match(launcher, /role="alert"/);
  // 7개 언어 문구(i18n-ui)
  const ui = src("lib/i18n-ui.js");
  const key = "AI 라이벌 연습은 로그인 후 바로 시작할 수 있어요. 아래 [로그인하고 빠른 대전 시작]을 눌러 주세요.";
  const marker = `${JSON.stringify(key)}: [`;
  const at = ui.indexOf(marker);
  assert.ok(at >= 0, "i18n 키 누락");
  const start = at + marker.length - 1;
  const end = ui.indexOf("],", start);
  const arr = JSON.parse(ui.slice(start, end + 1));
  assert.equal(arr.length, 7);
  assert.ok(arr[0].includes("log in"), "영어 번역");
  for (const v of arr) assert.ok(v.trim().length > 0);
});

test("#2 한국어 티키타카 '생일 축하해' — 날짜 정정 보기 제거 + 오늘 생일 맥락", () => {
  const q = QUESTION_BANK.find((item) => item.game_type === "tikkitaka" && /생일 축하해/.test(item.prompt || ""));
  assert.ok(q, "문항 존재");
  assert.match(q.prompt, /오늘이 내 생일이에요/);
  assert.equal(q.answer, "고마워! 같이 케이크 먹자.");
  assert.ok(!q.choices.includes("생일은 내일이야."), "복수 정답 보기 제거");
  assert.equal(q.choices.length, 4);
  assert.ok(q.choices.includes(q.answer));
});

test("#3 한국어 티키타카 '숙제를 도와줬습니다' — '숙제가 어려워' 보기 교체", () => {
  const q = QUESTION_BANK.find((item) => item.game_type === "tikkitaka" && /숙제를 도와줬습니다/.test(item.prompt || ""));
  assert.ok(q, "문항 존재");
  assert.equal(q.answer, "도와줘서 고마워!");
  assert.ok(!q.choices.includes("숙제가 어려워."));
  assert.equal(q.choices.length, 4);
});

test("#4 English Fill in the Blank (Beginner) 'I have ___ apple.' — the 보기 제거", () => {
  const q = ENGLISH_BANK.find((item) => item.game_type === "fill-blank" && /I have ___ apple\./.test(item.prompt || ""));
  assert.ok(q, "문항 존재");
  assert.equal(q.answer, "an");
  assert.ok(!q.choices.includes("the"), "the 는 문장만으로도 정답이 되어 제거");
  assert.deepEqual([...q.choices].sort(), ["a", "an", "many", "much"].sort());
});

test("#5 English Beginner 'The cat is ___ the sofa.' — 영어 문제문에 한국어 누출 0, 뜻 단서는 hint 에 유지(유일 정답)", () => {
  const q = ENGLISH_BEGINNER_BANK.find((item) => item.id === "en-beg-fb-f26");
  assert.ok(q, "문항 존재");
  assert.equal(q.answer, "on");
  assert.equal(q.prompt, "The cat is ___ the sofa.");
  assert.ok(!/[\uAC00-\uD7A3]/.test(q.prompt), "영어 문제문에 한글 누출 0");
  assert.match(q.hint, /고양이가 소파 위에 있어요/);
  assert.match(q.prompt_en, /고양이가 소파 위에 있어요/);
  assert.deepEqual(q.choices, ["on", "in", "at", "of"]);
});

test("#6 SW 버전 갱신 — 폰 캐시 즉시 교체", () => {
  const sw = root("public/sw.js");
  assert.match(sw, /const SW_VERSION = "(?:2026-12-31-muse\d+\.\d+|2027-01-01-(?:audit|dwell)\d*\.\d+)";/);
  assert.match(sw, /self\.SW_VERSION = SW_VERSION;/);
});
