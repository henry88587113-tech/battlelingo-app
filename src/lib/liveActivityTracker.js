/**
 * liveActivityTracker.js — 비로그인 실제 사람 실시간 활동 추적 (5개 사이트 공용)
 *
 * 숫자와 최근 활동은 통합 관제탑(bmn-monitor)의 「👥 실제 사람 실시간 활동」에 그대로 나타난다.
 * 배틀링고 · 영고 · 말문클릭 · 플레이온(younggo-academy) · PLAY ON 3D 에 같은 로직으로 들어간다.
 *
 * 무엇을 세나 (핵심 5가지 + 나감)
 *  · visit         사이트에 들어옴 (세션 첫 화면)
 *  · game_start    게임 시작 — 게임/방탈출/대결/3D 방 화면에 들어감
 *  · game_complete 완주 — 결과 화면(게임 완료·탈출 성공·시험 결과)
 *  · login_click   로그인 버튼 클릭 (전환 의도)
 *  · install_click 앱 설치(다운로드) 버튼 클릭 (전환 의도)
 *  · leave         화면을 떠남(pagehide·visibilitychange, 마지막 화면)
 *
 * 개인정보 0
 *  · 이메일·이름·전화번호·원본 IP·UA 를 보내지 않는다.
 *  · 무작위 익명 세션 ID(sid — sessionStorage, 탭을 닫으면 사라짐) + 기기 구분(mobile/desktop)만 남긴다.
 *
 * 저장 위치 (playon-academy Firestore, ₩0 Spark 한도)
 *  · `live_activity/{day}_{sid}_{site}_{event}_{routeHash}` 문서 1건 = 활동 1건.
 *  · 문서 ID 가 세션·이벤트·화면마다 정해져 있어 같은 일은 한 번만 남는다(덮어쓰기 = 중복 0).
 *  · 한 세션(탭)에서 최대 20건까지만 보낸다(로봇·스팸이 와도 쓰기 폭주 없음).
 *  · 관제탑은 최근 15건(feed) + 사이트·이벤트별 집계(오늘)만 읽는다.
 *  · 규칙(playon-academy firestore.rules catch-all): 읽기 공개 · 쓰기 로그인 세션 — 방문자에게
 *    보이지 않는 익명 세션으로 쓴다. 규칙 변경 없이 그대로 동작한다.
 *
 * 실제 사람만 (siteVisitCounter.js 와 같은 제외 가드)
 *  · navigator.webdriver === true (Playwright·Puppeteer 등)
 *  · UA 에 HeadlessChrome·Playwright·Puppeteer·bot·crawler·spider
 *  · 주소(query/hash)에 qa=1·e2e=1·robot=1·exclude=1·me=1
 *  · localStorage bmn_exclude_visit === '1' (me=1·exclude=1 로 한 번 열면 이 기기는 계속 제외)
 *  · localhost · 127.0.0.1
 *  ⇒ 제외 대상이면 리스너·타이머·Firestore 요청을 아예 만들지 않는다(쓰기 0).
 *
 * 사용법 (main.jsx)
 *   import { installLiveActivity } from './lib/liveActivityTracker';
 *   installLiveActivity({ site: 'younggo', playRoutes: [/^\/game\//], completeRoutes: [/\/result/] });
 *
 * 화면(컴포넌트)에서 직접 완주를 알릴 때
 *   trackLiveActivity('game_complete');
 */

