/**
 * unifiedHistory.js — 📊 통합 학습 관리 공용 엔진 (배틀링고 · 영고 · 말문클릭 · PLAY ON 3D)
 *
 * 4개 사이트가 **같은 학생 기록 문서 하나**를 함께 쓴다.
 *   · 저장: playon-academy Firestore `student_history/{studentKey}` (+ `unified_rank_board/board`)
 *   · 공용 키: 로그인 이메일 소문자 SHA-256 해시(`e_…`) 또는 짧은 학습 코드(`c_…`)
 *     → localStorage `uh_key_v1` 에 한 번만 저장하면 4개 사이트(같은 도메인)가 자동 공유!
 *   · 기존 사이트의 로그인·게임 저장·방문자 카운터는 전혀 건드리지 않는다.
 *   · recordUnifiedSession() 은 무슨 일이 있어도 **throw 하지 않는다** (게임이 절대 멈추지 않음).
 *   · Firebase SDK 없이 REST 로만 쓴다(siteVisitCounter.js 와 같은 방식 · 추가 용량 0KB).
 *
 * 화면(마이페이지 탭 안)은 mountUnifiedHistory(container, options) 하나로 4개 사이트 공용.
 *   1) 🏆 내 랭킹 (딱 1줄)
 *   2) 📅 요일별 플레이 시간 (월~일 SVG 막대)
 *   3) 🎮 게임별 이력 (사이트 · 게임 · 판수 · 분 · 점수)
 *   4) 📈 향상 그래프 (일별 정답률 SVG 선)
 *   5) 📝 통합 오답노트 (복습 완료 체크)
 *   + 🧪 체험 데이터(샘플) 미리보기 토글 (샘플 배지 정직 표기)
 *
 * 사용법
 *   import { recordUnifiedSession, mountUnifiedHistory } from './unifiedHistory';
 *   recordUnifiedSession({ site: 'battlelingo', game: 'typing', minutes: 2, score: 120, total: 10, accuracy: 80, wrongItems: [...] });
 *   const inst = mountUnifiedHistory(el, { site: 'battlelingo', email, seed, lang, theme: 'dark' });
 */

const FB = {
  projectId: 'playon-academy',
  apiKey: 'AIzaSyC9HzfiqS21HlJfK31lkr7YpIV4HLUTMqQ',
};
const COLLECTION = 'student_history';
const RANK_PATH = 'unified_rank_board/board';
const K = {
  key: 'uh_key_v1',
  pending: 'uh_pending_v1',
  token: 'uh_anon_token_v1',
};
const MAX_SESSIONS = 150;
const MAX_WRONG = 120;
const MAX_PENDING = 40;

export const SITE_META = {
  battlelingo: { name: '배틀링고', en: 'BattleLingo', emoji: '⚔️', color: '#2563eb' },
  younggo: { name: '영고', en: 'YoungGo', emoji: '🎓', color: '#16a34a' },
  malmun: { name: '말문클릭', en: 'Malmun Click', emoji: '💬', color: '#d97706' },
  playon3d: { name: 'PLAY ON 3D', en: 'PLAY ON 3D', emoji: '🎮', color: '#7c3aed' },
  animalhunter: { name: 'AI 동물 헌터 3D', en: 'AI Animal Hunter 3D', emoji: '🐾', color: '#0d9488' },
};

const GAME_LABELS = {
  // 배틀링고
  typing: '타이핑 배틀', 'sentence-order': '문장 순서', 'verb-typing': '동사 타이핑', 'fill-blank': '빈칸 채우기',
  listening: '듣기', 'listening-dictation': '듣기 받아쓰기', 'image-click': '이미지 클릭', tikkitaka: '티키타카',
  escape: '방탈출', escape_room: '방탈출', 'spelling-bee': '한·영 스펠링 비',
  // 영고
  spelling: '스펠링', pattern: '패턴 변환', 'timed-quiz': '시간제한 퀴즈', 'pattern-training': '패턴 훈련',
  shadowing: '쉐도잉', 'pattern-expansion': '문장 늘리기', 'vocab-match': '단어 매치', 'synonym-hunt': '유의어 사냥',
  'context-vocab': '문맥 어휘', 'mock-exam': '모의고사', 'card-flip': '카드 뒤집기',
  // 말문클릭
  fill_blank: '빈칸 채우기', sentence_order: '문장 배열', sentence_transform: '문장 바꾸기', verb_typing: '동사 타이핑',
  listening_dictation: '받아쓰기', image_word_typing: '이미지 단어', wrong_sentence: '틀린 문장 찾기',
  word_match: '단어 매칭', word_puzzle: '낱말 퍼즐', word_rush: '워드 러시', topik_exam: 'TOPIK 실전',
  sentence_chain_ai: '문장 연결 AI', initial_consonant_ai: '초성 AI',
  // PLAY ON 3D 미니게임
  run100: '100m 달리기', hurdle: '장애물 달리기', relay: '계주 달리기', gourd: '박 터뜨리기',
  cooking: '요리하기', convenience: '편의점 계산', basketball: '농구 슛', soccer: '축구 슛',
  swimming: '수영 레이스', bowling: '볼링', climb: '계단 오르기', gate: '문 통과',
  // 동물 헌터
  animal_hunt: '동물 찾기',
};

export function gameLabelOf(game) {
  const k = String(game || '');
  return GAME_LABELS[k] || GAME_LABELS[k.replace(/-/g, '_')] || GAME_LABELS[k.replace(/_/g, '-')] || k || '게임';
}

// ───────────────────────────── 유틸 ─────────────────────────────
function num(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }
function safeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function safeSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 무시 */ } }
function safeRemove(k) { try { localStorage.removeItem(k); } catch (e) { /* 무시 */ } }
function safeJson(raw, fallback) { try { const v = JSON.parse(raw || 'null'); return v == null ? fallback : v; } catch (e) { return fallback; } }

/** 한국 날짜 YYYY-MM-DD (KST) */
export function kstDay(ms = Date.now()) {
  const d = new Date(ms + 9 * 60 * 60 * 1000);
  const p = (n) => (n < 10 ? '0' : '') + n;
  return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
}

/** ISO 주차 키 (예: 2026-W51) — KST 기준 날짜 문자열/ms 를 받는다 */
export function isoWeekKey(input = Date.now()) {
  const ms = typeof input === 'number' ? input : Date.parse(input);
  const d = new Date((Number.isFinite(ms) ? ms : Date.now()) + 9 * 60 * 60 * 1000);
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day); // 목요일 기준 ISO 주
  const year = d.getUTCFullYear();
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const week = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return `${year}-W${String(week).padStart(2, '0')}`;
}

/** 이번 주 월요일 00:00 KST 를 ms 로 */
function kstWeekStartMs(nowMs = Date.now()) {
  const kst = new Date(nowMs + 9 * 3600 * 1000);
  const dow = kst.getUTCDay(); // 0=일
  const back = (dow + 6) % 7; // 월요일까지 거리
  const mondayUtc = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate() - back) - 9 * 3600 * 1000;
  return mondayUtc;
}

function djb2(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i += 1) h = ((h * 33) + str.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// ───────────────────────── SHA-256 (동기 · 순수 JS) ─────────────────────────
// WebCrypto 가 없는(http·구형) 환경에서도 4개 사이트가 **같은 해시**를 만들도록 직접 구현.
function sha256Hex(str) {
  const bytes = [];
  for (let i = 0; i < str.length; i += 1) {
    let c = str.charCodeAt(i);
    if (c < 0x80) bytes.push(c);
    else if (c < 0x800) { bytes.push(0xc0 | (c >> 6), 0x80 | (c & 63)); }
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
      const c2 = str.charCodeAt(++i);
      const cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
      bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    } else { bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)); }
  }
  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  bytes.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255);
  bytes.push((lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);

  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const W = new Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < bytes.length; off += 64) {
    for (let i = 0; i < 16; i += 1) {
      W[i] = ((bytes[off + i * 4] << 24) | (bytes[off + i * 4 + 1] << 16) | (bytes[off + i * 4 + 2] << 8) | bytes[off + i * 4 + 3]) | 0;
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + SHA_K[i] + W[i]) | 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
    H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  return H.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
}
const SHA_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

// ───────────────────────── 공용 키 (이메일 해시 / 학습 코드) ─────────────────────────
function maskEmail(e) {
  const [id, dom] = e.split('@');
  const idMask = id.length <= 2 ? id[0] + '*' : id.slice(0, 2) + '***';
  const domMask = dom.length <= 4 ? dom[0] + '***' : dom.slice(0, 2) + '***' + dom.slice(dom.lastIndexOf('.'));
  return `${idMask}@${domMask}`;
}

export function emailToKey(email) {
  const e = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return '';
  return 'e_' + sha256Hex('unified-history-v1:' + e).slice(0, 32);
}

export function getKeyInfo() {
  const raw = safeJson(safeGet(K.key), null);
  if (!raw || typeof raw.key !== 'string' || !raw.key) return null;
  return raw;
}

export function getStudentKey() {
  const info = getKeyInfo();
  return info ? info.key : '';
}

