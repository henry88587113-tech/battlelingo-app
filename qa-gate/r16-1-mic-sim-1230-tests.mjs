// 2026-12-30 🎤 R16-1 P0② 마이크(음성 받아쓰기) 차단 시뮬레이션 — Android Gboard/삼성 + iOS Safari/Chrome
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/r16-1-mic-sim-1230-tests.mjs
//
// 검증 목표(12/30 brief + 주은 양 iPhone 제보):
//   · 우회 차단 PASS — Gboard 1글자 90ms 스트림(A) · 800ms 단어 덩어리(D) · iOS insertCompositionText/insertText
//     (compositionend 늦음/없음) 패턴까지 전부 차단.
//   · 정상 두벌식·천지인 조합 오탐 0건 PASS — 실제 키 입력을 한글 조합 오토마타로 재현(자모 중간 단계 포함).
//   · 섀도우 로그: 글자 내용은 남기지 않고 이벤트 순서 요약만, 페이지당 코드별 1건(dedupe).
import test from "node:test";
import assert from "node:assert/strict";

const {
  createTypingGuard,
  addedSegment,
  analyzeHangulSegment,
  DICTATION_SYLLABLE_RUN_MIN,
  SYLLABLE_STREAM_SHADOW_CODE,
} = await import("@/lib/typingGuard");
const {
  reportDictationShadow,
  reportDictationRoundTrace,
  resetDictationShadowForTest,
  dictationReportedCodesForTest,
} = await import("@/lib/dictationShadow");

/* ─────────────────────────────────────────────────────────────────────────
 * 하네스: beforeinput → onChange(checkInput), 실제 컴포넌트처럼 React 값 지연 옵션
 * ───────────────────────────────────────────────────────────────────────── */
function makeHarness({ lagEvery = 0, start = 1000 } = {}) {
  let t = start;
  const guard = createTypingGuard({ now: () => t });
  const state = { dom: "", reactValue: "", rollbacks: 0, warnings: 0, lastVerdict: null, blockedAt: "" };
  let tick = 0;
  const type = (next, { inputType = "", isComposing = false, at = 80 } = {}) => {
    t += at;
    const before = guard.checkBeforeInput(inputType);
    if (!before.ok) {
      state.warnings += 1;
      state.rollbacks += 1;
      state.lastVerdict = before;
      return false;
    }
    const verdict = guard.checkInput(state.reactValue, next, { inputType, isComposing });
    tick += 1;
    if (lagEvery > 0 && tick % lagEvery === 1) {
      // React 값 지연: dom 만 먼저 바뀐다
    } else {
      state.reactValue = next;
    }
    state.lastVerdict = verdict;
    if (!verdict.ok) {
      state.rollbacks += 1;
      state.warnings += 1;
      state.dom = verdict.rollbackTo ?? state.reactValue;
      state.blockedAt = next;
      return false;
    }
    state.dom = next;
    return true;
  };
  const endComposition = (finalText, { at = 100 } = {}) => {
    t += at;
    const verdict = guard.compositionEnd(state.reactValue, finalText);
    state.reactValue = finalText;
    state.lastVerdict = verdict;
    if (!verdict.ok) {
      state.rollbacks += 1;
      state.warnings += 1;
      state.dom = verdict.rollbackTo ?? state.dom;
      state.blockedAt = finalText;
      return false;
    }
    state.dom = finalText;
    return true;
  };
  const startComposition = (value = state.dom) => guard.compositionStart(value);
  // 한글 조합 스트림처럼 입력창 전체 값을 한 번에 받는다(append).
  const typeAppend = (chunk, opts = {}) => {
    const next = state.dom + chunk;
    return type(next, opts);
  };
  return { guard, state, type, typeAppend, endComposition, startComposition, advance: (ms) => (t += ms), now: () => t };
}

/* ─────────────────────────────────────────────────────────────────────────
 * 두벌식 오토마타 — 실제 키를 눌러 조합 중간 상태(자모 낱자 포함)를 그대로 만든다.
 * ───────────────────────────────────────────────────────────────────────── */