const FB = {
  projectId: 'playon-academy',
  apiKey: 'AIzaSyC9HzfiqS21HlJfK31lkr7YpIV4HLUTMqQ',
};
const COLLECTION = 'live_activity';
const TOKEN_KEY = 'bmn_install_token_v1'; // siteVisitCounter·appInstallCounter 와 같은 익명 세션을 재사용한다
const SID_KEY = 'bmn_act_sid_v1';
const DONE_KEY = 'bmn_act_done_v1';
const COUNT_KEY = 'bmn_act_count_v1';
const MAX_EVENTS_PER_SESSION = 20;
const EXCLUDE_KEY = 'bmn_exclude_visit';
const EXCLUDE_UA_RE = /HeadlessChrome|Playwright|Puppeteer|bot|crawler|spider/i;
const EXCLUDE_URL_RE = /(?:^|[?&#])(?:qa|e2e|robot|exclude|me)=1(?:&|$)/i;
const OPT_OUT_URL_RE = /(?:^|[?&#])(?:exclude|me)=1(?:&|$)/i;
const BASE_PATH_RE = /^\/(?:battlelingo-app|speak-young-go|korean-click-flow|younggo-academy|playon-3d)(?=\/|$)/i;
const EVENTS = ['visit', 'game_start', 'game_complete', 'login_click', 'install_click', 'leave'];
const LOGIN_RE = /(로그인|log\s?in|sign\s?in)/i;
const INSTALL_RE = /(앱\s*설치|앱\s*다운로드|홈\s*화면에\s*추가|install\s*(the\s*)?app|download\s*(the\s*)?app|add\s*to\s*(home|home\s*screen))/i;
/* 결과 화면에만 나오는 문구 — 완료를 컴포넌트에서 직접 알리지 못한 화면의 안전망 */
const COMPLETE_TEXT_RE = /(축하합니다|축하해요|게임\s*완료|퀴즈\s*완료|학습\s*완료|미션\s*완료|탈출\s*성공|방탈출\s*성공|다시\s*도전|congratulations|game\s*complete|quiz\s*complete|you\s*escaped)/i;

let tokenCache = null;
let tokenExpiry = 0;
let cfg = null;
let inited = false;
let lastRoute = '';

function isLocal() {
  const h = typeof location !== 'undefined' ? location.hostname : '';
  return h === 'localhost' || h === '127.0.0.1' || h === '' || h.endsWith('.local');
}

/**
 * QA 로봇·헤드리스 브라우저·자동화 실행이면 true — 활동 추적에서 제외한다.
 * (siteVisitCounter.js / appInstallCounter.js 의 isAutomatedOrExcluded 와 같은 규칙)
 */
export function isAutomatedOrExcluded() {
  // 주소 플래그(특히 ?me=1/?exclude=1 옵트아웃 저장)는 다른 조건보다 먼저 확인한다 —
  // 자동화 브라우저 등으로 열어도 옵트아웃 저장은 그대로 남게 한다.
  if (typeof location !== 'undefined') {
    try {
      const url = `${location.search || ''}&${location.hash || ''}`;
      if (EXCLUDE_URL_RE.test(url)) {
        if (OPT_OUT_URL_RE.test(url)) {
          try {
            localStorage.setItem(EXCLUDE_KEY, '1');
          } catch (e) {
            /* 무시 */
          }
        }
        return true;
      }
    } catch (e) {
      /* 무시 */
    }
  }
  if (typeof location !== 'undefined') {
    const h = location.hostname || '';
    if (h === 'localhost' || h === '127.0.0.1') return true;
  }
  if (typeof navigator !== 'undefined') {
    try {
      if (navigator.webdriver === true) return true;
      if (EXCLUDE_UA_RE.test(navigator.userAgent || '')) return true;
    } catch (e) {
      /* 무시 */
    }
  }
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(EXCLUDE_KEY) === '1') return true;
  } catch (e) {
    /* 저장소가 막힌 브라우저는 무시 */
  }
  return false;
}

/** 한국 날짜 YYYY-MM-DD (KST) */
export function kstDay(ms = Date.now()) {
  const d = new Date(ms + 9 * 60 * 60 * 1000);
  const p = (n) => (n < 10 ? '0' : '') + n;
  return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
}

/** 기기 구분 — 아주 굵게 mobile / desktop 만 (UA 원문은 보내지 않는다) */
export function deviceOf() {
  try {
    const ua = navigator.userAgent || '';
    if (/Android|iPhone|iPad|iPod|Windows Phone|Mobile/i.test(ua)) return 'mobile';
    if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) return 'mobile';
  } catch (e) {
    /* 무시 */
  }
  return 'desktop';
}

function newSid() {
  let rand = '';
  try {
    const buf = new Uint8Array(10);
    (window.crypto || window.msCrypto).getRandomValues(buf);
    rand = Array.prototype.map.call(buf, (b) => ('0' + b.toString(16)).slice(-2)).join('');
  } catch (e) {
    rand = Math.random().toString(16).slice(2, 12) + Math.random().toString(16).slice(2, 12);
  }
  return 's' + rand;
}

/** 이 탭(세션)의 익명 세션 ID — sessionStorage 에만 둔다. 탭을 닫으면 사라진다. */
function getSid() {
  try {
    const saved = sessionStorage.getItem(SID_KEY);
    if (saved && /^[a-z0-9]{6,32}$/.test(saved)) return saved;
  } catch (e) {
    /* 무시 */
  }
  const sid = newSid();
  try {
    sessionStorage.setItem(SID_KEY, sid);
  } catch (e) {
    /* 무시 */
  }
  return sid;
}

/** 화면 경로만 남긴다 — 쿼리(?ref=… 등)는 버리고, 사이트 하위 경로 접두사는 뗀다. */
export function normalizeRoute(raw) {
  let p = String(raw == null ? '/' : raw);
  try {
    p = decodeURIComponent(p);
  } catch (e) {
    /* 무시 */
  }
  p = p.split('?')[0].split('&')[0].split('#')[0] || '/';
  if (p.indexOf('#/') === 0) p = p.slice(1);
  if (p.indexOf('/') !== 0) p = '/' + p;
  p = p.replace(BASE_PATH_RE, '');
  p = p.replace(/\/+$/, '');
  if (!p) p = '/';
  if (p.length > 64) p = p.slice(0, 64);
  return p;
}

export function currentRoute() {
  try {
    if (location.hash && location.hash.indexOf('#/') === 0) return normalizeRoute(location.hash.slice(1));
    return normalizeRoute(location.pathname || '/');
  } catch (e) {
    return '/';
  }
}

/** 짧은 해시(36진수) — 문서 ID 에 화면 경로를 안전하게 담기 위해 */
function hash36(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return h.toString(36);
}

function doneList() {
  try {
    const arr = JSON.parse(sessionStorage.getItem(DONE_KEY) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}

function markDone(key) {
  try {
    const arr = doneList();
    if (arr.indexOf(key) === -1) arr.push(key);
    sessionStorage.setItem(DONE_KEY, JSON.stringify(arr.slice(-80)));
  } catch (e) {
    /* 무시 */
  }
}

function sentCount() {
  try {
    return Number(sessionStorage.getItem(COUNT_KEY) || 0) || 0;
  } catch (e) {
    return 0;
  }
}

function bumpSentCount() {
  try {
    sessionStorage.setItem(COUNT_KEY, String(sentCount() + 1));
  } catch (e) {
    /* 무시 */
  }
}

async function getIdToken() {
  if (tokenCache && Date.now() < tokenExpiry) return tokenCache;
  try {
    const saved = JSON.parse(sessionStorage.getItem(TOKEN_KEY) || 'null');
    if (saved && saved.token && Date.now() < saved.exp) {
      tokenCache = saved.token;
      tokenExpiry = saved.exp;
      return tokenCache;
    }
  } catch (e) {
    /* 무시 */
  }
  try {
    const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${FB.apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ returnSecureToken: true }),
    });
    if (!res.ok) return '';
    const json = await res.json().catch(() => ({}));
    const token = json.idToken || '';
    if (token) {
      tokenCache = token;
      tokenExpiry = Date.now() + 50 * 60 * 1000;
      try {
        sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ token, exp: tokenExpiry }));
      } catch (e) {
        /* 무시 */
      }
    }
    return token;
  } catch (e) {
    return '';
  }
}

