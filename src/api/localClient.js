/**
 * localClient.js — Base44 없이 동작하는 독립(Standalone) 클라이언트.
 *
 * Base44 SDK와 같은 표면을 제공해서 앱 코드를 그대로 쓸 수 있다.
 *   base44.entities.<Name>.list / filter / get / create / update / delete / count /
 *                           bulkCreate / bulkUpdate / updateMany / deleteMany / subscribe
 *   base44.asServiceRole.entities... (같은 저장소, 권한 우회)
 *   base44.auth.me / logout / register / verifyOtp / loginWithProvider / ...
 *   base44.integrations.Core.UploadFile
 *
 * 저장소는 두 모드:
 *   1) Firestore 모드 — 새 Firebase 프로젝트(Firebase 설정이 채워졌을 때). 기기·브라우저가 달라도 같은 데이터.
 *   2) 로컬 모드 — 설정이 없거나 Firestore에 붙지 못할 때 localStorage. 같은 브라우저 안에서만 공유된다.
 *
 * 실시간(subscribe)은 Firestore onSnapshot, 로컬 모드는 창 이벤트/ storage 이벤트로 처리한다.
 */
import { FIREBASE_CONFIG, FIREBASE_ENABLED, OWNER_EMAILS } from "@/config/firebase";
import { reportUserBlock } from "@/lib/errorReporter";
import { appPath, appUrl } from "@/lib/basePath";
import { withTimeout } from "@/lib/asyncGuard";
import { withTxRetry } from "@/lib/txRetry";
import { cacheGet, cacheSet, invalidate, applySnapshot, inflightGet, inflightSet, inflightDelete, CACHE_TTL } from "./queryCache";

// 기존 import 호환 — 캐시 기본 연산은 queryCache.js 에 그대로 다시 내보낸다.
export { cacheGet, cacheSet, invalidate, applySnapshot } from "./queryCache";

// 2026-12-21 KHUN92: Firestore 한 번의 호출이 영원히 붙잡히지 않게 상한(8초)을 둔다.
const NET_TIMEOUT_MS = 8000;

// 2026-12-23: 동시 쓰기 트랜잭션 충돌 재시도 예산.
//   한 번의 시도 = SDK 내부 재시도 2회 포함, 4초 상한. 충돌이 이어지면 지수 백오프로
//   최대 4번까지, 전체 9초 안에서 다시 시도한다(txRetry.js).
// 2026-12-25(⚡ fastscore): 느린 망에서 재시도 예산(4초×4=9초)이 submitScore 15초 타임아웃을
//   통째로 먹었다 → 시도 2회 · 시도 상한 2.5초 · 전체 4초로 줄인다(CAS 는 실패해도 아래
//   호출자가 최신 문서로 계속 진행하므로 안전하다).
const TX_ATTEMPTS = 2;
const TX_ATTEMPT_TIMEOUT_MS = 2500;
const TX_DEADLINE_MS = 4000;
const TX_SDK_MAX_ATTEMPTS = 2;

// 운영진 체험 계정 시드용 — 값은 빌드 환경변수로만 받는다(소스에 값이 남지 않게).
const ENV = typeof import.meta !== "undefined" && import.meta.env ? import.meta.env : {};
const DEMO_ADMIN_EMAIL = ENV.VITE_DEMO_ADMIN_EMAIL || "";
const DEMO_ADMIN_PASSWORD = ENV.VITE_DEMO_ADMIN_PASSWORD || "";

const GEN_ID = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

const nowIso = () => new Date().toISOString();
const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/* ------------------------------------------------------------------ *
 * 저장소 (Firestore / localStorage)
 * ------------------------------------------------------------------ */

const DB_KEY = "bl.localdb.v1";
const SESSION_KEY = "bl.session.v1";
const PENDING_KEY = "bl.pending.v1";
const TOKEN_PREFIX = "bl.tok.";

let mode = "local";
let bootPromise = null;
let fbApp = null;
let fbDb = null;
let fbAuth = null;
let fbFns = null; // firestore 함수 묶음
let authFns = null;

function readLocalDb() {
  try {
    return JSON.parse(localStorage.getItem(DB_KEY) || "{}");
  } catch {
    return {};
  }
}

function writeLocalDb(db) {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch (error) {
    console.warn("[localClient] 저장 실패(용량 초과 가능):", error?.message || error);
  }
}

const localListeners = new Map(); // collection -> Set(fn)

function notifyLocal(name, type, record) {
  const set = localListeners.get(name);
  if (set) {
    for (const fn of [...set]) {
      try {
        fn({ type, data: record, id: record?.id, timestamp: nowIso() });
      } catch (error) {
        console.error("[localClient] subscriber error", error);
      }
    }
  }
  try {
    window.dispatchEvent(new CustomEvent(`bl-entity:${name}`, { detail: { type, data: record } }));
  } catch {
    /* noop */
  }
}

/* 첫 가동 시 운영진 체험 계정을 하나 만든다(회원이 아무도 없을 때만). */
async function seedIfEmpty() {
  // 2026-12-23 ₩0 절감: 데모 계정 환경변수가 없으면 User 컬렉션 전체(약 88문서)를 읽지 않고 바로 끝낸다.
  if (!DEMO_ADMIN_EMAIL || !DEMO_ADMIN_PASSWORD) return; // 데모 계정은 환경변수가 있을 때만 시드
  const { collection, getDocs, doc, setDoc } = fbFns;
  const snap = await getDocs(collection(fbDb, "User"));
  if (!snap.empty) return;
  const now = nowIso();
  const id = GEN_ID();
  await setDoc(doc(collection(fbDb, "User"), id), {
    id,
    email: DEMO_ADMIN_EMAIL,
    full_name: "운영진",
    role: "admin",
    language: "ko",
    created_date: now,
    updated_date: now,
    demo: true,
  });
  await setDoc(doc(collection(fbDb, "_Auth"), DEMO_ADMIN_EMAIL), {
    id: DEMO_ADMIN_EMAIL,
    email: DEMO_ADMIN_EMAIL,
    password: DEMO_ADMIN_PASSWORD,
  });
}

