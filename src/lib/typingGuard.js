/**
 * typingGuard.js — 타이핑 문항(타자 배틀 · 동사 활용 타이핑) 공통 규칙
 *
 *  ① 띄어쓰기 엄격 채점 + 문장부호 무시 (2026-12-23 주은 양 피드백 → 2026-12-25 23:18 성헌님 결정 "마침표없이 가자")
 *     예전: 공백·문장부호를 전부 지워 띄어쓰기를 무시했다.
 *     2026-12-23: 앞뒤 공백 제거(trim) + 연속 공백 1칸 정리(replace(/\s+/g, ' '))만 하고
 *                 단어 사이 띄어쓰기는 원문과 정확히 일치해야 정답.
 *     2026-12-25: 나이지리아팀 피드백("punctuation are necessary" — 마침표를 꼭 쳐야 해서 불편) 반영:
 *                 문장부호(. ? ! , 등 Unicode 문장부호)는 제거/무시하고, 띄어쓰기만 원문과 정확히 본다.
 *                 예) "오늘 날씨가 정말 좋네요." ↔ "오늘 날씨가 정말 좋네요" → 정답
 *                     "저는한국어를공부하고있어요" vs "저는 한국어를 공부하고 있어요." → 오답(띄어쓰기).
 *
 *  ② 음성 입력(dictation)·붙여넣기(paste)/끌어놓기(drop) 감지·차단
 *     - OS 키보드 자체의 마이크 버튼은 웹에서 숨길 수 없다. 대신 음성 입력 특유의
 *       "한 번에 여러 글자가 급작스럽게 삽입되는 버스트(비조합 input)"와
 *       paste/drop 이벤트, inputType(insertFromPaste·insertFromDrop·insertFromYank·
 *       insertFromDictation) 기반 입력을 감지해 차단한다.
 *     - 2026-12-25 🚨 IME 핫픽스: 23:00 2:2 대회(GTPXPC)에서 모바일 한글 자판 참가자 2명이
 *       "오늘 날씨가 정말 좋네요."의 "오늘 날씨가 정말 좋네"에서 멈춘 장애를 고친다.
 *         · insertReplacementText 를 beforeinput 에서 무조건 막지 않는다 — 모바일 한글 자판
 *           (Gboard·삼성키보드·iOS 한글)의 정상 음절 확정·자동교정이 이 타입으로 들어온다.
 *           (input 이벤트에서 6글자 이상 추가 교체만 선별 차단)
 *         · keydown 유무·누적 글자 수(5글자)·비조합 2글자로 막지 않는다 — 모바일 한글 자판은
 *           keydown 없이 조합 update 가 1~4글자씩 오거나, 단어 확정이 "요." 같은 2~4글자
 *           비조합 insertText 로 오고, React 값이 한 박자 늦어 added 가 2~3글자로 계산된다.
 *         · 차단은 사람이 한 번의 입력으로 넣을 수 없는 것만: paste/drop/yank/dictation inputType,
 *           한 이벤트에 공백 제외 8글자 이상이 한꺼번에 꽂히는 받아쓰기 버스트, 6글자+ 추가 교체.
 *     - 절대 일반 타자를 막지 않는다: 한글 자모 IME 조합(compositionstart~end,
 *       insertCompositionText, 조합 중 input)과 빠른 키 입력(keydown 직후 input)은 통과.
 */

