/**
 * aiHelpWidget.js — 💬 AI 안내 도우미 (4개 사이트 공용 엔진)
 *
 * 영고 · 말문클릭 · 플레이온 · 배틀링고에 같은 파일로 들어간다. 엔진을 고칠 때는 4개 저장소에 함께 반영한다.
 * 사이트별 지식·링크·질문 칩은 같은 폴더의 `aiHelpSite.js` 에 있다.
 *
 * 0원 구조
 *  · 1순위: 내장 FAQ 엔진(이 파일에 있음) — 네트워크 없이 즉시(<10ms) 정확한 안내 + 바로가기 버튼.
 *  · 2순위: 무료 LLM `younggo-voice-api` /api/tutor (tier:free = Groq 무료 → Gemini 무료).
 *  · 3순위: LLM이 429(무료 한도) · 오프라인 · 4.5초 지연이면 내장 안내로 즉시 대체. 화면은 절대 멈추지 않는다.
 *  · 무료 한도 보호: 한 세션에서 LLM 호출 18회까지만, 같은 질문은 6시간 캐시.
 *
 * 안전장치
 *  · LLM에는 링크 주소를 만들 권한이 없다. 미리 정한 링크 id 중에서만 고르게 하고,
 *    모르는 id·주소는 버린다(없는 페이지로 보내지 않는다).
 *  · 가격·일정·전화번호·이메일은 지어내지 못하게 지시문에서 막는다.
 *  · 12/19 대회(battlelingo.com) 데이터는 읽지도 쓰지도 않는다. 이 파일은 화면 안내만 한다.
 *
 * 사용법 (main.jsx)
 *   import { installAiHelp } from './lib/aiHelpWidget';
 *   import { AI_HELP_SITE } from './lib/aiHelpSite';
 *   installAiHelp(AI_HELP_SITE);
 */
const API_URL = 'https://younggo-voice-api.vercel.app/api/tutor';
const ANSWER_TIMEOUT_MS = 4500; // 이 시간을 넘으면 기다리지 않고 내장 안내로 답한다
const SESSION_LLM_LIMIT = 18; // 세션당 무료 LLM 호출 상한(하루 100회 무료 한도 보호)
const CACHE_KEY = 'bmn_aihelp_cache_v2';
const COUNT_KEY = 'bmn_aihelp_calls_v2';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

const TEXT = {
  ko: {
    title: 'AI 안내 도우미',
    open: 'AI 안내 도우미 열기',
    placeholder: '궁금한 점을 적어 주세요',
    send: '보내기',
    thinking: '안내를 찾고 있어요…',
    quick: '빠른 질문',
    tagFaq: '빠른 안내',
    tagAi: 'AI 답변',
    tagFallback: '내장 안내',
    links: '바로가기',
    guide: '더 자세히',
    greet: (n) => `안녕하세요! ${n} 안내 도우미예요. 아래 빠른 질문을 누르거나, 궁금한 것을 그대로 적어 주세요.`,
    fallback: '그 부분은 제가 정확히 확인하지 못했어요. 아래 바로가기에서 보시거나, 화면 오른쪽 아래 🐛 버그 신고로 알려 주시면 개발팀이 확인합니다.',
    limited: '지금 무료 AI가 붐비네요. 아래 바로가기로 바로 확인하실 수 있어요.',
    note: '무료 AI 안내 · 개인정보(비밀번호·카드번호)는 입력하지 마세요',
    thanks: '도움이 되었다니 다행이에요! 더 궁금한 것이 있으면 언제든 물어보세요 😊',
    intro: '저는 이 사이트 사용법을 안내하는 AI 도우미예요. 대회·수업·게임·가맹 문의처럼 "어디서 어떻게 하나"를 물어보시면 바로 알려 드려요.',
    again: '다시 물어보기',
  },
  en: {
    title: 'AI Help',
    open: 'Open AI help',
    placeholder: 'Ask anything about this site',
    send: 'Send',
    thinking: 'Looking that up…',
    quick: 'Quick questions',
    tagFaq: 'Instant answer',
    tagAi: 'AI answer',
    tagFallback: 'Built-in guide',
    links: 'Open',
    guide: 'Learn more',
    greet: (n) => `Hi! I'm the ${n} help assistant. Tap a quick question below, or type what you need.`,
    fallback: "I couldn't confirm that part. Try the shortcuts below, or use the 🐛 report button at the bottom right so the team can check.",
    limited: 'The free AI is busy right now. The shortcuts below take you straight there.',
    note: 'Free AI help · please never type passwords or card numbers',
    thanks: "Glad it helped! Ask me anything else anytime 😊",
    intro: 'I explain how this site works — tournaments, classes, games, or partnership questions. Ask me where to click and I will point you there.',
    again: 'Ask again',
  },
};

