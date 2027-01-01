// 2026-12-26 🎮 배틀링고 5게임 인터랙티브 튜토리얼 회귀 테스트
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/tutorial-tests.mjs
//
//  ① 5게임 모두 2~3단계 튜토리얼이 있다 (typing · sentence-order · fill-blank · verb-typing · image-click)
//  ② 다국어 8개 언어(KO/EN/ID/AR/JA/ZH/MY/VI) 키 누락 0 · 비한국어가 한국어와 다른 번역
//  ③ 각 단계의 data-tutorial 대상이 실제 게임 화면 코드에 있다 (오타·드리프트 차단)
//  ④ 5게임 모두 paused(튜토리얼 동안 타이머 정지)를 지원한다
//  ⑤ 오버레이 구성 — 어두운 백드롭 · 노란 스포트라이트 펄스 · 화살표+라벨 · 캐릭터 · 말풍선 · [건너뛰기 >] · [다음 >]
//  ⑥ 처음 1번만 자동 실행 — localStorage bl.tutorial.v1.{game} · 재방문 미표시 · 건너뛰기/완료 저장 · 저장소 장애 안전
//  ⑦ 본선 방(MatchRoom·liveMatch) · 공식 예선(tutorialAuto=false)에서는 절대 자동 미표시
//  ⑧ [?] 튜토리얼 다시 보기 버튼 — GameHud + TutorialContext + GamePlayer
//  ⑨ [다음 >] 단계 진행 · 마지막 [시작!] 종료 · 건너뛰기 상태
// ⑩ 스포트라이트·말풍선·화살표 자리 계산이 화면 밖으로 나가지 않는다
// ⑪ SW_VERSION = 2026-12-26-tutorial.1
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  TUTORIAL_LANGS,
  TUTORIAL_STORAGE_PREFIX,
  TUTORIAL_UI,
  GAME_TUTORIALS,
  advanceTutorialStep,
  getGameTutorial,
  hasGameTutorial,
  hasSeenTutorial,
  markTutorialSeen,
  resetTutorialSeen,
  resolveTutorialPlacement,
  shouldAutoShowTutorial,
  tutorialArrowLabel,
  tutorialLang,
  tutorialStep,
  tutorialStepCount,
  tutorialStepText,
  tutorialStorageKey,
  tutorialUi,
} from "@/lib/gameTutorials";

const src = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");
const rootFile = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

// 2026-12-28 뮤즈 검수 #3 — 전 종목 3단계 안내 카드 통일 (9종: 8게임 + TOPIK · 한국어/영어 배틀 공용)
const GAME_KEYS = [
  "typing",
  "sentence-order",
  "fill-blank",
  "verb-typing",
  "image-click",
  "listening",
  "listening-dictation",
  "tikkitaka",
  "topik",
];
const GAME_FILES = {
  typing: ["components/games/TypingBattle.jsx", "components/games/GameHud.jsx"],
  "sentence-order": ["components/games/SentenceOrder.jsx", "components/games/GameHud.jsx"],
  "fill-blank": ["components/games/ChoiceRound.jsx", "components/games/FillBlank.jsx", "components/games/GameHud.jsx"],
  "verb-typing": ["components/games/VerbTyping.jsx"],
  "image-click": ["components/games/ImageClick.jsx", "components/games/GameHud.jsx"],
  listening: ["components/games/ChoiceRound.jsx"],
  "listening-dictation": ["components/games/ListeningDictation.jsx", "components/games/GameHud.jsx"],
  tikkitaka: ["components/games/TikitakaGame.jsx"],
  topik: ["components/games/GamePlayer.jsx", "components/games/GameHud.jsx"],
};
const ARROWS = ["click", "type", "check"];

function memStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    dump: () => Object.fromEntries(map.entries()),
  };
}

