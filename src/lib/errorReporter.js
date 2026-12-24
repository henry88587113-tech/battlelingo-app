/**
 * errorReporter.js — 실시간 오류 자동 수집 + 🐛 버그 신고 버튼 (4개 사이트 공용)
 *
 * 영고 · 말문클릭 · 플레이온 · 배틀링고에 같은 파일로 들어간다. 고칠 때는 4개 저장소에 함께 반영한다.
 *
 * 왜 Firebase SDK 를 쓰지 않나
 *  · 사이트마다 Firebase 프로젝트가 달라서(영고 speak-young-go-live · 말문클릭 korean-click-flow ·
 *    플레이온 playon-academy · 배틀링고 자체 DB) SDK 앱을 하나 더 띄우면 번들이 커지고 초기화가 꼬인다.
 *  · 대신 playon-academy 의 Firestore REST API 에 익명 세션으로 바로 쓴다. 추가 용량 0KB, 비용 0원.
 *  · Firestore 규칙: 읽기는 공개, 쓰기는 로그인 세션만 — 익명 로그인으로 충족한다.
 *
 * 수집 내용
 *  · runtime_errors : window 'error' · 'unhandledrejection' · React ErrorBoundary 크래시
 *  · bug_reports     : 사용자가 🐛 버튼으로 직접 남긴 신고
 *
 * 안전장치
 *  · 같은 오류는 60초에 1건만 전송(스팸·폭주 방지)
 *  · 한 페이지에서 자동 수집은 최대 10건까지
 *  · localhost·127.0.0.1 에서는 보내지 않는다(개발 중 소음 방지)
 *  · 12/19 대회 문서(6b1656b5a577e5fc7dee2f4e) 등 서비스 데이터는 읽지도 쓰지도 않는다.
 *
 * 사용법 (main.jsx)
 *   import { installErrorCollector, BugErrorBoundary, installBugButton } from './lib/errorReporter';
 *   installErrorCollector({ site: 'younggo' });
 *   installBugButton({ site: 'younggo' });
 *   <BugErrorBoundary site="younggo"><App /></BugErrorBoundary>
 */
import React from 'react';

const FB = {
  projectId: 'playon-academy',
  apiKey: 'AIzaSyC9HzfiqS21HlJfK31lkr7YpIV4HLUTMqQ',
};
const SITE_LABELS = {
  younggo: '영고',
  malmun: '말문클릭',
  playon: '플레이온',
  battlelingo: '배틀링고',
};

const DEDUPE_MS = 60 * 1000;
const MAX_AUTO_PER_PAGE = 10;
const TOKEN_KEY = 'bmn_error_token_v1';

const sent = new Map(); // messageHash -> ts
let autoCount = 0;
let tokenCache = null;
let tokenExpiry = 0;

function nowIso() {
  return new Date().toISOString();
}

function isLocal() {
  const h = typeof location !== 'undefined' ? location.hostname : '';
  return h === 'localhost' || h === '127.0.0.1' || h === '' || h.endsWith('.local');
}

function routeOf() {
  try {
    return (location.pathname + location.search + location.hash).slice(0, 300);
  } catch {
    return '';
  }
}

function hash(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return String(h);
}

function stackTop(stack) {
  const line = String(stack || '').split('\n').find((l) => /at\s|@/.test(l) && !/errorReporter/.test(l));
  return String(line || '').trim().slice(0, 200);
}

function throttled(key) {
  const t = Date.now();
  const last = sent.get(key) || 0;
  if (t - last < DEDUPE_MS) return true;
  sent.set(key, t);
  return false;
}

async function getIdToken() {
  if (tokenCache && Date.now() < tokenExpiry) return tokenCache;
  // 같은 탭에서 이미 받아 둔 토큰이 있으면 재사용한다.
  try {
    const saved = JSON.parse(sessionStorage.getItem(TOKEN_KEY) || 'null');
    if (saved && saved.token && Date.now() < saved.exp) {
      tokenCache = saved.token;
      tokenExpiry = saved.exp;
      return tokenCache;
    }
  } catch {
    /* sessionStorage 차단 환경 무시 */
  }
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${FB.apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ returnSecureToken: true }),
  });
  if (!res.ok) return '';
  const json = await res.json();
  const token = json.idToken || '';
  if (token) {
    tokenCache = token;
    tokenExpiry = Date.now() + 50 * 60 * 1000;
    try {
      sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ token, exp: tokenExpiry }));
    } catch {
      /* noop */
    }
  }
  return token;
}