const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const JUNG = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
const JONG = ["", "ㄱ", "ㄲ", "ㄳ", "ㄴ", "ㄵ", "ㄶ", "ㄷ", "ㄹ", "ㄺ", "ㄻ", "ㄼ", "ㄽ", "ㄾ", "ㄿ", "ㅀ", "ㅁ", "ㅂ", "ㅄ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
const CHO_KEY = { ㄱ: "r", ㄲ: "R", ㄴ: "s", ㄷ: "e", ㄸ: "E", ㄹ: "f", ㅁ: "a", ㅂ: "q", ㅃ: "Q", ㅅ: "t", ㅆ: "T", ㅇ: "d", ㅈ: "w", ㅉ: "W", ㅊ: "c", ㅋ: "z", ㅌ: "x", ㅍ: "v", ㅎ: "g" };
const JUNG_KEY = { ㅏ: "k", ㅐ: "o", ㅑ: "i", ㅒ: "O", ㅓ: "j", ㅔ: "p", ㅕ: "u", ㅖ: "P", ㅗ: "h", ㅘ: "ho", ㅙ: "hO", ㅚ: "hl", ㅛ: "y", ㅜ: "n", ㅝ: "nj", ㅞ: "np", ㅟ: "nl", ㅠ: "b", ㅡ: "m", ㅢ: "ml", ㅣ: "l" };
const JONG_KEY = { ㄱ: "r", ㄲ: "R", ㄳ: "rt", ㄴ: "s", ㄵ: "sw", ㄶ: "sg", ㄷ: "e", ㄹ: "f", ㄺ: "fr", ㄻ: "fa", ㄼ: "fq", ㄽ: "ft", ㄾ: "fx", ㄿ: "fv", ㅀ: "fg", ㅁ: "a", ㅂ: "q", ㅄ: "qt", ㅅ: "t", ㅆ: "T", ㅇ: "d", ㅈ: "w", ㅊ: "c", ㅋ: "z", ㅌ: "x", ㅍ: "v", ㅎ: "g" };

const JONG_COMBINE = { ㄱㅅ: "ㄳ", ㄴㅈ: "ㄵ", ㄴㅎ: "ㄶ", ㄹㄱ: "ㄺ", ㄹㅁ: "ㄻ", ㄹㅂ: "ㄼ", ㄹㅅ: "ㄽ", ㄹㅌ: "ㄾ", ㄹㅍ: "ㄿ", ㄹㅎ: "ㅀ", ㅂㅅ: "ㅄ" };
const JONG_SPLIT = { ㄳ: ["ㄱ", "ㅅ"], ㄵ: ["ㄴ", "ㅈ"], ㄶ: ["ㄴ", "ㅎ"], ㄺ: ["ㄹ", "ㄱ"], ㄻ: ["ㄹ", "ㅁ"], ㄼ: ["ㄹ", "ㅂ"], ㄽ: ["ㄹ", "ㅅ"], ㄾ: ["ㄹ", "ㅌ"], ㄿ: ["ㄹ", "ㅍ"], ㅀ: ["ㄹ", "ㅎ"], ㅄ: ["ㅂ", "ㅅ"] };
const JUNG_COMBINE = { ㅗㅏ: "ㅘ", ㅗㅐ: "ㅙ", ㅗㅣ: "ㅚ", ㅜㅓ: "ㅝ", ㅜㅔ: "ㅞ", ㅜㅣ: "ㅟ", ㅡㅣ: "ㅢ" };
const JUNG_SPLIT = { ㅘ: ["ㅗ", "ㅏ"], ㅙ: ["ㅗ", "ㅐ"], ㅚ: ["ㅗ", "ㅣ"], ㅝ: ["ㅜ", "ㅓ"], ㅞ: ["ㅜ", "ㅔ"], ㅟ: ["ㅜ", "ㅣ"], ㅢ: ["ㅡ", "ㅣ"] };

const KEY_CHO = Object.fromEntries(Object.entries(CHO_KEY).map(([j, k]) => [k, j]));
const KEY_JUNG = Object.fromEntries(Object.entries(JUNG_KEY).map(([v, k]) => [k, v]));

function syllableChar(cho, jung, jong = "") {
  const c = CHO.indexOf(cho);
  const v = JUNG.indexOf(jung);
  const j = JONG.indexOf(jong);
  if (c < 0 || v < 0 || j < 0) return cho + jung + jong;
  return String.fromCharCode(0xac00 + c * 588 + v * 28 + j);
}

// 문장 → 두벌식 키 시퀀스(음절마다 초성·중성·종성 키).
function twoBeolsikKeys(sentence) {
  let out = "";
  for (const ch of sentence) {
    const code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const n = code - 0xac00;
      const cho = CHO[Math.floor(n / 588)];
      const jung = JUNG[Math.floor((n % 588) / 28)];
      const jong = JONG[n % 28];
      out += CHO_KEY[cho] + JUNG_KEY[jung] + (jong ? JONG_KEY[jong] : "");
    } else if (ch === " ") out += " ";
    else out += ch;
  }
  return out;
}

