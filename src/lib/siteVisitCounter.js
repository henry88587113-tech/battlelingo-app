/**
 * siteVisitCounter.js — 사이트 방문자 카운터 (4개 사이트 공용: 배틀링고·영고·말문클릭·플레이온)
 *
 * 숫자는 통합 관제탑(bmn-monitor)의 「📊 5대 사이트 방문자 · 가입자 현황」에 그대로 나타난다.
 *
 * 무엇을 세나
 *  · 사람이 사이트 화면을 연 방문 — 같은 기기에서는 사이트마다 하루 1번만 센다(KST 기준).
 *  · 저장 위치: playon-academy Firestore `site_visits/{site}` 문서 하나
 *      { today, todayDate, total, updated_at }
 *    (관제탑은 이 문서 1개씩만 읽는다 — 방문자가 늘어도 읽기 비용이 그대로다)
 *
 * 왜 Firebase SDK 를 쓰지 않나
 *  · 사이트마다 Firebase 프로젝트가 달라서 SDK 앱을 또 띄우면 번들이 커진다.
 *  · appInstallCounter.js 와 같은 방식으로 playon-academy Firestore REST 에 바로 쓴다(추가 용량 0KB).
 *  · 규칙: 읽기 공개, 쓰기는 로그인 세션 — 방문자에게 보이지 않는 익명 세션으로 쓴다.
 *
 * 중복 방지
 *  · 이 기기 localStorage 에 오늘 날짜(KST)를 적어 두고, 이미 적혀 있으면 보내지 않는다.
 *  · 서버 문서에는 updateTime 조건을 걸어, 동시에 두 사람이 늘릴 때 한 번 다시 읽고 더한다.
 *
 * 안전장치
 *  · localhost·127.0.0.1 에서는 보내지 않는다(개발 중 소음 방지).
 *  · QA 로봇·헤드리스 브라우저·자동화(Playwright 등, navigator.webdriver)는 세지 않는다.
 *  · 주소에 qa=1·e2e=1·robot=1·exclude=1 이 있으면 세지 않는다. me=1·exclude=1 이면 이 기기를 계속 제외(localStorage bmn_exclude_visit=1).
 *  · 첫 화면을 그리는 것을 막지 않는다 — 화면이 다 뜬 뒤 잠깐 뒤에 조용히 보낸다.
 *  · 실패해도 앱 동작에는 아무 영향이 없다.
 *  · 12/19 대회 문서 및 개인정보는 읽지도 쓰지도 않는다.
 *
 * 사용법 (main.jsx)
 *   import { installSiteVisitCounter } from './lib/siteVisitCounter';
 *   installSiteVisitCounter({ site: 'younggo' });
 */

