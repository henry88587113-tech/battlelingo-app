// 2026-12-26 🃏 배틀링고 고스톱 UX P0 + 공통 TOP 5 회귀 테스트
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/gostop-1226-tests.mjs
//
//  ① 홈 히어로 위계 — 첫 화면에서 가장 밝은 버튼은 [▶ 바로 한 판] 하나, [공유하기]는 조용한 ghost
//  ② 탭=즉시 시작 — 마지막 언어·종목·난이도(localStorage bl.lastPlay.v1) 기억 · 솔로에서만(공식 대회·매치룸 무변경)
//  ③ 듣기 음성 실패 폴백 — speechSynthesis 미지원/onerror/onstart 시간초과 → failed → 문장 텍스트 폴백
//  ④ 듣기 폴백 UI — ListeningMcq(ChoiceRound) · ListeningDictation · TOPIK 듣기(GamePlayer) 모두 안내+문장
//  ⑤ 정답 손맛 — 탁 붙는 애니메이션(bl-hit) + 점수 팝업(+10 · 연속 콤보) · 자동 진행 타이머는 그대로
//  ⑥ TOP5 #4 — 뜻(번역)은 답을 고른 뒤 공개(fill-blank · 받아쓰기 · 그림 클릭)
//  ⑦ 새 폴백·팝업 문구 8개 언어(ko/en/id/ar/ja/zh/my/vi) 누락 0
//  ⑧ SW_VERSION = 2026-12-26-gostop.2 (tutorial.1 위에)
//  ⑨ 회귀 금지 보존 마커 — 인터랙티브 튜토리얼 · typingGuard(anticheat) · fastscore
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DEFAULT_LAST_PLAY,
  LAST_PLAY_KEY,
  lastPlayLabel,
  lastPlayRoute,
  normalizeLastPlay,
  readLastPlay,
  writeLastPlay,
} from "@/lib/lastPlay";
import { createSpeechController, speechSupported, SPEECH_START_TIMEOUT_MS } from "@/lib/speechPlayback";
import { roomText, hasRoomText } from "@/lib/roomText";

const src = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");
const rootFile = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

function memStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    dump: () => Object.fromEntries(map.entries()),
  };
}

/* ── ① 홈 히어로 위계 ─────────────────────────────────────────── */
test("① 홈 히어로 — 가장 밝은 버튼은 [▶ 바로 한 판] 하나, [공유하기]는 조용한 보조 스타일", () => {
  const hero = src("components/home/HeroBanner.jsx");
  // ▶ 바로 한 판 — 마지막 플레이로 바로 가는 링크
  assert.match(hero, /data-testid="hero-quick-play"/);
  assert.match(hero, /data-testid="hero-quick-play-desktop"/);
  assert.match(hero, /roomText\(uiLang, "▶ 바로 한 판"\)/);
  assert.match(hero, /readLastPlay\(\)/);
  assert.match(hero, /lastPlayRoute\(last\)/);
  // 유일하게 밝은 버튼 — 밝은 시안 그라데이션 + 불빛(ring/glow)
  assert.match(hero, /from-cyan-300/);
  assert.match(hero, /ring-2 ring-cyan-200\/60/);
  // 공유하기는 solid 가 아니라 ghost — 두 곳(데스크톱·모바일) 모두
  assert.equal((hero.match(/tone="solid"/g) || []).length, 0, "히어로에 solid 공유 버튼이 남아 있다");
  assert.equal((hero.match(/tone="ghost"/g) || []).length, 2, "공유하기 두 곳 모두 ghost 여야 한다");
  assert.match(hero, /dataTestId="hero-share-btn"/);
  // 공유하기 고유 문구 사전 키("공유하기") — 원문 label 로 되돌리지 않음
  assert.match(hero, /roomText\(uiLang, "공유하기"\)/);
  // ShareButton 은 data-testid 를 받아 넘긴다
  const share = src("components/share/ShareButton.jsx");
  assert.match(share, /dataTestId/);
  assert.match(share, /data-testid=\{dataTestId\}/);
});

