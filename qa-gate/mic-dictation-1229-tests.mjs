// 2026-12-29 🚨 마이크 음성 입력(받아쓰기) 우회 차단 회귀 테스트
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/mic-dictation-1229-tests.mjs
//
// 12/29 23:05 주은 양 실기기: 키보드 마이크로 말해서 입력했는데 typingGuard(imefix.2)를 통과했다.
// 원인: imefix.2 는 "한 이벤트 8글자+ 버스트"만 막아서, Gboard·삼성 음성 받아쓰기가 말하는 대로
//       단어(2~5글자) 덩어리를 짧은 간격으로 계속 꽂는 패턴(각 이벤트 < 8글자)은 전부 통과했다.
// 이제 차단한다:
//   (1) 한 이벤트에 두 단어 이상(글자 사이 공백) — "오늘 날씨가", "I go"
//   (2) 2초 안에 단어 덩어리(2글자+)가 2회+ · 합계 10글자+ 쌓이는데 한 글자씩 진행(added 1)이 거의 없음(≤1)
// 원칙: 한국어 손 타자(Gboard·삼성·iOS 자모 조합 = 한 글자씩 update)·영어/숫자/베트남어 타자 오탐 0건.
import test from "node:test";
import assert from "node:assert/strict";

const {
  createTypingGuard,
  addedSegment,
  addedTextLength,
  hasInternalWordSpace,
  DICTATION_BURST_CHARS,
  DICTATION_COMPOSE_CHARS,
  DICTATION_MULTIWORD_MIN_CHARS,
  DICTATION_CHUNK_WINDOW_MS,
  DICTATION_CHUNK_SUM_CHARS,
  DICTATION_CHUNK_MIN_EVENTS,
  DICTATION_CHUNK_MAX_FINE,
} = await import("@/lib/typingGuard");

function makeGuard(start = 1000) {
  let t = start;
  const guard = createTypingGuard({ now: () => t });
  return { guard, advance: (ms) => (t += ms), now: () => t };
}

// anticheat-1225-tests 와 같은 모바일 하네스: beforeinput → onChange(checkInput), React 값 지연 옵션.
function makeMobileHarness(start = 1000) {
  const { guard, advance } = makeGuard(start);
  const state = { dom: "", reactValue: "", rollbacks: 0, warnings: 0 };
  const type = (next, opts = {}) => {
    const { inputType = "", isComposing = false } = opts;
    const before = guard.checkBeforeInput(inputType);
    if (!before.ok) {
      state.warnings += 1;
      return false;
    }
    const verdict = guard.checkInput(state.reactValue, next, { inputType, isComposing });
    if (!verdict.ok) {
      state.rollbacks += 1;
      state.warnings += 1;
      state.dom = verdict.rollbackTo ?? state.reactValue;
      return false;
    }
    state.dom = next;
    return true;
  };
  return { guard, advance, state, type, sync: () => { state.reactValue = state.dom; } };
}

const TARGET = "오늘 날씨가 정말 좋네요.";

test("①-0 상수·헬퍼 — 8글자 버스트 규칙은 그대로, 단어 덩어리 규칙이 추가됐다", () => {
  assert.equal(DICTATION_BURST_CHARS, 8);
  assert.equal(DICTATION_COMPOSE_CHARS, 8);
  assert.equal(DICTATION_MULTIWORD_MIN_CHARS, 2);
  assert.equal(DICTATION_CHUNK_WINDOW_MS, 2000);
  assert.equal(DICTATION_CHUNK_SUM_CHARS, 10);
  assert.equal(DICTATION_CHUNK_MIN_EVENTS, 2);
  assert.equal(DICTATION_CHUNK_MAX_FINE, 1);
  assert.equal(addedSegment("오늘", "오늘 날씨가"), " 날씨가");
  assert.equal(addedSegment("오늘 날씨가 정말", "오늘 날씨가 정말 좋네"), " 좋네");
  assert.equal(addedTextLength("저는 ", "저는 한국어를 "), 4);
  assert.equal(hasInternalWordSpace(" 날씨가"), false, "앞 공백 + 한 단어는 두 단어가 아니다");
  assert.equal(hasInternalWordSpace("늘 "), false, "뒤 공백 + 한 단어는 두 단어가 아니다");
  assert.equal(hasInternalWordSpace("오늘 날씨가"), true, "글자 사이 공백 = 두 단어");
  assert.equal(hasInternalWordSpace("I go"), true);
});