// ── ① 띄어쓰기 엄격 채점 + 문장부호 무시 ────────────────────────────────
// 2026-12-25 23:18 성헌님 결정("마침표없이 가자"): 문장부호(. ? ! , 등)는 지워 무시한다.
// 띄어쓰기 규칙(앞뒤 trim + 연속 공백 1칸)은 2026-12-23 주은 양 피드백 그대로 유지.
export function normalizeTypingText(value) {
  return String(value ?? "")
    .normalize("NFC")
    .replace(/\p{P}/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function isStrictTypingAnswer(typed, answer) {
  const value = normalizeTypingText(typed);
  return value.length > 0 && value === normalizeTypingText(answer);
}

export function isStrictTypingAnswerAny(typed, answers) {
  return (answers || []).some((answer) => isStrictTypingAnswer(typed, answer));
}

// 공백만 다른 오답인지(오답 안내 "띄어쓰기도 확인해 보세요!" 용).
export function isSpacingOnlyMismatch(typed, answers) {
  const compact = (text) => normalizeTypingText(text).replace(/\s+/g, "");
  const mine = compact(typed);
  if (!mine) return false;
  return (answers || []).some((answer) => {
    const theirs = compact(answer);
    return theirs && theirs === mine && normalizeTypingText(typed) !== normalizeTypingText(answer);
  });
}

// ── ② 음성 입력(dictation)·붙여넣기 감지 ────────────────────────────────
// 2026-12-25 IME 핫픽스 규칙 (위 ② 설명 참고):
//  · 한 이벤트에 공백 제외 8글자 이상이 한꺼번에(조합 update · 조합 확정 · 비조합 insertText 모두) → 받아쓰기 버스트.
//    사람 손 한글 자모/음절 입력은 update 당 1~3글자를 넘지 않는다 — keydown 유무·누적 글자 수로 막지 않는다.
//  · insertReplacementText: 정상 한글 자판 음절 확정·자동교정(1~5글자)은 통과, 6글자 이상 추가 교체만 치팅성 치환으로 차단.
export const DICTATION_BURST_CHARS = 8;          // 비조합 한 이벤트 8글자+ (공백 제외) = 받아쓰기 버스트
export const DICTATION_QUIET_MS = 120;           // 호환용(더 이상 단독 차단 기준으로 쓰지 않음)
export const DICTATION_COMPOSE_MAX_MS = 300;     // 호환용(버스트 판정은 시간이 아니라 한 이벤트의 글자 수 기준)
export const DICTATION_COMPOSE_CHARS = 8;        // 조합 update·조합 확정 한 번에 8글자+ = 받아쓰기 버스트
export const DICTATION_NO_KEY_MS = 180;          // 호환용(더 이상 단독 차단 기준으로 쓰지 않음)
export const DICTATION_ACCUM_CHARS = 8;          // 호환용(누적 차단 규칙 제거 — 한 이벤트 8글자 버스트만)
export const DICTATION_REPLACEMENT_CHARS = 6;    // insertReplacementText 한 번에 6글자+ 추가 교체 = 치팅성 치환
// ── 2026-12-29 🚨 마이크 받아쓰기 우회(주은 양 실기기 23:05) — 단어 단위 소량 삽입 차단 ──
// Gboard·삼성 키보드 음성 받아쓰기는 문장을 한 번에 8글자+로 넣지 않아도, 말하는 대로
// 단어(2~5글자) 덩어리를 짧은 간격으로 계속 꽂는다(각 이벤트 < 8글자 → 예전 규칙을 통과).
//  · 한 이벤트에 두 단어 이상(글자 사이 공백)이 들어오면 = 받아쓰기(손 타자는 공백을 따로 친다).
//  · 짧은 창(2초) 안에 단어 덩어리(2글자+)가 여러 번(2회+) 합계 10글자+ 쌓이는데
//    한 글자씩 늘어나는 정상 조합 진행(added 1)이 거의 없으면(≤1) = 받아쓰기.
//    (정상 모바일 한글 자판은 한 글자씩 조합 update 가 끼어든다 — ⑥-1 Gboard 회귀 0오탐)
export const DICTATION_MULTIWORD_MIN_CHARS = 2;  // 한 이벤트에 두 단어 이상(공백 포함) + 공백 제외 2글자+ = 받아쓰기
export const DICTATION_CHUNK_WINDOW_MS = 2000;   // 단어 덩어리 누적 창(2초)
export const DICTATION_CHUNK_SUM_CHARS = 10;     // 그 창에서 단어 덩어리(2글자+)로만 쌓인 공백 제외 글자 합 ≥ 10 = 받아쓰기
export const DICTATION_CHUNK_MIN_EVENTS = 2;     // 단어 덩어리 이벤트 최소 횟수
export const DICTATION_CHUNK_MAX_FINE = 1;       // 창 안에서 한 글자씩(added 1) 진행이 이만큼 이하면 받아쓰기

// beforeinput·input 이벤트의 inputType 중 "입력 자체를 막아야 하는" 종류.
//  - insertFromPaste · insertFromDrop · insertFromYank · insertFromDictation: 붙여넣기·끌어놓기·음성 받아쓰기
//  - insertReplacementText 는 beforeinput 에서 100% 막지 않는다 — 모바일 한글 자판(Gboard·삼성키보드·iOS)의
//    정상 음절 확정·자동교정이 이 타입으로 들어온다. input 이벤트(checkInput)에서 6글자+ 추가 교체만 선별 차단.
//  (지원 브라우저의 beforeinput 리스너와 onChange 양쪽이 같은 규칙을 쓴다)
export const BLOCKED_INPUT_TYPES = [
  "insertFromPaste",
  "insertFromDrop",
  "insertFromYank",
  "insertFromDictation",
];
const BLOCKED_INPUT_TYPE = /paste|drop|yank|dictation/i;
const REPLACEMENT_TYPE = /replacement/i;
const COMPOSITION_TYPE = /composition/i;

/** inputType 이 차단 대상이면 reason("paste" | "drop" | "dictation"), 아니면 null. */
export function blockedInputReason(inputType) {
  const type = String(inputType || "");
  if (!BLOCKED_INPUT_TYPE.test(type)) return null;
  if (/drop/i.test(type)) return "drop";
  if (/dictation/i.test(type)) return "dictation";
  return "paste"; // paste · yank
}

/** next 가 prev 보다 늘어난 부분(접두·접미 공통분을 걷어낸 실제 추가 문자열). */
export function addedSegment(prev, next) {
  const a = String(prev ?? "");
  const b = String(next ?? "");
  if (b.length <= a.length) return "";
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start += 1;
  let endA = a.length - 1;
  let endB = b.length - 1;
  while (endA >= start && endB >= start && a[endA] === b[endB]) {
    endA -= 1;
    endB -= 1;
  }
  return b.slice(start, endB + 1);
}

/** next 가 prev 보다 늘어난 부분 중 공백을 뺀 글자 수(접두·접미 공통분을 걷어낸다). */
export function addedTextLength(prev, next) {
  return addedSegment(prev, next).replace(/\s+/g, "").length;
}

/** 한 이벤트에 추가된 문자열 안에 "단어 사이 공백"(비공백 문자 사이의 공백)이 있는지 — 두 단어 이상이 한꺼번에. */
export function hasInternalWordSpace(segment) {
  return /\S\s+\S/.test(String(segment ?? ""));
}

/**
 * 입력 이벤트를 추적하는 순수 가드. (DOM·React 와 분리 — 유닛 테스트 대상)
 * 반환: { ok: true } | { ok: false, reason: "paste" | "drop" | "dictation" | "replacement", added? }
 */
export function createTypingGuard(options = {}) {
  const clock = typeof options.now === "function" ? options.now : () => Date.now();
  let composing = false;
  let lastGoodValue = "";
  // 최근에 들어온 "글자 덩어리" 기록 — 받아쓰기 단어 스트림 판정용(창: DICTATION_CHUNK_WINDOW_MS).
  let recent = [];

  const pruneRecent = (t) => {
    recent = recent.filter((entry) => t - entry.t <= DICTATION_CHUNK_WINDOW_MS);
  };
  const clearRecent = () => {
    recent = [];
  };

  return {
    isComposing: () => composing,

    // 새 문제로 넘어갈 때 — 되돌릴 기준값·조합 상태를 초기화한다.
    reset(initialValue = "") {
      composing = false;
      lastGoodValue = String(initialValue ?? "");
      clearRecent();
    },

    // 어떤 키든 눌렀다(조합 확정 Enter 포함) — API 호환용.
    // 2026-12-25 IME 핫픽스: keydown 시각은 더 이상 차단 판정에 쓰지 않는다(모바일 한글 자판은 keydown 없이도 정상 입력).
    keyDown() {},

    compositionStart() {
      composing = true;
    },

    // 조합 확정. 한 번의 확정으로 공백 제외 8글자 이상이 들어오면 사람 손(자모 하나씩)으로는 불가능한 받아쓰기 버스트.
    // 정상 모바일 한글 자판의 음절 확정은 1~4글자 — 키 입력 유무·조합 시간과 무관하게 통과한다.
    compositionEnd(previousText, finalText) {
      composing = false;
      const added = addedTextLength(previousText, finalText);
      if (added >= DICTATION_COMPOSE_CHARS) {
        clearRecent();
        return { ok: false, reason: "dictation", added, rollbackTo: lastGoodValue };
      }
      lastGoodValue = String(finalText ?? "");
      return { ok: true };
    },

    // beforeinput 이벤트의 inputType 판정 — 이벤트를 preventDefault 로 막을 때 쓴다(상태는 바꾸지 않는다).
    // insertReplacementText 는 여기서 막지 않는다(모바일 한글 자판 정상 음절 확정·자동교정 — checkInput 에서 6글자+ 교체만 차단).
    checkBeforeInput(inputType) {
      const reason = blockedInputReason(inputType);
      if (!reason) return { ok: true };
      return { ok: false, reason, rollbackTo: lastGoodValue };
    },

    // paste/drop 이벤트 종류 판정.
    blockedEvent(kind) {
      const value = String(kind || "");
      if (/drop/i.test(value)) return { ok: false, reason: "drop", rollbackTo: lastGoodValue };
      if (/paste/i.test(value)) return { ok: false, reason: "paste", rollbackTo: lastGoodValue };
      return { ok: true };
    },

    // input 이벤트 (이전값 → 다음값).
    checkInput(prevValue, nextValue, { inputType = "", isComposing = false } = {}) {
      const type = String(inputType || "");
      const blockedReason = blockedInputReason(type);
      if (blockedReason) {
        clearRecent();
        return { ok: false, reason: blockedReason, rollbackTo: lastGoodValue };
      }
      const segment = addedSegment(prevValue, nextValue);
      const added = segment.replace(/\s+/g, "").length;
      if (added <= 0) {
        lastGoodValue = String(nextValue ?? "");
        return { ok: true };
      }
      // ③ insertReplacementText — 정상 한글 자판의 음절 확정·자동교정(1~5글자)은 통과.
      //    한 번에 6글자 이상을 추가로 바꿔 넣으면 치팅성 치환으로 차단.
      if (REPLACEMENT_TYPE.test(type) && !isComposing && added >= DICTATION_REPLACEMENT_CHARS) {
        clearRecent();
        return { ok: false, reason: "replacement", added, rollbackTo: lastGoodValue };
      }
      // ② 받아쓰기 버스트 — 한 이벤트에 공백 제외 8글자 이상이 한꺼번에 들어오면 차단.
      //    조합 중(update)·조합 확정·비조합 insertText 모두 같은 기준. keydown 유무·누적 글자 수로 막지 않는다.
      const limit = isComposing || composing || COMPOSITION_TYPE.test(type)
        ? DICTATION_COMPOSE_CHARS
        : DICTATION_BURST_CHARS;
      if (added >= limit) {
        clearRecent();
        return { ok: false, reason: "dictation", added, rollbackTo: lastGoodValue };
      }
      // ②-b (2026-12-29) 한 이벤트에 두 단어 이상(글자 사이 공백)을 꽂으면 받아쓰기.
      //    손 타자는 공백을 따로(별도 이벤트) 친다 — 비조합 insertText 받아쓰기 청크("오늘 날씨가", "I go")가 여기 걸린다.
      //    (조합 중 lag 로 생긴 " 앞 단어" 모양은 글자 사이 공백이 아니라 통과)
      const composingNow = isComposing || composing || COMPOSITION_TYPE.test(type);
      if (!composingNow && hasInternalWordSpace(segment) && added >= DICTATION_MULTIWORD_MIN_CHARS) {
        clearRecent();
        return { ok: false, reason: "dictation", added, rollbackTo: lastGoodValue };
      }
      // ②-c (2026-12-29) 단어 덩어리 스트림 — 짧은 창 안에 2글자+ 덩어리가 여러 번, 합계 10글자+ 쌓이는데
      //    한 글자씩(added 1) 조합 진행이 거의 없으면 받아쓰기. 정상 손 타자(한 글자씩 조합 update·keydown 타자)는 통과.
      const now = Number(clock()) || 0;
      pruneRecent(now);
      recent.push({ t: now, added });
      const chunks = recent.filter((entry) => entry.added >= 2);
      const chunkSum = chunks.reduce((sum, entry) => sum + entry.added, 0);
      const fineCount = recent.filter((entry) => entry.added === 1).length;
      if (
        chunks.length >= DICTATION_CHUNK_MIN_EVENTS &&
        chunkSum >= DICTATION_CHUNK_SUM_CHARS &&
        fineCount <= DICTATION_CHUNK_MAX_FINE
      ) {
        clearRecent();
        return { ok: false, reason: "dictation", added, rollbackTo: lastGoodValue };
      }
      lastGoodValue = String(nextValue ?? "");
      return { ok: true };
    },
  };
}

/**
 * input 요소에 네이티브 beforeinput 리스너를 붙인다(지원 브라우저: Chrome·Safari·Firefox·모바일 Chrome).
 * inputType 이 paste/drop/yank/dictation 이면 event.preventDefault() 로 글자가 들어오기 전에 막는다.
 * (2026-12-25 IME 핫픽스: insertReplacementText 는 모바일 한글 자판 정상 입력이라 여기서 막지 않는다)
 * (React 의 onBeforeInput 합성 이벤트는 inputType 을 주지 않아 네이티브 리스너를 쓴다)
 * 반환: 해제 함수. jsdom·구형 브라우저처럼 addEventListener 가 없으면 아무 일도 하지 않는다.
 */
export function bindBeforeInputGuard(element, guard, onBlocked) {
  if (!element || typeof element.addEventListener !== "function") return () => {};
  const handler = (event) => {
    const verdict = guard?.checkBeforeInput?.(event?.inputType || "");
    if (verdict && !verdict.ok) {
      event.preventDefault?.();
      onBlocked?.(verdict);
    }
  };
  element.addEventListener("beforeinput", handler);
  return () => element.removeEventListener("beforeinput", handler);
}

// ── ③ 타이핑 제한시간 종료 전 경고(15·10·5초) + 비프음 ──────────────────
export const TIMER_WARN_MARKS = [15, 10, 5];
export const TIMER_SOUND_KEY = "bl.typingTimerSound.v1";

export function timerWarnMark(timeLeft) {
  const value = Math.round(Number(timeLeft));
  return TIMER_WARN_MARKS.includes(value) ? value : 0;
}

export function readTimerSoundEnabled() {
  try {
    return localStorage.getItem(TIMER_SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

export function writeTimerSoundEnabled(enabled) {
  try {
    localStorage.setItem(TIMER_SOUND_KEY, enabled ? "on" : "off");
  } catch {
    /* 저장 실패는 이번 세션에만 영향 */
  }
}

let beepCtx = null;

function audioCtor() {
  if (typeof window === "undefined") return null;
  return window.AudioContext || window.webkitAudioContext || null;
}

/** 키 입력(사용자 제스처) 안에서 한 번 불러 두면 이후 비프음이 바로 울린다. */
export function unlockTimerSound() {
  const Ctor = audioCtor();
  if (!Ctor) return null;
  if (!beepCtx) {
    try {
      beepCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (beepCtx.state === "suspended") beepCtx.resume().catch(() => {});
  return beepCtx;
}

/** 짧은 비프음 — 사용자 토글이 꺼져 있으면 울리지 않는다. */
export function playTimerBeep(mark = 5) {
  if (!readTimerSoundEnabled()) return false;
  const audio = unlockTimerSound();
  if (!audio || audio.state !== "running") return false;
  // 🎵 타이머 비프음 동안 배경음악을 살짝 낮춘다(자동 덕킹)
  try { window.__bgm?.holdTts?.(700); } catch { /* 무시 */ }
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = "sine";
  osc.frequency.value = Number(mark) <= 5 ? 880 : 660;
  const t0 = audio.currentTime + 0.01;
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(0.28, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);
  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start(t0);
  osc.stop(t0 + 0.16);
  return true;
}