// 두벌식 IME: 키를 하나씩 처리해 "화면에 보이는 조합 중 문자열"을 순서대로 만든다.
function twoBeolsikStates(keys) {
  let committed = "";
  let pending = { cho: "", jung: "", jong: "" };
  const display = () => {
    if (!pending.cho) return committed;
    if (!pending.jung) return committed + pending.cho;
    return committed + syllableChar(pending.cho, pending.jung, pending.jong);
  };
  const commit = () => {
    if (!pending.cho) return;
    committed += pending.jung ? syllableChar(pending.cho, pending.jung, pending.jong) : pending.cho;
    pending = { cho: "", jung: "", jong: "" };
  };
  const states = [];
  for (const key of keys) {
    if (KEY_CHO[key]) {
      const c = KEY_CHO[key];
      if (!pending.cho) {
        pending.cho = c;
      } else if (!pending.jung) {
        // 자음 다음에 바로 자음(조합 중): 앞 자음은 낱자로 확정, 새 초성 시작
        committed += pending.cho;
        pending = { cho: c, jung: "", jong: "" };
      } else if (!pending.jong) {
        if (JONG.includes(c)) {
          pending.jong = c;
        } else {
          // 받침 불가 자음(ㄸ·ㅃ·ㅉ): 앞 음절 확정 후 새 초성
          committed += syllableChar(pending.cho, pending.jung, "");
          pending = { cho: c, jung: "", jong: "" };
        }
      } else {
        const combo = JONG_COMBINE[pending.jong + c];
        if (combo) {
          pending.jong = combo;
        } else {
          committed += syllableChar(pending.cho, pending.jung, pending.jong);
          pending = { cho: c, jung: "", jong: "" };
        }
      }
      states.push(display());
      continue;
    }
    if (KEY_JUNG[key]) {
      const v = KEY_JUNG[key];
      if (!pending.cho) pending = { cho: "ㅇ", jung: v, jong: "" };
      else if (!pending.jung) pending.jung = v;
      else if (!pending.jong) {
        const combo = JUNG_COMBINE[pending.jung + v];
        if (combo) pending.jung = combo;
        else {
          committed += syllableChar(pending.cho, pending.jung, "");
          pending = { cho: "ㅇ", jung: v, jong: "" };
        }
      } else {
        // 받침이 다음 음절 초성으로 이동(복합 받침은 앞은 남기고 뒤만 이동)
        const split = JONG_SPLIT[pending.jong];
        let moving = pending.jong;
        if (split) {
          pending.jong = split[0];
          moving = split[1];
        } else {
          pending.jong = "";
        }
        committed += syllableChar(pending.cho, pending.jung, pending.jong);
        pending = { cho: moving, jung: v, jong: "" };
      }
      states.push(display());
      continue;
    }
    // 공백·문장부호 — 현재 음절 확정 후 그대로 붙임
    commit();
    committed += key;
    states.push(display());
  }
  commit();
  states.push(display());
  return states;
}

function runTwoBeolsik(sentence, { lagEvery = 0, at = 70 } = {}) {
  const h = makeHarness({ lagEvery });
  h.guard.reset("");
  const keys = twoBeolsikKeys(sentence);
  const states = twoBeolsikStates(keys);
  h.startComposition("");
  let prev = "";
  for (const next of states) {
    if (next === prev) continue;
    const composingContinue = true;
    const ok = h.type(next, { inputType: "insertCompositionText", isComposing: composingContinue, at });
    if (!ok) return { blocked: true, at: next, verdict: h.state.lastVerdict, stats: h.guard.traceStats() };
    prev = next;
    // 실제 Gboard 한글처럼 단어 경계(공백이 확정된 뒤)마다 조합 종료
    if (next.endsWith(" ")) {
      const end = h.endComposition(next);
      if (!end) return { blocked: true, at: `end:${next}`, verdict: h.state.lastVerdict };
      h.startComposition(next);
    }
  }
  const ended = h.endComposition(h.state.dom);
  if (!ended) return { blocked: true, at: "compositionEnd", verdict: h.state.lastVerdict };
  return { blocked: false, rollbacks: h.state.rollbacks, warnings: h.state.warnings, dom: h.state.dom, target: sentence };
}