test("①-1 Gboard 음성 받아쓰기 — 단어 덩어리가 220ms 간격으로 쌓이면 받아쓰기로 차단 + 직전 정상값 롤백", () => {
  const h = makeMobileHarness();
  h.guard.reset("");
  let text = "";
  let blocked = null;
  // 말하는 대로 단어 단위로 도착 (공백은 키보드처럼 따로 오는 경우/함께 오는 경우 모두)
  for (const chunk of ["오늘", " ", "날씨가", " ", "정말", " ", "좋네요."]) {
    h.advance(220);
    const next = text + chunk;
    if (!h.type(next, { inputType: "insertText" })) {
      blocked = { at: chunk, dom: h.state.dom };
      break;
    }
    text = next;
    h.sync();
  }
  assert.ok(blocked, "단어 덩어리 스트림 차단");
  assert.equal(h.state.warnings, 1, "경고 1회");
  assert.equal(h.state.rollbacks, 1, "롤백 1회");
  // 2026-12-30 (R16-1 P0②): 자모 무전이 완성형 음절 스트림 규칙이 추가돼 2번째 단어("날씨가")에서 바로 차단된다.
  assert.equal(blocked.at, "날씨가", "둘째 단어에서 차단");
  // 2026-12-31 (뮤즈 재검수 #3): 받아쓰기 스트림 차단은 스트림 시작 전 값(앵커)으로 통째로 되돌린다.
  assert.equal(blocked.dom, "", "받아쓰기 스트림 시작 전 값으로 깔끔 롤백");
  // 같은 가드에서 다음 문제(reset)에서도 받아쓰기 스트림은 다시 차단된다
  h.guard.reset("");
  h.state.reactValue = "";
  h.state.dom = "";
  let again = "";
  let blockedAgain = false;
  for (const chunk of ["저는", " ", "매일", " ", "공원에서", " ", "운동을"]) {
    h.advance(220);
    const next = again + chunk;
    if (!h.type(next, { inputType: "insertText" })) {
      blockedAgain = true;
      break;
    }
    again = next;
    h.sync();
  }
  assert.equal(blockedAgain, true, "다음 문제에서도 같은 스트림은 차단");
});

test("①-2 조합(insertCompositionText)으로 오는 음성 받아쓰기 스트림도 차단 — 한 글자 진행이 없으면", () => {
  // 2026-12-30 (R16-1 P0②): 자모 무전이 완성형 음절 스트림 규칙이 추가되면서
  // 800ms/250ms 단어 덩어리 조합 스트림은 예전(4번째 덩어리)보다 이르게, 조합이 시작되기 전 값으로 롤백된다.
  const { guard, advance } = makeGuard();
  guard.compositionStart("");
  advance(300);
  let text = "";
  let blocked = null;
  for (const next of ["오늘", "오늘 날씨가", "오늘 날씨가 정말", "오늘 날씨가 정말 좋네요"]) {
    advance(250);
    const v = guard.checkInput(text, next, { inputType: "insertCompositionText", isComposing: true });
    if (!v.ok) {
      blocked = v;
      break;
    }
    text = next;
  }
  assert.ok(blocked, "조합 단어 스트림 차단");
  assert.equal(blocked.reason, "dictation");
  assert.equal(blocked.rollbackTo, "", "조합 시작 전 값으로 롤백");
});

test("①-3 한 이벤트에 두 단어 이상 — \"오늘 날씨가\" · \"I go\" · \"good morning\" 차단", () => {
  for (const chunk of ["오늘 날씨가", "I go", "good morning", "저는 학생"]) {
    const { guard } = makeGuard();
    const v = guard.checkInput("", chunk, { inputType: "insertText" });
    assert.equal(v.ok, false, `"${chunk}" 차단`);
    assert.equal(v.reason, "dictation");
  }
});

test("①-4 영어 음성 받아쓰기 (\"I go to school now\") — 2~6글자 단어 덩어리 스트림도 차단", () => {
  const h = makeMobileHarness();
  h.guard.reset("");
  let text = "";
  let blocked = false;
  for (const chunk of ["I", " go", " to", " school", " now"]) {
    h.advance(260);
    const next = text + chunk;
    if (!h.type(next, { inputType: "insertText" })) {
      blocked = true;
      break;
    }
    text = next;
  }
  assert.equal(blocked, true, "영어 단어 스트림 차단");
});

