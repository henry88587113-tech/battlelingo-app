/**
 * aiHelpWidget.js — 💬 AI 안내 도우미 v3 (4개 사이트 공용 엔진)
 *
 * 영고 · 말문클릭 · 배틀링고 · 플레이온에 같은 파일로 들어간다. 엔진을 고칠 때는 저장소들에 함께 반영한다.
 * 사이트별 지식·링크·질문 칩은 같은 폴더의 `aiHelpSite.js` 에 있다.
 *
 * v3 에서 달라진 점 (2026-12-17)
 *  · **실시간 티키타카 상담**: 무료 LLM(younggo-voice-api /api/tutor, tier:free)을 **먼저** 부르고
 *    최근 대화 6개를 함께 보내 "그럼 학생은요?" 같은 되물음에도 앞 맥락을 이어서 답한다.
 *  · **1~2초**: 2.2초 안에 답이 오면 그대로 보여 주고, 넘기면 기다리게 하지 않고
 *    사이트 매뉴얼(내장 FAQ + 메뉴 지도)로 즉시 답한다. 화면은 절대 멈추지 않는다.
 *  · **"정보 없음" 금지**: LLM 이 "제공된 정보에 없습니다" 같은 회피 답을 하면 그 답은 버리고
 *    매뉴얼 답 + 실제 메뉴 바로가기로 바꿔 준다.
 *  · **지어내기 차단**: 지시문에 FACT SHEET(사실)·MENU MAP(실제 메뉴 id)만 주고,
 *    링크는 그 id 중에서만 고르게 하며 모르는 id·주소는 버린다.
 *  · 지금 보고 있는 화면(주소)을 함께 알려 "지금 화면에서…" 안내가 가능하다.
 *
 * 0원 구조
 *  · 1순위: 무료 LLM `younggo-voice-api` /api/tutor (Groq 무료 → Gemini 무료)
 *  · 2순위: 내장 매뉴얼(이 사이트의 aiHelpSite.js) — 네트워크 없이 즉시(<10ms) + 바로가기 버튼
 *  · 무료 한도 보호: 한 세션 LLM 40회, 같은 질문 6시간 캐시, 연속 3회 실패면 10분 쉼.
 *
 * 사용법 (main.jsx)
 *   import { installAiHelp } from './lib/aiHelpWidget';
 *   import { AI_HELP_SITE } from './lib/aiHelpSite';
 *   installAiHelp(AI_HELP_SITE);
 */
import { isDateQuestion, buildDateReply } from './kstTime.js';

const API_URL = 'https://younggo-voice-api.vercel.app/api/tutor';
const ANSWER_BUDGET_MS = 2200; // 이 시간을 넘으면 기다리지 않고 내장 매뉴얼로 답한다 (1~2초 체감)
const SESSION_LLM_LIMIT = 40; // 세션당 무료 LLM 호출 상한(무료 한도 보호)
const CACHE_KEY = 'bmn_aihelp_cache_v3';
const COUNT_KEY = 'bmn_aihelp_calls_v3';
const BREAKER_KEY = 'bmn_aihelp_breaker_v3';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const BREAKER_COOLDOWN_MS = 10 * 60 * 1000;
const HISTORY_KEEP = 8; // 화면 기억(맥락)으로 들고 있는 최근 메시지 수
const HISTORY_SEND = 6; // 서버로 보내는 최근 메시지 수

const TEXT = {
  ko: {
    title: 'AI 안내 도우미',
    open: 'AI 안내 도우미 열기',
    placeholder: '궁금한 점을 적어 주세요',
    send: '보내기',
    thinking: '답변 준비 중…',
    quick: '빠른 질문',
    tagFaq: '빠른 안내',
    tagAi: 'AI 답변',
    tagFallback: '안내',
    links: '바로가기',
    greet: (n) => `안녕하세요! ${n} 안내 도우미예요. 사이트 사용법을 실시간으로 안내해 드려요. 아래 빠른 질문을 누르거나 궁금한 것을 그대로 적어 주세요.`,
    fallback: '그 부분은 제가 화면 기준으로 딱 잘라 말하기 어려워요. 대신 가장 많이 찾으시는 곳을 아래에 바로 걸어 뒀어요 — 어느 쪽이 궁금하세요?',
    limited: '지금 무료 AI가 잠시 붐비네요. 아래 바로가기로 바로 확인하실 수 있어요.',
    note: '무료 AI 안내 · 개인정보(비밀번호·카드번호)는 입력하지 마세요',
    thanks: '도움이 되었다니 다행이에요! 더 궁금한 것이 있으면 언제든 물어보세요 😊',
    intro: '저는 이 사이트 사용법을 안내하는 AI 도우미예요. "어디서 어떻게 하나"를 물어보시면 실제 메뉴로 바로 안내해 드려요. 지금 가장 궁금한 게 무엇이에요?',
  },
  en: {
    title: 'AI Help',
    open: 'Open AI help',
    placeholder: 'Ask anything about this site',
    send: 'Send',
    thinking: 'Getting your answer…',
    quick: 'Quick questions',
    tagFaq: 'Instant answer',
    tagAi: 'AI answer',
    tagFallback: 'Guide',
    links: 'Open',
    greet: (n) => `Hi! I'm the ${n} help assistant and I answer site questions in real time. Tap a quick question below or just type what you need.`,
    fallback: "I can't answer that one precisely from the screen, but here are the places people look for most — which one do you need?",
    limited: 'The free AI is busy for a moment. The shortcuts below take you straight there.',
    note: 'Free AI help · please never type passwords or card numbers',
    thanks: 'Glad it helped! Ask me anything else anytime 😊',
    intro: 'I explain how this site works and point you to the real menu. What would you like to know first?',
  },
};

const GREET_WORDS = ['안녕', '하이', '헬로', '반가', '누구', '뭐야 너', 'hello', 'hi ', 'hey', 'who are you', 'good morning', 'good evening'];
const THANKS_WORDS = ['고마', '감사', '땡큐', 'thank', 'thx', 'thanks'];

/**
 * "제공된 정보에 없습니다" 류의 회피 답 — 이 답은 사용자에게 아무 도움도 안 되므로 버리고 매뉴얼로 답한다.
 * (사이트에 정말 없는 기능을 "없다"고 알려 주는 정상 답변과는 다르다: 아래는 '모르겠다'는 뜻의 표현만 잡는다.)
 */
const REFUSAL_RE =
  /(제공된\s*(?:정보|자료|안내)에\s*(?:는\s*)?없|정보가\s*없(?:어서|습니다|네요)|안내(?:드리기|해\s*드리기|를\s*드리기)\s*어렵|확인(?:이|할\s*수)\s*없(?:어|습니다|네요)|찾을\s*수\s*없(?:어|습니다)|죄송(?:하지만|합니다만)[^.]{0,20}(?:없|어렵)|not\s+(?:able\s+to|sure\s+(?:about|of))|i\s+(?:don'?t|do\s+not)\s+(?:have|know)|no\s+(?:information|details)|can'?t\s+(?:confirm|find)\s+(?:that|this))/i;

const langLabel = (code) =>
  ({
    ko: 'Korean (존댓말, 쉬운 말)',
    en: 'English',
    ja: 'Japanese',
    zh: 'Chinese',
    vi: 'Vietnamese',
    id: 'Indonesian',
    ar: 'Arabic',
    my: 'Burmese',
  })[code] || 'English';

function safeGet(key) {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key, value) {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    /* 저장이 막힌 브라우저는 그냥 넘어간다 */
  }
}