// 천지인(천·지·인) 오토마타 — 모음은 ㆍ(U+318D)·ㅣ·ㅡ 자모 낱자 단계를 거쳐 완성된다.
const CHEONJIIN_JUNG_STEPS = {
  ㅏ: ["ㆍ", "ㅣ"],
  ㅓ: ["ㆍ", "ㅣ"], // 천지인: ㆍ+ㅣ 변형(방향만 다름) — 낱자 단계가 있다는 게 핵심
  ㅗ: ["ㆍ", "ㅡ"],
  ㅜ: ["ㆍ", "ㅡ"],
  ㅡ: ["ㅡ"],
  ㅣ: ["ㅣ"],
  ㅐ: ["ㆍ", "ㅣ", "ㆍ"],
  ㅔ: ["ㆍ", "ㅣ", "ㆍ"],
  ㅚ: ["ㆍ", "ㅡ", "ㆍ", "ㅣ"],
  ㅟ: ["ㆍ", "ㅡ", "ㆍ", "ㅣ"],
  ㅘ: ["ㆍ", "ㅡ", "ㆍ", "ㅣ"],
  ㅝ: ["ㆍ", "ㅡ", "ㆍ", "ㅣ"],
  ㅙ: ["ㆍ", "ㅡ", "ㆍ", "ㅣ", "ㆍ"],
  ㅞ: ["ㆍ", "ㅡ", "ㆍ", "ㅣ", "ㆍ"],
  ㅢ: ["ㅡ", "ㅣ", "ㆍ"],
  ㅑ: ["ㆍ", "ㅣ", "ㆍ", "ㅣ"],
  ㅕ: ["ㆍ", "ㅣ", "ㆍ", "ㅣ"],
  ㅛ: ["ㆍ", "ㅡ", "ㆍ", "ㅡ"],
  ㅠ: ["ㆍ", "ㅡ", "ㆍ", "ㅡ"],
  ㅒ: ["ㆍ", "ㅣ", "ㆍ", "ㅣ", "ㆍ"],
  ㅖ: ["ㆍ", "ㅣ", "ㆍ", "ㅣ", "ㆍ"],
};
function cheonjiinStates(sentence) {
  const states = [];
  let committed = "";
  for (const ch of sentence) {
    const code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const n = code - 0xac00;
      const cho = CHO[Math.floor(n / 588)];
      const jung = JUNG[Math.floor((n % 588) / 28)];
      const jong = JONG[n % 28];
      // ① 초성 낱자
      states.push(committed + cho);
      // ② 모음 낱자 단계들(ㆍ·ㅣ·ㅡ) — 초성 뒤에 자모로 붙어 있다
      const steps = CHEONJIIN_JUNG_STEPS[jung] || ["ㅣ"];
      let partial = cho;
      for (const piece of steps) {
        partial += piece;
        states.push(committed + partial);
      }
      // ③ 완성 음절
      states.push(committed + syllableChar(cho, jung, ""));
      if (jong) {
        // ④ 받침 낱자 → 완성
        states.push(committed + syllableChar(cho, jung, "") + jong);
        states.push(committed + syllableChar(cho, jung, jong));
      }
      committed += syllableChar(cho, jung, jong);
    } else {
      committed += ch;
      states.push(committed);
    }
  }
  return states;
}

function runCheonjiin(sentence, { at = 90 } = {}) {
  const h = makeHarness();
  h.guard.reset("");
  h.startComposition("");
  let prev = "";
  for (const next of cheonjiinStates(sentence)) {
    if (next === prev) continue;
    const ok = h.type(next, { inputType: "insertCompositionText", isComposing: true, at });
    if (!ok) return { blocked: true, at: next, verdict: h.state.lastVerdict };
    prev = next;
    if (next.endsWith(" ")) {
      if (!h.endComposition(next)) return { blocked: true, at: `end:${next}`, verdict: h.state.lastVerdict };
      h.startComposition(next);
    }
  }
  if (!h.endComposition(h.state.dom)) return { blocked: true, at: "end", verdict: h.state.lastVerdict };
  return { blocked: false, rollbacks: h.state.rollbacks, warnings: h.state.warnings, dom: h.state.dom, target: sentence };
}

