// 2026-12-25 🛡️ 배틀링고 전 게임 부정행위 일괄 차단 회귀 테스트
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/anticheat-1225-tests.mjs
//
//  ① 텍스트 입력형 게임 전수 — TypingBattle · VerbTyping · ListeningDictation · EscapeQuiz(방탈출 타이핑 미션)
//  ② beforeinput / inputType 차단 — insertFromPaste · insertFromDrop · insertFromYank · insertFromDictation
//     (2026-12-25 IME 핫픽스: insertReplacementText 는 모바일 한글 자판 정상 입력이라 무조건 차단하지 않는다 — 6글자+ 추가 교체만)
//  ③ 정상 한글 두벌식 IME("안녕하세요" · "먹었습니다") · 영어/숫자 · 베트남어 Telex 조합은 100% 통과(오탐 0)
//  ④ 음성 받아쓰기 버스트 — 한 이벤트에 공백 제외 8글자+ (비조합 insertText · 조합 update · 조합 확정) 만 차단
//  ⑤ <input> 속성 — autoComplete/autoCorrect off · autoCapitalize none · spellCheck false
//  ⑥ 2026-12-25 IME 핫픽스 — 안드로이드 Gboard·삼성키보드 한글(keydown 0회 · insertReplacementText · 2글자 "요." 확정 · React 값 지연) 회귀
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const {
  createTypingGuard,
  blockedInputReason,
  bindBeforeInputGuard,
  isStrictTypingAnswer,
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
test("②-1 inputType 판정 — paste·drop·yank·dictation 만 무조건 차단, insertReplacementText 는 정상 한글 자판이라 통과(6글자+ 만)", () => {
  assert.deepEqual(BLOCKED_INPUT_TYPES, [
    "insertFromPaste",
    "insertFromDrop",
    "insertFromYank",
    "insertFromDictation",
  ]);
  assert.equal(blockedInputReason("insertFromPaste"), "paste");
  assert.equal(blockedInputReason("insertFromDrop"), "drop");
  assert.equal(blockedInputReason("insertFromYank"), "paste");
  assert.equal(blockedInputReason("insertFromDictation"), "dictation");
  // 2026-12-25 IME 핫픽스: insertReplacementText 는 Gboard·삼성키보드의 정상 음절 확정·자동교정 — 무조건 차단 금지
  assert.equal(blockedInputReason("insertReplacementText"), null);
  for (const okType of ["insertText", "insertCompositionText", "insertFromComposition", "insertReplacementText", "deleteContentBackward", "deleteByCut", "historyUndo", "historyRedo", ""]) {
    assert.equal(blockedInputReason(okType), null, `정상 inputType ${okType || "(빈값)"}`);
  }

  const { guard } = makeGuard();
  assert.equal(guard.checkBeforeInput("insertFromPaste").ok, false);
  assert.equal(guard.checkBeforeInput("insertFromPaste").reason, "paste");
  assert.equal(guard.checkBeforeInput("insertFromDrop").reason, "drop");
  assert.equal(guard.checkBeforeInput("insertFromYank").reason, "paste");
  assert.equal(guard.checkBeforeInput("insertFromDictation").reason, "dictation");
  assert.equal(guard.checkBeforeInput("insertReplacementText").ok, true, "beforeinput 에서 insertReplacementText 는 막지 않는다");
  assert.equal(guard.checkBeforeInput("insertText").ok, true);
  assert.equal(guard.checkBeforeInput("insertCompositionText").ok, true);
  // checkInput 도 같은 규칙(지원하지 않는 브라우저의 onChange 경로)
  assert.equal(guard.checkInput("", "abc", { inputType: "insertFromPaste" }).reason, "paste");
  assert.equal(guard.checkInput("", "abc", { inputType: "insertFromYank" }).reason, "paste");
  assert.equal(guard.checkInput("", "abc", { inputType: "insertFromDrop" }).reason, "drop");
  // 짧은 replacement(한글 음절 확정·자동교정 1~5글자)는 통과 — 예전에는 여기서 막혀 "좋네" 뒤 "요." 가 안 들어갔다
  assert.equal(guard.checkInput("오늘 날씨가 정말 좋네", "오늘 날씨가 정말 좋네요", { inputType: "insertReplacementText" }).ok, true, "음절 확정 replacement 통과");
  assert.equal(guard.checkInput("teh", "the", { inputType: "insertReplacementText" }).ok, true, "자동교정 replacement 통과");
  // 6글자 이상을 한 번에 추가로 바꿔 넣는 replacement 만 치팅성 치환으로 차단
  const huge = guard.checkInput("", "오늘 날씨가 정말", { inputType: "insertReplacementText" });
  assert.equal(huge.ok, false, "6글자+ replacement 차단");
  assert.equal(huge.reason, "replacement");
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
    ["insertFromYank", "paste"],
    ["insertFromDictation", "dictation"],
  ];
  for (const [inputType, reason] of expected) {
    let prevented = false;
    el.dispatch("beforeinput", { inputType, preventDefault: () => (prevented = true) });
    assert.equal(prevented, true, `${inputType} → preventDefault`);
    assert.equal(blocked.at(-1), reason, `${inputType} → reason ${reason}`);
  }
  for (const inputType of ["insertText", "insertCompositionText", "insertFromComposition", "insertReplacementText", "deleteContentBackward"]) {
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
test("④-1 받아쓰기 버스트 — 한 이벤트에 공백 제외 8글자 이상이 한 번에 들어오면 차단한다(2~7글자 정상 단어 확정은 통과)", () => {
  const { guard } = makeGuard();
  for (const chunk of ["오늘 날씨가 정말 좋네요", "I go to school now", "가나다라마바사아"]) {
    const verdict = guard.checkInput("", chunk, { inputType: "insertText" });
    assert.equal(verdict.ok, false, `"${chunk}" 차단`);
    assert.equal(verdict.reason, "dictation");
  }
  // 2026-12-25 IME 핫픽스: 2~7글자 비조합 청크는 모바일 한글 자판의 정상 단어 확정(예: "좋네요." 4글자, "날씨가" 3글자)일 수 있어 막지 않는다.
  // 2026-12-29: 한 이벤트에 두 단어 이상(글자 사이 공백)이 한꺼번에 들어오는 건 받아쓰기다 — "I go" · "오늘 날씨가" 는 차단.
  //   (청크 하나하나는 각각 새 가드에서 단독 이벤트로 시험한다 — 실제 타자와 같은 조건)
  for (const chunk of ["갔어요", "저는", "매일", "안녕하세요", "좋네요."]) {
    assert.equal(makeGuard().guard.checkInput("", chunk, { inputType: "insertText" }).ok, true, `정상 단어 확정 "${chunk}" 통과`);
  }
  for (const chunk of ["I go", "오늘 날씨가"]) {
    const verdict = makeGuard().guard.checkInput("", chunk, { inputType: "insertText" });
    assert.equal(verdict.ok, false, `두 단어 한 이벤트 "${chunk}" 받아쓰기 차단`);
    assert.equal(verdict.reason, "dictation");
  }
  // inputType 자체가 dictation 이면 1글자라도 차단
  assert.equal(guard.checkInput("", "a", { inputType: "insertFromDictation" }).reason, "dictation");
  assert.equal(guard.checkInput("", "가", { inputType: "insertFromDictation" }).reason, "dictation");
  // 키 입력 없이 1글자는 통과(이벤트 누락 보호)
  // 2026-12-31 (뮤즈 재검수 #3): 방금 받아쓰기 차단이 난 가드에는 4초 '받아쓰기 스트림' 표시가 남아
  // 이어지는 자모 없는 음절을 같은 스트림으로 막는다 — 이 보호는 새 입력(새 가드) 기준으로 확인한다.
  assert.equal(makeGuard().guard.checkInput("", "가", { inputType: "insertText" }).ok, true);
});

test("④-2 조합(composition) 받아쓰기 — 한 번의 update·확정 8글자+ 만 차단, 키 입력 없는 정상 한글 조합(자모 중간 단계)은 통과", () => {
  // 2026-12-25 IME 핫픽스: 키 입력 없는 모바일 한글 자판이 1글자씩 조합 update 를 보내며 5글자를 넘겨도 정상 입력 — 차단하지 않는다
  // (예전 규칙: 누적 5글자·비조합 2글자·keydown 없음 → 받아쓰기 오판 → rollback = GTPXPC 장애)
  // 2026-12-30 (R16-1 P0②): 자모 중간 단계 없이 완성형 음절 덩어리만 꽂히는 스트림(음성 받아쓰기)은 이제 차단한다.
  const { guard, advance } = makeGuard();
  guard.compositionStart(""); // keydown 없이 시작(모바일 한글 자판 — keydown 이벤트가 오지 않는다)
  advance(300);
  let text = "";
  // 실제 두벌식/Gboard 한글 조합: 자모 낱자 중간 단계(ㅇ·ㄴ·ㄱ…)를 거친다
  for (const next of [
    "ㅇ", "오", "온", "오느", "오늘", "오늘 ", "오늘 ㄴ", "오늘 나", "오늘 날", "오늘 날씨", "오늘 날씨가",
    "오늘 날씨가 ㅈ", "오늘 날씨가 정", "오늘 날씨가 정말", "오늘 날씨가 정말 ㅈ", "오늘 날씨가 정말 조", "오늘 날씨가 정말 좋",
    "오늘 날씨가 정말 좋네", "오늘 날씨가 정말 좋네요",
  ]) {
    advance(120);
    const verdict = guard.checkInput(text, next, { inputType: "insertCompositionText", isComposing: true });
    assert.equal(verdict.ok, true, `정상 조합 update "${next}" 통과(누적 5글자 넘어도)`);
    text = next;
  }
  assert.equal(guard.compositionEnd("오늘 날씨가 정말 좋네요", "오늘 날씨가 정말 좋네요").ok, true, "정상 조합 확정 통과");

  // 2026-12-30: 자모 전이 없이 완성형 음절 덩어리만 오는 조합 스트림(800ms 급 받아쓰기)은 차단
  {
    const { guard: wg, advance: wadv } = makeGuard();
    wg.compositionStart("");
    wadv(300);
    let wt = "";
    let blocked = null;
    for (const next of ["오늘", "오늘 날씨가", "오늘 날씨가 정말"]) {
      wadv(800);
      const v = wg.checkInput(wt, next, { inputType: "insertCompositionText", isComposing: true });
      if (!v.ok) {
        blocked = v;
        break;
      }
      wt = next;
    }
    assert.ok(blocked, "자모 무전이 음절 스트림 차단");
    assert.equal(blocked.rule, "jamo-free-syllable-stream");
  }

  // 조합이 순식간(0.06초)에 8글자 이상 통째로 커밋 → 차단
  const fast = makeGuard(5000);
  fast.guard.compositionStart();
  fast.advance(60);
  const fastVerdict = fast.guard.compositionEnd("", "오늘 날씨가 정말 좋네요");
  assert.equal(fastVerdict.ok, false);
  assert.equal(fastVerdict.reason, "dictation");

  // 직전에 키를 눌렀어도(사람 손) 한 번의 조합 확정으로 8글자 이상 커밋되면 차단
  const sneaky = makeGuard(9000);
  sneaky.guard.keyDown();
  sneaky.advance(10);
  sneaky.guard.compositionStart();
  sneaky.advance(DICTATION_COMPOSE_MAX_MS + 700);
  const sneakyVerdict = sneaky.guard.compositionEnd("", "오늘 날씨가 정말 좋네요");
  assert.equal(sneakyVerdict.ok, false, "키 입력 뒤라도 한 번에 8글자 커밋은 받아쓰기");
  assert.equal(sneakyVerdict.reason, "dictation");

  // 조합 update 한 번에 8글자 이상이 들어와도 차단(keydown 유무 무관)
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

/* ── ⑥ 2026-12-25 IME 핫픽스 — 모바일 한글 자판 회귀 ───────────────────────
 * GTPXPC 2:2 대회(23:00): 모바일 나이지리아 참가자 2명이 "오늘 날씨가 정말 좋네요." 에서
 * "오늘 날씨가 정말 좋네" 로 멈췄다. 재현 조합: keydown 0회 · insertReplacementText 확정 ·
 * 비조합 2글자("요.") 확정 · 조합 세션 누적 5글자 · React value 한 박자 지연. */
const GTPXPC_TARGET = "오늘 날씨가 정말 좋네요.";

// 실제 컴포넌트처럼 beforeinput → onChange(checkInput) 를 먹이는 미니 하네스.
//  - keydown 은 한 번도 오지 않는다(안드로이드 Gboard 한글)
//  - React value 는 commitState() 를 부를 때만 따라온다(값 지연)
function makeMobileHarness() {
  const { guard, advance } = makeGuard();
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
  return {
    guard, advance, state, type,
    sync: () => { state.reactValue = state.dom; },
    endComposition: (finalText) => {
      const verdict = guard.compositionEnd(state.reactValue, finalText);
      if (!verdict.ok) {
        state.rollbacks += 1;
        state.warnings += 1;
        state.dom = verdict.rollbackTo ?? state.reactValue;
        return false;
      }
      state.dom = finalText;
      return true;
    },
  };
}

test("⑥-1 안드로이드 Gboard 한글 — keydown 0회 · 조합 update → insertReplacementText 확정 → compositionEnd → '요.' 로 '오늘 날씨가 정말 좋네요.' 전체 입력이 100% 통과(롤백 0회)", () => {
  const h = makeMobileHarness();
  h.guard.reset("");
  h.guard.compositionStart(); // keydown 없음 — 손가락이 키보드에 닿아 조합이 시작됐다

  // Gboard 한글: 자모·음절 하나씩 조합 update (1~2글자씩, keydown 이벤트 없음)
  let text = "";
  const gboardUpdates = [
    "ㅇ", "오", "오ㄴ", "온", "오늘", "오늘 ",
    "오늘 ㄴ", "오늘 나", "오늘 날", "오늘 날ㅆ", "오늘 날씨", "오늘 날씨ㄱ", "오늘 날씨가", "오늘 날씨가 ",
    "오늘 날씨가 ㅈ", "오늘 날씨가 저", "오늘 날씨가 정", "오늘 날씨가 정ㅁ", "오늘 날씨가 정말", "오늘 날씨가 정말 ",
    "오늘 날씨가 정말 ㅈ", "오늘 날씨가 정말 조", "오늘 날씨가 정말 좋", "오늘 날씨가 정말 좋ㄴ", "오늘 날씨가 정말 좋네",
  ];
  gboardUpdates.forEach((next, i) => {
    h.advance(40);
    assert.equal(h.type(next, { inputType: "insertCompositionText", isComposing: true }), true, `Gboard 조합 update "${next}" 통과`);
    text = next;
    // React 상태는 두 번에 한 번만 따라온다(값 지연 — 예전 규칙은 이때 added 2~4로 오판해 rollback 했다)
    if (i % 2 === 1) h.sync();
  });
  h.sync();
  assert.equal(text, "오늘 날씨가 정말 좋네"); // GTPXPC 참가자들이 멈춘 지점

  // "요" 조합 → Gboard 가 단어 전체를 insertReplacementText 로 확정("좋네" → "좋네요", 추가 1글자)
  h.advance(50);
  assert.equal(h.type("오늘 날씨가 정말 좋네요", { inputType: "insertCompositionText", isComposing: true }), true, "'요' 조합 update 통과");
  h.sync();
  h.advance(30);
  assert.equal(h.type("오늘 날씨가 정말 좋네요", { inputType: "insertReplacementText" }), true, "insertReplacementText 확정 통과");
  assert.equal(h.endComposition("오늘 날씨가 정말 좋네요"), true, "compositionEnd 통과");
  h.sync();

  // 마침표 "." — Gboard 가 "요." 를 한 번에 비조합 insertText(2글자)로 커밋하는 경우
  h.advance(40);
  assert.equal(h.type(GTPXPC_TARGET, { inputType: "insertText" }), true, "'요.' 2글자 비조합 확정 통과");
  h.sync();

  assert.equal(h.state.rollbacks, 0, "롤백 0회");
  assert.equal(h.state.warnings, 0, "차단 경고 0회");
  assert.equal(h.state.dom, GTPXPC_TARGET, "입력창에 문장 전체가 정확히 들어왔다");
  assert.equal(isStrictTypingAnswer(h.state.dom, GTPXPC_TARGET), true, "문장 전체 일치 → 정답 처리");
  // 2026-12-25 23:18 성헌님 결정("마침표없이 가자"): 마침표가 없어도 정답, 띄어쓰기가 틀리면 오답
  assert.equal(isStrictTypingAnswer("오늘 날씨가 정말 좋네요", GTPXPC_TARGET), true, "마침표 누락 → 정답");
  assert.equal(isStrictTypingAnswer("오늘 날씨가 정말 좋네요!", GTPXPC_TARGET), true, "느낌표만 다름 → 정답");
  assert.equal(isStrictTypingAnswer("오늘날씨가 정말 좋네요", GTPXPC_TARGET), false, "띄어쓰기 누락 → 오답");
});

test("⑥-2 삼성키보드·iOS 한글 — keydown 0회 · 비조합 2~5글자 단어 확정과 5글자 넘는 조합 누적도 100% 통과", () => {
  // (a) 조합이 1글자씩 쌓여 5글자를 넘어도(keydown 없음) 통과해야 한다 — 자모 중간 단계를 거치는 정상 한글 조합
  //     (2026-12-30 R16-1 P0②: 자모 단계 없이 완성형 음절 덩어리만 꽂히는 스트림은 받아쓰기로 차단한다)
  const h = makeMobileHarness();
  h.guard.reset("");
  h.guard.compositionStart("");
  const syllableSteps = ["ㅇ", "오", "온", "오느", "오늘", "오늘 ", "오늘 ㄴ", "오늘 나", "오늘 날", "오늘 날씨", "오늘 날씨가",
    "오늘 날씨가 ㅈ", "오늘 날씨가 정", "오늘 날씨가 정말", "오늘 날씨가 정말 ㅈ", "오늘 날씨가 정말 좋", "오늘 날씨가 정말 좋네", "오늘 날씨가 정말 좋네요"];
  for (const next of syllableSteps) {
    h.advance(120);
    assert.equal(h.type(next, { inputType: "insertCompositionText", isComposing: true }), true, `누적 조합 "${next}" 통과`);
    h.sync();
  }
  assert.equal(h.endComposition("오늘 날씨가 정말 좋네요"), true);
  h.sync();
  h.advance(200);
  assert.equal(h.type("오늘 날씨가 정말 좋네요.", { inputType: "insertText" }), true, "마침표 1글자 통과");
  assert.equal(h.state.rollbacks, 0);
  assert.equal(h.state.dom, GTPXPC_TARGET);

  // (b) 2026-12-29 🚨 마이크 받아쓰기 우회(주은 양 23:05): 조합 없이 단어 덩어리(2~5글자)를
  //    한 글자 진행 없이 220ms 간격으로 계속 꽂는 스트림은 이제 받아쓰기로 차단한다.
  //    (예전에는 각 단어가 8글자 미만이라 통과했다 — 이 테스트가 그 우회 문이었다)
  const h2 = makeMobileHarness();
  h2.guard.reset("");
  let text = "";
  const wordStream = ["오늘", " ", "날씨가", " ", "정말", " ", "좋네요."];
  let blockedAt = -1;
  let blockedDom = "";
  for (let i = 0; i < wordStream.length; i += 1) {
    const chunk = wordStream[i];
    h2.advance(220);
    const next = text + chunk;
    const ok = h2.type(next, { inputType: "insertText" });
    if (!ok) {
      blockedAt = i;
      blockedDom = h2.state.dom;
      break; // 차단되면 입력이 거기서 멈춘다(롤백된 값이 화면 값)
    }
    text = next;
    if (chunk !== " ") h2.sync();
  }
  assert.ok(blockedAt >= 0, "단어 덩어리만 쌓는 받아쓰기 스트림은 차단된다");
  assert.equal(h2.state.warnings, 1, "경고 1회");
  // 2026-12-30 (R16-1 P0②): 자모 무전이 완성형 음절 스트림 규칙으로 2번째 단어("날씨가")에서 바로 차단 —
  // 차단 전 직전 정상값("오늘 ")으로 롤백된다.
  assert.equal(blockedAt, 2, "둘째 단어에서 차단");
  // 2026-12-31 (뮤즈 재검수 #3): 차단 시 받아쓰기 스트림 시작 전 값(앵커 = "")으로 통째로 롤백한다 —
  // 앞 단어("오늘 ")를 남기면 뒤 덩어리가 이어 붙어 "방이 조 추워서…" 같은 찌꺼기가 생겼다.
  assert.equal(blockedDom, "", "받아쓰기 스트림 시작 전 값으로 깔끔 롤백");

  // (b2) 띄어쓰기 없는 한 단어("안녕하세요")를 1글자씩 비조합 insertText 로 — 공백도 3글자+ 덩어리도 없어
  //      자모 무전이 스트림 규칙의 "약한 모서리"(섀도우 로그만)로 남고 차단하지 않는다.
  //      (2026-12-30 R16-1 P0②: 띄어쓰기가 끼면 차단 — (b)가 그 예)
  const hb2 = makeMobileHarness();
  hb2.guard.reset("");
  let typed = "";
  for (const ch of "안녕하세요") {
    hb2.advance(60);
    const next = typed + ch;
    assert.equal(hb2.type(next, { inputType: "insertText" }), true, `한 글자 타자 "${ch}" 통과`);
    typed = next;
    hb2.sync();
  }
  assert.equal(hb2.state.rollbacks, 0, "한 글자 타자 롤백 0회");
  assert.equal(hb2.state.dom, "안녕하세요");

  // (c) React 값이 한 박자(lag) 늦은 상태에서도 자모 중간 단계를 거치는 정상 한글 조합은 통과한다
  //     (2026-12-30 R16-1 P0②: 추가분 기준값을 가드의 lastGoodValue 로 잡아 값 지연 오탐을 없앴다)
  const h3 = makeMobileHarness();
  h3.guard.reset("");
  h3.guard.compositionStart("");
  const lagSteps = ["ㅇ", "오", "온", "오느", "오늘", "오늘 ", "오늘 ㄴ", "오늘 나", "오늘 날", "오늘 날씨", "오늘 날씨가",
    "오늘 날씨가 ㅈ", "오늘 날씨가 정", "오늘 날씨가 정말", "오늘 날씨가 정말 ㅈ", "오늘 날씨가 정말 조", "오늘 날씨가 정말 좋", "오늘 날씨가 정말 좋ㄴ", "오늘 날씨가 정말 좋네"];
  lagSteps.forEach((next, i) => {
    h3.advance(90);
    assert.equal(h3.type(next, { inputType: "insertCompositionText", isComposing: true }), true, `지연 조합 "${next}" 통과`);
    if (i % 2 === 1) h3.sync(); // React 값 한 박자 지연
  });
  h3.sync();
  assert.equal(h3.state.reactValue, "오늘 날씨가 정말 좋네");
  h3.advance(80);
  // 이제 DOM 이 "…좋네요" 로 넘어오는데 reactValue 는 "…좋네" — 값 지연 상태에서도 통과
  assert.equal(h3.type("오늘 날씨가 정말 좋네요", { inputType: "insertCompositionText", isComposing: true }), true, "값 지연 added 통과");
  h3.sync();
  assert.equal(h3.endComposition("오늘 날씨가 정말 좋네요"), true, "조합 확정 통과");
  h3.sync();
  h3.advance(60);
  assert.equal(h3.type(GTPXPC_TARGET, { inputType: "insertText" }), true, "'요.' 확정 통과");
  assert.equal(h3.state.rollbacks, 0);
  assert.equal(h3.state.dom, GTPXPC_TARGET);
});

test("⑥-3 IME 핫픽스 후에도 진짜 부정행위는 100% 차단 — paste·drop·yank·dictation·8글자+ 버스트·6글자+ replacement", () => {
  // (1) inputType 4종 — beforeinput·checkInput 모두
  for (const [inputType, reason] of [["insertFromPaste", "paste"], ["insertFromDrop", "drop"], ["insertFromYank", "paste"], ["insertFromDictation", "dictation"]]) {
    const h = makeMobileHarness();
    assert.equal(h.guard.checkBeforeInput(inputType).ok, false, `${inputType} beforeinput 차단`);
    assert.equal(h.type("오늘 날씨가 정말 좋네요.", { inputType }), false, `${inputType} input 차단`);
    const v = h.guard.checkInput("", "오늘 날씨가 정말 좋네요.", { inputType });
    assert.equal(v.ok, false);
    assert.equal(v.reason, reason);
  }
  // (2) 붙여넣기·끌어놓기 이벤트
  const h = makeMobileHarness();
  assert.equal(h.guard.blockedEvent("paste").ok, false);
  assert.equal(h.guard.blockedEvent("drop").ok, false);
  // (3) 0.3초 안에 8글자+ 한 번에 꽂히는 받아쓰기 버스트 — 비조합·조합 update·조합 확정 모두
  const { guard, advance } = makeGuard();
  advance(50);
  const burst = guard.checkInput("", "오늘 날씨가 정말 좋네요", { inputType: "insertText" });
  assert.equal(burst.ok, false, "비조합 8글자+ 버스트 차단");
  assert.equal(burst.reason, "dictation");
  assert.equal(burst.rollbackTo, "", "롤백 기준값");

  const comp = makeGuard(2000);
  comp.guard.compositionStart();
  comp.advance(60); // 0.3초 이내
  const compBurst = comp.guard.checkInput("", "오늘 날씨가 정말 좋네요", { inputType: "insertCompositionText", isComposing: true });
  assert.equal(compBurst.ok, false, "조합 update 8글자+ 버스트 차단");
  assert.equal(compBurst.reason, "dictation");

  const compEnd = makeGuard(3000);
  compEnd.guard.compositionStart();
  compEnd.advance(60); // 0.3초 이내 통째로 커밋
  const endVerdict = compEnd.guard.compositionEnd("", "오늘 날씨가 정말 좋네요");
  assert.equal(endVerdict.ok, false, "조합 확정 8글자+ 버스트 차단");
  assert.equal(endVerdict.reason, "dictation");
  // 받아쓰기가 앞에서 1자 받아 둔 뒤 8글자 버스트를 넣어도 rollbackTo 는 직전 정상값
  const afterOne = makeGuard(4000);
  assert.equal(afterOne.guard.checkInput("", "오", { inputType: "insertText" }).ok, true);
  afterOne.advance(400);
  const afterBurst = afterOne.guard.checkInput("오", "오늘 날씨가 정말 좋네요", { inputType: "insertText" });
  assert.equal(afterBurst.ok, false);
  assert.equal(afterBurst.reason, "dictation");
  assert.equal(afterBurst.rollbackTo, "오");
  // (4) 6글자+ insertReplacementText 치환은 차단(짧은 음절 확정·자동교정은 통과)
  const rep = guard.checkInput("", "오늘 날씨가 정말 좋네요.", { inputType: "insertReplacementText" });
  assert.equal(rep.ok, false, "6글자+ replacement 차단");
  assert.equal(rep.reason, "replacement");
});

test("⑥-4 네 입력형 게임 모두 IME 핫픽스 규칙과 DOM 롤백 동기화가 들어갔다", () => {
  for (const file of TEXT_INPUT_GAMES) {
    const code = src(file);
    // insertReplacementText 를 beforeinput 주석에서만 언급하고, 차단 목록에는 없다
    assert.match(code, /insertReplacementText 는 모바일 한글 자판 정상/, `${file}: 주석 갱신`);
    assert.match(code, /event\.target\.value = verdict\.rollbackTo/, `${file}: handleChange DOM 롤백`);
    assert.match(code, /event\.target\.value = rollback/, `${file}: compositionEnd DOM 롤백`);
  }
  // TypingBattle — 띄어쓰기만 엄격, 문장부호는 무시(2026-12-25 23:18 "마침표없이 가자") 안내 문구 확인
  const tb = src("components/games/TypingBattle.jsx");
  assert.match(tb, /isStrictTypingAnswer\(value, target\)/);
  assert.match(tb, /띄어쓰기만 원문과 정확히 같으면 정답입니다\. 마침표·문장부호는 없어도 괜찮아요\./);
  assert.match(tb, /Spaces must match the original exactly — periods and punctuation are optional\./);
  assert.doesNotMatch(tb, /문장부호\(\.\)까지 원문과 정확히 같아야/);
  // compositionEnd 시점에 자동 제출하지 않는다(조합 확정 → 사용자가 Enter/제출 버튼 → submit)
  const compAt = tb.indexOf("onCompositionEnd");
  assert.ok(compAt > 0, "onCompositionEnd 존재");
  const compBlock = tb.slice(compAt, compAt + 420);
  assert.doesNotMatch(compBlock, /submit\(/, "compositionEnd 시점 자동 제출 없음");
  // 엔터 제출은 한글 조합 중 Enter(조합 확정 키)를 제출로 보지 않는다
  assert.match(tb, /event\.nativeEvent\?\.isComposing \|\| event\.keyCode === 229/);
});

test("⑥-5 SW_VERSION 이 IME 핫픽스 빌드(imefix.2) 이상을 가리킨다", () => {
  const sw = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
  // 2026-12-25 ⚡ fastscore.1 · 2026-12-26 🎮 tutorial.1 · 🃏 gostop.1 · 🛠️ b1b4.1 · 2026-12-27 📊 internal.1 · 2026-12-28 · 2026-12-29 는 imefix.2 위에서 이어서 배포한다(imefix.2 자체 또는 이후 빌드 허용).
  assert.match(
    sw,
    /const SW_VERSION = "(?:2026-12-25-(?:imefix\.[2-9]|fastscore\.\d+)|2026-12-26-(?:tutorial|gostop|b1b4)\.\d+|2026-12-27-internal\.\d+|2026-12-28-(?:quickmatch|course|escapefocus|bgm)\.\d+|2026-12-29-(?:visitorui|spellingbee|matchfix)\.\d+|2026-12-30-(?:botlive|geo|r16fix)\.\d+|2026-12-31-muse\d+\.\d+|2027-01-01-(?:audit|dwell)\d*\.\d+)";/,
  );
});

test("⑥-6 주은 양 23:15 피드백 — 마이크 거부 뒤 스페이스 두 번(`.`)으로 마침표를 넣어도 음성 입력 경고가 또 뜨지 않는다", () => {
  // Gboard 한글: 스페이스 두 번 → 직전 스페이스를 ". " 로 바꾸는 insertReplacementText(또는 insertText ".")
  // 예전 규칙은 insertReplacementText beforeinput 을 무조건 차단해 → 바로 그 음성 경고 문구가 또 떴다.
  const h = makeMobileHarness();
  h.guard.reset("");
  let text = "";
  // 직접 타이핑(keydown 0회) — 짧은 단어 "좋네요" 를 1글자씩 insertText (3음절 · 공백 없음 → 스트림 규칙 미적용)
  for (const ch of "좋네요") {
    h.advance(60);
    text += ch;
    assert.equal(h.type(text, { inputType: "insertText" }), true, `타자 "${ch}" 통과`);
    h.sync();
  }
  // 스페이스 한 번 → "좋네요 "
  h.advance(60);
  text += " ";
  assert.equal(h.type(text, { inputType: "insertText" }), true, "스페이스 통과");
  h.sync();

  // (1) 스페이스 두 번 → Gboard 가 직전 스페이스를 ". " 로 치환 (insertReplacementText, 추가 1글자 ".")
  h.advance(80);
  const periodReplaced = "좋네요. ";
  assert.equal(h.guard.checkBeforeInput("insertReplacementText").ok, true, "insertReplacementText beforeinput 통과");
  assert.equal(h.type(periodReplaced, { inputType: "insertReplacementText" }), true, "더블스페이스 → '.' 치환 통과");
  h.sync();
  assert.equal(h.state.warnings, 0, "음성 입력 경고 0회");
  assert.equal(h.state.rollbacks, 0, "롤백 0회");
  assert.equal(isStrictTypingAnswer(h.state.dom, "좋네요."), true, "마침표가 들어가 완성 → 정답");

  // (2) 다른 자판: 스페이스 두 번 → insertText "." 추가
  const h2 = makeMobileHarness();
  h2.guard.reset("");
  let t2 = "";
  for (const ch of "좋네요 ") {
    h2.advance(70);
    t2 += ch;
    assert.equal(h2.type(t2, { inputType: "insertText" }), true);
    h2.sync();
  }
  h2.advance(70);
  assert.equal(h2.type("좋네요.", { inputType: "insertText" }), true, "'.' insertText 추가 통과");
  assert.equal(h2.state.warnings, 0, "경고 0회");
  assert.equal(h2.state.rollbacks, 0, "롤백 0회");
  assert.equal(h2.state.dom, "좋네요.");

  // (3) 조합(composition) 중 더블스페이스 → compositionEnd 후 ". " 치환도 통과
  //     (2026-12-30 R16-1 P0②: 자모 중간 단계를 거치는 정상 한글 조합만 통과 — 완성형 음절 덩어리 스트림은 차단)
  const h3 = makeMobileHarness();
  h3.guard.reset("");
  h3.guard.compositionStart("");
  for (const next of ["ㅇ", "오", "온", "오느", "오늘", "오늘 ", "오늘 ㄴ", "오늘 나", "오늘 날", "오늘 날씨", "오늘 날씨가",
    "오늘 날씨가 ㅈ", "오늘 날씨가 정", "오늘 날씨가 정말", "오늘 날씨가 정말 ㅈ", "오늘 날씨가 정말 좋", "오늘 날씨가 정말 좋네", "오늘 날씨가 정말 좋네요"]) {
    h3.advance(120);
    assert.equal(h3.type(next, { inputType: "insertCompositionText", isComposing: true }), true, `조합 update "${next}"`);
    h3.sync();
  }
  h3.advance(60);
  assert.equal(h3.endComposition("오늘 날씨가 정말 좋네요"), true);
  h3.sync();
  h3.advance(60);
  assert.equal(h3.type("오늘 날씨가 정말 좋네요 ", { inputType: "insertText" }), true, "스페이스");
  h3.sync();
  h3.advance(80);
  assert.equal(h3.type("오늘 날씨가 정말 좋네요. ", { inputType: "insertReplacementText" }), true, "더블스페이스 치환");
  assert.equal(h3.state.warnings, 0, "경고 0회");
  assert.equal(h3.state.rollbacks, 0, "롤백 0회");
});