/* ── ① 5게임 · 단계 ─────────────────────────────────────────────── */
test("① 전 종목(9종) 모두 3단계 튜토리얼이 있다", () => {
  assert.deepEqual(Object.keys(GAME_TUTORIALS), GAME_KEYS);
  for (const key of GAME_KEYS) {
    assert.ok(hasGameTutorial(key), `${key}: 튜토리얼 없음`);
    const tutorial = getGameTutorial(key);
    assert.equal(
      tutorial.steps.length,
      3,
      `${key}: 단계 수 ${tutorial.steps.length} (전 종목 3단계 통일)`,
    );
    assert.equal(tutorialStepCount(key), tutorial.steps.length);
    assert.equal(tutorialStep(key, 0).target, tutorial.steps[0].target);
    assert.equal(tutorialStep(key, 99).target, tutorial.steps[tutorial.steps.length - 1].target);
    assert.equal(tutorialStep(key, -5).target, tutorial.steps[0].target);
    // 단계 target 은 한 게임 안에서 겹치지 않는다
    const targets = tutorial.steps.map((step) => step.target);
    assert.equal(new Set(targets).size, targets.length, `${key}: 단계 target 중복`);
  }
  // 2026-12-28: 듣기·받아쓰기·티키타카·TOPIK 도 3단계 안내 카드가 있다
  assert.equal(hasGameTutorial("listening"), true);
  assert.equal(hasGameTutorial("tikkitaka"), true);
  assert.equal(hasGameTutorial("topik"), true);
  assert.equal(tutorialStepCount("listening"), 3);
  assert.equal(tutorialStepCount("listening-dictation"), 3);
  assert.equal(tutorialStepCount("tikkitaka"), 3);
  assert.equal(tutorialStepCount("topik"), 3);
  // 새 2종은 컴포넌트 안의 3단계 안내 카드(자체 모달)를 쓴다 — 인터랙티브 오버레이 대상 아님
  assert.equal(getGameTutorial("word-defense"), null);
  assert.equal(getGameTutorial("tidy-speed"), null);
  assert.equal(tutorialStep("typing", 0).target, "answer-input");
  assert.equal(tutorialStep("typing", 1).target, "submit-btn");
  assert.equal(tutorialStep("typing", 2).target, "game-hud");
});

/* ── ② 8개 언어 키 누락 0 ────────────────────────────────────────── */
test("② 다국어 8개 언어 키 누락 0 · 비한국어는 한국어와 다른 번역", () => {
  assert.deepEqual(TUTORIAL_LANGS, ["ko", "en", "id", "ar", "ja", "zh", "my", "vi"]);

  for (const key of Object.keys(TUTORIAL_UI)) {
    const row = TUTORIAL_UI[key];
    assert.equal(row.length, 8, `UI ${key}: 언어 수 ${row.length}`);
    row.forEach((text, i) => assert.ok(String(text).trim().length > 0, `UI ${key}[${TUTORIAL_LANGS[i]}] 비어 있음`));
    for (let i = 1; i < 8; i += 1) {
      assert.notEqual(row[i], row[0], `UI ${key} ${TUTORIAL_LANGS[i]} 가 한국어 원문 그대로`);
    }
  }
  // 화살표 라벨 3종(클릭/입력/확인) + 버튼 3종(건너뛰기/다음/시작!)
  for (const arrow of ARROWS) {
    for (const lang of TUTORIAL_LANGS) {
      assert.ok(tutorialUi(arrow, lang).length > 0, `화살표 ${arrow}/${lang} 누락`);
    }
    assert.equal(tutorialArrowLabel(arrow, "ko"), tutorialUi(arrow, "ko"));
  }

  for (const gameKey of GAME_KEYS) {
    for (const [index, step] of GAME_TUTORIALS[gameKey].steps.entries()) {
      const where = `${gameKey} step ${index + 1}`;
      assert.ok(ARROWS.includes(step.arrow), `${where}: arrow "${step.arrow}"`);
      assert.ok(typeof step.target === "string" && step.target.length > 0, `${where}: target 없음`);
      assert.equal(step.text.length, 8, `${where}: 언어 수 ${step.text.length}`);
      step.text.forEach((line, li) => {
        assert.ok(typeof line === "string" && line.trim().length > 0, `${where} ${TUTORIAL_LANGS[li]} 비어 있음`);
        assert.equal(line, line.trim(), `${where} ${TUTORIAL_LANGS[li]} 앞뒤 공백`);
      });
      for (let li = 1; li < 8; li += 1) {
        assert.notEqual(step.text[li], step.text[0], `${where} ${TUTORIAL_LANGS[li]} 가 한국어 그대로`);
        assert.equal(tutorialStepText(step.text, TUTORIAL_LANGS[li]), step.text[li]);
      }
      for (const lang of TUTORIAL_LANGS) {
        assert.equal(tutorialStepText(step.text, lang).length > 0, true);
        assert.ok(tutorialUi("skip", lang).length > 0 && tutorialUi("next", lang).length > 0 && tutorialUi("start", lang).length > 0);
        assert.ok(tutorialUi("help", lang).length > 0);
      }
    }
  }
  assert.equal(tutorialLang("en-US"), "en");
  assert.equal(tutorialLang("vi_VN"), "vi");
  assert.equal(tutorialLang("de-DE"), "ko");
  assert.equal(tutorialLang(""), "ko");
  assert.equal(tutorialStepText("plain", "en"), "plain");
  assert.equal(tutorialUi("no-such-key", "en"), "no-such-key");
});

