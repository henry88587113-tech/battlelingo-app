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
// ── 2026-12-30 (R16-1 P0②) 🎤 자모 무전이 완성형 음절 스트림 — Gboard 1글자 90ms 스트림까지 차단 ──
// 정상 한글 자판(두벌식·천지인·Gboard·삼성·iOS)은 조합 중 반드시 자모 중간 단계(호환 자모 "ㄱ"·"ㅇ"·
// "ㆍ" 또는 종성 이동 "온"→"오느")를 거친다. 반면 음성 받아쓰기는 완성형 음절(가~힣)만 연달아 꽂는다:
//   · Gboard 1글자 90ms: "오"→"오늘"→"오늘 "→"오늘 날"→… (자모 단계 0, 단어 사이 공백 포함)
//   · 800ms 단어 덩어리: "오늘"→"오늘 날씨가"→… (한 번에 3글자+ 추가)
// 규칙(강): 자모 전이 없이 완성형 음절이 연속 4개 이상 추가 AND (공백 포함 OR 한 이벤트 3글자+ 추가) → 차단.
// 규칙(약·섀도우): 연속 4개 이상이지만 공백도 3글자+ 덩어리도 없는 2글자 스트림 — 차단하지 않고 로그만.
// 2026-12-31 (뮤즈 재검수 #3): 받아쓰기 차단이 한 번 나면 그 스트림이 이어지는 동안(기본 4초)은
// 자모 없는 완성형 음절이 한 글자만 늘어도 이어서 차단한다 — 차단 뒤 다음 덩어리가 앞 찌꺼기 위에 쌓여
// "방이 조 추워서 문을 닫어요." 같은 반쪽 문장이 남던 문제를 막는다.
export const DICTATION_STREAK_MS = 4000;
export const DICTATION_SYLLABLE_RUN_MIN = 4;     // 자모 전이 없이 연속으로 쌓인 완성형 음절 수
export const DICTATION_SYLLABLE_CHUNK_MIN = 3;   // 한 이벤트에 3글자+ 덩어리(강한 신호)
export const SYLLABLE_STREAM_SHADOW_CODE = "dictation_syllable_stream_shadow";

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

/** 완성형 한글 음절(가–힣)인가 — 자모 낱자(ㄱ·ㅏ·ㆍ)는 아니다. */
export function isCompleteHangulSyllable(ch) {
  const code = String(ch ?? "").codePointAt(0) || 0;
  return code >= 0xac00 && code <= 0xd7a3;
}

/** 호환 자모(U+3130–318F)·현대 자모(U+1100–11FF)·확장 자모 낱자인가 — 정상 한글 조합의 중간 단계. */
export function isHangulJamoChar(ch) {
  const code = String(ch ?? "").codePointAt(0) || 0;
  return (
    (code >= 0x3130 && code <= 0x318f) ||
    (code >= 0x1100 && code <= 0x11ff) ||
    (code >= 0xa960 && code <= 0xa97f) ||
    (code >= 0xd7b0 && code <= 0xd7ff)
  );
}

/** 추가된 문자열 하나를 분해: 완성형 음절 수 · 자모 낱자 수 · 공백 포함 · 기타 문자 수. */
export function analyzeHangulSegment(segment) {
  let syllables = 0;
  let jamo = 0;
  let other = 0;
  let space = false;
  for (const ch of String(segment ?? "")) {
    if (/\s/.test(ch)) {
      space = true;
      continue;
    }
    if (isHangulJamoChar(ch)) jamo += 1;
    else if (isCompleteHangulSyllable(ch)) syllables += 1;
    else other += 1;
  }
  return { syllables, jamo, other, space };
}

// 섀도우 진단용 inputType 약어(로그 크기 절약 — 글자 내용은 절대 넣지 않는다).
const TYPE_ABBR = {
  insertCompositionText: "iComp",
  insertComposition: "iComp",
  insertFromComposition: "fromComp",
  insertText: "iText",
  insertReplacementText: "repl",
  deleteContentBackward: "del",
  deleteContentForward: "delF",
  deleteByCut: "delCut",
  insertLineBreak: "enter",
};
const abbrType = (type) => TYPE_ABBR[type] || (type ? String(type).slice(0, 10) : "?");