export async function initStore() {
  if (bootPromise) return bootPromise;
  bootPromise = (async () => {
    // Node 회귀 테스트(node --test)에서는 네트워크 없이 로컬 모드로 돌린다.
    const inNodeTest = typeof process !== "undefined" && process.env && process.env.NODE_TEST_CONTEXT;
    if (!FIREBASE_ENABLED || inNodeTest) {
      mode = "local";
      return mode;
    }
    try {
      const appMod = await import("firebase/app");
      const fsMod = await import("firebase/firestore");
      const authMod = await import("firebase/auth");
      fbFns = fsMod;
      authFns = authMod;
      fbApp = appMod.initializeApp(FIREBASE_CONFIG, "battlelingo-app");
      fbDb = fsMod.initializeFirestore(fbApp, { ignoreUndefinedProperties: true });
      fbAuth = authMod.getAuth(fbApp);
      try {
        if (!fbAuth.currentUser) await authMod.signInAnonymously(fbAuth);
      } catch (error) {
        console.warn("[localClient] 익명 로그인 실패:", error?.code || error?.message);
      }
      mode = "firestore";
      // 첫 관리자 계정 시드는 화면을 막지 않도록 뒤에서 한다(초기 렌더 지연 줄임).
      seedIfEmpty().catch((error) => console.warn("[localClient] 초기 시드 실패:", error?.message || error));
    } catch (error) {
      console.warn("[localClient] Firestore 연결 실패, 로컬 모드로 전환:", error?.message || error);
      mode = "local";
    }
    return mode;
  })();
  return bootPromise;
}

export function getStoreMode() {
  return mode;
}

// 실시간(Realtime Database 대체) 계층이 같은 Firebase 앱/DB 핸들을 쓰도록 노출한다.
export function getFirestoreHandles() {
  return { ready: mode === "firestore", db: fbDb, auth: fbAuth, app: fbApp, fns: fbFns };
}

/* 컬렉션 캐시 — queryCache.js (짧은 TTL, 스냅샷 도착 시 필터 캐시까지 무효화) */

async function fetchCollection(name) {
  await initStore();
  if (mode === "firestore") {
    const { collection, getDocs } = fbFns;
    const snap = await withTimeout(getDocs(collection(fbDb, name)), NET_TIMEOUT_MS, `Firestore ${name} 조회`);
    const items = snap.docs.map((d) => normalizeRecord({ ...d.data(), id: d.id }));
    cacheSet(name, items);
    return items;
  }
  const db = readLocalDb();
  const items = Object.values(db[name] || {}).map((r) => normalizeRecord(r));
  cacheSet(name, items);
  return items;
}

// 한 조건을 Firestore where(...) 로 바꾼다. 변환할 수 없는 조건이면 null(전체 조회로 폴백).
function whereClauseOf(field, cond) {
  const { where } = fbFns;
  if (cond === null || cond === undefined) return null;
  if (typeof cond === "string" || typeof cond === "number" || typeof cond === "boolean") {
    return where(field, "==", cond);
  }
  if (typeof cond === "object" && !Array.isArray(cond)) {
    if ("$in" in cond) {
      const list = (cond.$in || []).filter((value) => ["string", "number", "boolean"].includes(typeof value));
      if (!list.length || list.length > 10 || list.length !== (cond.$in || []).length) return null;
      return where(field, "in", list);
    }
    const ops = [
      ["$ne", "!="],
      ["$gt", ">"],
      ["$gte", ">="],
      ["$lt", "<"],
      ["$lte", "<="],
    ];
    for (const [key, op] of ops) {
      if (key in cond) {
        const value = cond[key];
        if (typeof value === "string" || typeof value === "number") return where(field, op, value);
        return null;
      }
    }
  }
  return null;
}

/**
 * filter(query) 전용 — Firestore 에서는 서버 측 where(...) 질의로 필요한 문서만 읽는다.
 * (예: GameScore {room_id}, MatchRoom {code}) 복합 인덱스가 없어 실패하면
 * 전체 조회로 안전하게 내려가 같은 결과를 돌려준다.
 */
async function fetchFiltered(name, query, { force = false, maxAge = 0 } = {}) {
  await initStore();
  if (mode !== "firestore" || !query || typeof query !== "object") {
    const items = await loadCollection(name, { force });
    return items.filter((record) => matchesQuery(record, query));
  }
  const { collection, getDocs, query: buildQuery } = fbFns;
  const constraints = [];
  let supported = Object.keys(query).length > 0;
  for (const [key, cond] of Object.entries(query)) {
    if (!supported) break;
    if (key === "$and" || key === "$or" || key.includes(".")) {
      supported = false;
      break;
    }
    const clause = whereClauseOf(key, cond);
    if (!clause) {
      supported = false;
      break;
    }
    constraints.push(clause);
  }
  if (!supported) {
    const items = await loadCollection(name, { force });
    return items.filter((record) => matchesQuery(record, query));
  }
  const cacheKey = `${name}::${JSON.stringify(query)}`;
  // 2026-12-21 KHUN92: 서버 함수(=각 클라이언트 브라우저에서 실행)의 필독 판정은
  // 다른 기기가 쓴 점수 행을 봐야 한다. { force: true } 질의는 캐시를 건너뛴다.
  if (!force) {
    // 2026-12-25: 호출자가 maxAge(ms) 를 주면 그 동안은 캐시를 신뢰한다(대회 300명 명단처럼
    // 큰 결과를 15초마다 다시 읽지 않게 — 읽기 요금 절약). 기본은 기존 2.5초.
    const cached = cacheGet(cacheKey, maxAge > 0 ? maxAge : CACHE_TTL);
    if (cached) return cached;
    const pending = inflightGet(cacheKey);
    if (pending) return pending;
  }
  const run = (async () => {
    try {
      const snap = await withTimeout(
        getDocs(buildQuery(collection(fbDb, name), ...constraints)),
        NET_TIMEOUT_MS,
        `Firestore ${name} 필터 조회`,
      );
      const items = snap.docs
        .map((d) => normalizeRecord({ ...d.data(), id: d.id }))
        .filter((record) => matchesQuery(record, query));
      cacheSet(cacheKey, items);
      return items;
    } catch (error) {
      // 복합 인덱스 없음(failed-precondition)·네트워크 오류 → 전체 조회로 안전하게 폴백.
      console.warn(
        `[localClient] ${name} 필터 질의 실패, 전체 조회로 대체:`,
        error?.code || error?.message || error,
      );
      const items = await loadCollection(name, { force });
      return items.filter((record) => matchesQuery(record, query));
    }
  })().finally(() => {
    if (!force) inflightDelete(cacheKey);
  });
  if (force) return run;
  inflightSet(cacheKey, run);
  return run;
}

async function loadCollection(name, { force = false } = {}) {
  if (!force) {
    const cached = cacheGet(name);
    if (cached) return cached;
    const pending = inflightGet(name);
    if (pending) return pending;
  }
  const p = fetchCollection(name).finally(() => inflightDelete(name));
  inflightSet(name, p);
  return p;
}

// 예전 패치 방식(닷 표기를 updateDoc 으로 직접)이 배열 필드를 숫자 키를 가진
// 맵으로 바꿔 놓은 문서가 있다. 목록 필드는 읽을 때 배열로 되돌려 화면이 깨지지 않게 한다.
const LIST_FIELDS = new Set([
  "members",
  "reserve_history",
  "scores_a",
  "scores_b",
  "players_a",
  "players_b",
  "teams",
  "team_rosters",
  "relay_games",
  "custom_questions",
  "red_emails",
  "red_names",
  "blue_emails",
  "blue_names",
  "live_players",
]);