/* ── ② 탭 = 즉시 시작 ─────────────────────────────────────────── */
test("② lastPlay 저장소 — 기본값 · 저장/읽기 왕복 · 잘못된 값/저장소 장애 안전", () => {
  assert.equal(LAST_PLAY_KEY, "bl.lastPlay.v1");
  assert.deepEqual({ ...DEFAULT_LAST_PLAY }, { lang: "ko", gameId: "typing", difficulty: "beginner" });

  const storage = memStorage();
  assert.deepEqual(readLastPlay(storage), { ...DEFAULT_LAST_PLAY }, "저장된 값이 없으면 기본값");

  writeLastPlay({ lang: "en", gameId: "listening", difficulty: "advanced" }, storage);
  assert.deepEqual(readLastPlay(storage), { lang: "en", gameId: "listening", difficulty: "advanced" });
  assert.deepEqual(JSON.parse(storage.getItem(LAST_PLAY_KEY)), { lang: "en", gameId: "listening", difficulty: "advanced" });

  // 일부만 바꾸면 나머지는 유지
  writeLastPlay({ difficulty: "intermediate" }, storage);
  assert.deepEqual(readLastPlay(storage), { lang: "en", gameId: "listening", difficulty: "intermediate" });

  // 잘못된 값은 기본값으로 정규화
  assert.deepEqual(normalizeLastPlay({ lang: "xx", gameId: "nope", difficulty: "weird" }), { ...DEFAULT_LAST_PLAY });
  assert.deepEqual(normalizeLastPlay(null), { ...DEFAULT_LAST_PLAY });
  const bad = memStorage({ [LAST_PLAY_KEY]: "{broken json" });
  assert.deepEqual(readLastPlay(bad), { ...DEFAULT_LAST_PLAY }, "깨진 JSON 은 기본값");

  // 저장소 장애(throw) — 읽기·쓰기 모두 안전
  const broken = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("quota");
    },
  };
  assert.deepEqual(readLastPlay(broken), { ...DEFAULT_LAST_PLAY });
  assert.doesNotThrow(() => writeLastPlay({ lang: "en", gameId: "typing", difficulty: "beginner" }, broken));
});

test("② lastPlay 경로·라벨 — 마지막 언어·종목·난이도 그대로 바로 시작", () => {
  assert.deepEqual(lastPlayRoute({ lang: "ko", gameId: "typing", difficulty: "beginner" }), {
    to: "/korean-battle/$gameId",
    params: { gameId: "typing" },
    search: { level: "beginner" },
  });
  assert.deepEqual(lastPlayRoute({ lang: "en", gameId: "sentence-order", difficulty: "advanced" }), {
    to: "/english-battle/$gameId",
    params: { gameId: "sentence-order" },
    search: { level: "advanced" },
  });
  assert.match(lastPlayLabel({ lang: "ko", gameId: "typing", difficulty: "beginner" }, "ko"), /한국어 · 한글 타자 배틀 · 초급/);
  assert.match(lastPlayLabel({ lang: "en", gameId: "listening", difficulty: "advanced" }, "en"), /English · Listening · Advanced/);
  assert.match(lastPlayLabel({ lang: "ko", gameId: "topik", difficulty: "intermediate" }, "ko"), /TOPIK/);
});

test("② 솔로 게임 화면이 마지막 선택을 기억한다 — 공식 대회·매치룸은 무변경", () => {
  const ko = src("routes/_authed/korean-battle.$gameId.jsx");
  const en = src("routes/_authed/english-battle.$gameId.jsx");
  assert.match(ko, /writeLastPlay\(\{ lang: "ko", gameId, difficulty \}\)/);
  assert.match(en, /writeLastPlay\(\{ lang: "en", gameId, difficulty \}\)/);
  // 주소에 level 이 없으면 기억한 난이도로 시작
  assert.match(ko, /const remembered = readLastPlay\(\);/);
  assert.match(en, /const remembered = readLastPlay\(\);/);
  assert.match(ko, /remembered\.lang === "ko"/);
  assert.match(en, /remembered\.lang === "en"/);

  // 공식 대회 방·예선 러너는 lastPlay 를 읽지도 쓰지도 않는다(흐름 무변경)
  for (const rel of ["components/rooms/RoomArena.jsx", "components/tournaments/QualifierRunner.jsx", "components/games/PreliminaryRunner.jsx"]) {
    const code = src(rel);
    assert.equal(/writeLastPlay|readLastPlay|lastPlayRoute/.test(code), false, `${rel} 은 lastPlay 를 건드리면 안 된다`);
  }
});

