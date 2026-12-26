/**
 * kstTime.js — 현재 한국 시각(Asia/Seoul · UTC+9) 도우미 (2026-12-26)
 *
 * "오늘 무슨 요일이야?"에 AI가 날짜·요일을 모른다고 답하던 문제 수리.
 *  · kstPromptBlock() — AI 지시문 끝에 붙이는 [CURRENT TIME] 블록 (브라우저 Gemini 직접 호출 경로용.
 *    /api/tutor 를 쓰는 경로는 서버가 같은 블록을 직접 붙인다)
 *  · isDateQuestion() · buildDateReply() — 날짜·요일·시각 질문(오늘/내일/어제)은
 *    LLM 이 모두 실패해 내장 엔진/FAQ 로 떨어져도 로컬 규칙으로 정확히 답한다.
 *  · 기기 시간대와 무관하게 UTC+9 고정 오프셋으로 계산한다(한국은 서머타임 없음).
 */
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const KST_WD_KO = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
const KST_WD_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const KST_MON_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** 지금의 한국 시각(Asia/Seoul). offsetDays 로 내일(+1)/어제(-1) 계산. */
export function kstNow(nowMs = Date.now(), offsetDays = 0) {
  const base = typeof nowMs === 'number' ? nowMs : Date.now();
  const d = new Date(base + KST_OFFSET_MS + offsetDays * 86400000);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  const wd = d.getUTCDay();
  const hh = d.getUTCHours();
  const mi = d.getUTCMinutes();
  const h12 = hh % 12 || 12;
  return {
    y, m, day, wd, hh, mi,
    iso: `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    ko: `${y}년 ${m}월 ${day}일 ${KST_WD_KO[wd]}`,
    en: `${KST_WD_EN[wd]}, ${KST_MON_EN[m - 1]} ${day}, ${y}`,
    time_ko: `${hh < 12 ? '오전' : '오후'} ${h12}시 ${String(mi).padStart(2, '0')}분`,
    time_en: `${String(hh).padStart(2, '0')}:${String(mi).padStart(2, '0')}`,
  };
}

/** AI 시스템 지시문 끝에 붙이는 현재 한국 시각 블록 */
export function kstPromptBlock(nowMs = Date.now()) {
  const n = kstNow(nowMs);
  return [
    '[CURRENT TIME — 현재 한국 시각 · Asia/Seoul, UTC+9]',
    `오늘은 ${n.ko} (${n.iso}), 지금 시각은 ${n.time_ko} (${n.time_en} KST)입니다.`,
    `English: today is ${n.en} (${n.iso}), current time ${n.time_en} KST.`,
    `- When the learner asks today's date, what day of the week it is, the time, or tomorrow/yesterday/this week, answer with exactly this value, in the SAME language the learner used: 한국어 질문이면 '오늘은 ${n.ko}이에요', English question → 'Today is ${n.en}.'. For tomorrow/yesterday, count from this date. Never say you do not know the date and never guess a different weekday.`,
    '- If your task is to translate text (not to chat), just translate it — do not answer the date yourself.',
  ].join('\n');
}

const DATE_QUESTION_RES = [
  /(오늘|내일|어제|지금|모레)\s*(은|는|이)?\s*(무슨\s*(요일|날짜|날)|며칠|몇\s*(일|요일|시|월|날))/,
  /(무슨\s*요일(?!\s*(?:을|를)?\s*좋아)|요일이\s*(야|에요|예요|뭐)|며칠이(야|에요|예요)|오늘\s*날짜|날짜가\s*(뭐|몇)|지금\s*몇\s*시)/,
  /\b(what\s+day|which\s+day|what('|’)?s\s+(the\s+)?date|what\s+is\s+(the\s+)?date|today('|’)?s\s+date|what\s+time\s+is\s+it|what\s+date)\b/i,
];

/** "오늘 무슨 요일이야?" 같은 짧은 날짜·요일·시각 질문인지 */
export function isDateQuestion(text) {
  const s = String(text || '').trim();
  if (!s || s.length > 80) return false;
  return DATE_QUESTION_RES.some((re) => re.test(s));
}

/** 날짜·요일·시각 질문을 로컬 규칙으로 정확히 답한다 (ko / en). 아니면 '' */
export function buildDateReply(text, lang = 'ko', nowMs = Date.now()) {
  const s = String(text || '');
  let off = 0;
  if (/내일|tomorrow/i.test(s)) off = 1;
  else if (/어제|yesterday/i.test(s)) off = -1;
  const askTime = /(몇\s*시|몇시|what\s+time|지금.*시)/i.test(s);
  const n = kstNow(nowMs, off);
  if (String(lang).toLowerCase() === 'en') {
    const label = off === 1 ? 'Tomorrow is' : off === -1 ? 'Yesterday was' : 'Today is';
    return `${label} ${n.en} (Korea time).${askTime ? ` It's ${n.time_en} (Korea time).` : ''}`;
  }
  const label = off === 1 ? '내일은' : off === -1 ? '어제는' : '오늘은';
  return `${label} ${n.ko}이에요.${askTime ? ` 지금 시간은 ${n.time_ko}이에요.` : ''}`;
}
