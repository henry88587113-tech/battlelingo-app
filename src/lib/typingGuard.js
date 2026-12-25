/**
 * typingGuard.js — 타이핑 문항(타자 배틀 · 동사 활용 타이핑) 공통 규칙
 *
 *  ① 띄어쓰기 엄격 채점 (2026-12-23 주은 양 피드백)
 *     예전: 공백·문장부호를 전부 지워 띄어쓰기를 무시했다.
 *     지금: 앞뒤 공백 제거(trim) + 연속 공백 1칸 정리(replace(/\s+/g, ' '))만 하고
 *           단어 사이 띄어쓰기(와 문장부호)는 원문과 정확히 일치해야 정답.
 *
 *  ② 음성 입력(dictation)·붙여넣기(paste)/끌어놓기(drop)/자동완성 치환 감지·차단
 *     - OS 키보드 자체의 마이크 버튼은 웹에서 숨길 수 없다. 대신 음성 입력 특유의
 *       "한 번에 여러 글자가 급작스럽게 삽입되는 버스트(비조합 input)"와
 *       paste/drop 이벤트, inputType(insertFromPaste·insertFromDrop·insertReplacementText·
 *       insertFromYank·insertFromDictation) 기반 입력을 감지해 차단한다.
 *       2026-12-25: beforeinput(inputType) · insertReplacementText(자동완성·추천 치환)까지 차단 보강.
 *     - 절대 일반 타자를 막지 않는다: 한글 자모 IME 조합(compositionstart~end,
 *       insertCompositionText, 조합 중 input)과 빠른 키 입력(keydown 직후 input)은 통과.
 */