/* ── ③ 듣기 음성 실패 폴백 컨트롤러 ──────────────────────────── */
function makeTimers() {
  let nextId = 1;
  const pending = new Map();
  return {
    setTimer: (fn) => {
      const id = nextId;
      nextId += 1;
      pending.set(id, fn);
      return id;
    },
    clearTimer: (id) => pending.delete(id),
    fireAll: () => {
      const list = [...pending.entries()];
      pending.clear();
      list.forEach(([, fn]) => fn());
    },
    count: () => pending.size,
  };
}

function makeFakeSynth({ callOnStart = true, callError = false, throwOnSpeak = false, voices = [] } = {}) {
  const synth = {
    spoken: [],
    cancelled: 0,
    getVoices: () => voices,
    cancel() {
      synth.cancelled += 1;
    },
    speak(utterance) {
      if (throwOnSpeak) throw new Error("speak failed");
      synth.spoken.push(utterance);
      if (callOnStart) utterance.onstart?.();
      else if (callError) utterance.onerror?.({ error: "synthesis-failed" });
    },
  };
  class FakeUtterance {
    constructor(text) {
      this.text = text;
    }
  }
  return { synth, Utterance: FakeUtterance };
}

test("③ speechSynthesis 미지원 → failed(문장 텍스트 폴백으로 간다)", () => {
  assert.equal(speechSupported(undefined), false);
  assert.equal(speechSupported({}), false);
  assert.equal(SPEECH_START_TIMEOUT_MS, 2200);

  const states = [];
  const ctrl = createSpeechController({
    synth: null,
    Utterance: null,
    onState: (patch) => states.push(patch),
  });
  assert.equal(ctrl.supported, false);
  assert.equal(ctrl.speak("안녕하세요"), false);
  assert.ok(states.some((s) => s.failed === true), "미지원이면 failed=true");
});

test("③ 정상 재생 — onstart 면 정상, onend 면 speaking=false · 실패 아님", () => {
  const states = [];
  const { synth, Utterance } = makeFakeSynth({ callOnStart: true });
  const timers = makeTimers();
  const ctrl = createSpeechController({
    synth,
    Utterance,
    lang: "ko-KR",
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    onState: (patch) => states.push(patch),
  });
  assert.equal(ctrl.supported, true);
  assert.equal(ctrl.speak("오늘 날씨가 좋아요"), true);
  assert.equal(synth.spoken.length, 1);
  assert.equal(synth.spoken[0].text, "오늘 날씨가 좋아요");
  assert.equal(synth.spoken[0].lang, "ko-KR");
  assert.deepEqual(states.at(-1), { speaking: true, failed: false });
  assert.equal(timers.count(), 0, "onstart 가 오면 시간초과 타이머는 해제");

  synth.spoken[0].onend();
  assert.deepEqual(states.at(-1), { speaking: false });
  assert.equal(states.some((s) => s.failed === true), false, "정상 재생은 실패로 보지 않는다");
});

test("③ utterance.onerror → failed", () => {
  const states = [];
  const { synth, Utterance } = makeFakeSynth({ callOnStart: false, callError: true });
  const timers = makeTimers();
  const ctrl = createSpeechController({
    synth,
    Utterance,
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    onState: (patch) => states.push(patch),
  });
  ctrl.speak("안녕하세요");
  assert.deepEqual(states.at(-1), { speaking: false, failed: true });
});

test("③ onstart 가 시간 안에 오지 않으면(무음) → failed · 다음 문제에서 다시 시도하면 성공하면 failed 해제", () => {
  const states = [];
  const timers = makeTimers();
  let fireStart = false;
  const synth = {
    getVoices: () => [],
    cancel() {},
    speak(u) {
      if (fireStart) u.onstart?.();
    },
  };
  class FakeUtterance {
    constructor(text) {
      this.text = text;
    }
  }
  const ctrl = createSpeechController({
    synth,
    Utterance: FakeUtterance,
    startTimeoutMs: 50,
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    onState: (patch) => states.push(patch),
  });
  ctrl.speak("First sentence");
  assert.equal(timers.count(), 1);
  timers.fireAll();
  assert.deepEqual(states.at(-1), { speaking: false, failed: true }, "무음 → failed");

  // 다시 시도하는 동안(onstart 전)에도 실패 표시는 유지 — 폴백이 깜빡이지 않는다
  ctrl.speak("Retry while still silent");
  assert.ok(states.at(-1).failed !== false, "재시도 중 실패 표시 유지");
  timers.fireAll();
  assert.deepEqual(states.at(-1), { speaking: false, failed: true });

  fireStart = true;
  ctrl.speak("Second sentence");
  assert.deepEqual(states.at(-1), { speaking: true, failed: false }, "다시 시도 성공 → failed 해제");
});

