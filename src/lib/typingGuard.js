/**
 * typingGuard.js — 타이핑 문항(타자 배틀 · 동사 활용 타이핑) 공통 규칙
 *
 *  ① 띄어쓰기 엄격 채점 (2026-12-23 주은 양 피드백)
 *     예전: 공백·문장부호를 전부 지워 띄어쓰기를 무시했다.
 *     지금: 앞뒤 공백 제거(trim) + 연속 공백 1칸 정리(replace(/\s+/g, ' '))만 하고
 *           단어 사이 띄어쓰기(와 문장부호)는 원문과 정확히 일치해야 정답.
 *
 *  ② 음성 입력(dictation)·붙여넣기(paste)/끌어놓기(drop) 감지·차단
 *     - OS 키보드 자체의 마이크 버튼은 웹에서 숨길 수 없다. 대신 음성 입력 특유의
 *       "한 번에 여러 글자가 급작스럽게 삽입되는 버스트(비조합 input)"와
 *       paste/drop 이벤트를 감지해 차단한다.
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

const PASTE_OR_DROP = /paste|drop|yank/i;
const COMPOSITION_TYPE = /composition/i;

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
 * 반환: { ok: true } | { ok: false, reason: "paste" | "drop" | "dictation", added? }
 */
export function createTypingGuard({ now = () => Date.now() } = {}) {
  let composing = false;
  let compositionStartAt = 0;
  let lastKeyDownAt = -Infinity;
  let lastCompositionEndAt = -Infinity;

  return {
    isComposing: () => composing,

    // 어떤 키든 눌렀다(조합 확정 Enter 포함) — 일반 타자 보호용 시각 기록.
    keyDown() {
      lastKeyDownAt = now();
    },

    compositionStart() {
      composing = true;
      compositionStartAt = now();
    },

    // 조합 확정. 받아쓰기는 조합이 순식간에 통째로 커밋된다 — 사람 손으로 8글자 조합은 이렇게 빠를 수 없다.
    compositionEnd(previousText, finalText) {
      const startedAt = compositionStartAt;
      composing = false;
      const t = now();
      lastCompositionEndAt = t;
      const added = addedTextLength(previousText, finalText);
      if (startedAt && t - startedAt < DICTATION_COMPOSE_MAX_MS && added >= DICTATION_COMPOSE_CHARS) {
        return { ok: false, reason: "dictation", added };
      }
      return { ok: true };
    },

    // paste/drop 이벤트 종류 판정.
    blockedEvent(kind) {
      const value = String(kind || "");
      if (/drop/i.test(value)) return { ok: false, reason: "drop" };
      if (/paste/i.test(value)) return { ok: false, reason: "paste" };
      return { ok: true };
    },

    // input 이벤트 (이전값 → 다음값).
    checkInput(prevValue, nextValue, { inputType = "", isComposing = false } = {}) {
      const type = String(inputType || "");
      if (PASTE_OR_DROP.test(type)) {
        return { ok: false, reason: /drop/i.test(type) ? "drop" : "paste" };
      }
      const added = addedTextLength(prevValue, nextValue);
      if (added <= 0) return { ok: true };
      // 한글 자모 IME 조합(조합 중 · 조합용 inputType)과 일반 타자는 절대 막지 않는다.
      if (isComposing || composing || COMPOSITION_TYPE.test(type)) return { ok: true };
      const t = now();
      const quiet = t - lastKeyDownAt >= DICTATION_QUIET_MS && t - lastCompositionEndAt >= DICTATION_QUIET_MS;
      if (added >= DICTATION_BURST_CHARS && quiet) {
        return { ok: false, reason: "dictation", added };
      }
      return { ok: true };
    },
  };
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
