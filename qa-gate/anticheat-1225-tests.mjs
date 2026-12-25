// 2026-12-25 🛡️ 배틀링고 전 게임 부정행위 일괄 차단 회귀 테스트
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/anticheat-1225-tests.mjs
//
//  ① 텍스트 입력형 게임 전수 — TypingBattle · VerbTyping · ListeningDictation · EscapeQuiz(방탈출 타이핑 미션)
//  ② beforeinput / inputType 차단 — insertFromPaste · insertFromDrop · insertReplacementText · insertFromYank · insertFromDictation
//  ③ 정상 한글 두벌식 IME("안녕하세요" · "먹었습니다") · 영어/숫자 · 베트남어 Telex 조합은 100% 통과(오탐 0)
//  ④ 음성 받아쓰기 버스트(비조합 · 조합 누적 · 0.3초 내 장문 커밋) 차단
//  ⑤ <input> 속성 — autoComplete/autoCorrect off · autoCapitalize none · spellCheck false
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const {
  createTypingGuard,
  blockedInputReason,
  bindBeforeInputGuard,
  BLOCKED_INPUT_TYPES,
  DICTATION_ACCUM_CHARS,
  DICTATION_COMPOSE_CHARS,
  DICTATION_COMPOSE_MAX_MS,
} = await import("@/lib/typingGuard");
const { roomText } = await import("@/lib/roomText");

const src = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

function makeGuard(start = 1000) {
  let t = start;
  const guard = createTypingGuard({ now: () => t });
  return { guard, advance: (ms) => (t += ms), now: () => t };
}

// beforeinput 리스너를 검사할 가짜 input 요소.
function fakeInput() {
  const listeners = new Map();
  return {
    addEventListener(type, fn) {
      listeners.set(type, [...(listeners.get(type) || []), fn]);
    },
    removeEventListener(type, fn) {
      listeners.set(type, (listeners.get(type) || []).filter((item) => item !== fn));
    },
    dispatch(type, event) {
      (listeners.get(type) || []).forEach((fn) => fn(event));
    },
    listenerCount(type) {
      return (listeners.get(type) || []).length;
    },
  };
}

const WARN_KEY = "음성 입력·복사 붙여넣기는 대회에서 금지됩니다. 직접 타이핑해 주세요!";

/* ── ① 텍스트 입력형 게임 전수 ───────────────────────────────────────── */
const TEXT_INPUT_GAMES = [
  "components/games/TypingBattle.jsx",
  "components/games/VerbTyping.jsx",
  "components/games/ListeningDictation.jsx",
  "components/escape/EscapeQuiz.jsx",
];