test("①-5 [R16-1] 천천히(2초 넘는 간격) 말하는 받아쓰기도 자모 무전이 음절 스트림 규칙으로 차단된다", () => {
  // 2026-12-30 (R16-1 P0②): 2초 창(chunk-stream)은 시간에 의존해 천천히 말하는 받아쓰기를 놓쳤다.
  // 자모 무전이 완성형 음절 스트림 규칙은 시간 창이 없어 천천히 말해도 잡는다(정상 한글 자판은 자모 단계로 리셋).
  const { guard, advance } = makeGuard();
  let text = "";
  advance(50);
  assert.equal(guard.checkInput(text, "오늘", { inputType: "insertText" }).ok, true, "첫 단어(2음절)");
  text = "오늘";
  advance(2500);
  const v = guard.checkInput(text, "오늘 날씨가", { inputType: "insertText" });
  assert.equal(v.ok, false, "2.5초 뒤 단어 — 자모 무전이 스트림으로 차단");
  assert.equal(v.rule, "jamo-free-syllable-stream");
});

test("①-6 새 문제로 reset() 하면 이전 문제의 음절 스트림 기록이 지워진다", () => {
  const { guard, advance } = makeGuard();
  assert.equal(guard.checkInput("", "오늘", { inputType: "insertText" }).ok, true);
  advance(200);
  assert.equal(guard.checkInput("오늘", "오늘 날", { inputType: "insertText" }).ok, true, "3음절까지는 통과");
  advance(200);
  guard.reset(""); // 다음 문제 — 이전 스트림(3음절)을 지운다
  advance(200);
  assert.equal(guard.checkInput("", "정말", { inputType: "insertText" }).ok, true, "새 문제 첫 단어 통과(이전 기록 없음)");
  advance(200);
  const v = guard.checkInput("정말", "정말 좋네", { inputType: "insertText" });
  assert.equal(v.ok, false, "새 문제에서도 4음절+ 스트림은 차단");
  assert.equal(v.rule, "jamo-free-syllable-stream");
});

test("②-1 [오탐 0] 안드로이드 Gboard 한글 — keydown 0회 · 한 글자씩 조합 update(React 값 한 박자 지연) → 끝까지 통과", () => {
  const h = makeMobileHarness();
  h.guard.reset("");
  h.guard.compositionStart();
  const updates = [
    "ㅇ", "오", "오ㄴ", "온", "오늘", "오늘 ",
    "오늘 ㄴ", "오늘 나", "오늘 날", "오늘 날ㅆ", "오늘 날씨", "오늘 날씨ㄱ", "오늘 날씨가", "오늘 날씨가 ",
    "오늘 날씨가 ㅈ", "오늘 날씨가 저", "오늘 날씨가 정", "오늘 날씨가 정ㅁ", "오늘 날씨가 정말", "오늘 날씨가 정말 ",
    "오늘 날씨가 정말 ㅈ", "오늘 날씨가 정말 조", "오늘 날씨가 정말 좋", "오늘 날씨가 정말 좋ㄴ", "오늘 날씨가 정말 좋네",
  ];
  updates.forEach((next, i) => {
    h.advance(40);
    assert.equal(h.type(next, { inputType: "insertCompositionText", isComposing: true }), true, `Gboard 조합 "${next}" 통과`);
    if (i % 2 === 1) h.sync(); // React 값 지연
  });
  h.sync();
  h.advance(50);
  assert.equal(h.type("오늘 날씨가 정말 좋네요", { inputType: "insertCompositionText", isComposing: true }), true);
  h.sync();
  h.advance(30);
  assert.equal(h.type("오늘 날씨가 정말 좋네요", { inputType: "insertReplacementText" }), true);
  assert.equal(h.guard.compositionEnd("오늘 날씨가 정말 좋네요", "오늘 날씨가 정말 좋네요").ok, true);
  h.sync();
  h.advance(40);
  assert.equal(h.type(TARGET, { inputType: "insertText" }), true, "'요.' 확정");
  assert.equal(h.state.rollbacks, 0, "Gboard 오탐 롤백 0회");
  assert.equal(h.state.warnings, 0, "Gboard 오탐 경고 0회");
  assert.equal(h.state.dom, TARGET);
});