/* ─────────────────────────────────────────────────────────────────────────
 * ① 음성 받아쓰기 우회 — Android Gboard 1글자 90ms 스트림 (mic_sim.mjs A)
 * ───────────────────────────────────────────────────────────────────────── */
test("① Gboard 1글자 90ms 조합 스트림(자모 중간 단계 없음) — 검출·차단 PASS", () => {
  const h = makeHarness();
  h.guard.reset("");
  h.startComposition("");
  const steps = ["오", "오늘", "오늘 ", "오늘 날", "오늘 날씨", "오늘 날씨가", "오늘 날씨가 ", "오늘 날씨가 정", "오늘 날씨가 정말", "오늘 날씨가 정말 좋", "오늘 날씨가 정말 좋네", "오늘 날씨가 정말 좋네요"];
  let blocked = null;
  for (const next of steps) {
    if (!h.type(next, { inputType: "insertCompositionText", isComposing: true, at: 90 })) {
      blocked = { at: next, verdict: h.state.lastVerdict };
      break;
    }
  }
  assert.ok(blocked, "90ms 1글자 받아쓰기 스트림 차단");
  assert.equal(blocked.verdict.reason, "dictation");
  assert.equal(blocked.verdict.rule, "jamo-free-syllable-stream");
  assert.equal(blocked.at, "오늘 날씨", "4음절(공백 포함)째에서 차단");
  assert.equal(h.state.dom, "", "조합 시작 전 값으로 롤백");
});

/* ② 800ms 단어 덩어리 스트림 (mic_sim.mjs D) */
test("② 800ms 단어 덩어리 조합 스트림 — 검출·차단 PASS", () => {
  const h = makeHarness();
  h.guard.reset("");
  h.startComposition("");
  let blocked = null;
  for (const next of ["오늘", "오늘 날씨가", "오늘 날씨가 정말", "오늘 날씨가 정말 좋네요"]) {
    if (!h.type(next, { inputType: "insertCompositionText", isComposing: true, at: 800 })) {
      blocked = { at: next, verdict: h.state.lastVerdict };
      break;
    }
  }
  assert.ok(blocked, "800ms 단어 덩어리 차단");
  assert.equal(blocked.verdict.rule, "jamo-free-syllable-stream");
});

/* ③ iOS Safari/Chrome 받아쓰기 패턴 (주은 양 iPhone 제보) */
test("③ iOS-A: insertCompositionText + 조합 중 구절 증가 + compositionend 늦게 — 차단 PASS", () => {
  const h = makeHarness();
  h.guard.reset("");
  h.startComposition("");
  let blocked = null;
  for (const next of ["오늘", "오늘 날씨가", "오늘 날씨가 정말", "오늘 날씨가 정말 좋네요"]) {
    if (!h.type(next, { inputType: "insertCompositionText", isComposing: true, at: 600 })) {
      blocked = h.state.lastVerdict;
      break;
    }
  }
  assert.ok(blocked, "iOS 조합 받아쓰기 차단");
  assert.equal(blocked.reason, "dictation");
});

test("③ iOS-B: insertText(비조합·compositionend 없음) 한 번에 구절 — 차단 PASS", () => {
  const h = makeHarness();
  h.guard.reset("");
  const ok = h.type("오늘 날씨가 정말 좋네요", { inputType: "insertText", at: 500 });
  assert.equal(ok, false, "비조합 구절 버스트 차단");
  assert.equal(h.state.lastVerdict.reason, "dictation");
});

test("③ iOS-C: insertText 비조합 단어 덩어리 스트림(composition 없음) — 차단 PASS", () => {
  const h = makeHarness();
  h.guard.reset("");
  let blocked = null;
  let text = "";
  for (const chunk of ["오늘", "날씨가", "정말", "좋네요"]) {
    const next = text ? `${text} ${chunk}` : chunk;
    if (!h.type(next, { inputType: "insertText", at: 700 })) {
      blocked = { at: next, verdict: h.state.lastVerdict };
      break;
    }
    text = next;
  }
  assert.ok(blocked, "iOS 비조합 단어 스트림 차단");
  assert.equal(blocked.verdict.reason, "dictation");
});