test("①-1 텍스트 입력형 게임 4곳 모두 typingGuard(붙여넣기·끌어놓기·음성·자동완성 치환)가 걸려 있다", () => {
  for (const file of TEXT_INPUT_GAMES) {
    const code = src(file);
    assert.match(code, /createTypingGuard/, `${file}: createTypingGuard`);
    assert.match(code, /bindBeforeInputGuard/, `${file}: beforeinput 리스너`);
    assert.match(code, /onPaste=/, `${file}: onPaste`);
    assert.match(code, /onDrop=/, `${file}: onDrop`);
    assert.match(code, /onDragOver=/, `${file}: onDragOver`);
    assert.match(code, /onCompositionStart=/, `${file}: onCompositionStart`);
    assert.match(code, /onCompositionEnd=/, `${file}: onCompositionEnd`);
    assert.match(code, /guardRef\.current\.keyDown\(\)/, `${file}: keyDown 기록`);
    assert.match(code, /guardRef\.current\.checkInput\(/, `${file}: checkInput`);
    assert.match(code, /guardRef\.current\.(?:compositionStart|compositionEnd|blockedEvent)\(/, `${file}: 조합·이벤트 판정`);
    assert.match(code, /guardRef\.current\??\.reset\??\.\(""\)/, `${file}: 문제 전환 reset`);
    assert.match(code, /typing-guard-warning/, `${file}: 경고 토스트`);
    assert.match(code, new RegExp(WARN_KEY.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), `${file}: 7개국어 경고 문구`);
    assert.match(code, /roomText\(getLang\(\),\s*"음성 입력/, `${file}: roomText 7개국어`);
    // 폰 키보드 자동완성·추천·맞춤법 최소화 속성
    assert.match(code, /autoComplete="off"/, `${file}: autoComplete`);
    assert.match(code, /autoCorrect="off"/, `${file}: autoCorrect`);
    assert.match(code, /autoCapitalize="none"/, `${file}: autoCapitalize`);
    assert.match(code, /spellCheck=\{false\}/, `${file}: spellCheck`);
  }
});

test("①-2 비입력형 게임(문장 배열·4지선다·듣기 객관식·이미지 클릭·티키타카·TOPIK)에는 텍스트 입력창이 없다", () => {
  const NON_TEXT = [
    "components/games/SentenceOrder.jsx",
    "components/games/ChoiceRound.jsx",
    "components/games/FillBlank.jsx",
    "components/games/ListeningMcq.jsx",
    "components/games/ImageClick.jsx",
    "components/games/TikitakaGame.jsx",
    "components/games/GamePlayer.jsx",
  ];
  for (const file of NON_TEXT) {
    const code = src(file);
    assert.doesNotMatch(code, /<Input\b|<input\b|<textarea\b/, `${file}: 텍스트 입력창 없음`);
  }
});

test("①-3 대회·예선·매치룸 컨테이너는 모두 GamePlayer 를 거친다 — 자체 입력창 없음", () => {
  const room = src("components/rooms/RoomArena.jsx");
  assert.match(room, /<GamePlayer\b/, "RoomArena → GamePlayer");
  assert.doesNotMatch(room, /<Input\b|<input\b|<textarea\b/, "RoomArena 자체 텍스트 입력창 없음");
  const qualifier = src("components/tournaments/QualifierRunner.jsx");
  assert.match(qualifier, /<PreliminaryPractice\b/, "QualifierRunner → PreliminaryPractice");
  assert.doesNotMatch(qualifier, /<Input\b|<input\b|<textarea\b/, "QualifierRunner 자체 입력창 없음");
  const practice = src("components/games/PreliminaryPractice.jsx");
  assert.match(practice, /<GamePlayer\b/, "PreliminaryPractice → GamePlayer");
  assert.doesNotMatch(practice, /<Input\b|<input\b|<textarea\b/, "PreliminaryPractice 자체 입력창 없음");
  const registry = src("components/games/GamePlayer.jsx");
  for (const id of ["typing", "sentence-order", "verb-typing", "fill-blank", "listening", "listening-dictation", "image-click", "tikkitaka", "topik"]) {
    assert.match(registry, new RegExp(`["']?${id}["']?:\\s*\\w+`), `대회 게임 등록 ${id}`);
  }
  // 방탈출 타이핑 미션은 EscapeQuiz 의 input 하나뿐 — EscapeArena 자체에는 입력창이 없다.
  const arena = src("components/escape/EscapeArena.jsx");
  assert.match(arena, /<EscapeQuiz\b/);
  assert.doesNotMatch(arena, /<Input\b|<input\b|<textarea\b/, "EscapeArena 자체 입력창 없음");
});

test("①-4 받아쓰기·방탈출 타이핑도 채점 중 readOnly/재포커스·한글 조합 Enter 제출 방지", () => {
  const dictation = src("components/games/ListeningDictation.jsx");
  assert.match(dictation, /readOnly=\{result !== null\}/);
  assert.match(dictation, /data-testid="dictation-answer-input"/);
  assert.match(dictation, /event\.nativeEvent\?\.isComposing \|\| event\.keyCode === 229/);
  const escape = src("components/escape/EscapeQuiz.jsx");
  assert.match(escape, /onChange=\{changeTyped\}/);
  assert.match(escape, /event\.nativeEvent\?\.isComposing \|\| event\.keyCode === 229/);
});

/* ── ② beforeinput / inputType 차단 ──────────────────────────────────── */
test("②-1 inputType 판정 — paste·drop·replacement·yank·dictation 만 차단한다", () => {
  assert.deepEqual(BLOCKED_INPUT_TYPES, [
    "insertFromPaste",
    "insertFromDrop",
    "insertFromYank",
    "insertFromDictation",
    "insertReplacementText",
  ]);
  assert.equal(blockedInputReason("insertFromPaste"), "paste");
  assert.equal(blockedInputReason("insertFromDrop"), "drop");
  assert.equal(blockedInputReason("insertFromYank"), "paste");
  assert.equal(blockedInputReason("insertFromDictation"), "dictation");
  assert.equal(blockedInputReason("insertReplacementText"), "replacement");
  for (const okType of ["insertText", "insertCompositionText", "insertFromComposition", "deleteContentBackward", "deleteByCut", "historyUndo", "historyRedo", ""]) {
    assert.equal(blockedInputReason(okType), null, `정상 inputType ${okType || "(빈값)"}`);
  }

  const { guard } = makeGuard();
  assert.equal(guard.checkBeforeInput("insertFromPaste").ok, false);
  assert.equal(guard.checkBeforeInput("insertFromPaste").reason, "paste");
  assert.equal(guard.checkBeforeInput("insertReplacementText").reason, "replacement");
  assert.equal(guard.checkBeforeInput("insertText").ok, true);
  assert.equal(guard.checkBeforeInput("insertCompositionText").ok, true);
  // checkInput 도 같은 규칙(지원하지 않는 브라우저의 onChange 경로)
  assert.equal(guard.checkInput("", "abc", { inputType: "insertFromPaste" }).reason, "paste");
  assert.equal(guard.checkInput("teh", "the", { inputType: "insertReplacementText" }).reason, "replacement");
  assert.equal(guard.checkInput("", "abc", { inputType: "insertFromYank" }).reason, "paste");
  assert.equal(guard.checkInput("", "abc", { inputType: "insertFromDrop" }).reason, "drop");
});

test("②-2 bindBeforeInputGuard — 네이티브 beforeinput 에서 preventDefault 로 입력 자체를 막는다", () => {
  const { guard } = makeGuard();
  const el = fakeInput();
  const blocked = [];
  const unbind = bindBeforeInputGuard(el, guard, (verdict) => blocked.push(verdict.reason));
  assert.equal(el.listenerCount("beforeinput"), 1);

  const expected = [
    ["insertFromPaste", "paste"],
    ["insertFromDrop", "drop"],
    ["insertReplacementText", "replacement"],
    ["insertFromYank", "paste"],
    ["insertFromDictation", "dictation"],
  ];
  for (const [inputType, reason] of expected) {
    let prevented = false;
    el.dispatch("beforeinput", { inputType, preventDefault: () => (prevented = true) });
    assert.equal(prevented, true, `${inputType} → preventDefault`);
    assert.equal(blocked.at(-1), reason, `${inputType} → reason ${reason}`);
  }
  for (const inputType of ["insertText", "insertCompositionText", "insertFromComposition", "deleteContentBackward"]) {
    let prevented = false;
    el.dispatch("beforeinput", { inputType, preventDefault: () => (prevented = true) });
    assert.equal(prevented, false, `정상 ${inputType} 은 막지 않는다`);
  }
  unbind();
  assert.equal(el.listenerCount("beforeinput"), 0, "해제 후 리스너 제거");
  // DOM 이 없는 환경(null)에서도 안전
  assert.equal(typeof bindBeforeInputGuard(null, guard, () => {}), "function");
});

/* ── ③ 정상 타이핑·IME 는 100% 통과(오탐 0) ──────────────────────────── */
test("③-1 정상 한글 두벌식 IME — '안녕하세요'·'먹었습니다' 자모 조합을 모두 통과한다", () => {
  const { guard, advance } = makeGuard();
  guard.keyDown();
  advance(10);
  guard.compositionStart();
  let text = "";
  for (const next of ["ㅇ", "아", "안", "안ㄴ", "안녀", "안녕", "안녕하", "안녕하세", "안녕하세요"]) {
    guard.keyDown();
    advance(70);
    const verdict = guard.checkInput(text, next, { inputType: "insertCompositionText", isComposing: true });
    assert.equal(verdict.ok, true, `정상 조합 update "${next}" 통과`);
    text = next;
  }
  guard.keyDown();
  advance(40);
  assert.equal(guard.compositionEnd("안녕하세", "안녕하세요").ok, true, "사람 손 조합 확정 통과");

  // "먹었습니다" — 받침·모음 전환(먹→먹어→먹었→…→먹었습니다)도 통과
  guard.keyDown();
  advance(10);
  guard.compositionStart();
  text = "";
  const eaten = ["머", "먹", "먹ㅇ", "먹어", "먹었", "먹었ㅅ", "먹었스", "먹었습", "먹었습ㄴ", "먹었습니", "먹었습니다"];
  for (const next of eaten) {
    guard.keyDown();
    advance(65);
    const verdict = guard.checkInput(text, next, { inputType: "insertCompositionText", isComposing: true });
    assert.equal(verdict.ok, true, `정상 조합 update "${next}" 통과`);
    text = next;
  }
  guard.keyDown();
  advance(30);
  assert.equal(guard.compositionEnd("먹었습니", "먹었습니다").ok, true, "받침 조합 확정 통과");

  // 띄어쓰기(조합 밖 1글자, keydown 직후) 포함 문장도 통과
  guard.keyDown();
  advance(30);
  assert.equal(guard.checkInput("먹었습니다", "먹었습니다 ", { inputType: "insertText" }).ok, true, "스페이스 통과");
});

test("③-2 정상 영어·숫자·띄어쓰기 타이핑(키 하나 = keydown → input 1글자) 통과", () => {
  const { guard, advance } = makeGuard();
  let text = "";
  for (const ch of "I go to school at 8.") {
    guard.keyDown();
    advance(25);
    const next = text + ch;
    const verdict = guard.checkInput(text, next, { inputType: "insertText" });
    assert.equal(verdict.ok, true, `정상 타자 "${ch}"`);
    text = next;
  }
  // 빠른 타자(10ms 간격)도 통과
  for (const ch of "abc") {
    guard.keyDown();
    advance(10);
    assert.equal(guard.checkInput(text, text + ch, { inputType: "insertText" }).ok, true, `빠른 타자 "${ch}"`);
    text += ch;
  }
  // 백스페이스(added 0)도 통과
  assert.equal(guard.checkInput(text, text.slice(0, -1), { inputType: "deleteContentBackward" }).ok, true);
});

test("③-3 정상 베트남어 Telex 조합('tiếng việt') 타이핑도 통과한다", () => {
  const { guard, advance } = makeGuard();
  guard.keyDown();
  advance(10);
  guard.compositionStart();
  let text = "";
  const viet = ["t", "ti", "tie", "tiê", "tiến", "tiếng", "tiếng ", "tiếng v", "tiếng vi", "tiếng việ", "tiếng việt"];
  for (const next of viet) {
    guard.keyDown();
    advance(75);
    const verdict = guard.checkInput(text, next, { inputType: "insertCompositionText", isComposing: true });
    assert.equal(verdict.ok, true, `베트남어 정상 조합 "${next}" 통과`);
    text = next;
  }
  guard.keyDown();
  advance(40);
  assert.equal(guard.compositionEnd("tiếng việ", "tiếng việt").ok, true, "베트남어 조합 확정 통과");
});

/* ── ④ 음성 받아쓰기 버스트 차단 ─────────────────────────────────────── */
test("④-1 키 입력 없이 2글자 이상 들어오는 받아쓰기 청크(비조합)는 즉시 차단한다", () => {
  const { guard } = makeGuard();
  for (const chunk of ["갔어요", "저는", "매일", "안녕하세요", "I go"]) {
    const verdict = guard.checkInput("", chunk, { inputType: "insertText" });
    assert.equal(verdict.ok, false, `"${chunk}" 차단`);
    assert.equal(verdict.reason, "dictation");
  }
  // inputType 자체가 dictation 이면 1글자라도 차단
  assert.equal(guard.checkInput("", "a", { inputType: "insertFromDictation" }).reason, "dictation");
  // 키 입력 없이 1글자는 통과(이벤트 누락 보호)
  assert.equal(guard.checkInput("", "가", { inputType: "insertText" }).ok, true);
});

test("④-2 받아쓰기가 조합(composition)으로 커밋돼도 차단 — 키 입력 없는 update 누적 5글자 / 0.3초 내 8글자 버스트", () => {
  const { guard, advance } = makeGuard();
  guard.compositionStart(); // keydown 없이 시작(마이크 버튼)
  advance(300);
  let text = "";
  let blocked = 0;
  for (const next of ["오늘", "오늘 날씨가", "오늘 날씨가 정말"]) {
    advance(250);
    const verdict = guard.checkInput(text, next, { inputType: "insertCompositionText", isComposing: true });
    if (!verdict.ok) {
      assert.equal(verdict.reason, "dictation");
      blocked += 1;
      break;
    }
    text = next;
  }
  assert.equal(blocked, 1, `키 입력 없는 조합 누적 ${DICTATION_ACCUM_CHARS}글자 → 차단`);

  // 사람이 조합을 아주 빨리(0.06초) 통째로 커밋 → 차단
  const fast = makeGuard(5000);
  fast.guard.compositionStart();
  fast.advance(60);
  const fastVerdict = fast.guard.compositionEnd("", "오늘 날씨가 정말 좋네요");
  assert.equal(fastVerdict.ok, false);
  assert.equal(fastVerdict.reason, "dictation");

  // 2026-12-25 보강: 직전에 키를 눌렀다(compHuman) 해도 0.3초 안에 8글자 이상이 커밋되면 차단
  const sneaky = makeGuard(9000);
  sneaky.guard.keyDown();
  sneaky.advance(10);
  sneaky.guard.compositionStart(); // keydown 직후라 사람 손으로 간주되지만…
  sneaky.advance(DICTATION_COMPOSE_MAX_MS - 100);
  const sneakyVerdict = sneaky.guard.compositionEnd("", "오늘 날씨가 정말 좋네요");
  assert.equal(sneakyVerdict.ok, false, "키 입력 뒤라도 0.3초 내 8글자 커밋은 받아쓰기");
  assert.equal(sneakyVerdict.reason, "dictation");

  // 조합 update 한 번에 8글자 이상이 0.3초 안에 들어와도 차단(keydown 유무 무관)
  const burst = makeGuard(12000);
  burst.guard.keyDown();
  burst.advance(10);
  burst.guard.compositionStart();
  burst.advance(50);
  const burstVerdict = burst.guard.checkInput("", "가나다라마바사아", { inputType: "insertCompositionText", isComposing: true });
  assert.equal(burstVerdict.ok, false, "조합 중 8글자 일괄 update 차단");
  assert.equal(burstVerdict.reason, "dictation");
  assert.ok(DICTATION_COMPOSE_CHARS >= 8);
});

test("④-3 경고 문구는 7개국어로 번역돼 있다", () => {
  assert.match(roomText("ko", WARN_KEY), /금지/);
  for (const lang of ["en", "id", "ar", "ja", "zh", "my", "vi"]) {
    const text = roomText(lang, WARN_KEY);
    assert.notEqual(text, WARN_KEY, `7개국어 ${lang}`);
    assert.ok(text.length > 5, `${lang} 번역문 비어 있지 않음`);
  }
});

/* ── ⑤ SW 버전 ───────────────────────────────────────────────────────── */
test("⑤ SW_VERSION 이 새 부정행위 차단 배포 표시를 담고 있다", () => {
  const sw = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
  assert.match(sw, /const SW_VERSION = "\d{4}-\d{2}-\d{2}-[a-z0-9.-]+";/);
});