function coerceLists(record) {
  LIST_FIELDS.forEach((field) => {
    const value = record[field];
    if (!value || Array.isArray(value) || typeof value !== "object") return;
    const keys = Object.keys(value);
    if (!keys.length || !keys.every((key) => /^\d+$/.test(key))) return;
    record[field] = keys
      .map(Number)
      .sort((a, b) => a - b)
      .map((index) => value[index]);
  });
  return record;
}

function normalizeRecord(record) {
  if (!record) return record;
  if (!record.id) record.id = GEN_ID();
  return coerceLists(record);
}

/* ------------------------------------------------------------------ *
 * 쿼리 처리
 * ------------------------------------------------------------------ */

function getPath(obj, path) {
  return String(path)
    .split(".")
    .reduce((acc, key) => (acc == null ? undefined : acc[key]), obj);
}

function matchesCondition(value, cond) {
  if (cond && typeof cond === "object" && !Array.isArray(cond)) {
    if ("$in" in cond) return Array.isArray(cond.$in) && cond.$in.includes(value);
    if ("$nin" in cond) return Array.isArray(cond.$nin) && !cond.$nin.includes(value);
    if ("$ne" in cond) return JSON.stringify(value) !== JSON.stringify(cond.$ne);
    if ("$gt" in cond) return value > cond.$gt;
    if ("$gte" in cond) return value >= cond.$gte;
    if ("$lt" in cond) return value < cond.$lt;
    if ("$lte" in cond) return value <= cond.$lte;
    if ("$exists" in cond) return cond.$exists ? value !== undefined : value === undefined;
    if ("$regex" in cond) {
      try {
        return new RegExp(cond.$regex, cond.$options || "").test(String(value ?? ""));
      } catch {
        return false;
      }
    }
    return JSON.stringify(value) === JSON.stringify(cond);
  }
  if (Array.isArray(value) && !Array.isArray(cond)) return value.includes(cond);
  return JSON.stringify(value) === JSON.stringify(cond);
}

export function matchesQuery(record, query) {
  if (!query) return true;
  for (const [key, cond] of Object.entries(query)) {
    if (key === "$and") {
      if (!Array.isArray(cond) || !cond.every((q) => matchesQuery(record, q))) return false;
      continue;
    }
    if (key === "$or") {
      if (!Array.isArray(cond) || !cond.some((q) => matchesQuery(record, q))) return false;
      continue;
    }
    if (!matchesCondition(getPath(record, key), cond)) return false;
  }
  return true;
}

function sortItems(items, sort) {
  if (!sort) return items;
  const fields = String(sort)
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (!fields.length) return items;
  return [...items].sort((a, b) => {
    for (const field of fields) {
      const desc = field.startsWith("-");
      const key = desc ? field.slice(1) : field;
      const av = getPath(a, key);
      const bv = getPath(b, key);
      if (av === bv) continue;
      if (av === undefined || av === null) return desc ? 1 : -1;
      if (bv === undefined || bv === null) return desc ? -1 : 1;
      const cmp = typeof av === "number" && typeof bv === "number" ? av - bv : String(av).localeCompare(String(bv));
      if (cmp !== 0) return desc ? -cmp : cmp;
    }
    return 0;
  });
}

function pageOf(items, options = {}) {
  const sorted = sortItems(items, options.sort);
  const start = options.skip || 0;
  const limited = options.limit ? sorted.slice(start, start + options.limit) : sorted.slice(start);
  return { items: limited, total: items.length, nextCursor: null };
}

/* ------------------------------------------------------------------ *
 * 쓰기
 * ------------------------------------------------------------------ */

function currentSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
  } catch {
    return null;
  }
}

function stripUndefined(data) {
  const out = {};
  for (const [k, v] of Object.entries(data || {})) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

async function insertOne(name, data, { asService = false } = {}) {
  await initStore();
  const session = currentSession();
  const record = normalizeRecord({
    ...stripUndefined(data),
    id: data?.id || GEN_ID(),
    created_date: data?.created_date || nowIso(),
    updated_date: nowIso(),
    created_by: data?.created_by ?? session?.email ?? null,
  });
  if (mode === "firestore") {
    const { doc, setDoc, collection } = fbFns;
    // Base44 와 같이 id 는 문서 ID 로 쓴다.
    await withTimeout(setDoc(doc(collection(fbDb, name), record.id), stripUndefined(record)), NET_TIMEOUT_MS, `Firestore ${name} 저장`);
  } else {
    const db = readLocalDb();
    db[name] = db[name] || {};
    db[name][record.id] = record;
    writeLocalDb(db);
  }
  invalidate(name);
  notifyLocal(name, "create", record);
  return record;
}

// 'members.0.joined' 같은 닷 표기 패치를 현재 문서에 정확히 반영한다.
// Firestore 의 updateDoc 은 배열 인덱스 닷 경로를 배열이 아닌 맵으로 바꿔 버려
// 팀 명단 배열이 통째로 깨진다. 그래서 문서를 읽어 배열까지 직접 고친 뒤
// 바뀐 최상위 필드만 다시 쓴다.
function applyDotted(target, path, value) {
  const parts = String(path).split(".");
  let node = target;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const key = parts[i];
    const nextIsIndex = /^\d+$/.test(parts[i + 1] || "");
    if (node[key] === undefined || node[key] === null) node[key] = nextIsIndex ? [] : {};
    node = node[key];
  }
  const last = parts[parts.length - 1];
  if (Array.isArray(node) && /^\d+$/.test(last)) node[Number(last)] = value;
  else node[last] = value;
}

async function patchOne(name, id, data) {
  await initStore();
  const patch = stripUndefined(data);
  let record;
  if (mode === "firestore") {
    const { doc, getDoc, setDoc } = fbFns;
    const ref = doc(fbDb, name, id);
    const dotted = Object.keys(patch).filter((key) => key.includes("."));
    if (dotted.length) {
      const current = await withTimeout(getDoc(ref), NET_TIMEOUT_MS, `Firestore ${name} 읽기`);
      const base = current.exists() ? current.data() : {};
      const touched = new Set();
      dotted.forEach((key) => {
        applyDotted(base, key, patch[key]);
        touched.add(key.split(".")[0]);
      });
      const write = {};
      touched.forEach((field) => {
        write[field] = base[field];
      });
      Object.keys(patch)
        .filter((key) => !key.includes("."))
        .forEach((key) => {
          write[key] = patch[key];
        });
      await withTimeout(setDoc(ref, stripUndefined(write), { merge: true }), NET_TIMEOUT_MS, `Firestore ${name} 수정`);
    } else {
      await withTimeout(setDoc(ref, patch, { merge: true }), NET_TIMEOUT_MS, `Firestore ${name} 수정`);
    }
    const snap = await withTimeout(getDoc(ref), NET_TIMEOUT_MS, `Firestore ${name} 읽기`);
    record = snap.exists() ? normalizeRecord({ ...snap.data(), id: snap.id }) : null;
  } else {
    const db = readLocalDb();
    db[name] = db[name] || {};
    db[name][id] = { ...(db[name][id] || { id }), ...patch };
    writeLocalDb(db);
    record = db[name][id];
  }
  invalidate(name);
  notifyLocal(name, "update", record);
  return record;
}