test("③ iOS-D: insertText 비조합 한 음절씩 + 공백 별도(composition 없음) — 차단 PASS", () => {
  const h = makeHarness();
  h.guard.reset("");
  let text = "";
  let blocked = null;
  for (const ch of "오늘 날씨가") {
    const next = text + ch;
    if (!h.type(next, { inputType: "insertText", at: 120 })) {
      blocked = { at: next, verdict: h.state.lastVerdict };
      break;
    }
    text = next;
  }
  assert.ok(blocked, "iOS 비조합 음절 스트림 차단");
  assert.equal(blocked.verdict.rule, "jamo-free-syllable-stream");
  assert.equal(blocked.at, "오늘 날씨", "4음절째 차단");
});

test("③ iOS-E: insertCompositionText 인데 isComposing=false 인 WebKit 변형 — 차단 PASS", () => {
  const h = makeHarness();
  h.guard.reset("");
  let text = "";
  let blocked = null;
  for (const chunk of ["오늘", " 날씨가", " 정말"]) {
    const next = text + chunk;
    if (!h.type(next, { inputType: "insertCompositionText", isComposing: false, at: 400 })) {
      blocked = h.state.lastVerdict;
      break;
    }
    text = next;
  }
  assert.ok(blocked, "insertCompositionText(isComposing=false) 스트림 차단");
});

test("③ iOS-F: 조합 중간 update 없이 compositionEnd 한 번에 문장 전체(기준점=compositionStart 스냅샷) — 차단 PASS", () => {
  const h = makeHarness();
  h.guard.reset("");
  h.startComposition("");
  h.advance(400);
  const ok = h.endComposition("오늘 날씨가 정말 좋네요");
  assert.equal(ok, false, "compositionEnd 한 번에 8음절+ 차단");
  assert.equal(h.state.lastVerdict.rule, "composition-baseline-burst");
  assert.equal(h.state.lastVerdict.rollbackTo, "", "조합 시작 전 값으로 롤백");
});

test("③ iOS-G: 조합 시작 전에 이미 친 글자가 있어도 이번 조합의 자모 무전이 8음절+ 면 차단", () => {
  const h = makeHarness();
  h.guard.reset("");
  // 앞선 정상 입력: "저는 " (조합으로 자모 단계 포함)
  h.startComposition("");
  let t = "";
  for (const next of ["ㅈ", "저", "전", "저느", "저는", "저는 "]) {
    assert.equal(h.type(next, { inputType: "insertCompositionText", isComposing: true, at: 80 }), true, `정상 조합 "${next}"`);
    t = next;
  }
  assert.equal(h.endComposition("저는 "), true);
  // 이제 iOS 받아쓰기가 한 번에 붙여 넣는다(조합 시작 값 = "저는 ")
  h.startComposition("저는 ");
  assert.equal(h.type("저는 오늘 날씨가 정말 좋네요", { inputType: "insertCompositionText", isComposing: true, at: 500 }), false, "이어 붙은 받아쓰기 차단");
});

/* ④ 정상 두벌식 조합 — 오탐 0건 */
const SENTENCES = [
  "오늘 날씨가 정말 좋네요",
  "저는 매일 아침 한국어를 공부해요",
  "안녕하세요 반갑습니다",
  "값을 계산합니다",
  "대한민국 만세",
  "읽고 싶은 책이 많아요",
  "의사가 처방한 약을 먹었습니다",
  "괜찮아요 걱정하지 마세요",
];

test("④ 정상 두벌식 조합(키 입력 오토마타) — 빠름·보통·React 지연 모두 오탐 0건", () => {
  let total = 0;
  let blocked = 0;
  const details = [];
  for (const sentence of SENTENCES) {
    for (const opt of [{ at: 40, lagEvery: 0 }, { at: 110, lagEvery: 0 }, { at: 70, lagEvery: 2 }, { at: 200, lagEvery: 3 }]) {
      total += 1;
      const res = runTwoBeolsik(sentence, opt);
      if (res.blocked) {
        blocked += 1;
        details.push({ sentence, opt, at: res.at, rule: res.verdict?.rule, reason: res.verdict?.reason });
      }
    }
  }
  assert.equal(blocked, 0, `정상 두벌식 오탐 0건 — 실패 ${JSON.stringify(details).slice(0, 400)}`);
  assert.equal(total, SENTENCES.length * 4, "시나리오 수");
});