test("③ speak 가 예외를 던져도 failed", () => {
  const states = [];
  const { synth, Utterance } = makeFakeSynth({ throwOnSpeak: true });
  const timers = makeTimers();
  const ctrl = createSpeechController({
    synth,
    Utterance,
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    onState: (patch) => states.push(patch),
  });
  assert.equal(ctrl.speak("안녕"), false);
  assert.deepEqual(states.at(-1), { speaking: false, failed: true });
});

test("③ useKoreanSpeech 훅이 failed 를 돌려주고 컨트롤러를 쓴다", () => {
  const hook = src("hooks/useKoreanSpeech.js");
  assert.match(hook, /createSpeechController/);
  assert.match(hook, /speechSupported\(window\)/);
  assert.match(hook, /return \{ supported, speaking, failed, speak \}/);
  assert.match(hook, /setFailed\(true\)/);
});

/* ── ④ 듣기 폴백 UI ──────────────────────────────────────────── */
test("④ ListeningMcq(ChoiceRound) — 음성 실패 시 친절 안내 + 들려줄 문장을 글로 보여 준다", () => {
  const code = src("components/games/ChoiceRound.jsx");
  assert.match(code, /const \{ supported, speaking, failed, speak \} = useKoreanSpeech/);
  assert.match(code, /const speechFallback = speakMode && \(supported === false \|\| failed\)/);
  assert.match(code, /data-testid="listening-fallback"/);
  assert.match(code, /음성을 불러오지 못했어요 — 문장을 보고 풀어 주세요/);
  assert.match(code, /roomText\(uiLang, "듣기 문장"\)/);
  // 폴백 상자 안에서 문장을 보여 준다(답을 고르기 전에도 막다른 길이 아니다)
  const fallbackBlock = code.slice(code.indexOf("data-testid=\"listening-fallback\""), code.indexOf("정답을 고르기 전에는 대본"));
  assert.match(fallbackBlock, /\{current\.prompt\}/);
  // 정답 전 대본 노출은 그대로 금지(폴백일 때만 문장을 본다)
  assert.match(code, /\{revealed && <p className="text-sm text-slate-300">\{current\.prompt\}<\/p>\}/);
});

test("④ ListeningDictation — 음성 실패 시 안내 + 받아쓰기 문장을 글로 보여 준다", () => {
  const code = src("components/games/ListeningDictation.jsx");
  assert.match(code, /const \{ supported, speaking, failed, speak \} = useKoreanSpeech/);
  assert.match(code, /const speechFallback = supported === false \|\| failed/);
  assert.match(code, /data-testid="listening-fallback"/);
  assert.match(code, /음성을 불러오지 못했어요 — 문장을 보고 풀어 주세요/);
  const fallbackBlock = code.slice(code.indexOf("data-testid=\"listening-fallback\""), code.indexOf("정답 입력 전에는 들려준 문장"));
  assert.match(fallbackBlock, /\{current\.prompt\}/);
});

test("④ TOPIK 듣기(GamePlayer) — 음성 실패 시 안내 + 대본을 글로 보여 준다", () => {
  const code = src("components/games/GamePlayer.jsx");
  assert.match(code, /const \{ supported, speaking, failed, speak \} = useKoreanSpeech\("ko-KR"\)/);
  assert.match(code, /const speechFallback = supported === false \|\| failed/);
  assert.match(code, /data-testid="listening-fallback"/);
  assert.match(code, /음성을 불러오지 못했어요 — 대본을 보고 풀어 주세요/);
  const fallbackBlock = code.slice(code.indexOf("data-testid=\"listening-fallback\""), code.indexOf("정답을 고르기 전에는 대본"));
  assert.match(fallbackBlock, /\{current\.audio\}/);
});