async function deleteOne(name, id) {
  await initStore();
  if (mode === "firestore") {
    const { doc, deleteDoc } = fbFns;
    await withTimeout(deleteDoc(doc(fbDb, name, id)), NET_TIMEOUT_MS, `Firestore ${name} 삭제`);
  } else {
    const db = readLocalDb();
    if (db[name]) delete db[name][id];
    writeLocalDb(db);
  }
  invalidate(name);
  notifyLocal(name, "delete", { id });
  return { id };
}

/* ------------------------------------------------------------------ *
 * Entity API
 * ------------------------------------------------------------------ */

function createEntityApi(name) {
  const api = {
    // list(sort, limit, skip) → 배열 / list(options) → 페이지
    async list(...args) {
      const [sort, limit, skip] = args;
      if (sort && typeof sort === "object") {
        const items = await loadCollection(name);
        return pageOf(items, sort);
      }
      const items = await loadCollection(name);
      return pageOf(items, { sort, limit, skip }).items;
    },

    // filter(query, sort, limit) → 배열 / filter(query, options) → 페이지
    async filter(query, ...args) {
      const [sort, limit, skip] = args;
      // 2026-12-21 KHUN92: 전체 컬렉션 getDocs 대신 where(...) 서버 질의를 쓴다.
      const options = sort && typeof sort === "object" && !Array.isArray(sort) ? sort : null;
      const items = await fetchFiltered(name, query, {
        force: Boolean(options?.force),
        maxAge: Number(options?.maxAge) || 0,
      });
      if (sort && typeof sort === "object") return pageOf(items, sort);
      return pageOf(items, { sort, limit, skip }).items;
    },

    async get(id) {
      await initStore();
      if (mode === "firestore") {
        const { doc, getDoc } = fbFns;
        const snap = await withTimeout(getDoc(doc(fbDb, name, id)), NET_TIMEOUT_MS, `Firestore ${name} 읽기`);
        if (!snap.exists()) {
          throw Object.assign(new Error(`${name} not found`), { status: 404 });
        }
        return normalizeRecord({ ...snap.data(), id: snap.id });
      }
      const record = readLocalDb()[name]?.[id];
      if (!record) throw Object.assign(new Error(`${name} not found`), { status: 404 });
      return record;
    },

    async create(data) {
      return insertOne(name, data);
    },

    async bulkCreate(list) {
      const out = [];
      for (const item of list || []) out.push(await insertOne(name, item));
      return out;
    },

    async update(id, data) {
      return patchOne(name, id, data);
    },

    // 2026-12-22: 결정적 문서 ID 로 한 번의 setDoc(merge) 만에 쓰는 초고속 upsert.
    // (앞의 필터 조회 없이 바로 쓴다 — submitRoomScore 의 점수 첫 기록 경로)
    async setMerge(id, data) {
      await initStore();
      const patch = stripUndefined(data || {});
      if (mode === "firestore") {
        const { doc, setDoc } = fbFns;
        await withTimeout(
          setDoc(doc(fbDb, name, id), { ...patch, id, updated_date: nowIso() }, { merge: true }),
          NET_TIMEOUT_MS,
          `Firestore ${name} 저장`,
        );
      } else {
        const db = readLocalDb();
        db[name] = db[name] || {};
        db[name][id] = { ...(db[name][id] || { id }), ...patch, id, updated_date: nowIso() };
        writeLocalDb(db);
      }
      invalidate(name);
      notifyLocal(name, "update", { ...patch, id });
      return { ...patch, id };
    },

    // 조건부 원자 갱신(CAS) — guard(current) 가 참일 때만 patch 를 적용한다.
    // Firestore 트랜잭션으로 읽기→검사→쓰기를 한 번에 처리하므로 두 탭·두 호출이
    // 동시에 같은 문서를 잠가도(예: 관리자 2연타 + 스케줄러) 정확히 한쪽만 성공한다.
    //   guard: (current|null) => boolean,  patch: object | (current) => object
    // 반환: { applied: boolean, current }
    async updateIf(id, guard, patch) {
      await initStore();
      const pickPatch = (current) =>
        stripUndefined(typeof patch === "function" ? patch(current) : patch || {});
      if (mode === "firestore") {
        const { doc, runTransaction } = fbFns;
        const ref = doc(fbDb, name, id);
        // 2026-12-23: FAILED_PRECONDITION/ABORTED 같은 동시 쓰기 충돌은 지수 백오프로
        // 다시 시도한다(예전에는 SDK 내부 재시도만 있고 8초 상한이 그 재시도를 끊었다).
        const result = await withTxRetry(
          () =>
            withTimeout(
              (async () => {
                try {
                  return await runTransaction(
                    fbDb,
                    async (tx) => {
                      const snap = await tx.get(ref);
                      const current = snap.exists()
                        ? normalizeRecord({ ...snap.data(), id: snap.id })
                        : null;
                      // 2026-12-21 KHUN92: guard 실패 시 쓰기 없이 return 하면 읽기 전용 verify 커밋이
                      // 문서 변경 때마다 failed-precondition 으로 재시도돼 폭주한다 → 즉시 abort.
                      if (!guard(current)) {
                        const abort = new Error("cas-guard-failed");
                        abort.__casAbort = true;
                        abort.__casCurrent = current;
                        throw abort;
                      }
                      const write = pickPatch(current);
                      tx.set(ref, write, { merge: true });
                      return { applied: true, current: { ...(current || { id }), ...write } };
                    },
                    { maxAttempts: TX_SDK_MAX_ATTEMPTS },
                  );
                } catch (error) {
                  if (error?.__casAbort) return { applied: false, current: error.__casCurrent };
                  throw error;
                }
              })(),
              TX_ATTEMPT_TIMEOUT_MS,
              `Firestore ${name} 원자 갱신`,
            ),
          { attempts: TX_ATTEMPTS, deadlineMs: TX_DEADLINE_MS },
        );
        if (result.applied) {
          invalidate(name);
          notifyLocal(name, "update", result.current);
        }
        return result;
      }
      const db = readLocalDb();
      db[name] = db[name] || {};
      const current = db[name][id] ? normalizeRecord({ ...db[name][id], id }) : null;
      if (!guard(current)) return { applied: false, current };
      const write = pickPatch(current);
      db[name][id] = { ...(current || { id }), ...write, id, updated_date: nowIso() };
      writeLocalDb(db);
      invalidate(name);
      notifyLocal(name, "update", db[name][id]);
      return { applied: true, current: db[name][id] };
    },

    // Base44 SDK 와 같은 이름. 관리자 화면·커뮤니티가 엔티티를 하나씩 지을 때 쓴다.
    async delete(id) {
      return deleteOne(name, id);
    },

    async bulkUpdate(list) {
      const out = [];
      for (const item of list || []) {
        if (!item?.id) continue;
        out.push(await patchOne(name, item.id, item));
      }
      return out;
    },

    async updateMany(query, data) {
      const items = (await loadCollection(name, { force: true })).filter((r) => matchesQuery(r, query));
      const patch = data?.$set || data;
      for (const item of items) await patchOne(name, item.id, patch);
      return { updated: items.length };
    },

    async deleteMany(query) {
      const items = (await loadCollection(name, { force: true })).filter((r) => matchesQuery(r, query));
      for (const item of items) await deleteOne(name, item.id);
      return { deleted: items.length };
    },

    async count(query, options = {}) {
      // critical check(브래킷 중복 방지 등)는 { force: true } 로 짧은 캐시를 건너뛴다.
      const items = await loadCollection(name, { force: Boolean(options?.force) });
      if (!query) return items.length;
      return items.filter((record) => matchesQuery(record, query)).length;
    },

    async upsert(records, options = {}) {
      const key = options.key || "id";
      const out = [];
      for (const record of records || []) {
        const value = getPath(record, key);
        const existing = value != null ? (await api.filter({ [key]: value }))[0] : null;
        out.push(existing ? await patchOne(name, existing.id, record) : await insertOne(name, record));
      }
      return out;
    },

    subscribe(callback) {
      return subscribeEntity(name, null, callback);
    },

    // 2026-12-25(⚡ fastscore): 조건에 맞는 문서만 구독한다 — 방 화면이 GameScore 전체(1,195건)와
    // MatchRoom 전체(133건)를 내려받고 전 세계 점수 변경마다 깨어나던 것을 막는다.
    // 지원하지 않는 조건이면 예전처럼 전체 컬렉션을 구독한다(안전한 폴백).
    subscribeWhere(query, callback) {
      return subscribeEntity(name, query && typeof query === "object" ? query : null, callback);
    },
  };
  return api;
}