test("④ 정상 두벌식 — 조합 확정 없이 문장 끝까지 한 조합으로 쳐도(실제 Gboard) 오탐 0건", () => {
  // 실제 Gboard 한글은 문장 전체가 하나의 composition 으로 이어진다(compositionend 는 문장 끝·문장부호에서).
  let blocked = 0;
  const details = [];
  for (const sentence of SENTENCES) {
    for (const at of [40, 90, 160]) {
      const h = makeHarness();
      h.guard.reset("");
      h.startComposition("");
      const states = twoBeolsikStates(twoBeolsikKeys(sentence));
      let prev = "";
      let ok = true;
      for (const next of states) {
        if (next === prev) continue;
        if (!h.type(next, { inputType: "insertCompositionText", isComposing: true, at })) {
          ok = false;
          details.push({ sentence, at, blockedAt: next, rule: h.state.lastVerdict?.rule });
          break;
        }
        prev = next;
      }
      if (ok && !h.endComposition(h.state.dom)) {
        ok = false;
        details.push({ sentence, at, blockedAt: "compositionEnd", rule: h.state.lastVerdict?.rule });
      }
      if (ok && h.state.dom !== sentence) {
        details.push({ sentence, at, domMismatch: h.state.dom });
      }
      if (!ok) blocked += 1;
    }
  }
  assert.equal(blocked, 0, `Gboard 단일 조합 오탐 0건 — ${JSON.stringify(details).slice(0, 400)}`);
});

test("④ 정상 천지인 조합(ㆍ·ㅣ·ㅡ 자모 단계) — 오탐 0건", () => {
  let blocked = 0;
  const details = [];
  for (const sentence of SENTENCES) {
    for (const at of [60, 140]) {
      const res = runCheonjiin(sentence, { at });
      if (res.blocked) {
        blocked += 1;
        details.push({ sentence, at, at2: res.at, rule: res.verdict?.rule });
      } else if (res.dom !== sentence) {
        details.push({ sentence, at, domMismatch: res.dom });
        blocked += 1;
      }
    }
  }
  assert.equal(blocked, 0, `천지인 오탐 0건 — ${JSON.stringify(details).slice(0, 400)}`);
});

test("④ 정상 두벌식 — 백스페이스 오타 수정 섞여도 오탐 0건", () => {
  const h = makeHarness();
  h.guard.reset("");
  h.startComposition("");
  let prev = "";
  // "안녕하세요" 를 치다가 "안녕하새" → 백스페이스 → "요" 로 고친다
  const wrong = twoBeolsikStates(twoBeolsikKeys("안녕하새요"));
  for (const next of wrong) {
    if (next === prev) continue;
    assert.equal(h.type(next, { inputType: "insertCompositionText", isComposing: true, at: 80 }), true, `조합 "${next}"`);
    prev = next;
  }
  // 백스페이스(조합 중 삭제) — "안녕하새" 로 돌아감
  assert.equal(h.type("안녕하새", { inputType: "deleteContentBackward", at: 60 }), true, "조합 중 백스페이스 통과");
  prev = "안녕하새";
  // 다시 "요" 입력(조합 계속)
  for (const next of ["안녕하새ㅇ", "안녕하새요"]) {
    assert.equal(h.type(next, { inputType: "insertCompositionText", isComposing: true, at: 80 }), true, `수정 조합 "${next}"`);
  }
  assert.equal(h.endComposition("안녕하세요"), true, "확정 통과");
  assert.equal(h.state.rollbacks, 0, "백스페이스 수정 롤백 0회");
});

test("④ 영어·숫자·문장부호 한 글자 타자(빠름) — 오탐 0건", () => {
  const h = makeHarness();
  h.guard.reset("");
  let text = "";
  for (const ch of "I go to school at 8. Nice!") {
    const next = text + ch;
    assert.equal(h.type(next, { inputType: "insertText", at: 15 }), true, `영어 타자 "${ch}"`);
    text = next;
  }
  assert.equal(h.state.rollbacks, 0);
});