/* ── ③ data-tutorial 대상이 실제 게임 코드에 있다 ─────────────────── */
test("③ 각 단계의 data-tutorial 대상이 실제 게임 화면 코드에 있다", () => {
  for (const gameKey of GAME_KEYS) {
    const code = GAME_FILES[gameKey].map(src).join("\n");
    for (const step of GAME_TUTORIALS[gameKey].steps) {
      assert.ok(
        code.includes(`data-tutorial="${step.target}"`),
        `${gameKey}: 게임 코드에 data-tutorial="${step.target}" 이(가) 없다`,
      );
    }
  }
  // 단계에 쓰이지 않는 엉뚱한 대상이 남지 않았는지 — 각 게임 target 은 그 게임 스텝에만 있다
  assert.ok(src("components/games/TypingBattle.jsx").includes('data-tutorial="answer-input"'));
  assert.ok(src("components/games/SentenceOrder.jsx").includes('data-tutorial="word-bank"'));
  assert.ok(src("components/games/ChoiceRound.jsx").includes('data-tutorial="choices"'));
  assert.ok(src("components/games/VerbTyping.jsx").includes('data-tutorial="verb-prompt"'));
  assert.ok(src("components/games/ImageClick.jsx").includes('data-tutorial="image-choices"'));
});

/* ── ④ paused(튜토리얼 동안 타이머 정지) ─────────────────────────── */
test("④ 전 종목 paused(튜토리얼·언어 메뉴 동안 타이머 정지)를 지원한다", () => {
  for (const gameKey of GAME_KEYS) {
    const file = GAME_FILES[gameKey][0];
    const code = src(file);
    assert.match(code, /paused = false/, `${file}: paused 기본값 없음`);
    assert.match(code, /if \([^\n)]*paused[^\n)]*\) return/, `${file}: paused 정지 가드 없음`);
    assert.match(code, /\[[^\]]*paused[^\]]*\]/, `${file}: 타이머 effect 의존성에 paused 없음`);
  }
  // paused 는 GamePlayer 가 튜토리얼 열림 동안 넘긴다
  const player = src("components/games/GamePlayer.jsx");
  assert.match(player, /tutorialOpen && tutorialAuto && !liveMatch/);
  // 2026-12-28 🧊 언어 메뉴(드롭다운) 열림 동안에도 일시정지 — gamePaused = tutorialPaused || uiPaused
  assert.match(player, /const gamePaused = tutorialPaused \|\| uiPaused;/);
  assert.match(player, /paused=\{gamePaused\}/);
});