const GREET_WORDS = ['안녕', '하이', '헬로', '반가', '누구', '뭐야 너', 'hello', 'hi ', 'hey', 'who are you', 'good morning', 'good evening'];
const THANKS_WORDS = ['고마', '감사', '땡큐', 'thank', 'thx', 'thanks'];

let uid = 0;
const nextId = () => `ahw${(uid += 1)}`;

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

function detectLang(text) {
  return /[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(String(text || '')) ? 'ko' : 'en';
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
    // 오래된 것부터 버린다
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

/* ───────────────────────── 내장 FAQ 엔진 (0.1초) ───────────────────────── */

function scoreIntent(intent, normalized) {
  let score = 0;
  // strong: 한 단어만 맞아도 확실한 표현("방탈출", "가맹" 등) — 문턱(2점)을 넘긴다.
  for (const raw of intent.strong || []) {
    const key = normalize(raw);
    if (key && normalized.includes(key)) score += 6;
  }
  const groups = intent.keywords || {};
  for (const lang of Object.keys(groups)) {
    for (const raw of groups[lang]) {
      const key = normalize(raw);
      if (!key) continue;
      if (!normalized.includes(key)) continue;
      // 긴 키워드가 맞을수록 확실하다. 짧은 단어(2자)는 1점만.
      score += Math.min(4, Math.max(1, key.replace(/\s/g, '').length - 1));
    }
  }
  return score;
}

function matchIntent(site, question) {
  const normalized = normalize(question);
  if (!normalized) return null;
  if (THANKS_WORDS.some((w) => normalized.includes(normalize(w)))) {
    return { special: 'thanks' };
  }
  if (GREET_WORDS.some((w) => {
    const key = normalize(w);
    if (!key) return false;
    // 한국어 인사는 붙여 쓴다("안녕하세요", "안녕!"), 영어는 단어 경계로 본다("hi there").
    if (/[가-힣]/.test(key)) return normalized.startsWith(key);
    return normalized === key || normalized.startsWith(`${key} `);
  })) {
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
  return bestScore >= 2 ? best : null;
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

/* ───────────────────────── 무료 LLM 호출 ───────────────────────── */

function buildSystemPrompt(site, lang) {
  const linkLines = Object.keys(site.links)
    .map((id) => `  ${id}: ${site.links[id].ko} / ${site.links[id].en}`)
    .join('\n');
  return [
    `You are the in-site help assistant of ${site.name.ko} (${site.name.en}), a real website.`,
    'You explain where to click and what the site does. You never act as a tutor or chat companion.',
    '',
    'FACTS (the only things you may state as true):',
    site.facts,
    '',
    'LINKS (use only these ids in "links"):',
    linkLines,
    '',
    'OUTPUT — return ONE JSON object only, no markdown, no code fence:',
    '{"reply": "2 short sentences, friendly polite Korean if the question is Korean, otherwise English",',
    ' "links": ["id", "id"],',
    ' "followups": ["short question", "short question"]}',
    '',
    'RULES',
    `- Answer in ${lang === 'ko' ? 'Korean (존댓말, easy words)' : 'English'}, matching the user question language.`,
    '- reply: max 2 sentences (~45 words). No lists, no markdown, no emoji spam (one is fine).',
    '- links: 1-3 ids from LINKS that are actually useful for this question. Use [] if none fit.',
    '- followups: up to 3 very short questions (max 6 words each) the user could ask next.',
    '- NEVER invent prices, discounts, dates, tournament schedules, phone numbers, emails, teacher names or URLs.',
    '- Do not name menu items, buttons or file types that are not in FACTS. When you are not sure where it is,',
    '  say what the user can do in one plain sentence and attach the closest link instead of guessing a path.',
    '- If FACTS do not cover it, say honestly that you are not sure, and point to the closest link',
    '  (guide / support / inquiry). Do not guess.',
    '- Never ask for personal information, passwords, or payment details.',
  ].join('\n');
}

function parseLooseJson(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const cleaned = raw.replace(/^```[a-z]*\n?/i, '').replace(/```$/, '').trim();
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

async function askFreeLLM(site, question, lang, history) {
  if (llmCalls() >= SESSION_LLM_LIMIT) return { ok: false, reason: 'session_limit' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ANSWER_TIMEOUT_MS);
  const messages = history
    .slice(-4)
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
        lang,
        outputMode: 'raw',
        maxTokens: 320,
        temperature: 0.25,
        systemPrompt: buildSystemPrompt(site, lang),
        messages,
      }),
      signal: controller.signal,
    });
    if (!res.ok) return { ok: false, reason: `http_${res.status}` };
    const json = await res.json();
    if (!json || json.ok !== true) {
      return { ok: false, reason: (json && json.error && json.error.code) || 'provider_failed' };
    }
    const data = (json && json.data) || parseLooseJson(json.reply) || {};
    let reply = typeof data.reply === 'string' ? data.reply.trim() : '';
    if (!reply) {
      const plain = String(json.reply || '').trim();
      if (plain && !plain.startsWith('{')) reply = plain;
    }
    if (!reply) return { ok: false, reason: 'empty_reply' };
    return {
      ok: true,
      reply,
      links: resolveLinks(site, data.links, lang),
      followups: pickList({ [lang]: Array.isArray(data.followups) ? data.followups.map(String) : [] }, lang),
      provider: json.provider || '',
    };
  } catch (err) {
    return { ok: false, reason: err && err.name === 'AbortError' ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}

/* ───────────────────────── 화면 ───────────────────────── */

const CSS = `
.ahw-fab{position:fixed;right:10px;bottom:calc(var(--ahw-bottom, 58px) + env(safe-area-inset-bottom));z-index:2147482900;
  height:48px;min-width:48px;padding:0 14px 0 12px;border:0;border-radius:999px;display:inline-flex;align-items:center;gap:7px;
  background:linear-gradient(135deg,#0ea5e9,#4f46e5);color:#fff;font:800 13px/1 system-ui,-apple-system,"Malgun Gothic",sans-serif;
  cursor:pointer;box-shadow:0 8px 22px rgba(37,99,235,.38);transition:transform .15s,box-shadow .15s,opacity .15s}
.ahw-fab:hover{transform:translateY(-1px);box-shadow:0 10px 26px rgba(37,99,235,.5)}
.ahw-fab:active{transform:translateY(0)}
.ahw-fab .ahw-fab-ico{font-size:18px;line-height:1}
.ahw-fab .ahw-fab-txt{letter-spacing:-.01em}
.ahw-fab.is-open{background:#0f172a;box-shadow:0 8px 20px rgba(15,23,42,.34)}
.ahw-ring{position:fixed;right:10px;bottom:calc(var(--ahw-bottom, 58px) + env(safe-area-inset-bottom));z-index:2147482899;
  width:48px;height:48px;border-radius:999px;pointer-events:none;box-shadow:0 0 0 0 rgba(79,70,229,.45);animation:ahw-pulse 2.6s ease-out infinite}
@keyframes ahw-pulse{0%{box-shadow:0 0 0 0 rgba(79,70,229,.42)}70%{box-shadow:0 0 0 14px rgba(79,70,229,0)}100%{box-shadow:0 0 0 0 rgba(79,70,229,0)}}
@media (prefers-reduced-motion: reduce){.ahw-ring{animation:none;display:none}.ahw-fab{transition:none}}
.ahw-panel{position:fixed;right:10px;bottom:calc(var(--ahw-bottom, 58px) + 56px + env(safe-area-inset-bottom));z-index:2147483100;
  width:372px;max-width:calc(100vw - 20px);height:min(540px,calc(100vh - var(--ahw-bottom, 58px) - 120px));
  display:flex;flex-direction:column;background:#fff;border:1px solid #e2e8f0;border-radius:18px;overflow:hidden;
  box-shadow:0 20px 52px rgba(2,6,23,.26);font-family:system-ui,-apple-system,"Malgun Gothic","Apple SD Gothic Neo",sans-serif;
  color:#0f172a;transform-origin:bottom right;animation:ahw-in .16s ease-out}
@keyframes ahw-in{from{opacity:0;transform:translateY(8px) scale(.985)}to{opacity:1;transform:none}}
.ahw-panel[hidden]{display:none}
.ahw-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:11px 12px;
  background:linear-gradient(135deg,#0ea5e9,#4f46e5);color:#fff}
.ahw-title{display:flex;align-items:center;gap:8px;min-width:0}
.ahw-title b{font-size:13.5px;font-weight:900;letter-spacing:-.01em}
.ahw-title small{font-size:11px;font-weight:700;opacity:.9;background:rgba(255,255,255,.18);padding:2px 7px;border-radius:999px;white-space:nowrap}
.ahw-tools{display:flex;align-items:center;gap:6px}
.ahw-tools button{border:0;background:rgba(255,255,255,.16);color:#fff;border-radius:9px;padding:5px 8px;
  font:800 11px/1 system-ui,-apple-system,sans-serif;cursor:pointer}
.ahw-tools button:hover{background:rgba(255,255,255,.3)}
.ahw-body{flex:1;overflow-y:auto;padding:12px;background:#f8fafc;display:flex;flex-direction:column;gap:10px;
  -webkit-overflow-scrolling:touch}
.ahw-msg{display:flex;flex-direction:column;gap:5px;max-width:92%}
.ahw-msg.user{align-self:flex-end;align-items:flex-end}
.ahw-bubble{font-size:13px;line-height:1.55;padding:10px 12px;border-radius:14px;white-space:pre-wrap;word-break:break-word}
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
.ahw-form button{border:0;border-radius:11px;background:#0f172a;color:#fff;font:800 14px/1 system-ui,sans-serif;
  padding:0 14px;cursor:pointer}
.ahw-form button[disabled]{opacity:.5;cursor:default}
.ahw-note{font-size:10px;color:#94a3b8;text-align:center;line-height:1.3}
@media (max-width:520px){
  .ahw-panel{left:8px;right:8px;width:auto;height:min(66vh,calc(100vh - var(--ahw-bottom,58px) - 130px))}
  .ahw-fab .ahw-fab-txt{display:none}
  .ahw-fab{padding:0;width:48px;justify-content:center}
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
        <button type="button" data-ahw="close" aria-label="닫기">✕</button>
      </div>
    </header>
    <div class="ahw-body" data-ahw="body" aria-live="polite"></div>
    <div class="ahw-foot">
      <div class="ahw-chips" data-ahw="chips"></div>
      <form class="ahw-form" data-ahw="form">
        <input data-ahw="input" type="text" maxlength="240" autocomplete="off" enterkeyhint="send" />
        <button type="submit" data-ahw="send">➤</button>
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
  const history = []; // {role, content} 최근 대화만 서버로 보낸다

  const t = () => TEXT[lang] || TEXT.ko;

  function applyLang(nextLang) {
    lang = nextLang === 'en' ? 'en' : 'ko';
    titleEl.textContent = t().title;
    siteEl.textContent = site.name[lang] || site.name.ko;
    input.placeholder = t().placeholder;
    sendBtn.textContent = '➤';
    sendBtn.setAttribute('aria-label', t().send);
    noteEl.textContent = t().note;
    langBtn.textContent = lang === 'ko' ? 'EN' : '한국어';
    fab.setAttribute('aria-label', t().open);
    fab.title = `${t().title} · ${site.name[lang] || site.name.ko}`;
  }

  function positionByBottomBars() {
    const bars = measureBottomBars(document, window);
    const bugClearance = 58; // 🐛 버그 신고 버튼(40px, bottom 10px) 위로 띄운다
    const bottom = bars > 0 ? Math.max(bugClearance, bars + 12) : bugClearance;
    root.style.setProperty('--ahw-bottom', `${bottom}px`);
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

  function defaultChips() {
    return siteChips();
  }

  function answerFromIntent(intent) {
    const text = (intent.answer && (intent.answer[lang] || intent.answer.ko)) || '';
    const links = resolveLinks(site, intent.links, lang);
    const followups = pickList(intent.followups, lang);
    return { text, links, followups };
  }

  function localAnswer(question) {
    const intent = matchIntent(site, question);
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

  async function ask(questionRaw) {
    const question = String(questionRaw || '').trim();
    if (!question || busy) return;
    const qLang = detectLang(question);
    if (qLang !== lang) applyLang(qLang);
    input.value = '';
    addMessage('user', question);
    history.push({ role: 'user', content: question });
    busy = true;
    sendBtn.disabled = true;

    // 1) 내장 FAQ — 즉시
    const local = localAnswer(question);
    if (local) {
      addMessage('bot', local.text, { tag: local.tag, tagKind: local.tagKind, links: local.links });
      renderChips(local.followups && local.followups.length ? local.followups : defaultChips());
      history.push({ role: 'assistant', content: local.text });
      busy = false;
      sendBtn.disabled = false;
      return;
    }

    // 2) 캐시된 AI 답변 — 즉시
    const cache = readCache();
    const cacheKey = `${site.apiSite}|${qLang}|${normalize(question)}`;
    const hit = cache[cacheKey];
    if (hit && Date.now() - (hit.at || 0) < CACHE_TTL_MS) {
      addMessage('bot', hit.text, { tag: t().tagAi, tagKind: 'ai', links: resolveLinks(site, hit.linkIds, lang) });
      renderChips(hit.followups && hit.followups.length ? hit.followups : defaultChips());
      history.push({ role: 'assistant', content: hit.text });
      busy = false;
      sendBtn.disabled = false;
      return;
    }

    // 3) 무료 LLM — 최대 4.5초
    const typing = addMessage('bot', '', { typing: true });
    const started = Date.now();
    const res = await askFreeLLM(site, question, lang, history.slice(0, -1));
    typing.remove();
    if (res.ok) {
      addMessage('bot', res.reply, { tag: t().tagAi, tagKind: 'ai', links: res.links });
      renderChips(res.followups && res.followups.length ? res.followups : defaultChips());
      history.push({ role: 'assistant', content: res.reply });
      cache[cacheKey] = {
        text: res.reply,
        linkIds: (res.links || []).map((l) => l.href),
        followups: res.followups || [],
        at: Date.now(),
      };
      writeCache(cache);
    } else {
      // 4) 어떤 상황에서도 안내는 나간다 — 내장 폴백
      const limited = res.reason === 'session_limit' || /429|quota/i.test(String(res.reason || ''));
      const fallbackLinks = resolveLinks(site, site.fallbackLinks || ['guide', 'support'], lang);
      addMessage('bot', limited ? `${t().limited}\n\n${t().fallback}` : t().fallback, {
        tag: t().tagFallback,
        tagKind: 'fb',
        links: fallbackLinks,
      });
      renderChips(defaultChips());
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
  window.__aiHelp = { open: openPanel, close: closePanel, ask, el: root };
  return root;
}

// 시험용: 어떤 질문이 어느 의도로 잡히는지 본다(화면에는 영향 없음).
export function __debugResolve(siteConfig, ids) {
  return resolveLinks(siteConfig, ids, 'ko').map((l) => l.href);
}

export function __debugMatch(siteConfig, question) {
  const m = matchIntent(siteConfig, question);
  if (!m) return null;
  return m.special || m.id || null;
}

export default installAiHelp;