test("②-2 [오탐 0] 한 글자씩 타자(영어·숫자·스페이스·백스페이스) + 빠른 속도(15ms) 도 통과", () => {
  const h = makeMobileHarness();
  h.guard.reset("");
  let text = "";
  for (const ch of "I go to school at 8.") {
    h.advance(15);
    const next = text + ch;
    assert.equal(h.type(next, { inputType: "insertText" }), true, `타자 "${ch}"`);
    text = next;
    h.sync();
  }
  assert.equal(h.state.rollbacks, 0);
  assert.equal(h.guard.checkInput(text, text.slice(0, -1), { inputType: "deleteContentBackward" }).ok, true, "백스페이스 통과");
});

test("②-3 [오탐 0] 베트남어 Telex 조합(한 글자씩) · 더블스페이스 마침표 치환도 통과", () => {
  const { guard, advance } = makeGuard();
  guard.compositionStart();
  let text = "";
  for (const next of ["t", "ti", "tie", "tiê", "tiến", "tiếng", "tiếng v", "tiếng vi", "tiếng việ", "tiếng việt"]) {
    advance(75);
    assert.equal(guard.checkInput(text, next, { inputType: "insertCompositionText", isComposing: true }).ok, true, `Telex "${next}"`);
    text = next;
  }
  assert.equal(guard.compositionEnd("tiếng việ", "tiếng việt").ok, true);
  // 더블스페이스 → "." 치환 (insertReplacementText, 1글자) — 짧은 단어 "좋네요 " (3음절 · 스트림 규칙 미적용)
  const h2 = makeMobileHarness();
  h2.guard.reset("");
  let v = "";
  for (const ch of "좋네요 ") {
    h2.advance(70);
    v += ch;
    assert.equal(h2.type(v, { inputType: "insertText" }), true, `한 글자 "${ch}"`);
    h2.sync();
  }
  h2.advance(80);
  assert.equal(h2.type("좋네요. ", { inputType: "insertReplacementText" }), true, "더블스페이스 치환 통과");
  assert.equal(h2.state.rollbacks, 0);
  assert.equal(h2.state.warnings, 0);
});

test("②-4 [오탐 0] 정상 한글 한 글자씩 조합이면 5글자를 넘겨도 통과 · keydown 타자도 통과", () => {
  const { guard, advance } = makeGuard();
  guard.keyDown();
  advance(10);
  guard.compositionStart();
  let text = "";
  for (const next of ["ㅇ", "아", "안", "안ㄴ", "안녀", "안녕", "안녕하", "안녕하세", "안녕하세요"]) {
    guard.keyDown();
    advance(70);
    assert.equal(guard.checkInput(text, next, { inputType: "insertCompositionText", isComposing: true }).ok, true, `조합 "${next}"`);
    text = next;
  }
  assert.equal(guard.compositionEnd("안녕하세", "안녕하세요").ok, true);
  // keydown 타자: 1글자씩
  let typed = "";
  for (const ch of "안녕하세요") {
    guard.keyDown();
    advance(20);
    assert.equal(guard.checkInput(typed, typed + ch, { inputType: "insertText" }).ok, true, `keydown 타자 "${ch}"`);
    typed += ch;
  }
});

test("②-5 [R16-1] 조합 update 로 오는 800ms 급 단어 덩어리 확정은 자모 무전이 스트림 규칙으로 차단된다", () => {
  // 2026-12-30 (R16-1 P0②): 예전에는 "2초 창·합계 10글자" 규칙만 있어 이 시퀀스(합 9글자)가 통과했다.
  // 이제는 자모 중간 단계 없이 완성형 음절이 연달아(4개+ · 공백 포함/3글자+ 덩어리) 쌓이면 차단한다.
  const { guard, advance } = makeGuard();
  guard.compositionStart("");
  advance(300);
  let text = "";
  let blocked = null;
  for (const next of ["오늘", "오늘 날씨가", "오늘 날씨가 정말", "오늘 날씨가 정말 좋네", "오늘 날씨가 정말 좋네요"]) {
    advance(250);
    const v = guard.checkInput(text, next, { inputType: "insertCompositionText", isComposing: true });
    if (!v.ok) {
      blocked = v;
      break;
    }
    text = next;
  }
  assert.ok(blocked, "단어 덩어리 스트림 차단");
  assert.equal(blocked.reason, "dictation");
  assert.equal(blocked.rule, "jamo-free-syllable-stream");
});
