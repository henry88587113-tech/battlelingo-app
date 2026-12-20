/**
 * appInstallCounter.js — 앱 설치(다운로드) 카운터 (4개 사이트 공용)
 *
 * 영고 · 말문클릭 · 플레이온 · 배틀링고에 같은 파일로 들어간다. 고칠 때는 4개 저장소에 함께 반영한다.
 * 숫자는 통합 관제탑(bmn-monitor)의 「📲 앱 설치(다운로드) 현황」에 그대로 나타난다.
 *
 * 무엇을 세나
 *  · 홈 화면에 설치한 앱을 열었을 때(method: 'standalone')
 *      — 안드로이드 크롬 설치 앱, 아이폰 홈 화면 앱 모두 여기에 걸린다.
 *  · 설치가 막 끝난 순간(method: 'appinstalled')
 *      — 안드로이드·데스크톱 크롬/엣지가 보내 주는 설치 완료 이벤트.
 *  · 같은 기기에서는 사이트마다 딱 1번만 센다. (localStorage 의 device_id + 서버 문서 ID)
 *
 * 왜 Firebase SDK 를 쓰지 않나
 *  · 사이트마다 Firebase 프로젝트가 달라서 SDK 앱을 또 띄우면 번들이 커진다.
 *  · 대신 playon-academy Firestore REST 에 바로 쓴다(추가 용량 0KB). 오류 수집기(errorReporter)와 같은 방식이다.
 *  · 규칙: 읽기 공개, 쓰기는 로그인 세션 — 방문자에게 보이지 않는 익명 세션으로 쓴다.
 *
 * 중복 방지 — 문서 ID 를 `{site}_{device_id}` 로 만든다.
 *  · 문서를 '없을 때만 만들기(exists:false)' 로 쓰고, 같은 커밋에서 합계 카운터를 +1 한다.
 *    이미 있는 기기면 커밋 전체가 실패(409)해 합계도 오르지 않는다 — 기기 저장소가 지워져
 *    다시 시도해도 서버에서 한 번 더 막힌다.
 *  · 합계는 `app_stats/{site}` 문서 하나(숫자만)라서, 관제탑은 문서 4개만 읽으면 된다.
 *    설치 기기가 수천 대가 되어도 관제탑 읽기 비용은 그대로다.
 *
 * 안전장치
 *  · localhost·127.0.0.1 에서는 보내지 않는다(개발 중 소음 방지).
 *  · QA 로봇·헤드리스 브라우저·자동화(Playwright 등, navigator.webdriver)는 세지 않는다.
 *  · 주소에 qa=1·e2e=1·robot=1·exclude=1 이 있으면 세지 않는다. me=1·exclude=1 이면 이 기기를 계속 제외(localStorage bmn_exclude_visit=1).
 *  · 첫 화면을 그리는 것을 막지 않는다 — 부팅 뒤 잠깐 뒤에 조용히 보낸다.
 *  · 실패해도 앱 동작에는 아무 영향이 없다.
 *  · 12/19 대회 문서(6b1656b5a577e5fc7dee2f4e) 등 서비스 데이터는 읽지도 쓰지도 않는다.
 *
 * 사용법 (main.jsx)
 *   import { installAppInstallCounter } from './lib/appInstallCounter';
 *   installAppInstallCounter({ site: 'younggo' });
 */