// subscribe(callback) / subscribeWhere(query, callback) 공통 구현.
// 조건 구독의 onSnapshot 스냅샷에는 조건에 맞는 문서만 담긴다.
function filteredSubscriptionTarget(name, query) {
  if (!query || typeof query !== "object" || !Object.keys(query).length) return null;
  const { collection, query: buildQuery } = fbFns;
  const constraints = [];
  for (const [key, cond] of Object.entries(query)) {
    if (key === "$and" || key === "$or" || key.includes(".")) return null;
    const clause = whereClauseOf(key, cond);
    if (!clause) return null;
    constraints.push(clause);
  }
  const base = collection(fbDb, name);
  return constraints.length ? buildQuery(base, ...constraints) : base;
}

function subscribeEntity(name, query, callback) {
  let stop = () => {};
  let cancelled = false;
  initStore().then(() => {
    if (cancelled) return;
    if (mode === "firestore") {
      const { collection, onSnapshot } = fbFns;
      const filtered = Boolean(query);
      const target = (filtered && filteredSubscriptionTarget(name, query)) || collection(fbDb, name);
      stop = onSnapshot(
        target,
        (snap) => {
          const items = snap.docs.map((d) => normalizeRecord({ ...d.data(), id: d.id }));
          if (filtered) {
            // 조건 구독의 스냅샷은 일부 문서만 담는다 — 기본 컬렉션 캐시에 부분 목록을 심지 않고
            // 캐시만 버린다(다음 filter 조회가 Firestore 에서 최신 값을 읽는다).
            invalidate(name);
          } else {
            applySnapshot(name, items);
          }
          try {
            callback({ type: "update", data: null, timestamp: nowIso() });
          } catch (error) {
            console.error("[localClient] subscriber error", error);
          }
        },
        (error) => console.warn(`[localClient] ${name} 구독 오류:`, error?.message || error),
      );
    } else {
      const fn = (event) => {
        const detail = event?.detail || event;
        try {
          callback({ type: detail?.type || "update", data: detail?.data, timestamp: nowIso() });
        } catch (error) {
          console.error("[localClient] subscriber error", error);
        }
      };
      const set = localListeners.get(name) || new Set();
      set.add(fn);
      localListeners.set(name, set);
      const storageFn = (event) => {
        if (event.key === DB_KEY) fn({ type: "update" });
      };
      window.addEventListener("storage", storageFn);
      stop = () => {
        set.delete(fn);
        window.removeEventListener("storage", storageFn);
      };
      // 구독 직후 한 번 최신 상태를 알려 준다.
      callback({ type: "update", data: null, timestamp: nowIso() });
    }
  });
  return () => {
    cancelled = true;
    try {
      stop();
    } catch {
      /* noop */
    }
  };
}

function createEntitiesProxy() {
  const cacheMap = {};
  return new Proxy(
    {},
    {
      get(_target, prop) {
        if (typeof prop !== "string" || prop === "then" || prop.startsWith("_")) return undefined;
        if (!cacheMap[prop]) cacheMap[prop] = createEntityApi(prop);
        return cacheMap[prop];
      },
    },
  );
}

/* ------------------------------------------------------------------ *
 * 인증 — Firebase Authentication (battlelingo-app-gh)
 *
 * 정적 배포판에는 서버가 없으므로 Base44 의 /api/apps/... 인증 라우트를 쓰지 않는다.
 * 이메일·비밀번호 로그인/가입, Google 로그인, 비밀번호 재설정 메일을 모두
 * Firebase Authentication 으로 처리한다. 저장소가 Firestore 모드가 아닐 때(로컬 모드)만
 * 예전처럼 localStorage 로 흉내 낸다.
 * ------------------------------------------------------------------ */

function setSession(session) {
  if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else localStorage.removeItem(SESSION_KEY);
}

function isOwner(email) {
  return OWNER_EMAILS.includes(String(email || "").toLowerCase());
}

function fbAuthHandle() {
  return mode === "firestore" && fbAuth && authFns ? { auth: fbAuth, fns: authFns } : null;
}