/* ⑤ 섀도우 로그 — 약한 모서리는 차단하지 않고 로그만 · dedupe · 글자 내용 없음 */
test("⑤ 약한 모서리(2음절 덩어리 · 공백 없음)는 차단하지 않고 섀도우 로그만 — dedupe 1건", () => {
  const h = makeHarness();
  h.guard.reset("");
  let text = "";
  let shadow = null;
  for (const chunk of ["오늘", "날씨", "정말", "좋네"]) {
    const next = text + chunk;
    const ok = h.type(next, { inputType: "insertText", at: 300 });
    assert.equal(ok, true, `약한 모서리 "${next}" 통과(차단 안 함)`);
    if (h.state.lastVerdict?.shadow) shadow = h.state.lastVerdict.shadow;
    text = next;
  }
  assert.equal(shadow, SYLLABLE_STREAM_SHADOW_CODE, "섀도우 코드");
  assert.equal(h.state.rollbacks, 0, "차단 0회");

  resetDictationShadowForTest();
  assert.equal(reportDictationShadow(SYLLABLE_STREAM_SHADOW_CODE), true, "첫 보고");
  assert.equal(reportDictationShadow(SYLLABLE_STREAM_SHADOW_CODE), false, "같은 코드 두 번째는 dedupe");
  assert.deepEqual(dictationReportedCodesForTest(), [SYLLABLE_STREAM_SHADOW_CODE]);
});

test("⑤ traceSummary — inputType/개수/자모 여부만 담고 글자 내용은 절대 없음", () => {
  const h = makeHarness();
  h.guard.reset("");
  h.startComposition("");
  for (const next of ["ㅇ", "오", "온", "오느", "오늘"]) {
    h.type(next, { inputType: "insertCompositionText", isComposing: true, at: 90 });
  }
  const summary = h.guard.traceSummary();
  assert.match(summary, /ev=\d+ jamo=\d+ syl=\d+/, "통계 헤더");
  assert.match(summary, /iComp\*:\+\d+/, "inputType 약어 + isComposing 표시");
  assert.doesNotMatch(summary, /[가-힣]{2,}/, "글자 내용(한글 문장) 없음");
  assert.doesNotMatch(summary, /오늘/, "입력 문장 노출 없음");
  assert.ok(summary.length <= 360, "길이 상한");

  resetDictationShadowForTest();
  assert.equal(reportDictationRoundTrace(h.guard), false, "정상 입력(자모 있음)은 보고 없음");
  // 받아쓰기로 차단된 가드 → 라운드 종료 시 blocked 트레이스 1건
  const g2 = makeHarness();
  g2.guard.reset("");
  g2.startComposition("");
  for (const next of ["오늘", "오늘 날씨가"]) {
    g2.type(next, { inputType: "insertCompositionText", isComposing: true, at: 120 });
  }
  resetDictationShadowForTest();
  assert.equal(reportDictationRoundTrace(g2.guard), true, "차단 흔적 트레이스 보고");
  assert.equal(reportDictationRoundTrace(g2.guard), false, "같은 라운드 중복 보고 없음(dedupe)");
  assert.ok(dictationReportedCodesForTest().includes("round_blocked_trace"));
  const codes = dictationReportedCodesForTest().join(",");
  assert.ok(!codes.includes("오늘"), "코드에 글자 내용 없음");
});

test("⑤ 자모 0 · 완성형 음절만 4개+ 들어온 라운드는 차단 없이도 round_no_jamo_trace 로 남는다", () => {
  // iOS 등에서 어떤 경로로든 자모 중간 단계 없이 완성형 음절이 통과한 경우를 잡기 위한 진단.
  const h = makeHarness();
  h.guard.reset("");
  let text = "";
  for (const chunk of ["안녕", "하세", "요감"]) {
    // 공백·3글자+ 없이 2음절씩 — 약한 모서리(차단 안 함)
    const next = text + chunk;
    h.type(next, { inputType: "insertText", at: 300 });
    text = next;
  }
  const stats = h.guard.traceStats();
  assert.equal(stats.jamoEvents, 0);
  assert.ok(stats.syllableEvents >= 4);
  resetDictationShadowForTest();
  assert.equal(reportDictationRoundTrace(h.guard), true, "round_shadow_trace 보고");
});

test("⑥ 상수 — 자모 무전이 스트림 임계값 4음절", () => {
  assert.equal(DICTATION_SYLLABLE_RUN_MIN, 4);
  assert.equal(SYLLABLE_STREAM_SHADOW_CODE, "dictation_syllable_stream_shadow");
  assert.equal(analyzeHangulSegment("오늘 ").syllables, 2);
  assert.equal(analyzeHangulSegment("오늘 ").space, true);
  assert.equal(analyzeHangulSegment("ㅇ").jamo, 1);
  assert.equal(addedSegment("오늘 ", "오늘 날"), "날");
  assert.equal(addedSegment("오느", "오늘"), "", "같은 길이 교체(종성 이동)는 추가분 0");
});