function toFields(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v == null || v === '') continue;
    if (k === 'ts' || k === 'created_at') fields[k] = { timestampValue: String(v) };
    else fields[k] = { stringValue: String(v).slice(0, 4000) };
  }
  return fields;
}

async function writeDoc(collection, data) {
  const token = await getIdToken();
  if (!token) return { ok: false, error: 'no-session' };
  const url = `https://firestore.googleapis.com/v1/projects/${FB.projectId}/databases/(default)/documents/${collection}?key=${FB.apiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ fields: toFields(data) }),
  });
  if (res.ok) {
    const json = await res.json().catch(() => ({}));
    return { ok: true, id: String(json.name || '').split('/').pop() };
  }
  if (res.status === 401 || res.status === 403) {
    tokenCache = null;
    tokenExpiry = 0;
    try {
      sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      /* noop */
    }
  }
  const body = await res.text().catch(() => '');
  return { ok: false, error: `${res.status} ${body.slice(0, 120)}` };
}

/**
 * 교차 출처(외부) 스크립트에서 난 오류는 브라우저 보안 정책 때문에
 * 메시지가 정확히 "Script error." / "Script error" 이고 스택이 비어 있다.
 * 사이트 코드와 무관한 외부 확장·스크립트 소음이므로 runtime_errors 로 보내지 않는다.
 * (2026-12-21 20:43 /battlelingo-app/mypage "Script error." 1건이 이 패턴이었다 — 12/24 추가)
 */
export function isCrossOriginScriptError(message, stack) {
  const m = String(message || '').trim();
  const s = String(stack || '').trim();
  return (m === 'Script error.' || m === 'Script error') && !s;
}

/** 런타임 오류 1건 기록 (자동 수집) */
export function reportRuntimeError({ site, message, stack, source = 'auto' }) {
  if (isLocal()) return Promise.resolve({ ok: false, skipped: 'local' });
  const msg = String(message || '').slice(0, 800);
  if (!msg) return Promise.resolve({ ok: false, skipped: 'empty' });
  if (isCrossOriginScriptError(msg, stack)) return Promise.resolve({ ok: false, skipped: 'cross-origin' });
  const key = `${site}|${routeOf()}|${msg}`;
  if (throttled(key)) return Promise.resolve({ ok: false, skipped: 'duplicate' });
  if (autoCount >= MAX_AUTO_PER_PAGE) return Promise.resolve({ ok: false, skipped: 'limit' });
  autoCount += 1;
  return writeDoc('runtime_errors', {
    site,
    site_label: SITE_LABELS[site] || site,
    route: routeOf(),
    message: msg,
    stack_top: stackTop(stack),
    source,
    ts: nowIso(),
    ua: navigator.userAgent.slice(0, 300),
    status: 'new',
  }).catch(() => ({ ok: false, error: 'network' }));
}

/* ── 🚨 사용자 실시간 막힘(조용한 실패) 신고 ─────────────────────────
 * 빨간 JS 오류 창 없이 조용히 막히는 사용자 실패를 runtime_errors 에 category:'user_block' 1줄로 보낸다.
 * 관제탑(bmn-monitor) 맨 위 「🚨 사용자 실시간 막힘」 카드에 사이트·기능·코드·기종·시각이 바로 보인다.
 *  · 개인정보 0 — 이메일·이름·비밀번호·토큰은 절대 보내지 않는다(scrubPii 로 한 번 더 지운다)
 *  · 같은 실패(action+code+message)는 30초에 1건만
 *  · localhost / QA(?qa=1·e2e=1·robot=1·exclude=1·me=1, navigator.webdriver, Headless UA, bmn_exclude_visit) 자동 제외
 *  · 실패해도 게임·로그인 흐름에는 아무 영향 없음(조용히 무시)
 */
const BLOCK_DEDUPE_MS = 30 * 1000;
const BLOCK_MAX_PER_PAGE = 20;
const blockSent = new Map();
let blockCount = 0;
const BLOCK_EXCLUDE_UA_RE = /HeadlessChrome|Playwright|Puppeteer|bot|crawler|spider/i;
const BLOCK_EXCLUDE_URL_RE = /(?:^|[?&#])(?:qa|e2e|robot|exclude|me)=1(?:&|$)/i;

export function isQaOrLocal() {
  if (isLocal()) return true;
  try {
    if (typeof location !== 'undefined' && BLOCK_EXCLUDE_URL_RE.test(`${location.search || ''}&${location.hash || ''}`)) return true;
  } catch { /* noop */ }
  try {
    if (typeof navigator !== 'undefined') {
      if (navigator.webdriver === true) return true;
      if (BLOCK_EXCLUDE_UA_RE.test(navigator.userAgent || '')) return true;
    }
  } catch { /* noop */ }
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem('bmn_exclude_visit') === '1') return true;
  } catch { /* noop */ }
  return false;
}

/** 이메일·토큰·비밀번호처럼 보이는 조각은 지운다 — 남는 것은 '어떤 기능이 어떤 코드로 막혔는지' 뿐 */
export function scrubPii(text) {
  let s = String(text || '');
  s = s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '(이메일)');
  s = s.replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer (토큰)');
  s = s.replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}/g, '(토큰)');
  s = s.replace(/(password|passwd|pwd|token|secret|idToken|refreshToken)\s*[=:]\s*\S+/gi, '$1=(가림)');
  return s;
}

function isMobileDevice() {
  try {
    const ua = String(navigator.userAgent || '');
    if (/iPad|iPhone|iPod|Android|Mobile/i.test(ua)) return true;
    if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(max-width: 820px)').matches) return true;
  } catch { /* noop */ }
  return false;
}

/**
 * 사용자 실시간 막힘 신고 — reportUserBlock({ site, action, code, message })
 *  action: login · signup · game_start · score_save · room_join · room_create · tikitaka · mic · voice · broadcast …
 */
export function reportUserBlock({ site, action, code = '', message = '' } = {}) {
  try {
    if (isQaOrLocal()) return Promise.resolve({ ok: false, skipped: 'qa-or-local' });
    const act = String(action || 'unknown').slice(0, 40);
    const cd = String(code || '').slice(0, 80);
    const msg = scrubPii(String(message || '')).slice(0, 400);
    const key = `block|${site}|${act}|${cd}|${msg.slice(0, 120)}`;
    const now = Date.now();
    const last = blockSent.get(key) || 0;
    if (now - last < BLOCK_DEDUPE_MS) return Promise.resolve({ ok: false, skipped: 'duplicate' });
    if (blockCount >= BLOCK_MAX_PER_PAGE) return Promise.resolve({ ok: false, skipped: 'limit' });
    blockSent.set(key, now);
    blockCount += 1;
    return writeDoc('runtime_errors', {
      site,
      site_label: SITE_LABELS[site] || site,
      category: 'user_block',
      action: act,
      code: cd,
      device: isMobileDevice() ? 'mobile' : 'pc',
      message: msg || `${act} 실패`,
      route: routeOf(),
      source: 'user_block',
      ts: nowIso(),
      ua: String((typeof navigator !== 'undefined' && navigator.userAgent) || '').slice(0, 300),
      status: 'new',
    }).catch(() => ({ ok: false, error: 'network' }));
  } catch (e) {
    return Promise.resolve({ ok: false, error: String((e && e.message) || e) });
  }
}

/** 사용자가 남긴 버그 신고 */
export function reportUserBug({ site, message, contact = '' }) {
  const text = String(message || '').trim().slice(0, 1000);
  if (!text) return Promise.resolve({ ok: false, error: 'empty' });
  return writeDoc('bug_reports', {
    site,
    site_label: SITE_LABELS[site] || site,
    route: routeOf(),
    message: text,
    contact: String(contact || '').trim().slice(0, 120),
    ts: nowIso(),
    ua: navigator.userAgent.slice(0, 300),
    status: 'new',
  }).catch(() => ({ ok: false, error: 'network' }));
}

/** 전역 오류 수집기 설치 — 앱 시작 때 1번 부른다. */
export function installErrorCollector({ site }) {
  if (typeof window === 'undefined' || window.__bmnErrorCollector) return;
  window.__bmnErrorCollector = { site };
  window.addEventListener('error', (event) => {
    // 외부 스크립트 로드 실패도 잡되, Firestore/인증 요청 실패는 소음이 커서 건너뛴다.
    const msg = event?.message || (event?.target && `resource load failed: ${event.target.src || event.target.href || ''}`) || '';
    if (/firestore|identitytoolkit|net::ERR|Failed to load resource/i.test(String(msg))) return;
    const stack = event?.error?.stack || '';
    // 교차 출처 외부 스크립트의 빈 "Script error." 소음은 버린다.
    if (isCrossOriginScriptError(msg, stack)) return;
    reportRuntimeError({ site, message: msg, stack });
  });
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason;
    const msg = typeof reason === 'string' ? reason : (reason?.message || String(reason || ''));
    if (/firestore|identitytoolkit|net::ERR|AbortError/i.test(String(msg))) return;
    if (isCrossOriginScriptError(msg, reason?.stack || '')) return;
    reportRuntimeError({ site, message: msg || 'unhandledrejection', stack: reason?.stack || '', source: 'promise' });
  });
  // 검수용: 콘솔에서 window.bmnReportError('메시지') 로 1건 보낼 수 있게 한다.
  window.bmnReportError = (message) => reportRuntimeError({ site, message, stack: '', source: 'manual' });
  // 검수용: 콘솔에서 window.bmnReportUserBlock({ action: 'login', code: 'test', message: '…' }) 로 1건 보낼 수 있게 한다.
  window.bmnReportUserBlock = (opts) => reportUserBlock({ site, ...(opts || {}) });
}

/* ── React 크래시 경계 ─────────────────────────────────────── */
export class BugErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { crashed: false };
  }

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  componentDidCatch(error, info) {
    const site = this.props.site || 'unknown';
    reportRuntimeError({
      site,
      message: `[React] ${error?.message || error}`,
      stack: `${error?.stack || ''}\n${info?.componentStack || ''}`,
      source: 'boundary',
    });
  }

  render() {
    if (!this.state.crashed) return this.props.children;
    return React.createElement(
      'div',
      {
        style: {
          minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center',
          justifyContent: 'center', gap: 14, padding: 24, textAlign: 'center',
          fontFamily: 'system-ui, -apple-system, "Malgun Gothic", sans-serif',
        },
      },
      React.createElement('div', { style: { fontSize: 44 } }, '🛠️'),
      React.createElement('div', { style: { fontSize: 18, fontWeight: 800, color: '#0f172a' } }, '화면을 그리는 중 문제가 생겼어요'),
      React.createElement('div', { style: { fontSize: 13, color: '#64748b', lineHeight: 1.6 } },
        '이 내용은 자동으로 개발팀에 전달됐습니다. 새로고침하면 대부분 바로 돌아갑니다.'),
      React.createElement(
        'button',
        {
          type: 'button',
          onClick: () => location.reload(),
          style: {
            border: 0, borderRadius: 12, padding: '12px 20px', fontWeight: 800, fontSize: 14,
            background: '#0f172a', color: '#fff', cursor: 'pointer',
          },
        },
        '🔄 새로고침',
      ),
    );
  }
}

/* ── 🐛 버그 신고 버튼 ─────────────────────────────────────── */
const CSS = `
.bmn-bug-btn{position:fixed;right:calc(var(--bl-float-right, 6px) + 3px);bottom:calc(var(--bl-float-bars, 0px) + 64px + env(safe-area-inset-bottom));z-index:2147483000;
  display:inline-grid;place-items:center;border:1px solid rgba(148,163,184,.55);border-radius:999px;width:38px;height:38px;padding:0;
  background:rgba(51,65,85,.94);color:#fff;font-size:17px;line-height:1;cursor:pointer;
  box-shadow:0 4px 14px rgba(2,6,23,.32);transition:opacity .15s,transform .15s,background .15s;font-family:inherit}
.bmn-bug-btn:hover{transform:translateY(-1px);background:#475569;border-color:#cbd5e1}
.bmn-bug-btn:active{transform:translateY(0)}
.bmn-bug-btn .bmn-bug-label{display:none}
@media print{.bmn-bug-btn{display:none}}
.bmn-bug-back{position:fixed;inset:0;z-index:2147483001;background:rgba(2,6,23,.55);display:flex;
  align-items:flex-end;justify-content:center;padding:14px}
.bmn-bug-card{width:100%;max-width:440px;background:#fff;border-radius:18px;padding:16px;box-shadow:0 18px 48px rgba(2,6,23,.32);
  font-family:system-ui,-apple-system,"Malgun Gothic",sans-serif;color:#0f172a}
.bmn-bug-card h3{margin:0 0 4px;font-size:16px;font-weight:900}
.bmn-bug-card p{margin:0 0 10px;font-size:12px;color:#64748b;line-height:1.5}
.bmn-bug-card textarea,.bmn-bug-card input{width:100%;box-sizing:border-box;border:1.5px solid #e2e8f0;border-radius:11px;
  padding:10px 11px;font-size:13px;font-family:inherit;outline:none;margin-bottom:8px;background:#f8fafc;color:#0f172a}
.bmn-bug-card textarea:focus,.bmn-bug-card input:focus{border-color:#0ea5e9;background:#fff}
.bmn-bug-row{display:flex;gap:8px;margin-top:2px}
.bmn-bug-row button{flex:1;border:0;border-radius:12px;padding:12px;font-size:13.5px;font-weight:900;cursor:pointer;font-family:inherit}
.bmn-bug-send{background:#0f172a;color:#fff}
.bmn-bug-send[disabled]{opacity:.55;cursor:default}
.bmn-bug-cancel{background:#eef2f7;color:#334155}
.bmn-bug-done{font-size:13px;font-weight:800;color:#047857;background:#ecfdf5;border:1px solid #a7f3d0;
  border-radius:11px;padding:11px;text-align:center;margin-bottom:8px}
`;

function injectCss() {
  if (document.getElementById('bmn-bug-style')) return;
  const style = document.createElement('style');
  style.id = 'bmn-bug-style';
  style.textContent = CSS;
  document.head.appendChild(style);
}

/** 🐛 버그 신고 버튼 + 입력창 설치 */
export function installBugButton({ site }) {
  if (typeof document === 'undefined' || document.getElementById('bmn-bug-btn')) return;
  injectCss();
  const btn = document.createElement('button');
  btn.id = 'bmn-bug-btn';
  btn.className = 'bmn-bug-btn';
  btn.type = 'button';
  btn.title = '불편한 점을 알려 주세요';
  btn.innerHTML = '<span aria-hidden="true">🐛</span><span class="bmn-bug-label"> 버그 신고</span>';

  const open = () => {
    const back = document.createElement('div');
    back.className = 'bmn-bug-back';
    back.innerHTML = `
      <div class="bmn-bug-card" role="dialog" aria-modal="true" aria-label="버그 신고">
        <h3>🐛 버그 신고</h3>
        <p>불편한 점을 한 줄로 알려 주세요. 지금 화면 주소와 함께 개발팀에 바로 전달됩니다.</p>
        <div class="bmn-bug-done" style="display:none"></div>
        <textarea id="bmn-bug-msg" rows="3" maxlength="1000" placeholder="예) 방탈출 3번 문에서 정답을 맞혔는데 안 열려요"></textarea>
        <input id="bmn-bug-contact" type="text" maxlength="120" placeholder="연락처(선택) — 답을 받고 싶으면 적어 주세요" />
        <div class="bmn-bug-row">
          <button type="button" class="bmn-bug-cancel" id="bmn-bug-cancel">취소</button>
          <button type="button" class="bmn-bug-send" id="bmn-bug-send">보내기</button>
        </div>
      </div>`;
    document.body.appendChild(back);
    const msgEl = back.querySelector('#bmn-bug-msg');
    const contactEl = back.querySelector('#bmn-bug-contact');
    const sendEl = back.querySelector('#bmn-bug-send');
    const doneEl = back.querySelector('.bmn-bug-done');
    const close = () => back.remove();
    msgEl.focus();
    back.addEventListener('click', (e) => { if (e.target === back) close(); });
    back.querySelector('#bmn-bug-cancel').addEventListener('click', close);
    sendEl.addEventListener('click', async () => {
      const text = msgEl.value.trim();
      if (!text) { msgEl.focus(); msgEl.placeholder = '내용을 한 줄 적어 주세요'; return; }
      sendEl.disabled = true;
      sendEl.textContent = '보내는 중…';
      const res = await reportUserBug({ site, message: text, contact: contactEl.value });
      sendEl.disabled = false;
      sendEl.textContent = '보내기';
      if (res.ok) {
        doneEl.style.display = 'block';
        doneEl.textContent = '✅ 접수됐습니다. 고맙습니다!';
        msgEl.value = '';
        contactEl.value = '';
        setTimeout(close, 1600);
      } else {
        doneEl.style.display = 'block';
        doneEl.style.background = '#fef2f2';
        doneEl.style.borderColor = '#fecaca';
        doneEl.style.color = '#b91c1c';
        doneEl.textContent = '전송이 안 됐어요. 잠시 뒤 다시 시도해 주세요.';
      }
    });
  };

  btn.addEventListener('click', open);
  document.body.appendChild(btn);
  // 게임 화면(미로 등)은 플로팅 🐛 를 숨기는 대신 화면 안의 신고 버튼이 이 함수를 부른다.
  try {
    window.__blBugOpen = open;
  } catch {
    /* window 가 잠겨 있으면 넘어간다 */
  }
}