/* ── ⑤ 오버레이 구성 ────────────────────────────────────────────── */
test("⑤ 오버레이 — 백드롭 · 스포트라이트 · 화살표 · 말풍선 · 캐릭터 · 건너뛰기 · 다음", () => {
  const code = src("components/tutorial/GameTutorialOverlay.jsx");
  for (const id of [
    "game-tutorial",
    "tutorial-backdrop",
    "tutorial-spotlight",
    "tutorial-arrow",
    "tutorial-arrow-label",
    "tutorial-bubble",
    "tutorial-text",
    "tutorial-next",
    "tutorial-skip",
  ]) {
    assert.ok(code.includes(`data-testid="${id}"`), `오버레이에 data-testid="${id}" 없음`);
  }
  assert.match(code, /blTutPulse/, "노란 스포트라이트 펄스 애니메이션");
  assert.match(code, /blTutBob/, "화살표 움직임 애니메이션");
  assert.match(code, /resolveTutorialPlacement/);
  assert.match(code, /advanceTutorialStep/);
  assert.match(code, /markTutorialSeen/);
  assert.match(code, /TutorialMascot/);
  assert.match(code, /tutorialUi\("skip"/);
  assert.match(code, /tutorialUi\("next"/);
  assert.match(code, /tutorialUi\("start"/);
  assert.match(code, /tutorialArrowLabel\(step\.arrow, lang\)/);
  assert.match(code, /createPortal/);
  assert.match(code, /text-\[#5B3711\]/, "크림색 말풍선의 갈색 글자");
  assert.match(code, /bg-\[#FFFBE6\]/, "크림색 말풍선 배경");

  // 안내 캐릭터는 자체 제작 인라인 SVG — 외부 이미지/URL 없음(저작권 안전)
  const mascot = src("components/tutorial/TutorialMascot.jsx");
  assert.match(mascot, /<svg/);
  assert.doesNotMatch(mascot, /<img|https?:\/\/|\.png|\.jpg|\.webp/);
});

/* ── ⑥ 처음 1번만 자동 실행 · localStorage ──────────────────────── */
test("⑥ 처음 1번만 자동 실행 — bl.tutorial.v1.{game} 저장 · 재방문 미표시 · 초기화", () => {
  assert.equal(TUTORIAL_STORAGE_PREFIX, "bl.tutorial.v1.");
  const storage = memStorage();
  for (const key of GAME_KEYS) {
    assert.equal(tutorialStorageKey(key), `bl.tutorial.v1.${key}`);
    assert.equal(hasSeenTutorial(key, storage), false);
    assert.equal(shouldAutoShowTutorial({ gameKey: key, storage }), true, `${key}: 첫 방문은 자동 표시`);
  }
  // [건너뛰기] · 마지막 [시작!] 모두 markTutorialSeen() 으로 같은 키를 저장한다
  assert.equal(markTutorialSeen("typing", storage), true);
  assert.equal(storage.dump()["bl.tutorial.v1.typing"], "1");
  assert.equal(hasSeenTutorial("typing", storage), true);
  assert.equal(shouldAutoShowTutorial({ gameKey: "typing", storage }), false, "재방문은 자동 미표시");
  assert.equal(shouldAutoShowTutorial({ gameKey: "sentence-order", storage }), true, "다른 게임은 따로 1번");
  // 초기화(디버그·재검수용) 후에는 다시 자동 표시
  assert.equal(resetTutorialSeen("typing", storage), true);
  assert.equal(hasSeenTutorial("typing", storage), false);
  assert.equal(shouldAutoShowTutorial({ gameKey: "typing", storage }), true);
  assert.equal(resetTutorialSeen("never-seen", storage), true);

  // 서버 렌더(Node 에는 window 없음) → 자동 표시하지 않는다
  assert.equal(shouldAutoShowTutorial({ gameKey: "typing" }), false);
  // 저장소가 막혀 있어도(시크릿 모드·용량 초과) 죽지 않는다
  const broken = {
    getItem() {
      throw new Error("denied");
    },
    setItem() {
      throw new Error("quota");
    },
    removeItem() {
      throw new Error("denied");
    },
  };
  assert.equal(hasSeenTutorial("typing", broken), false);
  assert.equal(markTutorialSeen("typing", broken), false);
  assert.equal(resetTutorialSeen("typing", broken), false);
  assert.doesNotThrow(() => shouldAutoShowTutorial({ gameKey: "typing", storage: broken }));
  // 모르는 게임·빈 키
  assert.equal(shouldAutoShowTutorial({ gameKey: "word-defense", storage: memStorage() }), false);
  assert.equal(shouldAutoShowTutorial({ gameKey: "", storage: memStorage() }), false);
  assert.equal(markTutorialSeen("", memStorage()), false);
  // 오버레이 소스가 실제로 저장 규칙을 쓴다
  const code = src("components/tutorial/GameTutorialOverlay.jsx");
  assert.match(code, /markTutorialSeen\(gameKey\)/);
});

/* ── ⑦ 본선 방 · 공식 예선 가드 ─────────────────────────────────── */
test("⑦ 본선 방(liveMatch)·공식 예선(tutorialAuto=false)에서는 자동 미표시", () => {
  const storage = memStorage();
  assert.equal(shouldAutoShowTutorial({ gameKey: "typing", liveMatch: true, storage }), false);
  assert.equal(shouldAutoShowTutorial({ gameKey: "typing", auto: false, storage }), false);
  assert.equal(shouldAutoShowTutorial({ gameKey: "typing", liveMatch: true, auto: false, storage }), false);
  // 본선 방(RoomArena = MatchRoom) → GamePlayer 에 liveMatch
  const arena = src("components/rooms/RoomArena.jsx");
  assert.match(arena, /<GamePlayer[\s\S]{0,400}?\bliveMatch\b/);
  // 공식 예선(QualifierRunner) → PreliminaryPractice tutorialAuto={false}
  const qualifier = src("components/tournaments/QualifierRunner.jsx");
  assert.match(qualifier, /tutorialAuto=\{false\}/);
  // 예선 5종 연습(PreliminaryPractice)은 기본 tutorialAuto=true → GamePlayer 로 전달
  const prelim = src("components/games/PreliminaryPractice.jsx");
  assert.match(prelim, /tutorialAuto = true/);
  assert.match(prelim, /<GamePlayer[\s\S]{0,400}?tutorialAuto=\{tutorialAuto\}/);
  // GamePlayer 가 규칙을 그대로 부른다
  const player = src("components/games/GamePlayer.jsx");
  assert.match(player, /tutorialAuto = true/);
  assert.match(player, /liveMatch = false/);
  assert.match(player, /shouldAutoShowTutorial\(\{ gameKey: gameId, liveMatch, auto: tutorialAuto \}\)/);
  assert.match(player, /<GameTutorialOverlay/);
});

/* ── ⑧ [?] 다시 보기 ────────────────────────────────────────────── */
test("⑧ [?] 튜토리얼 다시 보기 버튼 — GameHud + TutorialContext + GamePlayer", () => {
  const hud = src("components/games/GameHud.jsx");
  assert.match(hud, /data-testid="tutorial-help-btn"/);
  assert.match(hud, /useTutorial\(\)/);
  assert.match(hud, /openTutorial\(\)/);
  assert.match(hud, />\s*\?\s*</, "? 글자 버튼");
  const ctx = src("components/tutorial/TutorialContext.js");
  assert.match(ctx, /createContext/);
  assert.match(ctx, /export function useTutorial/);
  const player = src("components/games/GamePlayer.jsx");
  assert.match(player, /TutorialContext\.Provider/);
  assert.match(player, /helpLabel: tutorialUi\("help", uiLang\)/);
  assert.match(player, /openTutorial/);
  // 다시 보기는 저장값(localStorage)과 무관하게 열리고, 닫을 때만 저장된다
  const overlay = src("components/tutorial/GameTutorialOverlay.jsx");
  assert.match(overlay, /const finish = useCallback\(\(\) => \{\s*markTutorialSeen\(gameKey\);\s*onClose\?\.\(\);\s*\}, \[gameKey, onClose\]\)/);
  assert.match(overlay, /onClick=\{finish\}/, "건너뛰기 → finish(저장+닫기)");
  assert.match(overlay, /if \(res\.finished\) finish\(\);/, "마지막 단계 → finish(저장+닫기)");
});

/* ── ⑨ 단계 진행 · 건너뛰기 상태 ────────────────────────────────── */
test("⑨ [다음 >] 단계 진행 · 마지막 [시작!] 종료 · 건너뛰기 종료", () => {
  assert.deepEqual(advanceTutorialStep(0, 2), { index: 1, finished: false });
  assert.deepEqual(advanceTutorialStep(1, 2), { index: 1, finished: true });
  assert.deepEqual(advanceTutorialStep(0, 3), { index: 1, finished: false });
  assert.deepEqual(advanceTutorialStep(1, 3), { index: 2, finished: false });
  assert.deepEqual(advanceTutorialStep(2, 3), { index: 2, finished: true });
  assert.deepEqual(advanceTutorialStep(99, 3), { index: 2, finished: true });
  assert.deepEqual(advanceTutorialStep(-1, 3), { index: 1, finished: false });
  assert.deepEqual(advanceTutorialStep(0, 0), { index: 0, finished: true });
  assert.deepEqual(advanceTutorialStep(0, 1), { index: 0, finished: true });

  // 시나리오: 첫 방문 자동 → 단계 진행 → [건너뛰기] 로 종료(저장) → 다음 방문은 자동 미표시
  const storage = memStorage();
  const gameKey = "image-click";
  assert.equal(shouldAutoShowTutorial({ gameKey, storage }), true);
  let stepIndex = 0;
  let finished = false;
  let presses = 0;
  while (!finished) {
    const res = advanceTutorialStep(stepIndex, tutorialStepCount(gameKey));
    stepIndex = res.index;
    finished = res.finished;
    presses += 1;
    assert.ok(presses < 10, "무한 루프");
  }
  markTutorialSeen(gameKey, storage); // finish() 와 동일
  assert.equal(presses, tutorialStepCount(gameKey), "3단계 게임은 [다음 >] 2번 + [시작!] 1번 = 3번");
  assert.equal(hasSeenTutorial(gameKey, storage), true);
  assert.equal(shouldAutoShowTutorial({ gameKey, storage }), false);
});

/* ── ⑩ 자리 계산 ───────────────────────────────────────────────── */
test("⑩ 스포트라이트·말풍선·화살표 자리 — 화면 밖으로 나가지 않는다", () => {
  const desktop = { width: 1280, height: 800 };
  const mobile = { width: 390, height: 844 };

  const mid = resolveTutorialPlacement({
    rect: { left: 340, top: 420, width: 600, height: 48 },
    viewport: desktop,
    bubble: { width: 340, height: 150 },
  });
  assert.ok(mid);
  assert.ok(mid.bubble.left >= 12 && mid.bubble.left + mid.bubble.width <= desktop.width - 12);
  assert.ok(mid.bubble.top >= 12 && mid.bubble.top + 150 <= desktop.height - 12);
  assert.ok(["top", "bottom", "left", "right"].includes(mid.arrow.side));
  assert.ok(mid.arrow.left >= 4 && mid.arrow.left + mid.arrow.size <= desktop.width - 4);
  assert.ok(mid.arrow.top >= 4 && mid.arrow.top + mid.arrow.size <= desktop.height - 4);
  assert.ok(mid.spot.left >= 4 && mid.spot.left + mid.spot.width <= desktop.width - 4);
  assert.equal(mid.arrow.side, "right", "넓은 화면에서는 오른쪽 옆 화살표");
  assert.ok(["below", "above"].includes(mid.bubble.placement));

  // 모바일 하단 가득 찬 버튼 — 말풍선은 위로, 화살표는 화면 안
  const bottom = resolveTutorialPlacement({
    rect: { left: 16, top: 740, width: 358, height: 56 },
    viewport: mobile,
    bubble: { width: 340, height: 170 },
  });
  assert.ok(bottom);
  assert.equal(bottom.bubble.placement, "above");
  assert.ok(bottom.bubble.top >= 12);
  assert.ok(bottom.arrow.left >= 4 && bottom.arrow.left + bottom.arrow.size <= mobile.width - 4);
  assert.ok(bottom.arrow.top >= 4 && bottom.arrow.top + bottom.arrow.size <= mobile.height - 4);
  assert.ok(bottom.arrow.top + bottom.arrow.size <= bottom.spot.top + 1, "화살표가 스포트라이트를 덮지 않는다");
  assert.ok(bottom.arrow.top >= bottom.bubble.top + bottom.bubble.height, "화살표가 말풍선 아래 틈에 들어간다");

  // 모바일 큰 보기 묶음(빈칸 선택지 240px) — 말풍선은 위로 + 화살표 칸을 비워 겹치지 않는다
  const big = resolveTutorialPlacement({
    rect: { left: 16, top: 560, width: 358, height: 240 },
    viewport: mobile,
    bubble: { width: 340, height: 120 },
  });
  assert.ok(big);
  assert.equal(big.bubble.placement, "above");
  assert.equal(big.arrow.side, "top");
  assert.ok(big.arrow.top >= big.bubble.top + big.bubble.height, "큰 보기 묶음에서도 화살표가 말풍선을 덮지 않는다");
  assert.ok(big.arrow.top + big.arrow.size <= big.spot.top + 1);

  // 모바일 위쪽 가득 찬 입력칸 — 말풍선은 아래로
  const top = resolveTutorialPlacement({
    rect: { left: 16, top: 60, width: 358, height: 48 },
    viewport: mobile,
    bubble: { width: 340, height: 170 },
  });
  assert.ok(top);
  assert.equal(top.bubble.placement, "below");
  assert.ok(top.bubble.top >= top.spot.top + top.spot.height);
  assert.ok(top.arrow.top + top.arrow.size <= mobile.height - 4);

  // 작은 사이드 버튼 — 왼쪽에 화살표 자리가 있으면 왼쪽
  const side = resolveTutorialPlacement({
    rect: { left: 250, top: 430, width: 110, height: 48 },
    viewport: mobile,
    bubble: { width: 340, height: 170 },
  });
  assert.ok(side);
  assert.equal(side.arrow.side, "left");
  assert.ok(side.arrow.left >= 4);

  // 잘못된 입력은 null
  assert.equal(resolveTutorialPlacement({ rect: null, viewport: mobile }), null);
  assert.equal(resolveTutorialPlacement({ rect: { left: NaN, top: 0, width: 10, height: 10 }, viewport: mobile }), null);
  assert.equal(resolveTutorialPlacement(), null);

  const flat = [mid, bottom, top, side].flatMap((p) => [
    p.spot.left, p.spot.top, p.spot.width, p.spot.height,
    p.bubble.left, p.bubble.top, p.bubble.width,
    p.arrow.left, p.arrow.top, p.arrow.size,
  ]);
  assert.ok(flat.every((n) => Number.isFinite(n)), "NaN 없음");
});

/* ── ⑪ SW_VERSION ──────────────────────────────────────────────── */
test("⑪ SW_VERSION = 2026-12-26-tutorial.1 이상(후속 gostop·b1b4 빌드 허용)", () => {
  const sw = rootFile("public/sw.js");
  // 2026-12-26 🃏 gostop.1 · 🛠️ b1b4.1 · 2026-12-27 📊 internal.1 은 tutorial.1 위에 이어 배포한다(tutorial.1 자체 또는 이후 빌드 허용).
  assert.match(sw, /const SW_VERSION = "(?:2026-12-26-(?:tutorial|gostop|b1b4)\.\d+|2026-12-27-internal\.\d+|2026-12-28-(?:quickmatch|course|escapefocus|bgm)\.\d+|2026-12-29-(?:visitorui|spellingbee|matchfix)\.\d+|2026-12-30-(?:botlive|geo|r16fix)\.\d+|2026-12-31-muse\d+\.\d+|2027-01-01-(?:audit|dwell)\d*\.\d+)";/);
  assert.match(sw, /self\.SW_VERSION = SW_VERSION;/);
});