export function setKeyFromEmail(email) {
  const e = String(email || '').trim().toLowerCase();
  const key = emailToKey(e);
  if (!key) return { ok: false, error: 'invalid-email' };
  const info = { key, mode: 'email', hint: maskEmail(e), at: new Date().toISOString() };
  safeSet(K.key, JSON.stringify(info));
  return { ok: true, ...info };
}

export function setKeyFromCode(code) {
  const c = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (c.length < 4 || c.length > 20) return { ok: false, error: 'invalid-code' };
  const info = { key: 'c_' + c.toLowerCase(), mode: 'code', hint: c, at: new Date().toISOString() };
  safeSet(K.key, JSON.stringify(info));
  return { ok: true, ...info };
}

export function clearStudentKey() {
  safeRemove(K.key);
}

/** 로그인 이메일이 있으면 아직 연결 전일 때만 자동으로 이메일 키 연결 */
export function autoConnectEmail(email) {
  if (getKeyInfo()) return getKeyInfo();
  const r = setKeyFromEmail(email);
  return r.ok ? getKeyInfo() : null;
}

// ───────────────────────── Firestore REST ─────────────────────────
let tokenCache = '';
let tokenExpiry = 0;

async function getIdToken(force = false) {
  if (!force && tokenCache && Date.now() < tokenExpiry) return tokenCache;
  try {
    const saved = safeJson(sessionStorage.getItem(K.token), null);
    if (!force && saved && saved.token && Date.now() < saved.exp) {
      tokenCache = saved.token; tokenExpiry = saved.exp; return tokenCache;
    }
  } catch (e) { /* 무시 */ }
  try {
    const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${FB.apiKey}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }),
    });
    if (!res.ok) return '';
    const json = await res.json().catch(() => ({}));
    const token = json.idToken || '';
    if (token) {
      tokenCache = token; tokenExpiry = Date.now() + 50 * 60 * 1000;
      try { sessionStorage.setItem(K.token, JSON.stringify({ token, exp: tokenExpiry })); } catch (e) { /* 무시 */ }
    }
    return token;
  } catch (e) { return ''; }
}

function toFsValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toFsValue) } };
  if (typeof v === 'object') {
    const fields = {};
    for (const [k, val] of Object.entries(v)) { if (k.startsWith('__') || val === undefined) continue; fields[k] = toFsValue(val); }
    return { mapValue: { fields } };
  }
  return { nullValue: null };
}
function fromFsValue(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return !!v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromFsValue);
  if ('mapValue' in v) {
    const out = {};
    const f = v.mapValue.fields || {};
    for (const k of Object.keys(f)) out[k] = fromFsValue(f[k]);
    return out;
  }
  return null;
}
function docToObject(doc) {
  const out = {};
  const f = (doc && doc.fields) || {};
  for (const k of Object.keys(f)) out[k] = fromFsValue(f[k]);
  out.__updateTime = doc.updateTime || '';
  out.__name = doc.name || '';
  return out;
}

// 문서 하나 읽기 — `:batchGet` 을 쓴다. 없는 문서도 HTTP 200 `{missing:…}` 으로 돌아와
// 브라우저 콘솔에 404 가 남지 않는다(첫 방문 학생 화면 기준: 콘솔 오류 0).
// 반환: 문서 객체 | null(없음) | undefined(네트워크/권한 오류 — 호출부에서 재시도 판단)
async function fsFetchOne(docPath) {
  const full = `projects/${FB.projectId}/databases/(default)/documents/${docPath}`;
  try {
    const res = await fetch(`https://firestore.googleapis.com/v1/projects/${FB.projectId}/databases/(default)/documents:batchGet?key=${FB.apiKey}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ documents: [full] }),
    });
    if (!res.ok) return undefined;
    const arr = await res.json().catch(() => null);
    const row = Array.isArray(arr) ? arr[0] : null;
    if (!row) return undefined;
    return row.found || null;
  } catch (e) { return undefined; }
}

async function fsGetDoc(docPath) {
  const r = await fsFetchOne(docPath);
  return r || null;
}

async function fsCommit(writes) {
  const token = await getIdToken();
  if (!token) return { ok: false, status: 0 };
  try {
    const res = await fetch(`https://firestore.googleapis.com/v1/projects/${FB.projectId}/databases/(default)/documents:commit?key=${FB.apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ writes }),
      keepalive: true,
    });
    if (res.ok) return { ok: true, status: 200 };
    if (res.status === 401 || res.status === 403) { tokenCache = ''; tokenExpiry = 0; try { sessionStorage.removeItem(K.token); } catch (e) { /* 무시 */ } }
    return { ok: false, status: res.status };
  } catch (e) { return { ok: false, status: 0 }; }
}

/**
 * 문서 하나를 읽고 → mutate(data) 로 새 필드를 받아 → updateTime 조건과 함께 커밋(충돌 시 재시도).
 * mutate 가 null 을 돌려주면 쓰지 않는다.
 */
async function fsUpdateDoc(docPath, mutate, fieldPaths, retries = 3) {
  const docName = `projects/${FB.projectId}/databases/(default)/documents/${docPath}`;
  for (let attempt = 0; attempt < retries; attempt += 1) {
    const cur = await fsFetchOne(docPath);
    if (cur === undefined) { if (attempt + 1 < retries) continue; return { ok: false, status: 0 }; }

    const data = cur ? docToObject(cur) : null;
    let out = null;
    try { out = mutate(data); } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
    if (out === null || out === undefined) return { ok: true, skipped: true };

    const fields = {};
    for (const [k, v] of Object.entries(out)) { if (k.startsWith('__') || v === undefined) continue; fields[k] = toFsValue(v); }
    const write = {
      update: { name: docName, fields },
      updateMask: { fieldPaths: fieldPaths.filter((p) => Object.prototype.hasOwnProperty.call(fields, p)) },
      currentDocument: cur && cur.updateTime ? { updateTime: cur.updateTime } : { exists: false },
    };
    const res = await fsCommit([write]);
    if (res.ok) return { ok: true, data: out };
    if (res.status === 409 || res.status === 400) continue; // 먼저 쓴 사람이 있으면 다시 읽고 재시도
    if (res.status === 401 || res.status === 403) continue; // 토큰 새로 받아 재시도
    return { ok: false, status: res.status };
  }
  return { ok: false, status: 409 };
}