// Firebase 오류 코드를 화면에 그대로 보여 줄 수 있는 문장으로 바꾼다.
const FIREBASE_ERRORS = {
  "auth/invalid-email": "That email address doesn't look right.",
  "auth/missing-password": "Enter your password.",
  "auth/weak-password": "Use at least 6 characters for the password.",
  "auth/email-already-in-use": "That email already has an account. Try logging in instead.",
  "auth/user-not-found": "Invalid email or password",
  "auth/wrong-password": "Invalid email or password",
  "auth/invalid-credential": "Invalid email or password",
  "auth/invalid-login-credentials": "Invalid email or password",
  "auth/user-disabled": "This account has been disabled.",
  "auth/too-many-requests": "Too many attempts. Please wait a minute and try again.",
  "auth/network-request-failed": "Network error. Check your connection and try again.",
  "auth/operation-not-allowed": "Email sign-in isn't available right now. Please continue with Google.",
  "auth/unauthorized-domain": "This domain is not in Firebase's authorized domains (Authentication → Settings → Authorized domains).",
  "auth/account-exists-with-different-credential": "That email is already registered with another sign-in method. Use that method instead.",
  "auth/popup-blocked": "The Google sign-in popup was blocked by the browser.",
  "auth/popup-closed-by-user": "Sign-in was cancelled.",
  "auth/cancelled-popup-request": "Sign-in was cancelled.",
  "auth/expired-action-code": "This password reset link has expired. Request a new one.",
  "auth/invalid-action-code": "This password reset link is invalid or has already been used.",
};

function fbError(err, fallback = "Sign-in failed. Please try again.") {
  const code = err?.code || "";
  // 설정 문제(제공업체 꺼짐 등)는 화면 문구와 별개로 개발자 콘솔에 정확히 남긴다.
  if (code === "auth/operation-not-allowed") {
    console.warn("[auth] Firebase Authentication 에서 이 로그인 방식이 꺼져 있습니다. Firebase 콘솔 → Authentication → Sign-in method 에서 켜 주세요.");
  }
  return Object.assign(new Error(FIREBASE_ERRORS[code] || err?.message || fallback), { code, status: 400 });
}

// 팝업을 아예 열 수 없는 환경(모바일 인앱 브라우저, 팝업 차단)에서만 리다이렉트로 넘어간다.
const POPUP_FALLBACK_CODES = new Set([
  "auth/popup-blocked",
  "auth/operation-not-supported-in-this-environment",
  "auth/web-storage-unsupported",
]);

const REDIRECT_RETURN_KEY = "bl.auth.redirectReturnTo";

async function findUserByEmail(email) {
  const items = await loadCollection("User", { force: true });
  return items.find((u) => String(u.email || "").toLowerCase() === String(email || "").toLowerCase()) || null;
}

// 2026-12-25(⚡ fastscore): auth.me() 용 단건 사용자 조회.
// 예전에는 매번 User 컬렉션 전체(약 88문서)를 force 로 읽었다 — 서버 함수 한 번마다
// 수십 건 읽기 + 큰 응답이 붙었다. 이제 세션의 userId 문서 하나만 읽는다(1읽기·1왕복).
async function fetchUserById(id) {
  if (!id) return null;
  await initStore();
  if (mode === "firestore") {
    const { doc, getDoc } = fbFns;
    const snap = await withTimeout(
      getDoc(doc(fbDb, "User", String(id))),
      NET_TIMEOUT_MS,
      `Firestore User 읽기`,
    );
    return snap.exists() ? normalizeRecord({ ...snap.data(), id: snap.id }) : null;
  }
  const record = readLocalDb().User?.[id];
  return record ? normalizeRecord(record) : null;
}

async function createUser({ email, full_name, role }) {
  return insertOne("User", {
    email: String(email).toLowerCase(),
    full_name: full_name || String(email).split("@")[0],
    role: role || (isOwner(email) ? "admin" : "user"),
    language: "ko",
  });
}

// 운영진 이메일이면 로그인할 때마다 User 문서의 role 을 admin 으로 맞춘다(예전 계정 포함).
async function ensureOwnerRole(user) {
  if (!user) return user;
  if (!isOwner(user.email)) return user;
  if (user.role === "admin") return user;
  try {
    const updated = await patchOne("User", user.id, { role: "admin" });
    return updated || { ...user, role: "admin" };
  } catch (error) {
    console.warn("[auth] 관리자 권한 저장 실패:", error?.message || error);
    return { ...user, role: "admin" };
  }
}

async function signInUser(user) {
  const token = `${TOKEN_PREFIX}${GEN_ID()}`;
  const role = user.role || (isOwner(user.email) ? "admin" : "user");
  const signedUser = { ...user, role };
  setSession({ token, userId: user.id, email: user.email, role });
  return { access_token: token, user: signedUser };
}

// Firebase 사용자 → 앱의 User 문서. 없으면 만들고, 운영진이면 관리자로 올린다.
async function userForFirebaseUser(fbUser) {
  const email = String(fbUser?.email || "").toLowerCase();
  if (!email) throw new Error("We couldn't read the email address from that account.");
  let user = null;
  try {
    user = await findUserByEmail(email);
  } catch (error) {
    console.warn("[auth] 회원 조회 실패:", error?.message || error);
  }
  if (!user) user = await createUser({ email, full_name: fbUser.displayName || "" });
  if (!user.full_name && fbUser.displayName) user = { ...user, full_name: fbUser.displayName };
  return ensureOwnerRole(user);
}

// 비밀번호 재설정 링크의 오류 문구 — 제공업체가 꺼져 있는 경우와 만료·무효 코드를 구분한다.
function resetCodeMessage(err) {
  const code = err?.code || "";
  if (code === "auth/operation-not-allowed") {
    return "Password reset isn't available right now. Please continue with Google or try again later.";
  }
  return FIREBASE_ERRORS[code] || "This password reset link is invalid or has expired. Request a new one.";
}