function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^0-9a-z가-힣\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 사이트가 지금 쓰는 언어(ko/en). 사이트의 <html lang> → 저장된 언어 → 브라우저 순. */
function siteLang() {
  try {
    const docLang = String(document.documentElement.getAttribute('lang') || '').toLowerCase();
    if (docLang) return docLang.startsWith('ko') ? 'ko' : 'en';
    const keys = ['lang', 'language', 'site_lang', 'battlelingo_lang', 'younggo_lang', 'malmun_lang', 'playon_lang'];
    for (const k of keys) {
      const v = String((typeof localStorage !== 'undefined' && localStorage.getItem(k)) || '').toLowerCase();
      if (v) return v.startsWith('ko') ? 'ko' : 'en';
    }
  } catch {
    /* 저장소 접근이 막히면 브라우저 언어로 */
  }
  return String((typeof navigator !== 'undefined' && navigator.language) || 'ko').toLowerCase().startsWith('ko') ? 'ko' : 'en';
}

/** 질문이 어떤 언어인지 — 답변 언어를 질문 언어에 맞춘다(UI 글자는 ko/en 두 벌). */
function detectAnswerLang(text) {
  const s = String(text || '');
  if (/[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(s)) return 'ko';
  if (/[\u0600-\u06FF]/.test(s)) return 'ar';
  if (/[\u3040-\u30FF]/.test(s)) return 'ja';
  if (/[\u4E00-\u9FFF]/.test(s)) return 'zh';
  if (/[\u1000-\u109F]/.test(s)) return 'my';
  if (/[ăâđêôơư]/i.test(s)) return 'vi';
  return 'en';
}

/** 화면 UI 언어(ko/en) — 태그·칩·안내문에만 쓴다. */
function detectUiLang(text) {
  return detectAnswerLang(text) === 'ko' ? 'ko' : 'en';
}

function readCache() {
  try {
    return JSON.parse(safeGet(CACHE_KEY) || '{}') || {};
  } catch {
    return {};
  }
}
function writeCache(obj) {
  const keys = Object.keys(obj);
  if (keys.length > 80) {
    keys
      .sort((a, b) => (obj[a].at || 0) - (obj[b].at || 0))
      .slice(0, keys.length - 80)
      .forEach((k) => delete obj[k]);
  }
  safeSet(CACHE_KEY, JSON.stringify(obj));
}

function llmCalls() {
  try {
    return Number(safeGet(COUNT_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}
function bumpLlmCalls() {
  safeSet(COUNT_KEY, String(llmCalls() + 1));
}

function readBreaker() {
  try {
    return JSON.parse(safeGet(BREAKER_KEY) || '{}') || {};
  } catch {
    return {};
  }
}
function breakerOpen() {
  const b = readBreaker();
  return Number(b.until || 0) > Date.now();
}
function noteFailure() {
  const b = readBreaker();
  const fails = Number(b.fails || 0) + 1;
  safeSet(BREAKER_KEY, JSON.stringify({ fails, until: fails >= 3 ? Date.now() + BREAKER_COOLDOWN_MS : 0 }));
}
function noteSuccess() {
  safeSet(BREAKER_KEY, JSON.stringify({ fails: 0, until: 0 }));
}

/* ───────────────────────── 내장 매뉴얼 엔진 (0.01초) ───────────────────────── */

function scoreIntent(intent, normalized) {
  let score = 0;
  const strongKeys = new Set();
  // strong: 한 단어만 맞아도 확실한 표현("방탈출", "가맹" 등) — 문턱(2점)을 넘긴다.
  for (const raw of intent.strong || []) {
    const key = normalize(raw);
    if (!key) continue;
    strongKeys.add(key);
    if (normalized.includes(key)) score += 6;
  }
  const groups = intent.keywords || {};
  for (const lang of Object.keys(groups)) {
    for (const raw of groups[lang]) {
      const key = normalize(raw);
      if (!key) continue;
      // strong 에 이미 들어 있는 말은 두 번 세지 않는다(같은 낱말로 점수를 부풀리지 않게).
      if (strongKeys.has(key)) continue;
      if (!normalized.includes(key)) continue;
      // 긴 키워드가 맞을수록 확실하다. 짧은 단어(2자)는 1점만.
      score += Math.min(4, Math.max(1, key.replace(/\s/g, '').length - 1));
    }
  }
  return score;
}

function matchIntent(site, question, minScore = 2) {
  const normalized = normalize(question);
  if (!normalized) return null;
  if (THANKS_WORDS.some((w) => normalized.includes(normalize(w)))) {
    return { special: 'thanks' };
  }
  if (
    GREET_WORDS.some((w) => {
      const key = normalize(w);
      if (!key) return false;
      // 한국어 인사는 붙여 쓴다("안녕하세요", "안녕!"), 영어는 단어 경계로 본다("hi there").
      if (/[가-힣]/.test(key)) return normalized.startsWith(key);
      return normalized === key || normalized.startsWith(`${key} `);
    })
  ) {
    return { special: 'intro' };
  }
  let best = null;
  let bestScore = 0;
  for (const intent of site.intents || []) {
    const score = scoreIntent(intent, normalized);
    if (score > bestScore) {
      best = intent;
      bestScore = score;
    }
  }
  return bestScore >= minScore ? best : null;
}

function resolveLinks(site, ids, lang) {
  const out = [];
  const seen = new Set();
  const list = Array.isArray(ids) ? ids : [];
  for (const item of list) {
    const raw = typeof item === 'string' ? item : item && item.href ? item.href : item && item.id;
    const key = String(raw || '').trim();
    if (!key) continue;
    // id 는 camelCase('teamBattle')로 두고 AI 는 소문자로 돌려주기도 한다 — 둘 다 받는다.
    let link =
      site.links[key] ||
      site.links[key.toLowerCase()] ||
      Object.entries(site.links).find(([k]) => k.toLowerCase() === key.toLowerCase())?.[1];
    if (!link) {
      // id 대신 주소를 준 경우: 우리가 아는 주소와 정확히 같을 때만 받는다.
      link = Object.values(site.links).find((l) => l.href === key);
    }
    if (!link || !link.href) continue;
    const dedupeKey = link.href;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    out.push({ href: link.href, label: link[lang] || link.ko, external: /^https?:/i.test(link.href) });
    if (out.length >= 3) break;
  }
  return out;
}

function pickList(map, lang) {
  if (!map) return [];
  const list = map[lang] || map.ko || [];
  return Array.isArray(list) ? list.slice(0, 4) : [];
}

/* ───────────────────────── 답변 다듬기 ───────────────────────── */

/**
 * 사이트의 내부 라우트명(id·주소 꼬리)을 그 화면의 메뉴 이름으로 바꾼다.
 *  · `escape` / `korean-battle` / `/escape` / `(#english-battle)` / `tournaments 메뉴` 가 그대로 나가면
 *    사용자는 자기 화면에 없는 개발자 이름을 읽게 된다(2026-12-17 제보 #37189).
 *  · 그냥 영어 단어로 쓰인 경우(`escape room`, `practice`)는 자연스러운 말이므로 건드리지 않는다.
 *    경로(/escape) · 따옴표·괄호 안의 id · 하이픈 라우트(korean-battle) · `id + 메뉴/화면` 형태만 바꾼다.
 */
function routeTokenLabels(site, lang) {
  const out = new Map(); // token(소문자) -> 메뉴 이름
  for (const [id, link] of Object.entries(site.links || {})) {
    const href = String((link && link.href) || '').trim();
    const label = String(link[lang] || link.ko || id).replace(/[‘’']/g, '').trim();
    if (!label) continue;
    const lowerId = String(id || '').toLowerCase();
    if (lowerId.includes('-')) out.set(lowerId, label);
    if (href && !/^https?:/i.test(href) && !/\/$/.test(href)) {
      const tail = String(href.split('/').filter(Boolean).pop() || '').toLowerCase();
      if (tail) out.set(tail, label); // escape, tournaments, korean-battle …
    }
  }
  return out;
}

function scrubRouteTokens(site, text, lang) {
  let out = String(text || '');
  if (!out) return out;
  const labels = routeTokenLabels(site, lang);
  const tokens = [...labels.keys()].sort((a, b) => b.length - a.length);
  if (!tokens.length) return out;
  const esc = (s) => s.replace(/[-:*+?^${}()|[\]\\]/g, '\\$&');
  const alt = tokens.map(esc).join('|');
  const labelOf = (t) => labels.get(String(t).toLowerCase()) || '';
  // 1) 경로 형태(/escape, /battlelingo-app/english-battle) — 하이픈 라우트보다 먼저 걷어야 앞의 base 경로가 남지 않는다.
  for (const token of tokens) {
    out = out.replace(new RegExp(`\\s*\\/[0-9A-Za-z_\\-/]*${esc(token)}(?![0-9A-Za-z_\\-/])`, 'gi'), ` ‘${labelOf(token)}’`);
  }
  // 2) 하이픈 라우트(korean-battle, team-register)는 어디에 나와도 내부 이름이다.
  const hyphenAlt = tokens.filter((t) => t.includes('-')).map(esc).join('|');
  if (hyphenAlt) {
    out = out.replace(new RegExp(`(^|[^0-9A-Za-z-])(${hyphenAlt})(?![0-9A-Za-z-])`, 'gi'), (m, pre, token) => `${pre}‘${labelOf(token)}’`);
  }
  // 3) 따옴표·괄호 안의 id: 'escape', “tournaments”, (community)
  out = out.replace(new RegExp(`(['"“‘(\\[])\\s*(${alt})\\s*(['"”’)\\]]|$)`, 'gi'), (m, pre, token) => `(${labelOf(token)})`);
  // 4) id + 메뉴/화면/페이지: tournaments 메뉴, rankings page
  out = out.replace(new RegExp(`(^|[^0-9A-Za-z-])(${alt})\\s*(메뉴|화면|페이지|탭|menu|screen|page|tab)`, 'gi'), (m, pre, token, word) => `${pre}‘${labelOf(token)}’ ${word}`);
  // 따옴표가 두 겹으로 겹친 경우('‘영어 배틀’')는 한 겹만 남긴다.
  out = out.replace(/(['"“‘])‘([^’]{1,30})’(['"”’])/g, '‘$2’');
  // ‘대회 스튜디오(대회 스튜디오)’ 처럼 같은 이름이 바로 겹치면 하나만 남긴다.
  for (const label of new Set([...labels.values()].filter((v) => v && v.length >= 2))) {
    const q = esc(label);
    out = out.replace(new RegExp(`${q}\\s*\\(\\s*‘?${q}’?\\s*\\)`, 'g'), label);
  }
  return out
    .replace(/\(\s*‘/g, '(‘')
    .replace(/’\s*\)/g, '’)')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/**
 * LLM 이 답변 글 안에 넣은 경로(#/admin)·주소·내부 라우트명을 걷어 낸다.
 *  · 메뉴 이름만 말하게 하고, 실제 이동은 아래 바로가기 버튼이 맡는다.
 *  · 모델이 경로를 조금 틀리게 써도(#/admin/webzine) 사용자가 잘못된 주소를 보지 않는다.
 */
function cleanReply(site, text, lang) {
  const ko = lang !== 'en';
  // 1) 사이트가 아는 주소는 그 메뉴 이름으로 바꿔 준다(모델이 경로를 틀리게 써도 사용자는 이름만 본다).
  const tokenLabel = new Map();
  for (const [id, link] of Object.entries(site.links || {})) {
    const href = String((link && link.href) || '').trim();
    if (!href) continue;
    const label = (link[lang] || link.ko || id).replace(/[‘’']/g, '');
    if (href.endsWith('/')) continue; // 홈(BASE 주소)은 꼬리 이름을 만들지 않는다
    if (href.startsWith('#/')) tokenLabel.set(href, label);
    else if (href.startsWith('/')) {
      tokenLabel.set(href, label);
      const tail = `/${href.split('/').filter(Boolean).pop()}`;
      if (tail.length > 1 && !tokenLabel.has(tail)) tokenLabel.set(tail, label);
    }
  }
  let out = scrubRouteTokens(
    site,
    String(text || '')
      .replace(/\(\s*#[^)]*\)/g, '') // (… #/admin …)
      .replace(/\(\s*https?:\/\/[^)]*\)/g, '') // (… https://… …)
      .replace(/\s*https?:\/\/[^\s)]+/g, ko ? ' 안내 페이지' : ' the page'),
    lang,
  );
  // 긴 주소부터 바꿔야 앞부분이 먼저 먹히지 않는다.
  for (const [token, label] of [...tokenLabel.entries()].sort((a, b) => b[0].length - a[0].length)) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(`\\s*${escaped}(?![0-9A-Za-z/])`, 'g'), ` ‘${label}’`);
  }
  return out
    .replace(/\s*#\/[0-9A-Za-z_\-/#]*/g, ko ? ' 해당 메뉴' : ' that menu')
    .replace(/\(\s*\)/g, '')
    .replace(/[‘’]\s+메뉴/g, (m) => m) // 그대로 둔다(‘대회’ 메뉴)
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.!?~])/g, '$1')
    .replace(/([가-힣])\s+(에서|에게|으로|부터|까지|에는|에|은|는|이|가|을|를|와|과|도|의)(?=\s|$|[,.!?])/g, '$1$2')
    .replace(/‘\s+/g, '‘')
    .trim();
}

/** 내장 매뉴얼의 [메뉴] 표기를 ‘메뉴’ 로 바꿔 사람 말처럼 읽히게 한다. */
function softenBrackets(text) {
  return String(text || '').replace(/\[([^\]\n]{1,40})\]/g, '‘$1’');
}

/* ───────────────────────── 무료 LLM 호출 ───────────────────────── */

/**
 * 지금 보고 있는 화면을 사람이 부르는 메뉴 이름으로 돌려준다.
 *  · 모델에게 `/battlelingo-app/english-battle` 같은 내부 주소를 보여 주면 그 주소를 답변에 그대로 써 버린다.
 *  · 그래서 주소는 보내지 않고, 주소에 맞는 메뉴 이름(영어 배틀)만 보낸다.
 *  · 메뉴를 못 찾으면 빈 값 — 주소를 대신 보내지 않는다(내부 라우트명 노출 차단).
 */
function menuNameForPath(site, rawPath) {
  const clean = String(rawPath || '').replace(/\?.*$/, '').replace(/\/+$/, '');
  if (!clean) return '';
  const entries = Object.entries(site.links || {})
    .filter(([, link]) => link && link.href && !/^https?:/i.test(String(link.href)))
    .sort((a, b) => String(b[1].href).length - String(a[1].href).length);
  // 1) 같은 주소(끝 슬래시 무시)
  for (const [, link] of entries) {
    const href = String(link.href).replace(/\/+$/, '');
    if (clean === href) return link.ko || '';
  }
  // 2) 하위 주소(/escape/practice → 방탈출 연습 모드)
  for (const [, link] of entries) {
    const href = String(link.href).replace(/\/+$/, '');
    if (href && href !== '' && clean.startsWith(`${href}/`)) return link.ko || '';
  }
  return '';
}

function pageContext(site) {
  try {
    const path = site.hashRoutes === false ? `${location.pathname}${location.search}` : `${location.pathname}${location.hash}`;
    const title = String(document.title || '').trim();
    const clean = String(path || '').replace(/\?.*$/, '');
    return { path: menuNameForPath(site, clean), rawPath: clean, title };
  } catch {
    return { path: '', rawPath: '', title: '' };
  }
}

function buildSystemPrompt(site, answerLang, ctx) {
  const linkLines = Object.keys(site.links)
    .map((id) => `  ${site.links[id].ko} / ${site.links[id].en}  [id: ${id}]`)
    .join('\n');
  return [
    `You are the live in-site help consultant ("AI 안내 도우미") inside the real website ${site.name.ko} (${site.name.en})${site.url ? ` at ${site.url}` : ''}.`,
    'A visitor is chatting with you in the help window at the bottom right of the page. You explain this website; you are not a tutor and you do not role-play.',
    ctx && ctx.path ? `The visitor is looking at this menu right now: ${ctx.path}${ctx.title ? ` (screen title: ${ctx.title})` : ''}` : '',
    '',
    '=== FACT SHEET — the only things you may state as true ===',
    site.facts,
    '',
    '=== MENU MAP — every real menu of this site (Korean name / English name [internal id]) ===',
    linkLines,
    '',
    '=== HOW TO ANSWER (this is a conversation, not a FAQ page) ===',
    `- Write in ${langLabel(answerLang)}, matching the language of the visitor's LAST message, even if earlier turns were in another language.`,
    '- Use one language only: a Korean answer names menus in Korean (방탈출 대회, 대회, 랭킹 …), an English answer names the same menus in English (Escape 25, Tournament, Ranking …). Never mix the other language into a menu name.',
    '- First sentence: answer the question directly. Second: the exact place to click (a menu NAME that exists in the MENU MAP). Third (optional): one short follow-up question that keeps the conversation going, the way a good counselor would ask.',
    '- Use the conversation so far. For a short follow-up ("그럼 학생은요?", "더 자세히", "왜 안 되죠?", "how about teachers?") continue the same topic and build on what you already said. Never restart, never repeat the previous answer word for word.',
    '- Keep it to 2-3 short sentences (under ~60 words). No headings, no bullet lists, no markdown, at most one emoji.',
    '- Only mention menus, buttons, pages and features that appear in the FACT SHEET or the MENU MAP. Never invent a menu, a button name, a price, a date, a schedule, a phone number, an email or a URL. If you are not certain of an exact number, do not give a number.',
    '- MENU NAMES ONLY: the visitor sees Korean/English menu names on screen (방탈출 대회, 대회, 한국어 배틀, 영어 배틀, 랭킹, 글로벌 커뮤니티, 중계화면 …). Always call a menu by that on-screen name. NEVER write an internal id (the [id: …] codes), a route path (anything starting with / or #/) or a web address inside reply or followups — those are developer codes the visitor never sees and must never read. The [id: …] tags are only for the "links" JSON field.',
    '- If the FACT SHEET does not cover the question: in ONE short sentence point to the closest real feature and menu, then offer to help with something else. NEVER answer with "제공된 정보에 없습니다", "안내드리기 어렵습니다", "I do not have that information" or anything similar — that answer is forbidden.',
    '- If the visitor asks about a feature this site does not have (for example an AI avatar call or a wrong-answer notebook), say plainly that it is not here and point to the closest real feature of THIS site. Never describe a sister service feature as if it were this site\'s.',
    '- If the visitor says thanks, reply warmly in one sentence and ask if they need anything else.',
    '- Never ask for personal information, passwords or card numbers.',
    '',
    '=== OUTPUT — return ONE JSON object only (no markdown, no code fence) ===',
    '{"reply": "your answer", "links": ["internal id", "internal id"], "followups": ["short next question", "short next question"]}',
    '- links: 0-2 internal ids copied EXACTLY from the [id: …] tags of the MENU MAP that are the best place to click for this question. Use [] when none fits. The ids belong in this JSON field only — never in reply or followups.',
    '- followups: up to 3 very short questions (max 8 words each) the visitor is likely to ask next, in their language.',
  ]
    .filter(Boolean)
    .join('\n');
}

function parseLooseJson(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const cleaned = raw
    .replace(/^```[a-z]*\n?/i, '')
    .replace(/```$/, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    /* 아래에서 중괄호 구간을 다시 시도한다 */
  }
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(cleaned.slice(start, end + 1));
    } catch {
      return null;
    }
  }
  return null;
}

async function askFreeLLM(site, question, answerLang, history) {
  if (llmCalls() >= SESSION_LLM_LIMIT) return { ok: false, reason: 'session_limit' };
  if (breakerOpen()) return { ok: false, reason: 'breaker' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ANSWER_BUDGET_MS);
  const messages = history
    .slice(-HISTORY_SEND)
    .map((m) => ({ role: m.role, content: m.content }))
    .concat([{ role: 'user', content: question }]);
  try {
    bumpLlmCalls();
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        site: site.apiSite,
        tier: 'free',
        lang: answerLang === 'ko' ? 'ko' : 'en',
        outputMode: 'raw',
        maxTokens: 420,
        temperature: 0.3,
        systemPrompt: buildSystemPrompt(site, answerLang, pageContext(site)),
        messages,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      noteFailure();
      return { ok: false, reason: `http_${res.status}` };
    }
    const json = await res.json();
    if (!json || json.ok !== true) {
      noteFailure();
      return { ok: false, reason: (json && json.error && json.error.code) || 'provider_failed' };
    }
    const data = (json && json.data) || parseLooseJson(json.reply) || {};
    let reply = typeof data.reply === 'string' ? data.reply.trim() : '';
    if (!reply) {
      const plain = String(json.reply || '').trim();
      if (plain && !plain.startsWith('{')) reply = plain;
    }
    // 모델이 "모르겠다"로 도망간 답은 사용자에게 쓸모가 없다 — 매뉴얼 답으로 바꾼다.
    if (reply && REFUSAL_RE.test(reply)) return { ok: false, reason: 'refusal' };
    reply = cleanReply(site, reply, answerLang === 'ko' ? 'ko' : 'en');
    if (!reply) {
      noteFailure();
      return { ok: false, reason: 'empty_reply' };
    }
    noteSuccess();
    return {
      ok: true,
      reply,
      links: resolveLinks(site, data.links, answerLang === 'ko' ? 'ko' : 'en'),
      followups: Array.isArray(data.followups)
        ? data.followups
            .map((f) => scrubRouteTokens(site, String(f || '').trim(), answerLang === 'ko' ? 'ko' : 'en'))
            .filter((f) => f && f.length <= 60)
            .slice(0, 3)
        : [],
      provider: json.provider || '',
    };
  } catch (err) {
    noteFailure();
    return { ok: false, reason: err && err.name === 'AbortError' ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}

/* ───────────────────────── 화면 ───────────────────────── */

// 닫기(✕)·전송(➤) 아이콘은 글자(✕ · ➤) 대신 SVG 로 그린다.
// 글자 아이콘은 기기·폰트에 따라 색이 먹혀 "어두운 사각형"만 보이는 일이 있었다
// (2026-12-17 재검수 #37758). SVG 는 currentColor 로 항상 같은 밝기로 그려진다.
const CLOSE_ICON =
  '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="M5 5l14 14M19 5L5 19"/></svg>';
const SEND_ICON =
  '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15"/><path d="M13 6l6 6-6 6"/></svg>';

const CSS = `
.ahw-fab{position:fixed;right:calc(var(--bl-float-right, 6px));bottom:calc(var(--ahw-bottom, 12px) + env(safe-area-inset-bottom));z-index:2147482900;
  width:44px;height:44px;min-width:44px;padding:0;border:0;border-radius:999px;display:inline-flex;flex-direction:column;align-items:center;justify-content:center;gap:0;
  background:linear-gradient(135deg,#0ea5e9,#4f46e5);color:#fff;font:800 8px/1 system-ui,-apple-system,"Malgun Gothic",sans-serif;
  cursor:pointer;box-shadow:0 8px 22px rgba(37,99,235,.38);transition:transform .15s,box-shadow .15s,opacity .15s}
.ahw-fab:hover{transform:translateY(-1px);box-shadow:0 10px 26px rgba(37,99,235,.5)}
.ahw-fab:active{transform:translateY(0)}
.ahw-fab .ahw-fab-ico{font-size:16px;line-height:1}
.ahw-fab .ahw-fab-txt{font-size:8px;font-weight:900;letter-spacing:.08em;line-height:1;margin-top:1px}
.ahw-fab.is-open{background:#0f172a;box-shadow:0 8px 20px rgba(15,23,42,.34)}
.ahw-ring{position:fixed;right:calc(var(--bl-float-right, 6px));bottom:calc(var(--ahw-bottom, 12px) + env(safe-area-inset-bottom));z-index:2147482899;
  width:44px;height:44px;border-radius:999px;pointer-events:none;box-shadow:0 0 0 0 rgba(79,70,229,.45);animation:ahw-pulse 2.6s ease-out infinite}
@keyframes ahw-pulse{0%{box-shadow:0 0 0 0 rgba(79,70,229,.42)}70%{box-shadow:0 0 0 14px rgba(79,70,229,0)}100%{box-shadow:0 0 0 0 rgba(79,70,229,0)}}
@media (prefers-reduced-motion: reduce){.ahw-ring{animation:none;display:none}.ahw-fab{transition:none}}
.ahw-panel{position:fixed;right:calc(var(--bl-float-right, 6px));bottom:calc(var(--ahw-bottom, 12px) + 50px + env(safe-area-inset-bottom));z-index:2147483100;
  width:372px;max-width:calc(100vw - 16px);height:min(540px,calc(100vh - var(--ahw-bottom, 12px) - 116px));
  /* 불투명 배경 — 뒤 화면 글자·플로팅 버튼이 비쳐 보이지 않게 한다(2026-12-18 재검수). */
  display:flex;flex-direction:column;background:#ffffff;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:18px;overflow:hidden;
  box-shadow:0 20px 52px rgba(2,6,23,.26);font-family:system-ui,-apple-system,"Malgun Gothic","Apple SD Gothic Neo",sans-serif;
  color:#0f172a;transform-origin:bottom right;animation:ahw-in .16s ease-out;isolation:isolate}
@keyframes ahw-in{from{opacity:0;transform:translateY(8px) scale(.985)}to{opacity:1;transform:none}}
.ahw-panel[hidden]{display:none}
.ahw-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:11px 12px;
  background:linear-gradient(135deg,#0369a1,#4338ca);color:#fff}
.ahw-title{display:flex;align-items:center;gap:8px;min-width:0}
.ahw-title b{font-size:13.5px;font-weight:900;letter-spacing:-.01em}
.ahw-title small{font-size:11px;font-weight:700;opacity:.95;background:rgba(255,255,255,.22);padding:2px 7px;border-radius:999px;white-space:nowrap}
.ahw-tools{display:flex;align-items:center;gap:6px}
/* 닫기(✕)·언어 버튼: 밝은 파란 헤더 위에서도 하얀 아이콘이 또렷하게 보이도록 어두운 칩 + 흰 아이콘 */
.ahw-tools button{display:inline-grid;place-items:center;border:1px solid rgba(255,255,255,.85);background:#0b1220;color:#fff;border-radius:9px;
  min-height:28px;padding:6px 9px;font:800 12px/1 system-ui,-apple-system,sans-serif;cursor:pointer;
  box-shadow:0 1px 3px rgba(2,6,23,.35)}
.ahw-tools button svg{display:block;color:#fff;stroke:#fff}
.ahw-tools button:hover{background:#1e293b;color:#fff;border-color:#fff}
.ahw-tools button:focus-visible{outline:2px solid #fff;outline-offset:2px}
.ahw-tools button[data-ahw="close"]{min-width:30px;min-height:30px;display:inline-grid;place-items:center;
  padding:0;line-height:1}
.ahw-body{flex:1;overflow-y:auto;padding:12px;background:#f8fafc;display:flex;flex-direction:column;gap:10px;
  -webkit-overflow-scrolling:touch}
.ahw-msg{display:flex;flex-direction:column;gap:5px;max-width:92%}
.ahw-msg.user{align-self:flex-end;align-items:flex-end}
.ahw-bubble{font-size:13px;line-height:1.55;padding:10px 12px;border-radius:14px;white-space:pre-wrap;word-break:keep-all;overflow-wrap:break-word}
.ahw-bot .ahw-bubble{background:#fff;border:1px solid #e2e8f0;border-bottom-left-radius:5px}
.ahw-user .ahw-bubble{background:#4f46e5;color:#fff;border-bottom-right-radius:5px}
.ahw-tag{font-size:10.5px;font-weight:800;color:#64748b;letter-spacing:.02em}
.ahw-tag.ai{color:#0ea5e9}
.ahw-tag.fb{color:#b45309}
.ahw-links{display:flex;flex-wrap:wrap;gap:6px;margin-top:2px}
.ahw-links a{display:inline-flex;align-items:center;gap:4px;text-decoration:none;font-size:12px;font-weight:800;
  color:#1d4ed8;background:#eff6ff;border:1px solid #bfdbfe;border-radius:999px;padding:7px 11px}
.ahw-links a:hover{background:#dbeafe}
.ahw-links a .ahw-ext{font-size:10px;opacity:.7}
.ahw-typing{display:inline-flex;gap:4px;align-items:center}
.ahw-typing i{width:6px;height:6px;border-radius:999px;background:#94a3b8;animation:ahw-blink 1.1s infinite}
.ahw-typing i:nth-child(2){animation-delay:.18s}
.ahw-typing i:nth-child(3){animation-delay:.36s}
@keyframes ahw-blink{0%,80%,100%{opacity:.25}40%{opacity:1}}
.ahw-foot{padding:9px 10px 10px;background:#fff;border-top:1px solid #eef2f7;display:flex;flex-direction:column;gap:8px}
.ahw-chips{display:flex;flex-wrap:wrap;gap:6px;max-height:78px;overflow-y:auto}
.ahw-chips button{font:800 11.5px/1.2 system-ui,-apple-system,"Malgun Gothic",sans-serif;color:#334155;background:#f1f5f9;
  border:1px solid #e2e8f0;border-radius:999px;padding:7px 10px;cursor:pointer;text-align:left}
.ahw-chips button:hover{background:#e2e8f0;color:#0f172a}
.ahw-form{display:flex;gap:6px}
.ahw-form input{flex:1;min-width:0;border:1.5px solid #e2e8f0;border-radius:11px;padding:10px 11px;font-size:13px;
  font-family:inherit;outline:none;background:#f8fafc;color:#0f172a}
.ahw-form input:focus{border-color:#6366f1;background:#fff}
.ahw-form button{display:inline-grid;place-items:center;border:1px solid rgba(255,255,255,.55);border-radius:11px;background:#0f172a;color:#fff;
  padding:0 14px;min-width:46px;cursor:pointer;
  box-shadow:0 2px 6px rgba(2,6,23,.28)}
.ahw-form button svg{display:block;color:#fff;stroke:#fff}
.ahw-form button:hover{background:#1e293b;color:#fff;border-color:#fff}
.ahw-form button:focus-visible{outline:2px solid #0ea5e9;outline-offset:2px}
/* 답을 찾는 동안에도 전송 아이콘이 반투명으로 사라지지 않게(흐릿함 제보) — 진한 회색 바탕 + 흰 화살표 */
.ahw-form button[disabled]{opacity:1;background:#475569;color:#fff;border-color:#64748b;cursor:default;box-shadow:none}
.ahw-form button[disabled] svg{color:#fff;stroke:#f1f5f9}
.ahw-note{font-size:10px;color:#94a3b8;text-align:center;line-height:1.3}
@media (max-width:520px){
  .ahw-panel{left:8px;right:8px;width:auto;height:min(66vh,calc(100vh - var(--ahw-bottom, 12px) - 126px))}
}
@media print{.ahw-fab,.ahw-panel,.ahw-ring{display:none !important}}
`;

function injectCss(doc) {
  if (doc.getElementById('ahw-style')) return;
  const style = doc.createElement('style');
  style.id = 'ahw-style';
  style.textContent = CSS;
  doc.head.appendChild(style);
}

/** 화면 맨 아래에 붙은 고정 바(설치 배너·하단 내비) 높이를 재서 버튼을 그 위로 올린다. */
function measureBottomBars(doc, win) {
  try {
    const vw = win.innerWidth;
    const vh = win.innerHeight;
    let h = 0;
    for (const fx of [0.25, 0.5, 0.75]) {
      const stack = doc.elementsFromPoint ? doc.elementsFromPoint(Math.round(vw * fx), vh - 4) : [];
      for (const el of stack || []) {
        if (!el || el.nodeType !== 1) continue;
        if (el === doc.body || el === doc.documentElement) continue;
        if (el.id === 'ahw-panel' || el.classList.contains('ahw-fab') || el.id === 'ahw-root') continue;
        const cs = win.getComputedStyle(el);
        if (cs.position !== 'fixed' && cs.position !== 'sticky') continue;
        if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.2) continue;
        const r = el.getBoundingClientRect();
        if (r.height < 18 || r.height > 220) continue;
        if (r.width < vw * 0.35) continue;
        if (r.bottom < vh - 8) continue;
        if (r.height > h) h = r.height;
      }
    }
    return Math.round(h);
  } catch {
    return 0;
  }
}

export function installAiHelp(siteConfig, options = {}) {
  if (typeof document === 'undefined' || !siteConfig) return null;
  if (document.getElementById('ahw-root')) return undefined;

  const site = siteConfig;
  injectCss(document);

  const root = document.createElement('div');
  root.id = 'ahw-root';
  // 배틀링고처럼 화면 글자를 자동 번역하는 사이트가 위젯 문장을 반만 바꾸지 않게 표시한다.
  root.setAttribute('data-no-i18n', '');
  root.className = 'notranslate-skip';
  const fab = document.createElement('button');
  fab.type = 'button';
  fab.className = 'ahw-fab';
  fab.id = 'ahw-fab';
  fab.setAttribute('aria-expanded', 'false');
  fab.setAttribute('aria-controls', 'ahw-panel');
  fab.innerHTML = '<span class="ahw-fab-ico" aria-hidden="true">💬</span><span class="ahw-fab-txt">AI</span>';

  const ring = document.createElement('div');
  ring.className = 'ahw-ring';
  ring.setAttribute('aria-hidden', 'true');

  const panel = document.createElement('section');
  panel.id = 'ahw-panel';
  panel.className = 'ahw-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'false');
  panel.hidden = true;
  panel.innerHTML = `
    <header class="ahw-head">
      <div class="ahw-title"><b data-ahw="title"></b><small data-ahw="site"></small></div>
      <div class="ahw-tools">
        <button type="button" data-ahw="lang" title="한국어 / English">EN</button>
        <button type="button" data-ahw="close" aria-label="닫기">${CLOSE_ICON}</button>
      </div>
    </header>
    <div class="ahw-body" data-ahw="body" aria-live="polite"></div>
    <div class="ahw-foot">
      <div class="ahw-chips" data-ahw="chips"></div>
      <form class="ahw-form" data-ahw="form">
        <input data-ahw="input" type="text" maxlength="300" autocomplete="off" enterkeyhint="send" />
        <button type="submit" data-ahw="send" aria-label="보내기">${SEND_ICON}</button>
      </form>
      <div class="ahw-note" data-ahw="note"></div>
    </div>`;

  root.appendChild(ring);
  root.appendChild(fab);
  root.appendChild(panel);

  const q = (sel) => panel.querySelector(`[data-ahw="${sel}"]`);
  const body = q('body');
  const chips = q('chips');
  const input = q('input');
  const sendBtn = q('send');
  const noteEl = q('note');
  const titleEl = q('title');
  const siteEl = q('site');
  const langBtn = q('lang');

  let lang = options.lang === 'en' || options.lang === 'ko' ? options.lang : siteLang();
  let opened = false;
  let busy = false;
  const history = []; // {role, content} 최근 대화만 서버로 보낸다 (맥락 이어받기)

  const t = () => TEXT[lang] || TEXT.ko;

  function applyLang(nextLang) {
    lang = nextLang === 'en' ? 'en' : 'ko';
    titleEl.textContent = t().title;
    siteEl.textContent = site.name[lang] || site.name.ko;
    input.placeholder = t().placeholder;
    sendBtn.innerHTML = SEND_ICON;
    sendBtn.setAttribute('aria-label', t().send);
    noteEl.textContent = t().note;
    langBtn.textContent = lang === 'ko' ? 'EN' : '한국어';
    fab.setAttribute('aria-label', t().open);
    fab.title = `${t().title} · ${site.name[lang] || site.name.ko}`;
  }

  function positionByBottomBars() {
    const bars = measureBottomBars(document, window);
    // 플로팅 버튼을 세로로 한 줄로 쌓는다(2026-12-17 #37758 — 화면 내용을 가리던 문제):
    //   🐛 버그 신고(bottom 54, 38px 원형) → 💬 AI 안내(bottom 12, 44px 원형)
    // AI 안내를 화면 맨 모서리에 두고 버그 신고를 그 위에 올려, 스택 높이를 155px → 100px 로 줄였다.
    // 화면 아래 고정 바(앱 설치 배너·하단 내비)가 있으면 그 높이만큼 함께 올린다.
    const base = bars > 0 ? bars + 12 : 12;
    root.style.setProperty('--ahw-bottom', `${base}px`);
    try {
      document.documentElement.style.setProperty('--bl-float-bars', `${bars}px`);
    } catch {
      /* 스타일이 막혀도 위젯은 그대로 뜬다 */
    }
  }

  function scrollToEnd() {
    body.scrollTop = body.scrollHeight;
  }

  function addMessage(role, text, meta = {}) {
    const wrap = document.createElement('div');
    wrap.className = `ahw-msg ${role === 'user' ? 'ahw-user' : 'ahw-bot'}`;
    const bubble = document.createElement('div');
    bubble.className = 'ahw-bubble';
    if (meta.typing) {
      bubble.innerHTML = '<span class="ahw-typing"><i></i><i></i><i></i></span>';
    } else {
      bubble.textContent = text;
    }
    wrap.appendChild(bubble);
    if (meta.tag) {
      const tag = document.createElement('div');
      tag.className = `ahw-tag ${meta.tagKind || ''}`;
      tag.textContent = meta.tag;
      wrap.appendChild(tag);
    }
    if (meta.links && meta.links.length) {
      const row = document.createElement('div');
      row.className = 'ahw-links';
      for (const link of meta.links) {
        const a = document.createElement('a');
        a.href = link.href;
        a.textContent = link.label;
        if (link.external) {
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          const ext = document.createElement('span');
          ext.className = 'ahw-ext';
          ext.textContent = '↗';
          a.appendChild(ext);
        }
        a.addEventListener('click', () => {
          if (!link.external) closePanel();
        });
        row.appendChild(a);
      }
      wrap.appendChild(row);
    }
    body.appendChild(wrap);
    scrollToEnd();
    return wrap;
  }

  function renderChips(list) {
    chips.innerHTML = '';
    const items = (list || []).slice(0, 4);
    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = item;
      btn.addEventListener('click', () => {
        ask(item);
      });
      chips.appendChild(btn);
    }
  }

  function siteChips() {
    return (site.chips || []).map((c) => c[lang] || c.ko);
  }
  const defaultChips = () => siteChips();

  function answerFromIntent(intent) {
    const text = softenBrackets((intent.answer && (intent.answer[lang] || intent.answer.ko)) || '');
    const links = resolveLinks(site, intent.links, lang);
    const followups = pickList(intent.followups, lang);
    return { text, links, followups };
  }

  /** 내장 매뉴얼 답 — 어떤 경우에도 "정보 없음"으로 끝나지 않는다. */
  function localAnswer(question, strict = true) {
    const intent = matchIntent(site, question, strict ? 2 : 1);
    if (!intent) return null;
    if (intent.special === 'thanks') {
      return { text: t().thanks, links: [], followups: defaultChips(), tag: t().tagFaq, tagKind: '' };
    }
    if (intent.special === 'intro') {
      return { text: t().intro, links: resolveLinks(site, site.introLinks || [], lang), followups: defaultChips(), tag: t().tagFaq, tagKind: '' };
    }
    const ans = answerFromIntent(intent);
    if (!ans.text) return null;
    return { ...ans, tag: t().tagFaq, tagKind: '' };
  }

  /** 매뉴얼에도 안 잡히는 질문의 마지막 그물 — 실제 메뉴 바로가기 + 되묻는 말. */
  function guideAnswer() {
    const links = resolveLinks(site, site.guideLinks || site.fallbackLinks || ['guide', 'support'], lang);
    const text = softenBrackets((site.unknown && (site.unknown[lang] || site.unknown.ko)) || t().fallback);
    return { text, links, followups: defaultChips(), tag: t().tagFallback, tagKind: 'fb' };
  }

  function finishTurn(answer) {
    addMessage('bot', answer.text, { tag: answer.tag, tagKind: answer.tagKind, links: answer.links });
    renderChips(answer.followups && answer.followups.length ? answer.followups : defaultChips());
    history.push({ role: 'assistant', content: answer.text });
    if (history.length > HISTORY_KEEP) history.splice(0, history.length - HISTORY_KEEP);
  }

  async function ask(questionRaw) {
    const question = String(questionRaw || '').trim();
    if (!question || busy) return;
    const uiLang = detectUiLang(question);
    const answerLang = detectAnswerLang(question);
    if (uiLang !== lang) applyLang(uiLang);
    input.value = '';
    addMessage('user', question);
    history.push({ role: 'user', content: question });
    busy = true;
    sendBtn.disabled = true;

    // 1-0) 오늘 날짜·요일·시각 질문은 로컬 규칙으로 즉시 정확히 답한다 (LLM 한도·장애·오프라인에서도) — 2026-12-26
    if (isDateQuestion(question)) {
      const dateText = buildDateReply(question, answerLang === 'ko' ? 'ko' : 'en');
      if (dateText) {
        finishTurn({ text: dateText, links: [], followups: [], tag: t().tagFaq, tagKind: '' });
        busy = false;
        sendBtn.disabled = false;
        return;
      }
    }

    // 1) 인사·감사는 즉시 매뉴얼로 (LLM 왕복 없이)
    const normalized = normalize(question);
    const firstIntent = matchIntent(site, question);
    if (firstIntent && (firstIntent.special === 'thanks' || firstIntent.special === 'intro')) {
      finishTurn(localAnswer(question));
      busy = false;
      sendBtn.disabled = false;
      return;
    }

    // 2) 첫 질문이고 캐시에 있으면 즉시
    const cache = readCache();
    const cacheKey = `${site.apiSite}|${answerLang}|${normalized}`;
    const firstTurn = history.filter((m) => m.role === 'user').length <= 1;
    if (firstTurn) {
      const hit = cache[cacheKey];
      if (hit && Date.now() - (hit.at || 0) < CACHE_TTL_MS && hit.text) {
        finishTurn({
          text: hit.text,
          links: resolveLinks(site, hit.linkIds, lang),
          followups: hit.followups || [],
          tag: t().tagAi,
          tagKind: 'ai',
        });
        busy = false;
        sendBtn.disabled = false;
        return;
      }
    }

    // 3) 무료 LLM — 최근 대화를 함께 보내 티키타카 (2.2초 안에 오면 그 답)
    const typing = addMessage('bot', '', { typing: true });
    const started = Date.now();
    const res = await askFreeLLM(site, question, answerLang, history.slice(0, -1));
    typing.remove();
    if (res.ok) {
      const answer = {
        text: res.reply,
        links: res.links,
        followups: res.followups,
        tag: t().tagAi,
        tagKind: 'ai',
      };
      finishTurn(answer);
      if (firstTurn) {
        cache[cacheKey] = {
          text: res.reply,
          linkIds: (res.links || []).map((l) => l.href),
          followups: res.followups || [],
          at: Date.now(),
        };
        writeCache(cache);
      }
    } else {
      // 4) 어떤 상황에서도 안내는 나간다 — 최신 매뉴얼(내장 FAQ → 메뉴 지도)
      const manual = localAnswer(question, false) || guideAnswer();
      const text = manual.text || t().fallback;
      addMessage('bot', text, { tag: manual.tag || t().tagFallback, tagKind: manual.tagKind || 'fb', links: manual.links });
      renderChips(manual.followups && manual.followups.length ? manual.followups : defaultChips());
      history.push({ role: 'assistant', content: text });
      if (history.length > HISTORY_KEEP) history.splice(0, history.length - HISTORY_KEEP);
    }
    if (options.debug && typeof console !== 'undefined') {
      console.info('[aihelp]', site.apiSite, res.ok ? `ai:${res.provider}` : `fallback:${res.reason}`, `${Date.now() - started}ms`);
    }
    busy = false;
    sendBtn.disabled = false;
  }

  function openPanel() {
    if (opened) return;
    opened = true;
    positionByBottomBars();
    panel.hidden = false;
    fab.classList.add('is-open');
    fab.setAttribute('aria-expanded', 'true');
    if (!body.childElementCount) {
      addMessage('bot', t().greet(site.name[lang] || site.name.ko), { tag: t().tagFaq, tagKind: '' });
      renderChips(defaultChips());
    } else {
      scrollToEnd();
    }
    setTimeout(() => {
      try {
        input.focus({ preventScroll: true });
      } catch {
        /* 포커스가 막히면 그냥 둔다 */
      }
    }, 60);
    document.addEventListener('keydown', onKey);
  }

  function closePanel() {
    if (!opened) return;
    opened = false;
    panel.hidden = true;
    fab.classList.remove('is-open');
    fab.setAttribute('aria-expanded', 'false');
    document.removeEventListener('keydown', onKey);
  }

  function togglePanel() {
    if (opened) closePanel();
    else openPanel();
  }

  function onKey(e) {
    if (e.key === 'Escape') closePanel();
  }

  fab.addEventListener('click', togglePanel);
  q('close').addEventListener('click', closePanel);
  langBtn.addEventListener('click', () => {
    const next = lang === 'ko' ? 'en' : 'ko';
    applyLang(next);
    // 언어를 바꾸면 첫 인사만 다시 그린다(대화는 그대로 둔다).
    if (body.childElementCount <= 1) {
      body.innerHTML = '';
      addMessage('bot', t().greet(site.name[lang] || site.name.ko), { tag: t().tagFaq, tagKind: '' });
      renderChips(defaultChips());
    } else {
      renderChips(defaultChips());
    }
  });
  q('form').addEventListener('submit', (e) => {
    e.preventDefault();
    ask(input.value);
  });

  applyLang(lang);
  document.body.appendChild(root);
  positionByBottomBars();
  const relayout = () => {
    positionByBottomBars();
    if (opened) scrollToEnd();
  };
  window.addEventListener('resize', relayout);
  window.addEventListener('orientationchange', relayout);
  window.addEventListener('hashchange', relayout);
  setTimeout(relayout, 1200);
  setTimeout(relayout, 3600);

  // 테스트·디버깅용 손잡이 (화면에는 영향 없음)
  window.__aiHelp = { open: openPanel, close: closePanel, ask, el: root, history };
  return root;
}

// 시험용: 어떤 질문이 어느 의도로 잡히는지 본다(화면에는 영향 없음).
export function __debugResolve(siteConfig, ids) {
  return resolveLinks(siteConfig, ids, 'ko').map((l) => l.href);
}

export function __debugPrompt(siteConfig, answerLang = 'ko', ctx = null) {
  return buildSystemPrompt(siteConfig, answerLang, ctx || { path: '', title: '' });
}

export function __debugMatch(siteConfig, question) {
  const m = matchIntent(siteConfig, question);
  if (!m) return null;
  return m.special || m.id || null;
}

// 시험용: 모델이 쓴 답변·추천 질문에서 내부 라우트명이 어떻게 메뉴 이름으로 바뀌는지 본다.
export function __debugClean(siteConfig, text, lang = 'ko') {
  return cleanReply(siteConfig, text, lang);
}

export function __debugScrub(siteConfig, text, lang = 'ko') {
  return scrubRouteTokens(siteConfig, text, lang);
}

export default installAiHelp;