/**
 * 입력 이벤트를 추적하는 순수 가드. (DOM·React 와 분리 — 유닛 테스트 대상)
 * 반환: { ok: true, shadow? } | { ok: false, reason: "paste" | "drop" | "dictation" | "replacement", added?, rule? }
 *
 * options.syllableStreamMode:
 *   "block"(기본): 자모 무전이 완성형 음절 스트림(강)을 차단 — 정상 두벌식/천지인 조합 오탐 0건 시뮬레이션 통과 후 켬.
 *   "shadow": 같은 패턴을 차단하지 않고 shadow 코드만 돌려준다(관찰용).
 */
export function createTypingGuard(options = {}) {
  const clock = typeof options.now === "function" ? options.now : () => Date.now();
  const syllableStreamMode = options.syllableStreamMode === "shadow" ? "shadow" : "block";
  let composing = false;
  let lastGoodValue = "";
  // 2026-12-30 (R16-1 P0②): compositionStart 시점의 값 스냅샷 — compositionEnd 는 직전 값이 아니라
  // 이 스냅샷과 비교해 "이번 조합 전체"에서 늘어난 글자 수를 센다(1글자씩 자라는 받아쓰기 스트림 대비).
  let composingBaseline = null;
  // 이번 조합에서 자모 낱자 중간 단계(ㄱ·ㅇ·ㆍ 등)가 한 번이라도 있었는지 — 정상 한글 자판의 표식.
  let compositionHadJamo = false;
  // 최근에 들어온 "글자 덩어리" 기록 — 받아쓰기 단어 스트림 판정용(창: DICTATION_CHUNK_WINDOW_MS).
  let recent = [];
  // 2026-12-31 (뮤즈 재검수 #3): 받아쓰기 차단 뒤 이어지는 스트림 — { until, anchor }.
  //   until 까지 자모 없는 음절이 들어오면 같은 스트림으로 보고 anchor 로 되돌린다.
  let dictationStreak = { until: 0, anchor: null };
  // 자모 무전이 완성형 음절 스트림 추적 상태. events = 이 스트림에 들어온 입력 이벤트 수.
  // anchor = 이 스트림이 시작되기 직전 입력창의 값(2026-12-31) — 차단 시 여기로 되돌려야
  // 받아쓰기 앞 덩어리("방이 ")가 남아 "방이 추워서 닫아요." 같은 찌꺼기가 쌓이지 않는다.
  let syllableRun = { count: 0, hasSpace: false, maxChunk: 0, events: 0, weakReported: false, anchor: null };
  // 2026-12-30 (R16-1 P0② + 실기기 섀도우 진단): 이벤트 흐름 요약(글자 내용은 저장하지 않는다 —
  // inputType·isComposing·늘어난 글자 수·자모/음절 여부만). 입력창에 들어온 텍스트는 절대 남기지 않는다.
  const eventLog = [];
  const stats = { events: 0, jamoEvents: 0, syllableEvents: 0, maxRun: 0, blocked: 0, shadow: 0 };
  const T = (entry) => {
    eventLog.push(entry);
    if (eventLog.length > 24) eventLog.shift();
  };

  const pruneRecent = (t) => {
    recent = recent.filter((entry) => t - entry.t <= DICTATION_CHUNK_WINDOW_MS);
  };
  const clearRecent = () => {
    recent = [];
  };
  const resetSyllableRun = () => {
    if (syllableRun.count > stats.maxRun) stats.maxRun = syllableRun.count;
    syllableRun = { count: 0, hasSpace: false, maxChunk: 0, events: 0, weakReported: false, anchor: null };
  };
  // 받아쓰기 스트림 차단 시 되돌릴 값 — 스트림 앵커(스트림 시작 전 값)가 있으면 그 값, 없으면 마지막 정상 값.
  // (2026-12-31 뮤즈 재검수 #3: 덩어리 스트림 뒤 차단이 lastGoodValue 로 되돌아가 앞 덩어리가 찌꺼기로 남던 문제)
  const dictationAnchor = () =>
    syllableRun.count > 0 && syllableRun.anchor != null ? syllableRun.anchor : rollbackValue();
  const traceSummary = () => {
    const seq = eventLog.length > 14
      ? [...eventLog.slice(0, 5), "…", ...eventLog.slice(-8)].join(" > ")
      : eventLog.join(" > ");
    return `ev=${stats.events} jamo=${stats.jamoEvents} syl=${stats.syllableEvents} maxRun=${stats.maxRun} blk=${stats.blocked} shd=${stats.shadow} | ${seq}`.slice(0, 360);
  };
  // 조합 중 차단/롤백 기준: 조합이 시작되기 전 값(조합 중이 아니면 마지막 정상 값).
  const rollbackValue = () =>
    composing && composingBaseline != null ? composingBaseline : lastGoodValue;

  return {
    isComposing: () => composing,
    syllableRun: () => ({ ...syllableRun }),
    // 섀도우 진단용 — 이벤트 순서 요약(글자 내용 없음)과 통계.
    traceSummary,
    traceStats: () => ({ ...stats }),
    resetTrace() {
      eventLog.length = 0;
      stats.events = 0;
      stats.jamoEvents = 0;
      stats.syllableEvents = 0;
      stats.maxRun = 0;
      stats.blocked = 0;
      stats.shadow = 0;
    },

    // 새 문제로 넘어갈 때 — 되돌릴 기준값·조합 상태를 초기화한다.
    reset(initialValue = "") {
      composing = false;
      composingBaseline = null;
      compositionHadJamo = false;
      lastGoodValue = String(initialValue ?? "");
      dictationStreak = { until: 0, anchor: null };
      clearRecent();
      resetSyllableRun();
      eventLog.length = 0;
      stats.events = 0;
      stats.jamoEvents = 0;
      stats.syllableEvents = 0;
      stats.maxRun = 0;
      stats.blocked = 0;
      stats.shadow = 0;
    },

    // 어떤 키든 눌렀다(조합 확정 Enter 포함) — API 호환용.
    // 2026-12-25 IME 핫픽스: keydown 시각은 더 이상 차단 판정에 쓰지 않는다(모바일 한글 자판은 keydown 없이도 정상 입력).
    keyDown() {},

    // value: 조합 시작 순간 입력창의 값(스냅샷). 없으면 마지막 정상 값으로 대체(테스트 호환).
    compositionStart(value) {
      composing = true;
      composingBaseline = value != null ? String(value ?? "") : String(lastGoodValue ?? "");
      compositionHadJamo = false;
      resetSyllableRun();
    },

    // 조합 확정. 2026-12-30: 직전 value(previousText)가 아니라 compositionStart 스냅샷 기준으로
    // 늘어난 글자 수를 센다 — 1글자씩 자라는 받아쓰기 스트림은 마지막 확정에서 전체 문장이 드러난다.
    compositionEnd(previousText, finalText) {
      composing = false;
      const baseline = composingBaseline != null ? composingBaseline : previousText;
      const rollback = composingBaseline != null ? composingBaseline : lastGoodValue;
      const hadJamo = compositionHadJamo;
      composingBaseline = null;
      compositionHadJamo = false;
      const fromPrev = addedTextLength(previousText, finalText);
      const fromBaseline = addedTextLength(baseline, finalText);
      const ana = analyzeHangulSegment(addedSegment(baseline, finalText));
      // 2026-12-30: 받아쓰기 스트림은 이번 조합에서 자모 전이가 없고 완성형 음절만 8개+ 늘어난다 →
      // 기준점은 compositionStart 스냅샷. 정상 한글 자판은 자모 중간 단계(hadJamo)가 있으므로
      // 직전 값 대비 증가분으로 본다(한 조합이 문장 전체인 Gboard 한글 조합 오탐 방지).
      // 베트남어 Telex·영어처럼 한글 완성형 음절이 아닌 조합은 이 규칙에서 빠진다(오탐 0).
      const hangulStreamBurst =
        !hadJamo && ana.other === 0 && ana.jamo === 0 && ana.syllables >= DICTATION_COMPOSE_CHARS;
      const added = hadJamo ? fromPrev : Math.max(fromPrev, hangulStreamBurst ? fromBaseline : fromPrev);
      resetSyllableRun();
      stats.events += 1;
      if (added >= DICTATION_COMPOSE_CHARS) {
        clearRecent();
        stats.blocked += 1;
        T(`end${hadJamo ? "j" : ""}:+${added}!comp`);
        dictationStreak = { until: (Number(clock()) || 0) + DICTATION_STREAK_MS, anchor: rollback };
        lastGoodValue = String(rollback ?? "");
        return {
          ok: false,
          reason: "dictation",
          added,
          rollbackTo: rollback,
          rule: hangulStreamBurst ? "composition-baseline-burst" : "composition-final-burst",
        };
      }
      T(`end${hadJamo ? "j" : ""}:+${added}`);
      lastGoodValue = String(finalText ?? "");
      return { ok: true };
    },

    // beforeinput 이벤트의 inputType 판정 — 이벤트를 preventDefault 로 막을 때 쓴다(상태는 바꾸지 않는다).
    // insertReplacementText 는 여기서 막지 않는다(모바일 한글 자판 정상 음절 확정·자동교정 — checkInput 에서 6글자+ 교체만 차단).
    checkBeforeInput(inputType) {
      const reason = blockedInputReason(inputType);
      if (!reason) return { ok: true };
      return { ok: false, reason, rollbackTo: rollbackValue() };
    },

    // paste/drop 이벤트 종류 판정.
    blockedEvent(kind) {
      const value = String(kind || "");
      if (/drop/i.test(value)) return { ok: false, reason: "drop", rollbackTo: rollbackValue() };
      if (/paste/i.test(value)) return { ok: false, reason: "paste", rollbackTo: rollbackValue() };
      return { ok: true };
    },

    // input 이벤트 (이전값 → 다음값).
    checkInput(prevValue, nextValue, { inputType = "", isComposing = false } = {}) {
      const type = String(inputType || "");
      const blockedReason = blockedInputReason(type);
      if (blockedReason) {
        const rollback = rollbackValue();
        clearRecent();
        resetSyllableRun();
        stats.blocked += 1;
        T(`${abbrType(type)}:!${blockedReason}`);
        lastGoodValue = rollback; // 차단 = 입력창이 되돌아간 값 — 낡은 lastGoodValue 가 다음 이벤트 계산을 흔들지 않게
        return { ok: false, reason: blockedReason, rollbackTo: rollback };
      }
      // 2026-12-30 (R16-1 P0②): 추가분 기준값 — 직전 인자 prevValue(React 값)는 한 박자 늦을 수 있고
      // 가드의 lastGoodValue 는 더 앞서 있을 수 있다. nextValue 의 "접두"인 쪽 중 더 긴 것을 쓴다
      // (값 지연 때문에 이미 센 음절이 다시 세지지 않게). 예전처럼 접두가 아니면 prevValue 로 잰다.
      const prevStr = String(prevValue ?? "");
      const lastStr = String(lastGoodValue ?? "");
      const nextStr = String(nextValue ?? "");
      const prevIsPrefix = nextStr.startsWith(prevStr);
      const lastIsPrefix = nextStr.startsWith(lastStr);
      const baseValue = prevIsPrefix && lastIsPrefix
        ? (prevStr.length >= lastStr.length ? prevStr : lastStr)
        : lastIsPrefix ? lastStr : prevStr;
      // nextValue 가 마지막으로 받아들인 값(lastGoodValue)을 이어받지 않으면(교체·되돌림 등) 스트림을 새로 센다.
      if (lastStr && !lastIsPrefix) resetSyllableRun();
      const segment = addedSegment(baseValue, nextValue);
      const added = segment.replace(/\s+/g, "").length;
      // 2026-12-31 (뮤즈 재검수 #3): 시각은 여기서 한 번만 읽는다(아래 스트림 규칙들이 같은 now 를 쓴다).
      const now = Number(clock()) || 0;
      if (added <= 0) {
        // 2026-12-30 (P0②): 공백만 늘어난 이벤트 — 받아쓰기 스트림의 "단어 사이 공백"을 기록한다.
        // (삭제·교체처럼 아무것도 늘지 않은 이벤트는 스트림을 끊는다.)
        if (segment.length === 0) {
          resetSyllableRun();
          dictationStreak = { until: 0, anchor: null }; // 삭제 = 사람 손 — 받아쓰기 스트림 종료
        } else if (/^\s+$/.test(segment)) {
          // 공백만 추가 — 받아쓰기 스트림(차단 뒤 4초) 중이면 공백도 이어서 막는다(마지막 "요." 같은 찌꺼기 방지).
          if (dictationStreak.until > 0 && now <= dictationStreak.until) {
            const anchor = dictationStreak.anchor != null ? dictationStreak.anchor : rollbackValue();
            dictationStreak = { until: now + DICTATION_STREAK_MS, anchor };
            lastGoodValue = anchor;
            stats.blocked += 1;
            T(`${abbrType(type)}${isComposing ? "*" : ""}: _!streak`);
            return { ok: false, reason: "dictation", added: 0, rollbackTo: anchor, rule: "dictation-streak" };
          }
          if (syllableRun.count > 0) {
            syllableRun.hasSpace = true;
            syllableRun.events += 1;
          }
          T(`${abbrType(type)}${isComposing ? "*" : ""}:_`);
        } else if (dictationStreak.until > 0 && now <= dictationStreak.until) {
          // 문장부호 등 비공백 글자만 추가된 이벤트("." 등)도 차단 뒤 스트림이면 되돌린다.
          const anchor = dictationStreak.anchor != null ? dictationStreak.anchor : rollbackValue();
          dictationStreak = { until: now + DICTATION_STREAK_MS, anchor };
          lastGoodValue = anchor;
          stats.blocked += 1;
          T(`${abbrType(type)}${isComposing ? "*" : ""}:+0!streak`);
          return { ok: false, reason: "dictation", added: 0, rollbackTo: anchor, rule: "dictation-streak" };
        }
        lastGoodValue = String(nextValue ?? "");
        return { ok: true };
      }
      // ③ insertReplacementText — 정상 한글 자판의 음절 확정·자동교정(1~5글자)은 통과.
      //    한 번에 6글자 이상을 추가로 바꿔 넣으면 치팅성 치환으로 차단.
      if (REPLACEMENT_TYPE.test(type) && !isComposing && added >= DICTATION_REPLACEMENT_CHARS) {
        clearRecent();
        resetSyllableRun();
        stats.events += 1;
        stats.blocked += 1;
        T(`${abbrType(type)}:+${added}!repl`);
        const replRollback = rollbackValue();
        lastGoodValue = replRollback;
        return { ok: false, reason: "replacement", added, rollbackTo: replRollback };
      }
      // ② 받아쓰기 버스트 — 한 이벤트에 공백 제외 8글자 이상이 한꺼번에 들어오면 차단.
      //    조합 중(update)·조합 확정·비조합 insertText 모두 같은 기준. keydown 유무·누적 글자 수로 막지 않는다.
      const limit = isComposing || composing || COMPOSITION_TYPE.test(type)
        ? DICTATION_COMPOSE_CHARS
        : DICTATION_BURST_CHARS;
      if (added >= limit) {
        const burstRollback = rollbackValue();
        clearRecent();
        resetSyllableRun();
        stats.events += 1;
        stats.blocked += 1;
        T(`${abbrType(type)}${isComposing ? "*" : ""}:+${added}!burst`);
        dictationStreak = { until: (Number(clock()) || 0) + DICTATION_STREAK_MS, anchor: burstRollback };
        lastGoodValue = burstRollback;
        return { ok: false, reason: "dictation", added, rollbackTo: burstRollback, rule: "burst" };
      }
      // ②-b (2026-12-29) 한 이벤트에 두 단어 이상(글자 사이 공백)을 꽂으면 받아쓰기.
      //    손 타자는 공백을 따로(별도 이벤트) 친다 — 비조합 insertText 받아쓰기 청크("오늘 날씨가", "I go")가 여기 걸린다.
      //    (조합 중 lag 로 생긴 " 앞 단어" 모양은 글자 사이 공백이 아니라 통과)
      const composingNow = isComposing || composing || COMPOSITION_TYPE.test(type);
      if (!composingNow && hasInternalWordSpace(segment) && added >= DICTATION_MULTIWORD_MIN_CHARS) {
        const multiRollback = dictationAnchor(); // resetSyllableRun() 전에 앵커를 읽는다
        clearRecent();
        resetSyllableRun();
        stats.events += 1;
        stats.blocked += 1;
        T(`${abbrType(type)}:+${added}!multi`);
        dictationStreak = { until: (Number(clock()) || 0) + DICTATION_STREAK_MS, anchor: multiRollback };
        lastGoodValue = multiRollback;
        return { ok: false, reason: "dictation", added, rollbackTo: multiRollback, rule: "multiword" };
      }
      // ②-c (2026-12-29) 단어 덩어리 스트림 — 짧은 창 안에 2글자+ 덩어리가 여러 번, 합계 10글자+ 쌓이는데
      //    한 글자씩(added 1) 조합 진행이 거의 없으면 받아쓰기. 정상 손 타자(한 글자씩 조합 update·keydown 타자)는 통과.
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
        const chunkRollback = dictationAnchor();
        clearRecent();
        resetSyllableRun();
        stats.events += 1;
        stats.blocked += 1;
        T(`${abbrType(type)}${isComposing ? "*" : ""}:+${added}!chunk`);
        dictationStreak = { until: now + DICTATION_STREAK_MS, anchor: chunkRollback };
        lastGoodValue = chunkRollback;
        return { ok: false, reason: "dictation", added, rollbackTo: chunkRollback, rule: "chunk-stream" };
      }
      // 2026-12-30 (R16-1 P0②) ②-d 자모 무전이 완성형 음절 스트림 — 조합 중(Board·삼성·iOS)과
      //    비조합 insertText(iOS Safari/Chrome 받아쓰기 · compositionend 가 아예 없는 패턴) 모두에 적용한다.
      //    정상 한글 자판은 자모 낱자(ㄱ·ㅇ·ㆍ)나 종성 이동("온"→"오느")을 거친다 → 그런 이벤트가 오면 스트림 리셋.
      //    받아쓰기는 완성형 음절만 연달아 추가한다: 연속 4개+ AND (공백 포함 OR 한 이벤트 3글자+ 추가) → 차단.
      //    단, 비조합 이벤트 하나만으로(단어 확정 한 번) 4개+ 가 꽂히는 경우는 12/25 IME 핫픽스 보호를 위해
      //    차단하지 않고 섀도우로만 남긴다(이벤트가 2개 이상 쌓인 스트림부터 차단).
      let shadow = "";
      const ana = analyzeHangulSegment(segment);
      // 2026-12-31 (뮤즈 재검수 #3): 방금 받아쓰기로 차단된 스트림이 이어지는 중 — 자모 없는 완성형 음절이
      // 또 들어오면 규칙(4음절·공백)을 기다리지 않고 같은 앵커로 되돌린다. 사람 손(자모 있음·삭제·영문)은 통과/해제.
      const punctuationOnly =
        ana.syllables === 0 && ana.jamo === 0 && ana.other > 0 && /^[\p{P}\p{S}\s]+$/u.test(String(segment || ""));
      if (
        dictationStreak.until > 0 &&
        now <= dictationStreak.until &&
        ana.jamo === 0 &&
        (ana.syllables >= 1 || punctuationOnly) &&
        !REPLACEMENT_TYPE.test(type)
      ) {
        stats.events += 1;
        if (ana.syllables > 0) stats.syllableEvents += ana.syllables;
        stats.blocked += 1;
        T(`${abbrType(type)}${isComposing ? "*" : ""}:+${added}!streak`);
        resetSyllableRun();
        const anchor = dictationStreak.anchor != null ? dictationStreak.anchor : rollbackValue();
        dictationStreak = { until: now + DICTATION_STREAK_MS, anchor };
        lastGoodValue = anchor;
        return { ok: false, reason: "dictation", added, rollbackTo: anchor, rule: "dictation-streak" };
      }
      if (ana.jamo > 0 && composingNow) compositionHadJamo = true;
      stats.events += 1;
      if (ana.jamo > 0) stats.jamoEvents += 1;
      if (ana.syllables > 0) stats.syllableEvents += ana.syllables;
      const tag = `${abbrType(type)}${isComposing ? "*" : ""}:+${added}${ana.jamo ? "j" : ""}${ana.space ? "_" : ""}`;
      // 2026-12-31 (뮤즈 재검수 #3): 문장부호(ana.other)는 자모가 아니다 — 받아쓰기 마지막 덩어리("닫아요.")의
      // 마침표 때문에 스트림이 리셋되어 찌꺼기가 남던 문제. 자모(jamo)가 있을 때만 끊고, 음절이 0일 때만 끊는다.
      if (ana.jamo > 0 || ana.syllables === 0) {
        resetSyllableRun();
        dictationStreak = { until: 0, anchor: null }; // 자모·영문·문장부호만 = 사람 손 → 스트림 종료
        T(tag);
      } else {
        // 2026-12-31 (뮤즈 재검수 #3): 스트림 첫 음절이 들어온 순간의 값(그 음절 앞부분)을 앵커로 저장.
        if (syllableRun.count === 0) {
          syllableRun.anchor = segment && nextStr.endsWith(segment)
            ? nextStr.slice(0, nextStr.length - segment.length)
            : baseValue;
        }
        syllableRun.count += ana.syllables;
        if (ana.space) syllableRun.hasSpace = true;
        if (ana.syllables > syllableRun.maxChunk) syllableRun.maxChunk = ana.syllables;
        syllableRun.events += 1;
        const pattern =
          syllableRun.count >= DICTATION_SYLLABLE_RUN_MIN &&
          (syllableRun.hasSpace || syllableRun.maxChunk >= DICTATION_SYLLABLE_CHUNK_MIN);
        // 비조합 단일 이벤트(단어 확정 한 번)는 차단하지 않는다 — 스트림(2이벤트+)부터 차단.
        const strong = pattern && (composingNow || syllableRun.events >= 2);
        if (strong) {
          if (syllableStreamMode === "shadow") {
            shadow = SYLLABLE_STREAM_SHADOW_CODE;
            stats.shadow += 1;
            syllableRun.weakReported = true;
            T(`${tag}!shadow`);
          } else {
            // 2026-12-31: 통째로 앵커(=스트림 시작 전 값)로 되돌린다 — lastGoodValue 는 이미 앞 덩어리를 먹은 뒤다.
            const anchor = syllableRun.anchor != null ? syllableRun.anchor : rollbackValue();
            clearRecent();
            stats.blocked += 1;
            T(`${tag}!sylstream`);
            resetSyllableRun();
            dictationStreak = { until: now + DICTATION_STREAK_MS, anchor };
            lastGoodValue = anchor;
            return {
              ok: false,
              reason: "dictation",
              added,
              rollbackTo: anchor,
              rule: "jamo-free-syllable-stream",
            };
          }
        } else if (pattern || (syllableRun.count >= DICTATION_SYLLABLE_RUN_MIN && !syllableRun.weakReported)) {
          // 약한 모서리(비조합 단일 덩어리 · 공백·3글자+ 없는 2글자 스트림) — 차단하지 않고 섀도우 로그만.
          if (!syllableRun.weakReported) {
            syllableRun.weakReported = true;
            shadow = SYLLABLE_STREAM_SHADOW_CODE;
            stats.shadow += 1;
            T(`${tag}!shadow`);
          } else {
            T(tag);
          }
        } else {
          T(tag);
        }
      }
      lastGoodValue = String(nextValue ?? "");
      return shadow ? { ok: true, shadow } : { ok: true };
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