async function send(event, route) {
  const token = await getIdToken();
  if (!token) return { ok: false, error: 'no-session' };
  const site = cfg.site;
  const day = kstDay();
  const sid = getSid();
  const docId = `${day}_${sid}_${site}_${event}_${hash36(route || '/')}`;
  const base = `projects/${FB.projectId}/databases/(default)/documents`;
  const docName = `${base}/${COLLECTION}/${docId}`;
  const fields = {
    site: { stringValue: site },
    event: { stringValue: event },
    route: { stringValue: route || '/' },
    device: { stringValue: deviceOf() },
    sid: { stringValue: sid },
    day: { stringValue: day },
    siteDay: { stringValue: `${site}|${day}` },
    bucket: { stringValue: `${site}|${day}|${event}` },
  };
  const body = {
    writes: [
      {
        update: { name: docName, fields },
        updateMask: { fieldPaths: Object.keys(fields) },
        updateTransforms: [{ fieldPath: 'ts', setToServerValue: 'REQUEST_TIME' }],
      },
    ],
  };
  try {
    const res = await fetch(`https://firestore.googleapis.com/v1/${base}:commit?key=${FB.apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
      keepalive: true,
    });
    if (res.ok) return { ok: true, id: docId };
    if (res.status === 401 || res.status === 403) {
      tokenCache = null;
      tokenExpiry = 0;
      try {
        sessionStorage.removeItem(TOKEN_KEY);
      } catch (e) {
        /* 무시 */
      }
    }
    return { ok: false, error: `HTTP ${res.status}` };
  } catch (e) {
    return { ok: false, error: 'network' };
  }
}

/**
 * 활동 1건 기록.
 *  · visit·login_click·install_click·leave 는 세션(탭)마다 1번.
 *  · game_start·game_complete 는 세션 + 화면 경로마다 1번.
 *  · 한 세션에서 20건을 넘기면 보내지 않는다.
 */
export function trackLiveActivity(event, route) {
  if (EVENTS.indexOf(event) === -1) return Promise.resolve({ ok: false, error: 'bad-event' });
  if (typeof window === 'undefined' || !cfg || !cfg.site) return Promise.resolve({ ok: false, skipped: 'no-config' });
  if (isLocal()) return Promise.resolve({ ok: false, skipped: 'local' });
  if (isAutomatedOrExcluded()) return Promise.resolve({ ok: false, skipped: 'automated' });
  const r = normalizeRoute(route == null ? currentRoute() : route);
  const perRoute = event === 'game_start' || event === 'game_complete';
  const key = perRoute ? `${event}|${r}` : event;
  const done = doneList();
  if (done.indexOf(key) !== -1) return Promise.resolve({ ok: false, skipped: 'already' });
  if (sentCount() >= MAX_EVENTS_PER_SESSION) return Promise.resolve({ ok: false, skipped: 'cap' });
  markDone(key);
  bumpSentCount();
  return send(event, r);
}

function matchesAny(list, route) {
  if (!list || !list.length) return false;
  for (let i = 0; i < list.length; i += 1) {
    try {
      if (list[i].test(route)) return true;
    } catch (e) {
      /* 잘못된 정규식은 무시 */
    }
  }
  return false;
}

function clickTrack(e) {
  try {
    const t = e && e.target;
    if (!t || !t.closest) return;
    const el = t.closest('a,button,[role="button"],summary,label') || t;
    const attr = (el.getAttribute && (el.getAttribute('data-bmn-track') || el.getAttribute('aria-label') || '')) || '';
    let text = '';
    try {
      text = String(el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
    } catch (err) {
      text = '';
    }
    if (text.length > 30) text = text.slice(0, 30);
    const label = `${text} ${attr}`.trim();
    const href = (el.getAttribute && el.getAttribute('href')) || '';
    const cls = typeof el.className === 'string' ? el.className : '';
    const isInstall =
      el.hasAttribute('data-pwa-install') ||
      /(^|\s)(install|install_click)(\s|$)/i.test(attr) ||
      INSTALL_RE.test(label) ||
      /install/i.test(el.id || '') ||
      /\b(pwa-install|install-btn|app-install)/i.test(cls);
    if (isInstall) {
      trackLiveActivity('install_click', currentRoute()).catch(() => {});
      return;
    }
    const isLogin =
      (text.length > 0 && text.length <= 16 && LOGIN_RE.test(text)) ||
      /(^|\s)(login|signin|login_click)(\s|$)/i.test(attr) ||
      /(#\/|\/)(login|signin|auth)(\/|$|\?)/i.test(href);
    if (isLogin) trackLiveActivity('login_click', currentRoute()).catch(() => {});
  } catch (err) {
    /* 무시 */
  }
}

/**
 * 추적 설치 — 앱 시작 때 1번 부른다.
 *  opts = { site, playRoutes?: RegExp[], completeRoutes?: RegExp[] }
 */
export function installLiveActivity(opts = {}) {
  if (typeof window === 'undefined' || !opts.site || inited) return;
  inited = true;
  cfg = {
    site: opts.site,
    playRoutes: opts.playRoutes || [],
    completeRoutes: opts.completeRoutes || [],
    delayMs: opts.delayMs == null ? 1400 : opts.delayMs,
  };
  const excluded = isAutomatedOrExcluded(); // QA 로봇·헤드리스·자동화(+ ?me=1/?exclude=1 옵트아웃)
  window.__bmnLiveActivity = { site: cfg.site, excluded };
  window.bmnLiveActivity = {
    site: cfg.site,
    excluded,
    route: currentRoute,
    track: (event, route) => (excluded ? Promise.resolve({ ok: false, skipped: 'automated' }) : trackLiveActivity(event, route)),
  };
  if (excluded) return; // 자동화·옵트아웃 기기는 여기서 끝 — 리스너·타이머·요청 0

  lastRoute = currentRoute();

  // ① visit — 첫 화면을 그리는 것을 막지 않도록 잠깐 뒤에 조용히
  const fireVisit = () => {
    trackLiveActivity('visit', currentRoute()).catch(() => ({}));
  };
  if (document.readyState === 'complete') window.setTimeout(fireVisit, cfg.delayMs);
  else window.addEventListener('load', () => window.setTimeout(fireVisit, cfg.delayMs), { once: true });

  // ② 화면 이동 감시 — 게임 화면에 들어가면 game_start, 결과 화면이면 game_complete
  const check = () => {
    const r = currentRoute();
    if (r !== lastRoute) {
      lastRoute = r;
      if (matchesAny(cfg.completeRoutes, r)) trackLiveActivity('game_complete', r).catch(() => {});
      else if (matchesAny(cfg.playRoutes, r)) trackLiveActivity('game_start', r).catch(() => {});
    }
    return r;
  };
  window.addEventListener('hashchange', check);
  window.addEventListener('popstate', check);
  try {
    ['pushState', 'replaceState'].forEach((m) => {
      const orig = history[m];
      if (typeof orig !== 'function') return;
      history[m] = function () {
        const out = orig.apply(this, arguments);
        window.setTimeout(check, 60);
        return out;
      };
    });
  } catch (e) {
    /* 무시 */
  }
  window.setInterval(check, 900);
  if (matchesAny(cfg.completeRoutes, lastRoute)) trackLiveActivity('game_complete', lastRoute).catch(() => {});
  else if (matchesAny(cfg.playRoutes, lastRoute)) trackLiveActivity('game_start', lastRoute).catch(() => {});

  // ③ 전환 의도 클릭 — 로그인 · 앱 설치 버튼
  document.addEventListener('click', clickTrack, true);

  // ④ 결과 화면 문구 안전망 — 컴포넌트에서 따로 알리지 못한 완료 화면
  let probeTimer = 0;
  const checkCompleteText = () => {
    probeTimer = 0;
    try {
      if (document.visibilityState !== 'visible') return;
      const r = currentRoute();
      if (!matchesAny(cfg.playRoutes, r) && !matchesAny(cfg.completeRoutes, r)) return;
      const root = document.querySelector('main') || document.body;
      if (!root) return;
      const txt = String(root.innerText || '').slice(0, 2500);
      if (COMPLETE_TEXT_RE.test(txt)) trackLiveActivity('game_complete', r).catch(() => {});
    } catch (e) {
      /* 무시 */
    }
  };
  const scheduleProbe = () => {
    if (probeTimer) return;
    probeTimer = window.setTimeout(checkCompleteText, 1100);
  };
  try {
    new MutationObserver(scheduleProbe).observe(document.documentElement, { childList: true, subtree: true });
  } catch (e) {
    /* 무시 */
  }

  // ⑤ leave — 화면을 떠나는 순간 마지막 화면을 한 번만
  let leaveSent = false;
  const sendLeave = () => {
    if (leaveSent) return;
    leaveSent = true;
    trackLiveActivity('leave', lastRoute || currentRoute()).catch(() => {});
  };
  window.addEventListener('pagehide', sendLeave);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') sendLeave();
  });
}