const auth = {
  hasToken() {    return Boolean(currentSession()?.token);
  },

  getToken() {
    return currentSession()?.token || null;
  },

  setToken(token) {
    const session = currentSession();
    setSession({ ...(session || {}), token: token || `${TOKEN_PREFIX}${GEN_ID()}` });
  },

  async me() {
    const session = currentSession();
    if (!session?.token) throw Object.assign(new Error("Unauthorized"), { status: 401 });
    let user = null;
    try {
      // 2026-12-25(⚡ fastscore): 컬렉션 전체 대신 세션 userId 문서 하나만 읽는다(권한·검증 동일).
      user = await fetchUserById(session.userId);
    } catch {
      user = null;
    }
    if (!user) {
      user = { id: session.userId, email: session.email, full_name: session.email?.split("@")[0], role: session.role || "user" };
    }
    return ensureOwnerRole(user);
  },

  async logout(redirectUrl) {
    setSession(null);
    try {
      if (mode === "firestore" && fbAuth) await authFns.signOut(fbAuth);
    } catch {
      /* noop */
    }
    if (redirectUrl) window.location.assign(redirectUrl);
  },

  redirectToLogin(returnTo) {
    const url = new URL(appPath("/login"), window.location.origin);
    if (returnTo) url.searchParams.set("returnTo", returnTo);
    window.location.assign(url.href);
  },

  // 회원가입 — Firebase createUserWithEmailAndPassword. 가입 즉시 로그인 상태가 된다.
  async register({ email, password, full_name }) {
    const normalized = String(email || "").trim().toLowerCase();
    if (!normalized || !password) throw new Error("Enter your email and password.");
    if (String(password).length < 6) throw new Error("Use at least 6 characters for the password.");
    localStorage.removeItem(PENDING_KEY);
    await initStore();
    const fb = fbAuthHandle();
    if (fb) {
      let cred;
      try {
        cred = await fb.fns.createUserWithEmailAndPassword(fb.auth, normalized, password);
      } catch (err) {
        const fe = fbError(err, "Could not create your account.");
        // 🚨 조용한 사용자 막힘 신고(개인정보 0) — 이메일·비번은 보내지 않는다
        reportUserBlock({ site: "battlelingo", action: "signup", code: err?.code || "signup-failed", message: fe?.message || "Could not create your account." });
        throw fe;
      }
      if (full_name) {
        try {
          await fb.fns.updateProfile(cred.user, { displayName: full_name });
        } catch {
          /* noop */
        }
      }
      // 인증 메일은 보내되 가입을 막지 않는다(정적 배포판에는 인증 강제 서버가 없다).
      try {
        await fb.fns.sendEmailVerification(cred.user, { url: appUrl("/") });
      } catch (err) {
        console.warn("[auth] 인증 메일 발송 실패:", err?.code || err?.message);
      }
      const user = await userForFirebaseUser(cred.user);
      return { ok: true, email: normalized, ...(await signInUser(user)) };
    }
    const existing = await findUserByEmail(normalized).catch(() => null);
    if (existing) throw new Error("That email already has an account. Try logging in instead.");
    const user = await ensureOwnerRole(await createUser({ email: normalized, full_name }));
    await insertOne("_Auth", { id: normalized, password });
    return { ok: true, email: normalized, ...(await signInUser(user)) };
  },

  async resendOtp() {
    return { ok: true };
  },

  // 예전 OTP 화면 호환용. 지금은 가입이 즉시 로그인되므로 쓰지 않는다.
  async verifyOtp({ email, otpCode }) {
    let pending = null;
    try {
      pending = JSON.parse(localStorage.getItem(PENDING_KEY) || "null");
    } catch {
      pending = null;
    }
    if (!pending || String(pending.email) !== String(email).toLowerCase()) {
      throw new Error("There is no sign-up waiting for a code. Please register again.");
    }
    if (otpCode && !/^\d{6}$/.test(String(otpCode).trim())) {
      throw new Error("Enter the 6-digit code.");
    }
    const user = await ensureOwnerRole(await createUser({ email: pending.email }));
    await insertOne("_Auth", { id: pending.email, password: pending.password });
    localStorage.removeItem(PENDING_KEY);
    return signInUser(user);
  },

  async loginViaEmailPassword(email, password) {
    const normalized = String(email || "").trim().toLowerCase();
    if (!normalized || !password) throw new Error("Enter your email and password.");
    // 12/24: 화면이 뜬 직후(파이어베이스 초기화 완료 전) 로그인을 누르면 fbAuthHandle() 이 null 이라
    // 로컬 _Auth 경로로 빠져 "No account found for that email" 이 잘못 떴다(06:00 로봇 1:1·3:3 실패 원인).
    await initStore();
    const fb = fbAuthHandle();
    let firebaseSaid = null;
    let firebaseCode = "";
    if (fb) {
      try {
        const cred = await fb.fns.signInWithEmailAndPassword(fb.auth, normalized, password);
        const user = await userForFirebaseUser(cred.user);
        return signInUser(user);
      } catch (err) {
        firebaseCode = err?.code || "";
        firebaseSaid = fbError(err, "Invalid email or password");
      }
    }
    // 예전(정적 배포 초기) 계정은 Firebase 에 없고 _Auth 기록에만 있다.
    let stored = null;
    try {
      stored = await loadCollection("_Auth", { force: true }).then((items) => items.find((r) => r.id === normalized || r.email === normalized));
    } catch {
      stored = null;
    }
    if (stored && String(stored.password) === String(password)) {
      let user = await findUserByEmail(normalized).catch(() => null);
      if (!user) user = await createUser({ email: normalized });
      return signInUser(await ensureOwnerRole(user));
    }
    if (fb) {
      reportUserBlock({ site: "battlelingo", action: "login", code: firebaseCode || "invalid-credential", message: (firebaseSaid && firebaseSaid.message) || "Invalid email or password" });
      throw firebaseSaid || new Error("Invalid email or password");
    }
    if (stored) {
      reportUserBlock({ site: "battlelingo", action: "login", code: "wrong-password", message: "Invalid email or password" });
      throw new Error("Invalid email or password");
    }
    reportUserBlock({ site: "battlelingo", action: "login", code: "user-not-found", message: "No account found for that email" });
    throw new Error("No account found for that email. Create one first.");
  },

  // Google 로그인 — signInWithPopup, 팝업이 막히면 signInWithRedirect 로 넘어간다.
  // 리다이렉트 뒤 결과는 completeRedirectSignIn() 이 받는다.
  async loginWithProvider(provider, returnTo) {
    await initStore();
    const fb = fbAuthHandle();
    if (!fb) throw new Error("Google sign-in needs the Firebase connection. Please sign in with your email and password.");
    const providerMap = {
      google: () => new authFns.GoogleAuthProvider(),
      facebook: () => new authFns.FacebookAuthProvider(),
      apple: () => new authFns.OAuthProvider("apple.com"),
      microsoft: () => new authFns.OAuthProvider("microsoft.com"),
    };
    const make = providerMap[provider];
    if (!make) throw new Error("That sign-in method isn't supported here.");
    let cred;
    try {
      cred = await fb.fns.signInWithPopup(fb.auth, make());
    } catch (err) {
      if (POPUP_FALLBACK_CODES.has(err?.code || "")) {
        try {
          sessionStorage.setItem(REDIRECT_RETURN_KEY, returnTo || appPath("/"));
        } catch {
          /* noop */
        }
        // 이 호출이 페이지를 떠나 Google 로 보낸다. 돌아오면 completeRedirectSignIn() 이 잇는다.
        try {
          await fb.fns.signInWithRedirect(fb.auth, make());
        } catch (e2) {
          reportUserBlock({ site: "battlelingo", action: "login", code: e2?.code || "redirect-failed", message: "Google redirect sign-in failed" });
          throw fbError(e2, "Could not sign in with Google.");
        }
        return { redirecting: true };
      }
      const fe = fbError(err, "Could not sign in with Google.");
      reportUserBlock({ site: "battlelingo", action: "login", code: err?.code || "provider-failed", message: fe?.message || "Could not sign in with Google." });
      throw fe;
    }
    const user = await userForFirebaseUser(cred.user);
    const result = await signInUser(user);
    if (returnTo) window.location.href = returnTo;
    return result;
  },

  // 리다이렉트 로그인(팝업 폴백)으로 돌아온 페이지에서 결과를 받아 세션을 만든다.
  // 로그인한 적이 없으면 null 을 돌려준다.
  async completeRedirectSignIn() {
    const fb = fbAuthHandle();
    if (!fb) return null;
    let result;
    try {
      result = await fb.fns.getRedirectResult(fb.auth);
    } catch (err) {
      console.warn("[auth] 리다이렉트 로그인 실패:", err?.code || err?.message);
      reportUserBlock({ site: "battlelingo", action: "login", code: err?.code || "redirect-result-failed", message: "Redirect sign-in result failed" });
      return null;
    }
    if (!result?.user) return null;
    const user = await userForFirebaseUser(result.user);
    const signed = await signInUser(user);
    let returnTo = appPath("/");
    try {
      returnTo = sessionStorage.getItem(REDIRECT_RETURN_KEY) || returnTo;
      sessionStorage.removeItem(REDIRECT_RETURN_KEY);
    } catch {
      /* noop */
    }
    return { ...signed, returnTo };
  },

  // 비밀번호 재설정 메일 — Firebase sendPasswordResetEmail. 링크는 이 앱의 /reset-password 로 온다.
  async resetPasswordRequest(email) {
    const normalized = String(email || "").trim().toLowerCase();
    if (!normalized) throw new Error("Enter your email address.");
    await initStore();
    const fb = fbAuthHandle();
    if (fb) {
      try {
        await fb.fns.sendPasswordResetEmail(fb.auth, normalized, {
          url: appUrl("/reset-password"),
          handleCodeInApp: true,
        });
      } catch (err) {
        // 등록되지 않은 주소여도 화면은 같은 안내를 보여 준다(계정 존재 여부를 드러내지 않는다).
        if (err?.code === "auth/user-not-found") return { ok: true };
        throw fbError(err, "Could not send the reset email.");
      }
      return { ok: true, firebase: true };
    }
    const user = await findUserByEmail(normalized).catch(() => null);
    if (!user) throw new Error("No account found for that email.");
    const token = GEN_ID();
    localStorage.setItem(`bl.reset.${token}`, normalized);
    return { ok: true, reset_token: token };
  },

  // 재설정 링크의 oobCode 가 아직 쓸 수 있는지 확인하고 그 계정 이메일을 돌려준다.
  async verifyResetCode(oobCode) {
    await initStore();
    const fb = fbAuthHandle();
    if (!fb) throw new Error("This password reset link isn't valid here.");
    try {
      const email = await fb.fns.verifyPasswordResetCode(fb.auth, oobCode);
      return { email };
    } catch (err) {
      throw new Error(resetCodeMessage(err));
    }
  },

  // 새 비밀번호 저장 — Firebase confirmPasswordReset(oobCode) / 로컬 모드는 예전 토큰.
  async resetPassword({ resetToken, newPassword, oobCode }) {
    if (!newPassword) throw new Error("Enter a new password.");
    if (String(newPassword).length < 6) throw new Error("Use at least 6 characters for the password.");
    const code = oobCode || resetToken;
    await initStore();
    const fb = fbAuthHandle();
    if (fb && code) {
      try {
        await fb.fns.confirmPasswordReset(fb.auth, code, newPassword);
      } catch (err) {
        throw new Error(resetCodeMessage(err));
      }
      return { ok: true };
    }
    const email = localStorage.getItem(`bl.reset.${code}`);
    if (!email) throw new Error("This password reset link has expired.");
    await insertOne("_Auth", { id: email, password: newPassword });
    localStorage.removeItem(`bl.reset.${code}`);
    return { ok: true };
  },

  async verifyOtpCode({ otpCode }) {
    return { ok: true, otpCode };
  },
};