// ───────────────────────── 세션 정규화 / 포인트 ─────────────────────────
function normalizeWrongItem(raw, sess) {
  if (!raw) return null;
  let item; let answer = ''; let given = '';
  if (typeof raw === 'string') { item = raw; }
  else {
    item = raw.item || raw.prompt || raw.question || raw.word || raw.q || raw.text || raw.correct || raw.correctAnswer || '';
    answer = raw.answer || raw.correct || raw.correctAnswer || raw.expected || '';
    given = raw.given || raw.userAnswer || raw.myAnswer || raw.user_answer || '';
  }
  item = String(item || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  answer = String(answer || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  given = String(given || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!item && !answer) return null;
  if (!item) item = answer;
  const id = `${sess.site}:${sess.game}:${djb2((item + '|' + answer).toLowerCase())}`;
  return { id, site: sess.site, game: sess.game, item, answer, given, at: sess.at, d: sess.d, done: !!raw.done };
}

export function normalizeSession(p) {
  const atDate = p.at ? new Date(p.at) : new Date();
  const ms = Number.isFinite(atDate.getTime()) ? atDate.getTime() : Date.now();
  const iso = new Date(ms).toISOString();
  const site = String(p.site || 'unknown');
  const game = String(p.game || 'game');
  const total = Math.max(0, Math.round(num(p.total)));
  const score = Math.max(0, Math.round(num(p.score)));
  let acc = p.accuracy != null && p.accuracy !== '' ? num(p.accuracy) : 0;
  if ((p.accuracy == null || p.accuracy === '') && total > 0 && p.correct != null) acc = Math.round((num(p.correct) / total) * 100);
  const id = String(p.id || `${site}:${ms}:${Math.random().toString(36).slice(2, 7)}`);
  const sess = {
    id, site, game, at: iso, d: kstDay(ms),
    // 한 판 시간은 최대 4시간으로 제한 (옛 기록의 이상값으로 그래프가 망가지지 않게)
    min: Math.min(240, Math.max(0, Math.round(num(p.minutes)))),
    score, total, acc: Math.max(0, Math.min(100, Math.round(acc))),
  };
  const wrong = [];
  const rawWrong = Array.isArray(p.wrongItems) ? p.wrongItems : [];
  for (const w of rawWrong) { const n = normalizeWrongItem(w, sess); if (n) wrong.push(n); }
  return { sess, wrong };
}

/** 기록의 플레이 분 — 옛 데이터의 터무니없는 값(12시간 초과)은 0으로 보고 그래프를 지킨다 */
function minsOf(sess) {
  const m = num(sess && sess.min);
  return m > 720 ? 0 : Math.max(0, m);
}

/** 랭킹 포인트 — 판당 '학습 분 + 정답률/10' (단순·투명) */
function pointsOf(sess) {
  return Math.max(1, Math.round(minsOf(sess) + num(sess && sess.acc) / 10));
}

// ───────────────────────── 기록 쓰기 (best-effort) ─────────────────────────
function queuePending(payload) {
  try {
    const list = safeJson(safeGet(K.pending), []);
    const arr = Array.isArray(list) ? list : [];
    arr.push({ ...payload, at: payload.at || new Date().toISOString() });
    safeSet(K.pending, JSON.stringify(arr.slice(-MAX_PENDING)));
  } catch (e) { /* 무시 */ }
}

export function getPendingCount() {
  const arr = safeJson(safeGet(K.pending), []);
  return Array.isArray(arr) ? arr.length : 0;
}

async function addToStudent(key, sess, wrong) {
  let added = false;
  const res = await fsUpdateDoc(`${COLLECTION}/${key}`, (cur) => {
    const sessions = Array.isArray(cur && cur.sessions) ? cur.sessions.slice() : [];
    const wrongList = Array.isArray(cur && cur.wrong) ? cur.wrong.slice() : [];
    const has = sessions.some((s) => s && s.id === sess.id);
    added = !has;
    if (!has) sessions.unshift(sess);
    for (const w of wrong) { if (w && !wrongList.some((x) => x && x.id === w.id)) wrongList.unshift(w); }
    sessions.sort((a, b) => String(b.at).localeCompare(String(a.at)));
    return {
      key, v: 1,
      sessions: sessions.slice(0, MAX_SESSIONS),
      wrong: wrongList.slice(0, MAX_WRONG),
      updated_at: new Date().toISOString(),
    };
  }, ['key', 'v', 'sessions', 'wrong', 'updated_at'], 3);
  return { ...res, added };
}

/** 랭킹판(단일 문서) — 익명 해시 키와 점수만 담는다(이름·이메일 없음) */
async function updateRankBoard(key, points, atInput) {
  if (!key || !points) return false;
  const atMs = atInput ? Date.parse(atInput) : Date.now();
  const baseMs = Number.isFinite(atMs) ? atMs : Date.now();
  const wk = isoWeekKey(baseMs);
  const prevWk = isoWeekKey(baseMs - 7 * 86400000);
  const res = await fsUpdateDoc(RANK_PATH, (cur) => {
    const entries = (cur && cur.entries && typeof cur.entries === 'object') ? { ...cur.entries } : {};
    const prev = entries[key] || { p: 0, w: 0, lw: 0, wk };
    let p = num(prev.p); let w = num(prev.w); let lw = num(prev.lw);
    if (prev.wk !== wk) { lw = prev.wk === prevWk ? num(prev.w) : 0; w = 0; }
    entries[key] = { p: p + points, w: w + points, lw, wk, u: new Date().toISOString() };
    const keys = Object.keys(entries);
    if (keys.length > 4000) {
      keys.sort((a, b) => String(entries[a].u || '').localeCompare(String(entries[b].u || '')));
      for (const k of keys.slice(0, keys.length - 4000)) delete entries[k];
    }
    return { entries, updated_at: new Date().toISOString() };
  }, ['entries', 'updated_at'], 3).catch(() => ({ ok: false }));
  return !!res.ok;
}

/**
 * 게임 한 판 기록. **절대 throw 하지 않는다** (게임 흐름 보호).
 * @param {object} payload { site, game, minutes, score, total, accuracy, wrongItems, email, at, id }
 */
export async function recordUnifiedSession(payload, opts = {}) {
  try {
    if (!payload || typeof payload !== 'object') return { ok: false };
    const { sess, wrong } = normalizeSession(payload);
    // 2026-12-22: payload.email 이 있으면 localStorage 의 옛 키(uh_key_v1)보다 항상 우선한다.
    // 한 기기에서 여러 계정(예: jjuni6178 · guddmsdk54)이 번갈아 로그인하면 남의 문서에
    // 세션이 섞이던 버그(12/22 MRK6TD)를 막는다.
    const payloadEmail = payload.email || opts.email || '';
    const emailKey = emailToKey(payloadEmail);
    let key = opts.key ? String(opts.key) : '';
    if (!key && emailKey) {
      key = emailKey;
      setKeyFromEmail(payloadEmail);
    }
    if (!key) key = (payload && payload.__key) || getStudentKey();
    if (!key) { if (!opts.noQueue) queuePending(payload); return { ok: false, queued: false }; }
    const res = await addToStudent(key, sess, wrong);
    if (res.ok && res.added) updateRankBoard(key, pointsOf(sess), sess.at).catch(() => false);
    return { ok: !!res.ok, key, sessionId: sess.id, added: !!res.added };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

/** 연결 전에 쌓인 기록(대기열)을 연결 직후 한 번에 올린다 */
export async function flushPending() {
  try {
    const key = getStudentKey();
    const arr = safeJson(safeGet(K.pending), []);
    if (!key || !Array.isArray(arr) || !arr.length) return { ok: true, flushed: 0 };
    let flushed = 0;
    const remain = [];
    for (const p of arr) {
      const { sess, wrong } = normalizeSession(p);
      const res = await addToStudent(key, sess, wrong);
      if (res.ok) { flushed += 1; if (res.added) updateRankBoard(key, pointsOf(sess), sess.at).catch(() => false); }
      else remain.push(p);
    }
    safeSet(K.pending, JSON.stringify(remain.slice(-MAX_PENDING)));
    return { ok: true, flushed };
  } catch (e) { return { ok: false, flushed: 0 }; }
}

export async function readStudent(key) {
  if (!key) return null;
  const doc = await fsGetDoc(`${COLLECTION}/${key}`);
  if (!doc) return null;
  const obj = docToObject(doc);
  return {
    key: obj.key || key,
    sessions: Array.isArray(obj.sessions) ? obj.sessions : [],
    wrong: Array.isArray(obj.wrong) ? obj.wrong : [],
    updated_at: obj.updated_at || '',
  };
}

export async function readRankBoard() {
  const doc = await fsGetDoc(RANK_PATH);
  if (!doc) return null;
  const obj = docToObject(doc);
  return obj && obj.entries && typeof obj.entries === 'object' ? obj.entries : null;
}

export function computeMyRank(key, entries, nowMs = Date.now()) {
  if (!key || !entries) return null;
  const curWk = isoWeekKey(nowMs);
  const prevWk = isoWeekKey(nowMs - 7 * 86400000);
  const items = Object.entries(entries).map(([k, e]) => {
    let w = 0; let lw = 0;
    if (e && e.wk === curWk) { w = num(e.w); lw = num(e.lw); }
    else if (e && e.wk === prevWk) { w = 0; lw = num(e.w); }
    return { k, p: num(e && e.p), w, lw };
  });
  const total = items.filter((x) => x.p > 0).sort((a, b) => b.p - a.p);
  const idx = total.findIndex((x) => x.k === key);
  if (idx < 0) return null;
  const n = total.length;
  if (n < 2) return { rank: 1, n, pct: 100, delta: null, lonely: true };
  const rank = idx + 1;
  const pct = Math.max(1, Math.round((rank / n) * 100));
  let delta = null;
  const thisWeek = items.filter((x) => x.w > 0).sort((a, b) => b.w - a.w);
  const lastWeek = items.filter((x) => x.lw > 0).sort((a, b) => b.lw - a.lw);
  const rNow = thisWeek.findIndex((x) => x.k === key);
  const rPrev = lastWeek.findIndex((x) => x.k === key);
  if (rNow >= 0 && rPrev >= 0) delta = rPrev - rNow;
  else if (rNow >= 0 && rPrev < 0) delta = 0;
  return { rank, n, pct, delta, lonely: false };
}

/** 기존 사이트의 지난 기록을 통합 기록으로 한 번에 가져오기(중복 id 는 건너뜀) */
export async function seedUnifiedSessions(key, seeds) {
  try {
    if (!key || !Array.isArray(seeds) || !seeds.length) return { ok: true, added: 0 };
    const norm = seeds.map((s) => normalizeSession(s)).filter((x) => x && x.sess && x.sess.id);
    if (!norm.length) return { ok: true, added: 0 };
    const added = [];
    const res = await fsUpdateDoc(`${COLLECTION}/${key}`, (cur) => {
      const sessions = Array.isArray(cur && cur.sessions) ? cur.sessions.slice() : [];
      const wrong = Array.isArray(cur && cur.wrong) ? cur.wrong.slice() : [];
      const seen = new Set(sessions.map((s) => s && s.id));
      added.length = 0;
      for (const { sess, wrong: ws } of norm) {
        if (!seen.has(sess.id)) { seen.add(sess.id); sessions.push(sess); added.push(sess); }
        for (const w of ws) if (w && !wrong.some((x) => x && x.id === w.id)) wrong.unshift(w);
      }
      sessions.sort((a, b) => String(b.at).localeCompare(String(a.at)));
      return {
        key, v: 1,
        sessions: sessions.slice(0, MAX_SESSIONS),
        wrong: wrong.slice(0, MAX_WRONG),
        updated_at: new Date().toISOString(),
      };
    }, ['key', 'v', 'sessions', 'wrong', 'updated_at'], 3);
    if (res.ok && added.length) {
      const pts = added.reduce((s, x) => s + pointsOf(x), 0);
      updateRankBoard(key, pts, new Date().toISOString()).catch(() => false);
    }
    return { ok: !!res.ok, added: added.length };
  } catch (e) { return { ok: false, added: 0, error: String((e && e.message) || e) }; }
}

export async function toggleWrongDone(key, wrongId, done) {
  try {
    if (!key || !wrongId) return { ok: false };
    const res = await fsUpdateDoc(`${COLLECTION}/${key}`, (cur) => {
      const wrong = Array.isArray(cur && cur.wrong) ? cur.wrong.slice() : [];
      const next = wrong.map((w) => (w && w.id === wrongId ? { ...w, done: !!done } : w));
      return { key, v: 1, sessions: Array.isArray(cur && cur.sessions) ? cur.sessions.slice(0, MAX_SESSIONS) : [], wrong: next.slice(0, MAX_WRONG), updated_at: new Date().toISOString() };
    }, ['key', 'v', 'sessions', 'wrong', 'updated_at'], 3);
    return { ok: !!res.ok };
  } catch (e) { return { ok: false }; }
}

// ───────────────────────── 샘플(체험 데이터) ─────────────────────────
export function buildSampleData(lang = 'ko') {
  const now = Date.now();
  const dayMs = 86400000;
  const weekStart = kstWeekStartMs(now);
  const todayKst = kstDay(now);
  // 이번 주 월~일 플레이 분 (오늘 이후는 0)
  const weekPlan = [
    { site: 'battlelingo', game: 'typing', min: 12, acc: 72, score: 180 },
    { site: 'malmun', game: 'fill_blank', min: 18, acc: 76, score: 240 },
    { site: 'younggo', game: 'spelling', min: 24, acc: 80, score: 310 },
    { site: 'playon3d', game: 'run100', min: 8, acc: 66, score: 120 },
    { site: 'animalhunter', game: 'animal_hunt', min: 15, acc: 84, score: 200 },
    { site: 'malmun', game: 'sentence_order', min: 10, acc: 86, score: 260 },
  ];
  const sessions = [];
  let seq = 0;
  for (let i = 0; i < 7; i += 1) {
    const ms = weekStart + i * dayMs + 11 * 3600 * 1000;
    if (kstDay(ms) > todayKst) break;
    const plan = weekPlan[i];
    if (!plan) continue;
    seq += 1;
    sessions.push({
      id: `sample:${seq}`, site: plan.site, game: plan.game,
      at: new Date(ms).toISOString(), d: kstDay(ms), min: plan.min,
      score: plan.score, total: 10, acc: plan.acc,
    });
  }
  // 향상 추세용 지난 5일 (정답률 56% → 88%)
  const trend = [
    { off: 6, site: 'younggo', game: 'vocab-match', min: 6, acc: 56, score: 90 },
    { off: 5, site: 'battlelingo', game: 'fill-blank', min: 7, acc: 61, score: 110 },
    { off: 4, site: 'malmun', game: 'typing', min: 9, acc: 65, score: 140 },
    { off: 3, site: 'playon3d', game: 'bowling', min: 5, acc: 70, score: 95 },
    { off: 2, site: 'younggo', game: 'image-click', min: 8, acc: 78, score: 170 },
    { off: 1, site: 'malmun', game: 'listening', min: 6, acc: 83, score: 190 },
  ];
  for (const t of trend) {
    const ms = now - t.off * dayMs;
    seq += 1;
    sessions.push({
      id: `sample:${seq}`, site: t.site, game: t.game,
      at: new Date(ms).toISOString(), d: kstDay(ms), min: t.min,
      score: t.score, total: 10, acc: t.acc,
    });
  }
  sessions.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const mk = (site, game, item, answer, given, off, done) => {
    const ms = now - off * dayMs;
    const id = `${site}:${game}:${djb2((item + '|' + answer).toLowerCase())}`;
    return { id, site, game, item, answer, given, at: new Date(ms).toISOString(), d: kstDay(ms), done: !!done };
  };
  const wrong = [
    mk('malmun', 'fill_blank', '밥을 ___어요.', '먹', '먹었', 1, false),
    mk('younggo', 'spelling', 'beautiful', 'beautiful', 'beatiful', 1, false),
    mk('battlelingo', 'typing', '"안녕하세요"를 받아쓰세요', '안녕하세요', '안녕하세여', 2, true),
    mk('playon3d', 'convenience', '삼각김밥 2개 + 우유 1개의 거스름돈은?', '2,500원', '1,500원', 3, false),
    mk('younggo', 'vocab-match', '어원이 "자유"인 단어는?', 'liberty', 'library', 4, true),
    mk('malmun', 'sentence_order', '문장을 바르게 배열하세요', '저는 아침에 커피를 마셔요.', '아침에 저는 커피를 마셔요.', 5, false),
  ];
  return {
    doc: { key: 'sample', sessions, wrong, updated_at: new Date().toISOString() },
    rank: { rank: 12, n: 66, pct: 18, delta: 3, lonely: false },
  };
}

// ───────────────────────── 공용 스타일 ─────────────────────────
const STYLE_ID = 'uh-shared-css-v1';
const CSS = `
.uh-root{--uh-bg:#ffffff;--uh-soft:#f5f8fd;--uh-line:#e2e8f4;--uh-text:#17223b;--uh-muted:#66748f;--uh-accent:#3465f0;--uh-accent-soft:#e8efff;--uh-bar:#b8ccff;--uh-bar-today:#3465f0;--uh-ok:#129a66;--uh-ok-soft:#e5f7ef;--uh-warn:#d97706;--uh-wrong:#d64545;--uh-radius:16px;color:var(--uh-text);font-family:inherit;line-height:1.45;width:100%;box-sizing:border-box;}
.uh-root.uh-dark{--uh-bg:#111a2e;--uh-soft:#0b1426;--uh-line:rgba(255,255,255,.11);--uh-text:#e9effc;--uh-muted:#92a2c2;--uh-accent:#6f9dff;--uh-accent-soft:rgba(111,157,255,.16);--uh-bar:#3c5488;--uh-bar-today:#6f9dff;--uh-ok:#3ddc97;--uh-ok-soft:rgba(61,220,151,.14);--uh-warn:#f5b04c;--uh-wrong:#ff8a8a;}
.uh-root *,.uh-root *::before,.uh-root *::after{box-sizing:border-box;}
.uh-head{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-bottom:10px;}
.uh-title{display:flex;align-items:center;gap:8px;font-size:18px;font-weight:900;letter-spacing:-.01em;}
.uh-title small{font-size:11px;font-weight:700;color:var(--uh-muted);letter-spacing:0;}
.uh-head-actions{margin-left:auto;display:flex;flex-wrap:wrap;gap:6px;align-items:center;}
.uh-chip{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--uh-line);background:var(--uh-bg);color:var(--uh-text);font:inherit;font-size:12px;font-weight:800;padding:8px 12px;border-radius:999px;cursor:pointer;transition:background .15s,border-color .15s;white-space:nowrap;}
.uh-chip:hover{border-color:var(--uh-accent);}
.uh-chip.is-on{background:var(--uh-warn);border-color:transparent;color:#fff;}
.uh-chip.uh-primary{background:var(--uh-accent);border-color:transparent;color:#fff;}
.uh-badge-sample{display:inline-flex;align-items:center;gap:4px;background:var(--uh-warn);color:#fff;font-size:11px;font-weight:900;padding:4px 9px;border-radius:999px;letter-spacing:.01em;}
.uh-connect{display:flex;flex-wrap:wrap;align-items:center;gap:8px;background:var(--uh-soft);border:1px solid var(--uh-line);border-radius:12px;padding:10px 12px;margin-bottom:12px;font-size:12.5px;}
.uh-connect .uh-key{display:inline-flex;align-items:center;gap:6px;font-weight:800;}
.uh-connect .uh-key small{font-weight:600;color:var(--uh-muted);}
.uh-connect .uh-sp{flex:1 1 auto;}
.uh-linkbtn{border:0;background:transparent;color:var(--uh-accent);font:inherit;font-size:12px;font-weight:800;cursor:pointer;padding:4px 6px;border-radius:8px;}
.uh-linkbtn:hover{background:var(--uh-accent-soft);}
.uh-connect-form{display:flex;flex-wrap:wrap;gap:6px;align-items:center;flex:1 1 100%;}
.uh-input{flex:1 1 170px;min-width:0;height:38px;border:1px solid var(--uh-line);border-radius:10px;background:var(--uh-bg);color:var(--uh-text);padding:0 11px;font:inherit;font-size:13px;outline:none;}
.uh-input:focus{border-color:var(--uh-accent);box-shadow:0 0 0 3px var(--uh-accent-soft);}
.uh-connect-hint{font-size:11.5px;color:var(--uh-muted);flex:1 1 100%;}
.uh-err{color:var(--uh-wrong);font-size:12px;font-weight:700;}
.uh-rank{display:flex;align-items:center;gap:8px;background:linear-gradient(135deg,var(--uh-accent),#7a5af5);color:#fff;border-radius:14px;padding:13px 16px;font-size:15px;font-weight:900;margin-bottom:12px;box-shadow:0 8px 20px rgba(52,101,240,.22);}
.uh-rank.uh-rank-empty{background:var(--uh-soft);color:var(--uh-text);box-shadow:none;border:1px solid var(--uh-line);font-weight:800;}
.uh-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-bottom:12px;}
.uh-card{background:var(--uh-bg);border:1px solid var(--uh-line);border-radius:var(--uh-radius);padding:14px 16px;min-width:0;}
.uh-card h3{margin:0 0 8px;font-size:13.5px;font-weight:900;display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.uh-card h3 small{font-size:11px;font-weight:700;color:var(--uh-muted);}
.uh-sub{margin-left:auto;font-size:11px;font-weight:700;color:var(--uh-muted);}
.uh-svg{display:block;width:100%;height:auto;overflow:visible;}
.uh-svg .uh-axis{fill:var(--uh-muted);font-size:10px;font-weight:700;}
.uh-svg .uh-val{fill:var(--uh-text);font-size:10px;font-weight:800;}
.uh-svg .uh-gridline{stroke:var(--uh-line);stroke-width:1;}
.uh-svg .uh-bar{fill:var(--uh-bar);transition:fill .2s;}
.uh-svg .uh-bar.today{fill:var(--uh-bar-today);}
.uh-svg .uh-line{fill:none;stroke:var(--uh-accent);stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round;}
.uh-svg .uh-dot{fill:var(--uh-bg);stroke:var(--uh-accent);stroke-width:2.2;}
.uh-svg .uh-dot.last{fill:var(--uh-accent);}
.uh-svg .uh-area{fill:var(--uh-accent-soft);opacity:.7;}
.uh-game-list{display:flex;flex-direction:column;gap:6px;}
.uh-game-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;background:var(--uh-soft);border:1px solid var(--uh-line);border-radius:11px;padding:8px 10px;font-size:12.5px;}
.uh-game-name{font-weight:800;}
.uh-game-stats{margin-left:auto;display:flex;flex-wrap:wrap;gap:4px 8px;color:var(--uh-muted);font-size:11.5px;font-weight:700;align-items:center;}
.uh-game-stats b{color:var(--uh-text);font-weight:900;}
.uh-site{display:inline-flex;align-items:center;gap:3px;font-size:11px;font-weight:900;padding:2px 8px;border-radius:999px;background:var(--uh-accent-soft);color:var(--uh-accent);white-space:nowrap;}
.uh-wrong-list{display:flex;flex-direction:column;gap:6px;max-height:360px;overflow:auto;}
.uh-wrong-row{display:flex;align-items:flex-start;gap:10px;background:var(--uh-soft);border:1px solid var(--uh-line);border-radius:11px;padding:9px 10px;}
.uh-wrong-row.done{opacity:.62;}
.uh-wrong-row.done .uh-wrong-item{text-decoration:line-through;}
.uh-wrong-main{flex:1;min-width:0;}
.uh-wrong-top{display:flex;flex-wrap:wrap;align-items:center;gap:5px 7px;font-size:11px;font-weight:700;color:var(--uh-muted);margin-bottom:2px;}
.uh-wrong-item{font-size:13px;font-weight:800;word-break:break-word;}
.uh-wrong-ans{font-size:11.5px;color:var(--uh-muted);margin-top:2px;word-break:break-word;}
.uh-wrong-ans b{color:var(--uh-ok);font-weight:900;}
.uh-wrong-ans i{font-style:normal;color:var(--uh-wrong);font-weight:800;}
.uh-review-btn{flex:0 0 auto;border:1px solid var(--uh-line);background:var(--uh-bg);color:var(--uh-text);font:inherit;font-size:11px;font-weight:800;padding:6px 9px;border-radius:9px;cursor:pointer;white-space:nowrap;}
.uh-review-btn:hover{border-color:var(--uh-ok);color:var(--uh-ok);}
.uh-review-btn.is-done{background:var(--uh-ok-soft);border-color:var(--uh-ok);color:var(--uh-ok);}
.uh-empty{display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;background:var(--uh-soft);border:1px dashed var(--uh-line);border-radius:var(--uh-radius);padding:26px 16px;font-size:13px;color:var(--uh-muted);font-weight:700;}
.uh-empty .uh-empty-emoji{font-size:30px;}
.uh-empty b{color:var(--uh-text);font-weight:900;font-size:14px;}
.uh-foot{margin:10px 2px 0;font-size:10.5px;color:var(--uh-muted);line-height:1.5;}
.uh-loading{padding:24px;text-align:center;color:var(--uh-muted);font-size:13px;font-weight:700;}
@media (max-width:640px){.uh-grid{grid-template-columns:1fr;}.uh-title{font-size:16px;}.uh-rank{font-size:13.5px;padding:12px 13px;}.uh-game-stats{margin-left:0;}.uh-card{padding:12px;}.uh-wrong-row{flex-direction:column;}.uh-review-btn{align-self:flex-end;}}
`;

function ensureStyle() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;
  const st = document.createElement('style');
  st.id = STYLE_ID;
  st.textContent = CSS;
  document.head.appendChild(st);
}

// ───────────────────────── 문구 (KO / EN) ─────────────────────────
function makeI18n(lang) {
  const ko = String(lang || '').toLowerCase().startsWith('ko');
  const T = ko
    ? {
        title: '통합 학습 관리', sub: '배틀링고 · 영고 · 말문클릭 · PLAY ON 3D',
        sampleOn: '🧪 체험 데이터(샘플) 미리보기', sampleBadge: '🧪 샘플 데이터',
        sampleHint: '지금 보이는 화면은 샘플이에요. 실제 기록이 쌓이면 내 기록으로 바뀝니다.',
        connected: '연결됨', autoConnected: '로그인 이메일로 자동 연결됨', code: '학습 코드',
        change: '연결 변경', disconnect: '연결 해제',
        connectEmailPh: '이메일 (예: student@gmail.com)', connectEmailBtn: '이메일로 연결',
        connectCodePh: '학습 코드 (예: ABC-1234)', connectCodeBtn: '코드로 연결',
        connectHint: '이메일이나 학습 코드로 딱 한 번만 연결하면 4개 사이트 기록이 여기로 자동으로 모여요. (이메일 원문은 저장하지 않아요)',
        invalidEmail: '이메일 형식을 확인해 주세요.', invalidCode: '학습 코드는 영문·숫자 4~20자예요.',
        loading: '통합 기록을 불러오는 중…',
        rankEmpty: '🏆 첫 판 완료 후 랭킹이 계산돼요!',
        rankLonely: '🏆 첫 기록 완료! 함께하는 친구가 생기면 랭킹이 계산돼요.',
        rankLine: (r) => `🏆 전체 ${r.rank}위 (상위 ${r.pct}%)${r.delta == null ? '' : r.delta > 0 ? ` · 지난주보다 ▲${r.delta}계단` : r.delta < 0 ? ` · 지난주보다 ▼${-r.delta}계단` : ' · 지난주와 같은 순위'}`,
        weekTitle: '📅 요일별 플레이 시간', weekSub: '이번 주 (월~일)',
        trendTitle: '📈 향상 그래프', trendSub: '일별 평균 정답률',
        trendStat: (avg, delta) => `최근 5판 평균 ${avg}%` + (delta == null ? '' : delta === 0 ? '' : ` · 처음 대비 ${delta > 0 ? '+' : ''}${delta}%p`),
        trendNeedMore: '2일 이상 기록이 모이면 선이 그려져요',
        gamesTitle: '🎮 게임별 이력', gamesSub: '어느 사이트 · 어떤 게임 · 몇 판 · 몇 분 · 점수',
        gamesCount: (n) => `${n}판`, gamesMin: (m) => `${m}분`, gamesBest: (s) => `최고 ${s}점`, gamesAcc: (a) => `평균 ${a}%`,
        gamesLast: (d) => `마지막 ${d}`,
        wrongTitle: '📝 통합 오답노트', wrongSub: (n, done) => `${n}개 · 복습 완료 ${done}`,
        reviewBtn: '복습 완료', reviewDone: '✓ 복습 완료 (되돌리기)',
        wrongAnswer: '정답', wrongGiven: '내 답', wrongNoAnswer: '정답을 다시 확인해 보세요.',
        emptyTitle: '아직 통합 기록이 없어요', emptyDesc: '게임을 한 판 완료하면 이곳에 기록·그래프·오답노트가 쌓여요.',
        emptyBtn: '🧪 체험 데이터(샘플)로 미리 보기',
        foot: '기록은 이 브라우저와 playon-academy 통합 기록(student_history)에만 저장돼요. 이름·이메일 원문은 저장하지 않아요.',
        needConnect: '🔗 연결 전이에요 — 이메일이나 학습 코드로 한 번만 연결해 주세요.',
        done: '완료', days: ['월', '화', '수', '목', '금', '토', '일'],
        minUnit: '분', pts: '점',
      }
    : {
        title: 'Unified Learning', sub: 'BattleLingo · YoungGo · Malmun Click · PLAY ON 3D',
        sampleOn: '🧪 Preview sample data', sampleBadge: '🧪 Sample data',
        sampleHint: 'This screen is sample data. Real records will replace it as you play.',
        connected: 'Connected', autoConnected: 'Auto-connected with login email', code: 'Learning code',
        change: 'Change', disconnect: 'Disconnect',
        connectEmailPh: 'Email (e.g. student@gmail.com)', connectEmailBtn: 'Connect email',
        connectCodePh: 'Learning code (e.g. ABC-1234)', connectCodeBtn: 'Connect code',
        connectHint: 'Connect once with your email or learning code and all 4 sites will sync here. (Your email is never stored in plain text.)',
        invalidEmail: 'Please check the email format.', invalidCode: 'Learning code is 4-20 letters/digits.',
        loading: 'Loading unified record…',
        rankEmpty: '🏆 Your rank appears after your first game!',
        rankLonely: '🏆 First record done! Rank appears when friends join.',
        rankLine: (r) => `🏆 Rank #${r.rank} of ${r.n} (top ${r.pct}%)${r.delta == null ? '' : r.delta > 0 ? ` · ▲${r.delta} from last week` : r.delta < 0 ? ` · ▼${-r.delta} from last week` : ' · Same as last week'}`,
        weekTitle: '📅 Play time by weekday', weekSub: 'This week (Mon-Sun)',
        trendTitle: '📈 Progress graph', trendSub: 'Daily average accuracy',
        trendStat: (avg, delta) => `Last 5 avg ${avg}%` + (delta == null ? '' : delta === 0 ? '' : ` · ${delta > 0 ? '+' : ''}${delta}%p vs first`),
        trendNeedMore: 'Play on 2+ days to see the line',
        gamesTitle: '🎮 Game history', gamesSub: 'Site · game · rounds · minutes · score',
        gamesCount: (n) => `${n} plays`, gamesMin: (m) => `${m} min`, gamesBest: (s) => `Best ${s}`, gamesAcc: (a) => `Avg ${a}%`,
        gamesLast: (d) => `Last ${d}`,
        wrongTitle: '📝 Wrong answer notebook', wrongSub: (n, done) => `${n} items · ${done} reviewed`,
        reviewBtn: 'Mark reviewed', reviewDone: '✓ Reviewed (undo)',
        wrongAnswer: 'Answer', wrongGiven: 'Yours', wrongNoAnswer: 'Check the answer again.',
        emptyTitle: 'No unified records yet', emptyDesc: 'Finish a game and records, graphs and wrong answers will appear here.',
        emptyBtn: '🧪 Preview sample data',
        foot: 'Saved only in this browser and playon-academy unified record (student_history). No raw name or email is stored.',
        needConnect: '🔗 Not connected — connect once with your email or learning code.',
        done: 'Done', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
        minUnit: 'm', pts: 'pts',
      };
  return T;
}

// ───────────────────────── SVG 차트 ─────────────────────────
function svgWeek(sessions, T, nowMs) {
  const weekStart = kstWeekStartMs(nowMs);
  const totals = new Array(7).fill(0);
  const dates = [];
  for (let i = 0; i < 7; i += 1) {
    const dayStr = kstDay(weekStart + i * 86400000 + 12 * 3600000);
    dates.push(dayStr);
    for (const s of sessions) { if (s.d === dayStr) totals[i] += minsOf(s); }
  }
  const max = Math.max(4, ...totals);
  const W = 340; const H = 160; const left = 10; const right = 10; const top = 22; const base = 120;
  const slot = (W - left - right) / 7;
  const bw = Math.min(30, slot - 10);
  const todayStr = kstDay(nowMs);
  let bars = '';
  for (let i = 0; i < 7; i += 1) {
    const v = totals[i];
    const h = Math.round((v / max) * (base - top));
    const x = left + slot * i + (slot - bw) / 2;
    const y = base - h;
    const isToday = dates[i] === todayStr;
    bars += `<rect class="uh-bar${isToday ? ' today' : ''}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(h, v > 0 ? 3 : 1)}" rx="6"/>`;
    if (v > 0) bars += `<text class="uh-val" x="${(x + bw / 2).toFixed(1)}" y="${(y - 5).toFixed(1)}" text-anchor="middle">${v}</text>`;
    bars += `<text class="uh-axis" x="${(x + bw / 2).toFixed(1)}" y="${base + 17}" text-anchor="middle">${esc(T.days[i])}</text>`;
  }
  const total = totals.reduce((s, x) => s + x, 0);
  return `<svg class="uh-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(T.weekTitle)} · ${total}${esc(T.minUnit)}">
    <line class="uh-gridline" x1="${left}" y1="${base}" x2="${W - right}" y2="${base}"/>
    ${bars}
  </svg>`;
}

function svgTrend(sessions, T, nowMs) {
  const map = new Map();
  for (const s of sessions) {
    if (!s.d) continue;
    const cur = map.get(s.d) || { sum: 0, n: 0, sumScore: 0 };
    cur.sum += num(s.acc); cur.n += 1; cur.sumScore += num(s.score);
    map.set(s.d, cur);
  }
  const dates = Array.from(map.keys()).sort().slice(-10);
  const points = dates.map((d) => ({ d, acc: Math.round(map.get(d).sum / Math.max(1, map.get(d).n)) }));
  const recent = sessions.slice(0, 5);
  const avg5 = recent.length ? Math.round(recent.reduce((s, x) => s + num(x.acc), 0) / recent.length) : 0;
  // 처음 대비: 가장 이른 5판 vs 가장 최근 5판
  const allAsc = sessions.slice().sort((a, b) => String(a.at).localeCompare(String(b.at)));
  let delta = null;
  if (allAsc.length >= 2) {
    const firstN = allAsc.slice(0, Math.min(5, Math.max(1, Math.floor(allAsc.length / 2))));
    const lastN = allAsc.slice(-Math.min(5, Math.max(1, Math.floor(allAsc.length / 2))));
    const fa = Math.round(firstN.reduce((s, x) => s + num(x.acc), 0) / firstN.length);
    const la = Math.round(lastN.reduce((s, x) => s + num(x.acc), 0) / lastN.length);
    delta = la - fa;
  }
  const W = 340; const H = 160; const left = 30; const right = 16; const top = 18; const base = 122;
  let svg;
  if (points.length === 0) {
    svg = `<div class="uh-empty" style="padding:18px 10px;border-radius:12px"><span>${esc(T.trendNeedMore)}</span></div>`;
  } else if (points.length === 1) {
    const x = (left + W - right) / 2; const y = top + (1 - points[0].acc / 100) * (base - top);
    svg = `<svg class="uh-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(T.trendTitle)}">
      <line class="uh-gridline" x1="${left}" y1="${top}" x2="${W - right}" y2="${top}"/><text class="uh-axis" x="${left - 4}" y="${top + 3}" text-anchor="end">100%</text>
      <line class="uh-gridline" x1="${left}" y1="${(top + base) / 2}" x2="${W - right}" y2="${(top + base) / 2}"/><text class="uh-axis" x="${left - 4}" y="${(top + base) / 2 + 3}" text-anchor="end">50%</text>
      <line class="uh-gridline" x1="${left}" y1="${base}" x2="${W - right}" y2="${base}"/><text class="uh-axis" x="${left - 4}" y="${base + 3}" text-anchor="end">0%</text>
      <circle class="uh-dot last" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5"/>
      <text class="uh-val" x="${x.toFixed(1)}" y="${(y - 8).toFixed(1)}" text-anchor="middle">${points[0].acc}%</text>
      <text class="uh-axis" x="${x.toFixed(1)}" y="${base + 18}" text-anchor="middle">${points[0].d.slice(5).replace('-', '/')}</text>
    </svg>`;
  } else {
    const n = points.length;
    const xOf = (i) => left + (n === 1 ? 0 : (i / (n - 1)) * (W - left - right));
    const yOf = (acc) => top + (1 - Math.max(0, Math.min(100, acc)) / 100) * (base - top);
    const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(p.acc).toFixed(1)}`).join(' ');
    const area = `${line} L${xOf(n - 1).toFixed(1)},${base} L${xOf(0).toFixed(1)},${base} Z`;
    let dots = '';
    points.forEach((p, i) => {
      const last = i === n - 1;
      dots += `<circle class="uh-dot${last ? ' last' : ''}" cx="${xOf(i).toFixed(1)}" cy="${yOf(p.acc).toFixed(1)}" r="${last ? 4.6 : 3.4}"/>`;
      if (last) dots += `<text class="uh-val" x="${xOf(i).toFixed(1)}" y="${(yOf(p.acc) - 9).toFixed(1)}" text-anchor="${n > 3 ? 'end' : 'middle'}">${p.acc}%</text>`;
    });
    const firstX = xOf(0); const lastX = xOf(n - 1); const midX = xOf(Math.floor((n - 1) / 2));
    const fmt = (d) => d.slice(5).replace('-', '/');
    svg = `<svg class="uh-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(T.trendTitle)}">
      <line class="uh-gridline" x1="${left}" y1="${top}" x2="${W - right}" y2="${top}"/><text class="uh-axis" x="${left - 4}" y="${top + 3}" text-anchor="end">100%</text>
      <line class="uh-gridline" x1="${left}" y1="${(top + base) / 2}" x2="${W - right}" y2="${(top + base) / 2}"/><text class="uh-axis" x="${left - 4}" y="${(top + base) / 2 + 3}" text-anchor="end">50%</text>
      <line class="uh-gridline" x1="${left}" y1="${base}" x2="${W - right}" y2="${base}"/><text class="uh-axis" x="${left - 4}" y="${base + 3}" text-anchor="end">0%</text>
      <path class="uh-area" d="${area}"/>
      <path class="uh-line" d="${line}"/>
      ${dots}
      <text class="uh-axis" x="${Math.max(left + 10, firstX).toFixed(1)}" y="${base + 18}" text-anchor="start">${fmt(points[0].d)}</text>
      ${n >= 3 ? `<text class="uh-axis" x="${midX.toFixed(1)}" y="${base + 18}" text-anchor="middle">${fmt(points[Math.floor((n - 1) / 2)].d)}</text>` : ''}
      <text class="uh-axis" x="${lastX.toFixed(1)}" y="${base + 18}" text-anchor="end">${fmt(points[n - 1].d)}</text>
    </svg>`;
  }
  const stat = recent.length ? `<div class="uh-connect-hint" style="margin-top:2px">${esc(T.trendStat(avg5, delta))}</div>` : '';
  return svg + stat;
}

// ───────────────────────── 패널 렌더러 ─────────────────────────
function dShort(iso) {
  if (!iso) return '';
  const d = kstDay(Date.parse(iso) || Date.now());
  return d.slice(5).replace('-', '/');
}

function siteChip(site, lang) {
  const meta = SITE_META[site] || { name: site, en: site, emoji: '🎯' };
  const en = !String(lang || '').toLowerCase().startsWith('ko');
  return `<span class="uh-site" style="background:${meta.color}1a;color:${meta.color}">${meta.emoji} ${esc(en ? meta.en : meta.name)}</span>`;
}

function buildGameGroups(sessions, T, lang) {
  const map = new Map();
  for (const s of sessions) {
    const k = `${s.site}|${s.game}`;
    const g = map.get(k) || { site: s.site, game: s.game, plays: 0, min: 0, best: 0, accSum: 0, last: '' };
    g.plays += 1; g.min += minsOf(s); g.best = Math.max(g.best, num(s.score));
    g.accSum += num(s.acc);
    if (String(s.at) > String(g.last)) g.last = s.at;
    map.set(k, g);
  }
  const rows = Array.from(map.values()).sort((a, b) => b.plays - a.plays || b.min - a.min);
  if (!rows.length) return '';
  return `<div class="uh-game-list">${rows.map((g) => `
    <div class="uh-game-row">
      ${siteChip(g.site, lang)}
      <span class="uh-game-name">${esc(gameLabelOf(g.game))}</span>
      <span class="uh-game-stats">
        <span><b>${esc(T.gamesCount(g.plays))}</b></span>
        <span>· ${esc(T.gamesMin(g.min))}</span>
        ${g.best > 0 ? `<span>· ${esc(T.gamesBest(g.best))}</span>` : ''}
        <span>· ${esc(T.gamesAcc(Math.round(g.accSum / g.plays)))}</span>
        <span>· ${esc(T.gamesLast(dShort(g.last)))}</span>
      </span>
    </div>`).join('')}</div>`;
}

function buildWrongList(wrong, T, lang) {
  if (!wrong.length) return `<div class="uh-empty" style="padding:18px 10px;border-radius:12px"><span>${lang.startsWith('ko') ? '아직 틀린 문제가 없어요! 👍' : 'No wrong answers yet! 👍'}</span></div>`;
  return `<div class="uh-wrong-list">${wrong.map((w) => `
    <div class="uh-wrong-row${w.done ? ' done' : ''}">
      <div class="uh-wrong-main">
        <div class="uh-wrong-top">${siteChip(w.site, lang)}<span>${esc(gameLabelOf(w.game))}</span><span>· ${esc(dShort(w.at))}</span></div>
        <div class="uh-wrong-item">${esc(w.item)}</div>
        <div class="uh-wrong-ans">${w.answer ? `${esc(T.wrongAnswer)} <b>${esc(w.answer)}</b>` : esc(T.wrongNoAnswer)}${w.given ? ` · ${esc(T.wrongGiven)} <i>${esc(w.given)}</i>` : ''}</div>
      </div>
      <button type="button" class="uh-review-btn${w.done ? ' is-done' : ''}" data-uh-action="review" data-id="${esc(w.id)}">${esc(w.done ? T.reviewDone : T.reviewBtn)}</button>
    </div>`).join('')}</div>`;
}

/**
 * 통합 학습 관리 패널을 container 안에 그린다. (React 에서는 useEffect 안에서 호출)
 * @param {HTMLElement} container
 * @param {object} options { site, email, seed, lang, theme:'light'|'dark', onKeyChange }
 */
export function mountUnifiedHistory(container, options = {}) {
  if (!container) return { destroy() {}, refresh() {} };
  ensureStyle();

  const lang0 = String(options.lang || (typeof document !== 'undefined' ? document.documentElement.lang : '') || 'ko').toLowerCase().startsWith('ko') ? 'ko' : 'en';
  const state = {
    lang: lang0,
    theme: options.theme === 'dark' ? 'dark' : 'light',
    sample: false,
    showConnect: false,
    connecting: false,
    loading: false,
    error: '',
    keyInfo: getKeyInfo(),
    auto: false,
    doc: null,
    rank: null,
    seedDone: false,
    mountId: Math.random().toString(36).slice(2, 8),
  };
  const T = () => makeI18n(state.lang);
  const isConnected = () => !!state.keyInfo;

  // 로그인 이메일 자동 연결 (아직 연결 전일 때만)
  if (!state.keyInfo && options.email) {
    const info = autoConnectEmail(options.email);
    if (info) { state.keyInfo = info; state.auto = true; }
  }
  // 방금(2분 안) 로그인 이메일로 자동 연결된 키면, 다시 마운트돼도 '자동 연결됨' 표시를 유지한다.
  if (state.keyInfo && options.email && state.keyInfo.mode === 'email' && state.keyInfo.key === emailToKey(options.email)) {
    const at = Date.parse(state.keyInfo.at || '');
    if (Number.isFinite(at) && Date.now() - at < 120000) state.auto = true;
  }

  let destroyed = false;
  const root = document.createElement('div');
  root.className = `uh-root notranslate ${state.theme === 'dark' ? 'uh-dark' : 'uh-light'}`;
  root.dataset.uhUid = state.mountId;
  root.setAttribute('data-i18n-skip', '1');
  root.setAttribute('translate', 'no');
  container.innerHTML = '';
  container.appendChild(root);

  const sampleOverride = {};
  const activeData = () => {
    if (state.sample) {
      const S = buildSampleData(state.lang);
      for (const w of S.doc.wrong) if (Object.prototype.hasOwnProperty.call(sampleOverride, w.id)) w.done = !!sampleOverride[w.id];
      return { doc: S.doc, rank: S.rank, sample: true };
    }
    return { doc: state.doc, rank: state.rank, sample: false };
  };

  function render() {
    if (destroyed) return;
    const Tt = T();
    const data = activeData();
    const doc = data.doc;
    const sessions = doc && Array.isArray(doc.sessions) ? doc.sessions : [];
    const wrong = doc && Array.isArray(doc.wrong) ? doc.wrong.slice().sort((a, b) => String(b.at).localeCompare(String(a.at))) : [];
    root.className = `uh-root notranslate ${state.theme === 'dark' ? 'uh-dark' : 'uh-light'}`;

    // ── 연결 바 ──
    let connectHtml = '';
    if (state.keyInfo) {
      const ki = state.keyInfo;
      const label = ki.mode === 'email' ? `✉️ ${esc(ki.hint)}` : `🔑 ${esc(Tt.code)} · ${esc(ki.hint)}`;
      connectHtml = `<div class="uh-connect" data-uh="connectbar">
        <span class="uh-key">🔗 ${esc(Tt.connected)} · ${label}${state.auto ? ` <small>(${esc(Tt.autoConnected)})</small>` : ''}</span>
        <span class="uh-sp"></span>
        <button type="button" class="uh-linkbtn" data-uh-action="toggle-connect">${esc(Tt.change)}</button>
        <button type="button" class="uh-linkbtn" data-uh-action="disconnect">${esc(Tt.disconnect)}</button>
      </div>`;
    }
    if ((!state.keyInfo || state.showConnect) && !state.sample) {
      const emailVal = state.emailDraft || '';
      const codeVal = state.codeDraft || '';
      connectHtml += `<div class="uh-connect" data-uh="connectform">
        <div class="uh-connect-form">
          <input class="uh-input" id="uh-email-input-${state.mountId}" type="email" inputmode="email" autocomplete="email" placeholder="${esc(Tt.connectEmailPh)}" value="${esc(emailVal)}" aria-label="${esc(Tt.connectEmailPh)}">
          <button type="button" class="uh-chip uh-primary" data-uh-action="connect-email">${esc(Tt.connectEmailBtn)}</button>
        </div>
        <div class="uh-connect-form">
          <input class="uh-input" id="uh-code-input-${state.mountId}" type="text" autocapitalize="characters" placeholder="${esc(Tt.connectCodePh)}" value="${esc(codeVal)}" aria-label="${esc(Tt.connectCodePh)}">
          <button type="button" class="uh-chip" data-uh-action="connect-code">${esc(Tt.connectCodeBtn)}</button>
        </div>
        <span class="uh-connect-hint">${esc(Tt.connectHint)}</span>
        ${state.error ? `<span class="uh-err">${esc(state.error)}</span>` : ''}
      </div>`;
    }

    // ── 내 랭킹 1줄 ──
    let rankHtml = '';
    const rank = data.rank;
    if (rank && !rank.lonely) rankHtml = `<div class="uh-rank" data-uh="rank">${esc(Tt.rankLine(rank))}</div>`;
    else if (rank && rank.lonely) rankHtml = `<div class="uh-rank uh-rank-empty" data-uh="rank">${esc(Tt.rankLonely)}</div>`;
    else rankHtml = `<div class="uh-rank uh-rank-empty" data-uh="rank">${esc(sessions.length ? Tt.rankLonely : Tt.rankEmpty)}</div>`;

    // ── 본문 ──
    let body = '';
    if (state.loading) {
      body = `<div class="uh-card uh-loading">${esc(Tt.loading)}</div>`;
    } else if (!sessions.length) {
      body = `<div class="uh-card"><div class="uh-empty">
        <span class="uh-empty-emoji">📊</span>
        <b>${esc(Tt.emptyTitle)}</b>
        <span>${esc(Tt.emptyDesc)}</span>
        <button type="button" class="uh-chip uh-primary" data-uh-action="sample">${esc(Tt.emptyBtn)}</button>
      </div></div>`;
    } else {
      const nowMs = Date.now();
      const weekTotal = sessions.filter((s) => s.d >= kstDay(kstWeekStartMs(nowMs) + 12 * 3600000)).reduce((a, s) => a + minsOf(s), 0);
      const wrongDone = wrong.filter((w) => w.done).length;
      body = `
      <div class="uh-grid">
        <section class="uh-card" data-uh="week">
          <h3>${esc(Tt.weekTitle)} <span class="uh-sub">${esc(Tt.weekSub)} · ${weekTotal}${esc(Tt.minUnit)}</span></h3>
          ${svgWeek(sessions, Tt, nowMs)}
        </section>
        <section class="uh-card" data-uh="trend">
          <h3>${esc(Tt.trendTitle)} <span class="uh-sub">${esc(Tt.trendSub)}</span></h3>
          ${svgTrend(sessions, Tt, nowMs)}
        </section>
      </div>
      <section class="uh-card" data-uh="games" style="margin-bottom:12px">
        <h3>${esc(Tt.gamesTitle)} <span class="uh-sub">${esc(Tt.gamesSub)}</span></h3>
        ${buildGameGroups(sessions, Tt, state.lang)}
      </section>
      <section class="uh-card" data-uh="wrong">
        <h3>${esc(Tt.wrongTitle)} <span class="uh-sub">${esc(Tt.wrongSub(wrong.length, wrongDone))}</span></h3>
        ${buildWrongList(wrong, Tt, state.lang)}
      </section>`;
    }

    root.innerHTML = `
      <div class="uh-inner" data-i18n-skip="1" translate="no">
      <div class="uh-head">
        <div class="uh-title"><span>📊</span> ${esc(Tt.title)} <small>${esc(Tt.sub)}</small></div>
        <div class="uh-head-actions">
          ${state.sample ? `<span class="uh-badge-sample" data-uh="sample-badge">${esc(Tt.sampleBadge)}</span>` : ''}
          <button type="button" class="uh-chip${state.sample ? ' is-on' : ''}" data-uh-action="sample" aria-pressed="${state.sample ? 'true' : 'false'}">${esc(Tt.sampleOn)}</button>
        </div>
      </div>
      ${connectHtml}
      ${state.sample ? `<div class="uh-connect-hint" style="margin:-4px 0 10px">${esc(Tt.sampleHint)}</div>` : ''}
      ${!state.sample && !state.keyInfo ? `<div class="uh-card" data-uh="needconnect" style="margin-bottom:12px"><div class="uh-empty" style="padding:16px 12px"><b>${esc(Tt.needConnect)}</b></div></div>` : ''}
      ${rankHtml}
      ${body}
      <p class="uh-foot">${esc(Tt.foot)}</p>
      </div>
    `;
  }

  async function refresh() {
    if (destroyed) return;
    state.error = '';
    state.keyInfo = getKeyInfo();
    if (state.sample) { render(); return; }
    if (!state.keyInfo) { state.doc = null; state.rank = null; render(); return; }
    state.loading = true;
    render();
    try {
      const key = state.keyInfo.key;
      await flushPending();
      if (options.seed && options.seed.length && !state.seedDone) {
        state.seedDone = true;
        const r = await seedUnifiedSessions(key, options.seed);
        if (!r.ok) state.seedDone = false; // 다음에 다시 시도
      }
      if (state.sample) return; // 그 사이 샘플로 바뀌었으면 샘플 유지
      const doc = await readStudent(key);
      state.doc = doc || { key, sessions: [], wrong: [] };
      if (state.doc.sessions.length) {
        const entries = await readRankBoard();
        state.rank = entries ? computeMyRank(key, entries) : null;
      } else {
        state.rank = null;
      }
    } catch (e) {
      state.error = String((e && e.message) || e);
    }
    state.loading = false;
    render();
    if (typeof options.onKeyChange === 'function') { try { options.onKeyChange(getKeyInfo()); } catch (e) { /* 무시 */ } }
  }

  function onRootClick(ev) {
    const btn = ev.target && ev.target.closest ? ev.target.closest('[data-uh-action]') : null;
    if (!btn) return;
    const action = btn.getAttribute('data-uh-action');
    if (action === 'sample') {
      state.sample = !state.sample;
      state.error = '';
      if (state.sample) { state.loading = false; render(); }
      else refresh();
    } else if (action === 'toggle-connect') {
      state.showConnect = !state.showConnect; state.error = ''; render();
    } else if (action === 'disconnect') {
      clearStudentKey(); state.keyInfo = null; state.doc = null; state.rank = null; state.showConnect = false; state.sample = false; render();
      if (typeof options.onKeyChange === 'function') { try { options.onKeyChange(null); } catch (e) { /* 무시 */ } }
    } else if (action === 'connect-email') {
      const input = root.querySelector('input[type="email"]');
      const val = input ? input.value : '';
      state.emailDraft = val;
      const r = setKeyFromEmail(val);
      if (!r.ok) { state.error = T().invalidEmail; render(); return; }
      state.error = ''; state.showConnect = false; state.auto = false; state.seedDone = false;
      refresh();
    } else if (action === 'connect-code') {
      const inputs = root.querySelectorAll('input[type="text"]');
      const input = inputs && inputs[0];
      const val = input ? input.value : '';
      state.codeDraft = val;
      const r = setKeyFromCode(val);
      if (!r.ok) { state.error = T().invalidCode; render(); return; }
      state.error = ''; state.showConnect = false; state.auto = false; state.seedDone = false;
      refresh();
    } else if (action === 'review') {
      const id = btn.getAttribute('data-id');
      if (!id) return;
      if (state.sample) {
        const S = buildSampleData(state.lang);
        const w = S.doc.wrong.find((x) => x.id === id);
        if (w) sampleOverride[id] = !(Object.prototype.hasOwnProperty.call(sampleOverride, id) ? sampleOverride[id] : w.done);
        else sampleOverride[id] = true;
        render();
        return;
      }
      const doc = state.doc;
      if (!doc) return;
      const item = (doc.wrong || []).find((w) => w.id === id);
      if (!item) return;
      const next = !item.done;
      item.done = next; // 낙관적 반영
      render();
      toggleWrongDone(state.keyInfo && state.keyInfo.key, id, next).catch(() => {});
    }
  }

  function onRootKey(ev) {
    if (ev.key === 'Enter' && ev.target && ev.target.tagName === 'INPUT') {
      const t = ev.target;
      const form = t.closest('[data-uh="connectform"]');
      if (!form) return;
      const btn = form.querySelector(t.type === 'email' ? '[data-uh-action="connect-email"]' : '[data-uh-action="connect-code"]');
      if (btn) btn.click();
    }
  }

  root.addEventListener('click', onRootClick);
  root.addEventListener('keydown', onRootKey);

  // QA·디버그용 핸들
  try {
    window.__unifiedHistory = Object.assign(window.__unifiedHistory || {}, {
      mountId: state.mountId,
      site: options.site || '',
      recordUnifiedSession,
      readStudent,
      computeMyRank,
      readRankBoard,
      setKeyFromEmail,
      setKeyFromCode,
      clearStudentKey,
      getKeyInfo,
      refresh: () => refresh(),
    });
  } catch (e) { /* 무시 */ }

  // 초기 로드
  if (state.sample) render(); else refresh();
  if (state.keyInfo && !state.sample) { /* refresh 가 이미 그림 */ }
  else render();

  return {
    refresh: () => refresh(),
    destroy() {
      destroyed = true;
      try { root.removeEventListener('click', onRootClick); root.removeEventListener('keydown', onRootKey); } catch (e) { /* 무시 */ }
      try { container.innerHTML = ''; } catch (e) { /* 무시 */ }
    },
    getState: () => ({ ...state }),
  };
}