const FB = {
  projectId: 'playon-academy',
  apiKey: 'AIzaSyC9HzfiqS21HlJfK31lkr7YpIV4HLUTMqQ',
};
const COLLECTION = 'site_visits';
const TOKEN_KEY = 'bmn_install_token_v1'; // appInstallCounter 와 같은 익명 세션을 재사용한다
const VISIT_KEY = 'bmn_site_visit_day_v1_';
const EXCLUDE_KEY = 'bmn_exclude_visit';
const EXCLUDE_UA_RE = /HeadlessChrome|Playwright|Puppeteer|bot|crawler|spider/i;
const EXCLUDE_URL_RE = /(?:^|[?&#])(?:qa|e2e|robot|exclude|me)=1(?:&|$)/i;
const OPT_OUT_URL_RE = /(?:^|[?&#])(?:exclude|me)=1(?:&|$)/i;

let tokenCache = null;
let tokenExpiry = 0;
let inFlight = null;

function isLocal() {
  const h = typeof location !== 'undefined' ? location.hostname : '';
  return h === 'localhost' || h === '127.0.0.1' || h === '' || h.endsWith('.local');
}

/**
 * QA 로봇·헤드리스 브라우저·자동화 실행이면 true — 방문 카운터에서 제외한다.
 *  · navigator.webdriver === true (Playwright·Puppeteer 등)
 *  · UA 에 HeadlessChrome·Playwright·Puppeteer·bot·crawler·spider
 *  · 주소(query/hash)에 qa=1·e2e=1·robot=1·exclude=1 (me=1 은 이 기기 옵트아웃 겸용)
 *  · localStorage bmn_exclude_visit === '1'
 *  · localhost · 127.0.0.1
 * 주소에 me=1 또는 exclude=1 이 있으면 이 기기 localStorage 에 bmn_exclude_visit=1 을 저장해
 * 다음부터는 링크 없이 열어도 세지 않는다. (해제: localStorage.removeItem('bmn_exclude_visit'))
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
    /* 저장소가 막힌 브라우저는 무시 — 기존처럼 센다 */
  }
  return false;
}

/** 한국 날짜 YYYY-MM-DD (KST) */
export function kstDay(ms = Date.now()) {
  const d = new Date(ms + 9 * 60 * 60 * 1000);
  const p = (n) => (n < 10 ? '0' : '') + n;
  return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
}

function alreadyCountedToday(site, day) {
  try {
    return localStorage.getItem(VISIT_KEY + site) === day;
  } catch (e) {
    return false;
  }
}

function markCountedToday(site, day) {
  try {
    localStorage.setItem(VISIT_KEY + site, day);
  } catch (e) {
    /* 저장소가 막힌 브라우저에서는 기기 중복 방지가 없다 — 하루 1번이라 큰 문제는 없다 */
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
}

function readNum(field) {
  return Number((field && (field.integerValue || field.doubleValue)) || 0) || 0;
}

async function send(site, day) {
  const token = await getIdToken();
  if (!token) return { ok: false, error: 'no-session' };

  const base = `projects/${FB.projectId}/databases/(default)/documents`;
  const docName = `${base}/${COLLECTION}/${site}`;
  const docUrl = `https://firestore.googleapis.com/v1/${docName}?key=${FB.apiKey}`;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    let doc = null;
    try {
      const cur = await fetch(docUrl + (attempt ? `&_=${Date.now()}` : ''), { cache: 'no-store' });
      if (cur.ok) doc = await cur.json().catch(() => null);
      else if (cur.status !== 404) return { ok: false, error: `read HTTP ${cur.status}` };
    } catch (e) {
      return { ok: false, error: 'network' };
    }

    let write;
    if (!doc || !doc.fields) {
      write = {
        update: {
          name: docName,
          fields: {
            today: { integerValue: '1' },
            todayDate: { stringValue: day },
            total: { integerValue: '1' },
            updated_at: { timestampValue: new Date().toISOString() },
          },
        },
        currentDocument: { exists: false },
      };
    } else {
      const f = doc.fields;
      const sameDay = (f.todayDate && f.todayDate.stringValue) === day;
      const today = sameDay ? readNum(f.today) + 1 : 1;
      const total = readNum(f.total) + 1;
      write = {
        update: {
          name: docName,
          fields: {
            today: { integerValue: String(today) },
            todayDate: { stringValue: day },
            total: { integerValue: String(total) },
            updated_at: { timestampValue: new Date().toISOString() },
          },
        },
        updateMask: { fieldPaths: ['today', 'todayDate', 'total', 'updated_at'] },
        currentDocument: doc.updateTime ? { updateTime: doc.updateTime } : { exists: true },
      };
    }

    try {
      const res = await fetch(`https://firestore.googleapis.com/v1/${base}:commit?key=${FB.apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ writes: [write] }),
        keepalive: true,
      });
      if (res.ok) return { ok: true };
      if (res.status === 409 || res.status === 400) continue; // 먼저 쓴 사람이 있으면 다시 읽고 재시도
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
  return { ok: false, error: 'conflict' };
}

export async function countSiteVisit({ site, day, force = false } = {}) {
  if (typeof window === 'undefined' || !site || isLocal()) return { ok: false, skipped: 'local' };
  if (isAutomatedOrExcluded()) return { ok: false, skipped: 'automated' };
  const today = day || kstDay();
  if (!force && alreadyCountedToday(site, today)) return { ok: false, skipped: 'already' };
  if (inFlight) return inFlight;

  inFlight = send(site, today).then(
    (out) => {
      if (out && out.ok) markCountedToday(site, today);
      inFlight = null;
      return out;
    },
    (e) => {
      inFlight = null;
      return { ok: false, error: String((e && e.message) || e) };
    },
  );
  return inFlight;
}

export function installSiteVisitCounter({ site, delayMs = 1600 } = {}) {
  if (typeof window === 'undefined' || !site || window.__bmnVisitCounter) return;
  const excluded = isAutomatedOrExcluded(); // QA 로봇·헤드리스·자동화(+ ?me=1/?exclude=1 옵트아웃)
  window.__bmnVisitCounter = { site, excluded };

  const record = () => {
    countSiteVisit({ site }).catch(() => ({ ok: false }));
  };

  if (!excluded) {
    if (document.readyState === 'complete') window.setTimeout(record, delayMs);
    else window.addEventListener('load', () => window.setTimeout(record, delayMs), { once: true });
  }

  // 검수용: 콘솔에서 window.bmnSiteVisit.probe() 로 1건 보낼 수 있게 한다. (자동화 브라우저에서는 제외)
  window.bmnSiteVisit = {
    site,
    day: kstDay(),
    excluded,
    probe: (dayArg) => countSiteVisit({ site, day: dayArg, force: true }),
  };
}