/* ── ⑤ 정답 손맛 ─────────────────────────────────────────────── */
test("⑤ ScorePop — 탁 붙는 점수 팝업(+10 · 연속 콤보) + CSS 애니메이션", () => {
  const pop = src("components/games/ScorePop.jsx");
  assert.match(pop, /data-testid="score-pop"/);
  assert.match(pop, /bl-score-pop/);
  assert.match(pop, /\+\{points\}/);
  assert.match(pop, /combo >= 2/);
  assert.match(pop, /연속 \{n\}콤보!/);
  assert.match(pop, /pointer-events-none/, "팝업이 보기 클릭을 막지 않는다");

  const css = src("index.css");
  assert.match(css, /@keyframes bl-pop-hit/);
  assert.match(css, /\.bl-score-pop \{/);
  assert.match(css, /@keyframes bl-hit/);
  assert.match(css, /\.bl-hit \{/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});

test("⑤ 모든 게임에 정답 팝업과 탁 붙는 애니메이션이 붙었다", () => {
  const games = {
    "components/games/ChoiceRound.jsx": /<ScorePop show=\{revealed && isCorrectPick\} combo=\{combo\} \/>/,
    "components/games/ListeningDictation.jsx": /<ScorePop show=\{result === "correct"\} combo=\{combo\} \/>/,
    "components/games/SentenceOrder.jsx": /<ScorePop show=\{result === "correct"\} combo=\{combo\} \/>/,
    "components/games/VerbTyping.jsx": /<ScorePop show=\{result === "correct"\} combo=\{combo\} \/>/,
    "components/games/ImageClick.jsx": /<ScorePop show=\{picked === current\.answer\} combo=\{combo\} \/>/,
    "components/games/TikitakaGame.jsx": /<ScorePop show=\{revealed && Boolean\(lastTurn\?\.correct\)\} combo=\{combo\} \/>/,
    "components/games/TypingBattle.jsx": /<ScorePop show=\{feedback === "correct"\} combo=\{0\} \/>/,
    "components/games/GamePlayer.jsx": /<ScorePop show=\{revealed && isCorrectPick\} combo=\{combo\} \/>/,
  };
  for (const [file, re] of Object.entries(games)) {
    const code = src(file);
    assert.match(code, /import ScorePop from "\.\/ScorePop";/, `${file}: ScorePop import`);
    assert.match(code, re, `${file}: ScorePop 렌더`);
    assert.match(code, /bl-hit/, `${file}: 정답 탁 붙는 애니메이션(bl-hit)`);
  }
  // 타자 배틀은 기존 방침대로 콤보를 쓰지 않는다
  const typing = src("components/games/TypingBattle.jsx");
  assert.match(typing, /콤보는 쓰지 않는다/);
});

/* ── ⑥ TOP5 #4 뜻은 답 고른 뒤 공개 ──────────────────────────── */
test("⑥ 뜻(번역)은 답을 고른 뒤 공개 — fill-blank · 받아쓰기 · 그림 클릭", () => {
  const choice = src("components/games/ChoiceRound.jsx");
  // 답 전에는 영어 문제의 구조 힌트(en)만. 한국어 뜻은 revealed 피드백에서만
  assert.match(choice, /\{!speakMode && hintText && en && <p className="mt-2 text-xs text-slate-500">\{hintText\}<\/p>\}/);
  assert.match(choice, /\{!speakMode && !en && hintText && <span className="ml-1 text-slate-300">· \{hintText\}<\/span>\}/);

  const dictation = src("components/games/ListeningDictation.jsx");
  assert.match(dictation, /\{hintText && \(en \|\| result !== null\) && <span className="ml-1 text-slate-600">\(\{hintText\}\)<\/span>\}/);

  const image = src("components/games/ImageClick.jsx");
  assert.match(image, /\{hintText && \(en \|\| revealed\) && <p className="text-xs text-slate-500">\{hintText\}<\/p>\}/);
  assert.match(image, /\{!cardMode && !en && hintText && revealed && <span className="ml-1 text-slate-300">· \{hintText\}<\/span>\}/);
});

/* ── ⑦ 8개 언어 ──────────────────────────────────────────────── */
test("⑦ 새 폴백·팝업·히어로 문구 8개 언어 키 누락 0 · 비한국어는 한국어와 다르다", () => {
  const langs = ["ko", "en", "id", "ar", "ja", "zh", "my", "vi"];
  const keys = [
    "▶ 바로 한 판",
    "지난번 그대로 · {summary}",
    "공유하기",
    "음성을 불러오지 못했어요 — 문장을 보고 풀어 주세요",
    "음성을 불러오지 못했어요 — 대본을 보고 풀어 주세요",
    "듣기 문장",
    "듣기 대본",
    "연속 {n}콤보!",
  ];
  for (const key of keys) {
    assert.equal(hasRoomText(key), true, `roomText 키 없음: ${key}`);
    const ko = roomText("ko", key);
    assert.ok(ko.length > 0);
    for (const lang of langs) {
      const text = roomText(lang, key);
      assert.ok(typeof text === "string" && text.trim().length > 0, `${key} [${lang}] 비어 있음`);
      if (lang !== "ko") assert.notEqual(text, ko, `${key} [${lang}] 가 한국어 그대로`);
    }
  }
  assert.equal(roomText("en", "연속 {n}콤보!", { n: 3 }), "Combo x3!");
  assert.equal(roomText("ko", "연속 {n}콤보!", { n: 3 }), "연속 3콤보!");
  assert.equal(
    roomText("en", "지난번 그대로 · {summary}", { summary: "Korean · Typing · Beginner" }),
    "Same as last time · Korean · Typing · Beginner",
  );
});

/* ── ⑧ SW_VERSION ────────────────────────────────────────────── */
test("⑧ SW_VERSION = 2026-12-26-gostop.2 이상 (tutorial.1 위에 · 후속 b1b4 빌드 허용)", () => {
  const sw = rootFile("public/sw.js");
  assert.match(sw, /const SW_VERSION = "(?:2026-12-26-(?:gostop\.2|b1b4\.\d+)|2026-12-27-internal\.\d+|2026-12-28-(?:quickmatch|course|escapefocus|bgm)\.\d+|2026-12-29-(?:visitorui|spellingbee|matchfix)\.\d+|2026-12-30-(?:botlive|geo|r16fix)\.\d+|2026-12-31-muse\d+\.\d+|2027-01-01-(?:audit|dwell)\d*\.\d+)";/);
  assert.match(sw, /self\.SW_VERSION = SW_VERSION;/);
});

/* ── ⑨ 회귀 금지 보존 마커 ───────────────────────────────────── */
test("⑨ 보존 마커 — 인터랙티브 튜토리얼 · typingGuard(anticheat) · fastscore 그대로", () => {
  // 🎮 튜토리얼 5게임(tutorial.1)
  const player = src("components/games/GamePlayer.jsx");
  assert.match(player, /GameTutorialOverlay/);
  assert.match(player, /shouldAutoShowTutorial\(\{ gameKey: gameId, liveMatch, auto: tutorialAuto \}\)/);
  assert.match(player, /paused=\{(?:tutorialPaused|gamePaused)\}/);
  assert.match(src("lib/gameTutorials.js"), /bl\.tutorial\.v1/);
  // 🛡️ anticheat.1 — 받아쓰기·타자·동사 활용에 typingGuard
  assert.match(src("components/games/ListeningDictation.jsx"), /createTypingGuard/);
  assert.match(src("components/games/TypingBattle.jsx"), /createTypingGuard/);
  assert.match(src("components/games/VerbTyping.jsx"), /createTypingGuard/);
  // ⚡ fastscore.1 — 진행 표시 가벼운 머지(무거운 경로 제거) 마커
  assert.match(src("lib/rtdbArena.js"), /export function publishPlayerLight/);
  assert.match(src("components/rooms/RoomArena.jsx"), /publishPlayerLight\(room\.code, user\.id/);
  // 🎮 튜토리얼 대상 data-tutorial 이 그대로 있다
  assert.ok(src("components/games/ChoiceRound.jsx").includes('data-tutorial="choices"'));
  assert.ok(src("components/games/TypingBattle.jsx").includes('data-tutorial="answer-input"'));
});