// ── ① 띄어쓰기 엄격 채점 ───────────────────────────────────────────────
export function normalizeTypingText(value) {
  return String(value ?? "")
    .normalize("NFC")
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
// 한 번의 비조합 입력으로 이만큼(공백 제외)이 들어오고, 직전 키 입력에서 조용했다면 → 받아쓰기 버스트.
export const DICTATION_BURST_CHARS = 5;
export const DICTATION_QUIET_MS = 120;
// 조합(composition)의 시작~끝이 이보다 짧은데 이만큼 들어왔다면 → 받아쓰기가 통째로 커밋된 것.
export const DICTATION_COMPOSE_MAX_MS = 300;
export const DICTATION_COMPOSE_CHARS = 8;
// 2026-12-24 (주은 양 피드백 #1): 모바일 음성 받아쓰기는 긴 문장을 한 번에 넣지 않고
// 2~4글자씩 잘게 넣거나(insertText), 조합(composition)으로 여러 글자를 한꺼번에 커밋한다.
//  · 키 입력 없이 2글자 이상이 한 번에 들어오면 그 자체를 받아쓰기로 차단한다.
//  · 조합 중에도 키 입력 없이 2글자 이상 늘어난 update 가 쌓여 5글자를 넘으면 차단한다.
//  · 정상 한글 IME(자모 하나씩 keydown → 조합 update 0~1글자)와 정상 영어 타자는 그대로 통과.
export const DICTATION_NO_KEY_MS = 180;
export const DICTATION_ACCUM_CHARS = 5;

// beforeinput·input 이벤트의 inputType 중 "입력 자체를 막아야 하는" 종류.
//  - insertFromPaste · insertFromDrop · insertFromYank · insertFromDictation: 붙여넣기·끌어놓기·음성 받아쓰기
//  - insertReplacementText: 자동완성·맞춤법·자판 추천이 단어를 통째로 바꿔 넣는 입력(치팅 최소화)
//  (지원 브라우저의 beforeinput 리스너와 onChange 양쪽이 같은 규칙을 쓴다)
export const BLOCKED_INPUT_TYPES = [
  "insertFromPaste",
  "insertFromDrop",
  "insertFromYank",
  "insertFromDictation",
  "insertReplacementText",
];
const BLOCKED_INPUT_TYPE = /paste|drop|yank|dictation|replacement/i;
const COMPOSITION_TYPE = /composition/i;

/** inputType 이 차단 대상이면 reason("paste" | "drop" | "dictation" | "replacement"), 아니면 null. */
export function blockedInputReason(inputType) {
  const type = String(inputType || "");
  if (!BLOCKED_INPUT_TYPE.test(type)) return null;
  if (/drop/i.test(type)) return "drop";
  if (/dictation/i.test(type)) return "dictation";
  if (/replacement/i.test(type)) return "replacement";
  return "paste"; // paste · yank
}

/** next 가 prev 보다 늘어난 부분 중 공백을 뺀 글자 수(접두·접미 공통분을 걷어낸다). */
export function addedTextLength(prev, next) {
  const a = String(prev ?? "");
  const b = String(next ?? "");
  if (b.length <= a.length) return 0;
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start += 1;
  let endA = a.length - 1;
  let endB = b.length - 1;
  while (endA >= start && endB >= start && a[endA] === b[endB]) {
    endA -= 1;
    endB -= 1;
  }
  return b.slice(start, endB + 1).replace(/\s+/g, "").length;
}

/**
 * 입력 이벤트를 추적하는 순수 가드. (DOM·React 와 분리 — 유닛 테스트 대상)
 * 반환: { ok: true } | { ok: false, reason: "paste" | "drop" | "dictation" | "replacement", added? }
 */
export function createTypingGuard({ now = () => Date.now() } = {}) {
  let composing = false;
  let compositionStartAt = 0;
  let lastKeyDownAt = -Infinity;
  let lastCompositionEndAt = -Infinity;
  let lastGoodValue = "";
  // 조합 세션 상태 — 키 입력이 있었는지(사람 손), 키 입력 없이 늘어난 글자 수.
  let compHuman = false;
  let compNoKeyAdded = 0;

  return {
    isComposing: () => composing,

    // 새 문제로 넘어갈 때 — 되돌릴 기준값·조합 상태를 초기화한다.
    reset(initialValue = "") {
      composing = false;
      compositionStartAt = 0;
      compHuman = false;
      compNoKeyAdded = 0;
      lastGoodValue = String(initialValue ?? "");
    },

    // 어떤 키든 눌렀다(조합 확정 Enter 포함) — 일반 타자 보호용 시각 기록.
    keyDown() {
      lastKeyDownAt = now();
      if (composing) compHuman = true;
    },

    compositionStart() {
      const t = now();
      composing = true;
      compositionStartAt = t;
      // 조합을 시작하기 직전(250ms 안)에 키를 눌렀으면 사람 손 조합이다.
      compHuman = t - lastKeyDownAt <= 250;
      compNoKeyAdded = 0;
    },

    // 조합 확정. 받아쓰기는 조합이 순식간에 통째로 커밋되거나, 키 입력 없이 여러 글자가 조합된다.
    compositionEnd(previousText, finalText) {
      const startedAt = compositionStartAt;
      composing = false;
      const t = now();
      lastCompositionEndAt = t;
      const added = addedTextLength(previousText, finalText);
      if (!compHuman) compNoKeyAdded += added;
      const duration = startedAt ? t - startedAt : Infinity;
      const totalAdded = compNoKeyAdded;
      // 2026-12-25 보강: 조합 시작~확정이 0.3초도 안 되는데 8글자 이상이 확정됐다 → 사람 손(자모 하나씩 keydown)으로는
      // 불가능한 받아쓰기 버스트. 직전에 키를 눌렀다는 이유(compHuman)만으로 통과시키지 않는다.
      const fastBurst = duration < DICTATION_COMPOSE_MAX_MS && added >= DICTATION_COMPOSE_CHARS;
      const flagged =
        fastBurst ||
        (!compHuman &&
          ((duration < DICTATION_COMPOSE_MAX_MS && totalAdded >= DICTATION_COMPOSE_CHARS) ||
            totalAdded >= DICTATION_ACCUM_CHARS));
      compHuman = false;
      compNoKeyAdded = 0;
      if (flagged) return { ok: false, reason: "dictation", added: totalAdded || added, rollbackTo: lastGoodValue };
      lastGoodValue = String(finalText ?? "");
      return { ok: true };
    },

    // beforeinput 이벤트의 inputType 판정 — 이벤트를 preventDefault 로 막을 때 쓴다(상태는 바꾸지 않는다).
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
        return { ok: false, reason: blockedReason, rollbackTo: lastGoodValue };
      }
      const added = addedTextLength(prevValue, nextValue);
      if (added <= 0) {
        lastGoodValue = String(nextValue ?? "");
        return { ok: true };
      }
      const t = now();
      const noRecentKey = t - lastKeyDownAt > DICTATION_NO_KEY_MS;
      // 한글 자모 IME 조합(조합 중 · 조합용 inputType) — 정상 조합은 절대로 막지 않는다.
      // 키 입력 없이 2글자 이상 늘어난 조합 update 가 쌓이면(받아쓰기가 조합으로 커밋) 차단.
      if (isComposing || composing || COMPOSITION_TYPE.test(type)) {
        // 2026-12-25 보강: 조합 시작 0.3초 안에 8글자 이상이 한 번에 들어온 update → 받아쓰기 버스트(키 입력 유무 무관).
        const fastBurst = added >= DICTATION_COMPOSE_CHARS && t - compositionStartAt < DICTATION_COMPOSE_MAX_MS;
        if (!compHuman && noRecentKey && added >= 2) {
          compNoKeyAdded += added;
        }
        if (fastBurst || (!compHuman && compNoKeyAdded >= DICTATION_ACCUM_CHARS)) {
          return {
            ok: false,
            reason: "dictation",
            added: fastBurst ? added : compNoKeyAdded,
            rollbackTo: lastGoodValue,
          };
        }
        lastGoodValue = String(nextValue ?? "");
        return { ok: true };
      }
      // 비조합 입력 — 키 입력 없이 2글자 이상이 한 번에 들어오면 받아쓰기·자판 추천·붙여넣기.
      // (정상 타자는 keydown 직후 1글자씩 들어오므로 절대 막지 않는다)
      if (noRecentKey && added >= 2) {
        return { ok: false, reason: "dictation", added, rollbackTo: lastGoodValue };
      }
      const quiet = t - lastKeyDownAt >= DICTATION_QUIET_MS && t - lastCompositionEndAt >= DICTATION_QUIET_MS;
      if (added >= DICTATION_BURST_CHARS && quiet) {
        return { ok: false, reason: "dictation", added, rollbackTo: lastGoodValue };
      }
      lastGoodValue = String(nextValue ?? "");
      return { ok: true };
    },
  };
}

/**
 * input 요소에 네이티브 beforeinput 리스너를 붙인다(지원 브라우저: Chrome·Safari·Firefox·모바일 Chrome).
 * inputType 이 paste/drop/replacement/yank/dictation 이면 event.preventDefault() 로 글자가 들어오기 전에 막는다.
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