const FB = {
  projectId: 'playon-academy',
  apiKey: 'AIzaSyC9HzfiqS21HlJfK31lkr7YpIV4HLUTMqQ',
};
const COLLECTION = 'app_installs';
const STATS = 'app_stats';
const DEVICE_KEY = 'bmn_device_id_v1';
const TOKEN_KEY = 'bmn_install_token_v1';
const COUNTED_PREFIX = 'bmn_install_counted_v1_';
const EXCLUDE_KEY = 'bmn_exclude_visit';
const EXCLUDE_UA_RE = /HeadlessChrome|Playwright|Puppeteer|bot|crawler|spider/i;
const EXCLUDE_URL_RE = /(?:^|[?&#])(?:qa|e2e|robot|exclude|me)=1(?:&|$)/i;
const OPT_OUT_URL_RE = /(?:^|[?&#])(?:exclude|me)=1(?:&|$)/i;

const SITE_LABELS = {
  younggo: '영고',
  malmun: '말문클릭',
  playon: '플레이온',
  battlelingo: '배틀링고',
};

let tokenCache = null;
let tokenExpiry = 0;
let memoryDeviceId = '';
let inFlight = null; // 같은 페이지에서 두 번 불려도 한 번만 보내기

function isLocal() {
  const h = typeof location !== 'undefined' ? location.hostname : '';
  return h === 'localhost' || h === '127.0.0.1' || h === '' || h.endsWith('.local');
}

/**
 * QA 로봇·헤드리스 브라우저·자동화 실행이면 true — 앱 설치 카운터에서 제외한다.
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

/** android / ios / desktop */
export function platformOf() {
  try {
    const ua = navigator.userAgent || '';
    const iOS = /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // 아이패드 사파리는 Mac 으로 보고된다
    if (iOS) return 'ios';
    if (/Android/i.test(ua)) return 'android';
    return 'desktop';
  } catch (e) {
    return 'desktop';
  }
}

/** 홈 화면에 설치한 앱으로 실행 중인가 */
export function isStandalone() {
  try {
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
    if (window.matchMedia && window.matchMedia('(display-mode: minimal-ui)').matches) return true;
    if (window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches) return true;
    if (navigator.standalone === true) return true; // iOS 사파리
  } catch (e) {
    /* 무시 */
  }
  return false;
}

function newDeviceId() {
  let rand = '';
  try {
    const buf = new Uint8Array(12);
    (window.crypto || window.msCrypto).getRandomValues(buf);
    rand = Array.prototype.map.call(buf, (b) => ('0' + b.toString(16)).slice(-2)).join('');
  } catch (e) {
    rand = String(Date.now().toString(16)) + Math.random().toString(16).slice(2, 10);
  }
  return 'd' + rand;
}

/** 기기 고유 ID — 저장소가 막힌 브라우저에서는 세션 동안만 쓰는 임시 ID */
function getDeviceId() {
  if (memoryDeviceId) return memoryDeviceId;
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = newDeviceId();
      localStorage.setItem(DEVICE_KEY, id);
    }
    memoryDeviceId = id;
    return id;
  } catch (e) {
    try {
      let id = sessionStorage.getItem(DEVICE_KEY);
      if (!id) {
        id = newDeviceId();
        sessionStorage.setItem(DEVICE_KEY, id);
      }
      memoryDeviceId = id;
      return id;
    } catch (e2) {
      memoryDeviceId = newDeviceId();
      return memoryDeviceId;
    }
  }
}

function alreadyCounted(site) {
  try {
    return localStorage.getItem(COUNTED_PREFIX + site) === '1';
  } catch (e) {
    return false;
  }
}

function markCounted(site) {
  try {
    localStorage.setItem(COUNTED_PREFIX + site, '1');
  } catch (e) {
    /* 저장소가 막혀 있으면 서버 문서 ID 로만 막는다 */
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

/**
 * 설치 1건 기록.
 *  · 이미 이 기기에서 센 사이트면 아무 것도 보내지 않는다.
 *  · 같은 기기·같은 사이트 문서가 이미 있으면 서버가 409 로 막는다(중복 0).
 */
export async function countAppInstall({ site, method = 'standalone' }) {
  const label = SITE_LABELS[site] || site;
  if (typeof window === 'undefined' || isLocal()) return { ok: false, skipped: 'local' };
  if (isAutomatedOrExcluded()) return { ok: false, skipped: 'automated' };
  if (alreadyCounted(site)) return { ok: false, skipped: 'already' };
  if (inFlight) return inFlight; // 이 페이지에서 이미 보내는 중

  const deviceId = getDeviceId();
  const docId = `${site}_${deviceId}`;

  inFlight = send(site, label, deviceId, docId, method).then((out) => {
    // 성공(또는 이미 있음)했을 때만 '셌다'로 표시한다 — 실패하면 다음 방문에 다시 시도한다.
    if (out && out.ok) markCounted(site);
    inFlight = null;
    return out;
  }, (e) => {
    inFlight = null;
    return { ok: false, error: String((e && e.message) || e) };
  });
  return inFlight;
}

async function send(site, label, deviceId, docId, method) {
  const token = await getIdToken();
  if (!token) return { ok: false, error: 'no-session' };

  const base = `projects/${FB.projectId}/databases/(default)/documents`;
  const platform = platformOf();
  /* 한 번의 커밋(트랜잭션)으로 두 가지를 같이 한다.
      ① app_installs/{site}_{device_id} 문서 만들기 — 이미 있으면(같은 기기) 통째로 실패 → 중복 0
      ② app_stats/{site} 합계 숫자 +1 — ①이 실패하면 ②도 적용되지 않는다(숫자 부풀림 0)
     관제탑은 ② 문서 4개만 읽으면 되므로 설치 수가 늘어도 읽기 비용이 늘지 않는다. */
  const body = {
    writes: [
      {
        update: {
          name: `${base}/${COLLECTION}/${docId}`,
          fields: {
            site: { stringValue: site },
            site_label: { stringValue: label },
            device_id: { stringValue: deviceId },
            platform: { stringValue: platform },
            method: { stringValue: method },
            standalone: { booleanValue: isStandalone() },
            created_at: { timestampValue: new Date().toISOString() },
            ua: { stringValue: String(navigator.userAgent || '').slice(0, 300) },
            lang: { stringValue: String(navigator.language || '').slice(0, 20) },
          },
        },
        currentDocument: { exists: false },
      },
      {
        transform: {
          document: `${base}/${STATS}/${site}`,
          fieldTransforms: [
            { fieldPath: 'count', increment: { integerValue: '1' } },
            { fieldPath: platform, increment: { integerValue: '1' } },
            { fieldPath: 'updated_at', setToServerValue: 'REQUEST_TIME' },
          ],
        },
      },
    ],
  };

  try {
    const res = await fetch(`https://firestore.googleapis.com/v1/${base}:commit?key=${FB.apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
      keepalive: true, // 설치 직후 페이지가 닫혀도 전송이 끊기지 않게
    });
    if (res.ok) return { ok: true, id: docId };
    if (res.status === 409) return { ok: true, id: docId, duplicate: true };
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
 * 카운터 설치 — 앱 시작 때 1번 부른다.
 *  · 이미 설치한 앱으로 열렸으면(standalone) 지금 1건 기록
 *  · 설치가 막 끝난 순간(appinstalled)에도 1건 기록
 */
export function installAppInstallCounter({ site, delayMs = 1200 } = {}) {
  if (typeof window === 'undefined' || !site || window.__bmnInstallCounter) return;
  const excluded = isAutomatedOrExcluded(); // QA 로봇·헤드리스·자동화(+ ?me=1/?exclude=1 옵트아웃)
  window.__bmnInstallCounter = { site, excluded };

  const record = (method) => {
    countAppInstall({ site, method }).catch(() => ({ ok: false }));
  };

  if (!excluded) {
    if (isStandalone()) {
      // 첫 화면을 그리는 것을 막지 않도록 살짝 뒤에 보낸다.
      window.setTimeout(() => record('standalone'), delayMs);
    }

    window.addEventListener('appinstalled', () => record('appinstalled'));
  }

  // 검수용: 콘솔에서 window.bmnAppInstall.probe('qa') 로 1건 보낼 수 있게 한다. (자동화 브라우저에서는 제외)
  window.bmnAppInstall = {
    site,
    platform: platformOf(),
    isStandalone: isStandalone(),
    excluded,
    probe: (method) => countAppInstall({ site, method: method || 'qa' }),
  };
}