/* ------------------------------------------------------------------ *
 * 통합 기능 (파일 업로드)
 * ------------------------------------------------------------------ */

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("파일을 읽을 수 없습니다."));
    reader.readAsDataURL(file);
  });
}

// Firestore 문서 1MB 제한 안에 들어가도록 큰 이미지는 줄여서 data URL 로 보관한다.
// createImageBitmap 으로 못 읽는 사진(아이폰 HEIC 등)은 <img> 로 한 번 더 시도한다.
async function loadImageForUpload(file) {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      if (bitmap && bitmap.width && bitmap.height) return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close?.() };
    } catch {
      /* <img> 경로로 재시도 */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("decode"));
      image.src = url;
    });
    const width = img.naturalWidth || img.width || 0;
    const height = img.naturalHeight || img.height || 0;
    if (!width || !height) throw new Error("decode");
    return { source: img, width, height, close: () => URL.revokeObjectURL(url) };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

async function shrinkImage(file, maxSide = 1000, quality = 0.82) {
  if (!/^image\//.test(file.type || "")) return readFileAsDataUrl(file);
  try {
    const loaded = await loadImageForUpload(file);
    try {
      const scale = Math.min(1, maxSide / Math.max(loaded.width, loaded.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(loaded.width * scale));
      canvas.height = Math.max(1, Math.round(loaded.height * scale));
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(loaded.source, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (!blob) return readFileAsDataUrl(file);
      return readFileAsDataUrl(blob);
    } finally {
      loaded.close?.();
    }
  } catch {
    return readFileAsDataUrl(file);
  }
}

const integrations = {
  Core: {
    async UploadFile({ file }) {
      if (!file) throw new Error("업로드할 파일이 없습니다.");
      const file_url = await shrinkImage(file);
      return { file_url };
    },
    async InvokeLLM({ prompt }) {
      return { output: `(정적 배포판에서는 AI 호출을 사용할 수 없습니다) ${prompt || ""}` };
    },
    async SendEmail() {
      return { ok: false, reason: "정적 배포판에서는 메일 발송을 사용할 수 없습니다." };
    },
  },
};

/* ------------------------------------------------------------------ *
 * 클라이언트 생성
 * ------------------------------------------------------------------ */

export function createLocalClient() {
  const entities = createEntitiesProxy();
  return {
    entities,
    asServiceRole: { entities, auth },
    auth,
    integrations,
    users: {
      async inviteUser() {
        throw new Error("정적 배포판에서는 초대 메일을 보낼 수 없습니다.");
      },
      async list() {
        return loadCollection("User");
      },
    },
    mcp: {
      async getConsentInfo() {
        return { scopes: [], app_name: "배틀링고" };
      },
      async respondToConsent() {
        return { ok: true };
      },
    },
    app: { id: "battlelingo-app" },
  };
}

let singleton = null;
export function getClient() {
  if (!singleton) singleton = createLocalClient();
  return singleton;
}

export { loadCollection, insertOne };

/* 초기 부팅 — 첫 렌더 전에 저장소를 정한다. */
export const bootPromiseRef = initStore();
