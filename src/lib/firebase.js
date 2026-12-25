/**
 * firebase.js — 실시간(Realtime Database) 다리.
 *
 * 운영 배틀링고는 Firebase RTDB `battle-lingo-v5` 의 `/arenaV5` 를 쓴다.
 * 이 독립 배포판은 그 프로젝트를 건드리지 않고, 같은 데이터 구조를
 *   - Firebase 연결 시: Firestore 문서(`_rt/{경로}`)에 저장하고 onSnapshot 으로 구독
 *   - 연결 전/실패 시: localStorage 가상 트리로 저장하고 창 이벤트로 구독
 * 으로 흉내 낸다. RTDB API(set/update/push/remove/transaction/onValue)와 이름을 맞춰
 * 앱 코드(rtdbArena·rtdbChat·rtdbBroadcast·rtdbRoomChat 등)는 그대로 동작한다.
 */
import { initStore, getStoreMode, getFirestoreHandles } from "@/api/localClient";
import { withTimeout } from "@/lib/asyncGuard";
import { withTxRetry } from "@/lib/txRetry";

const LOCAL_KEY = "bl.rtdb.v1";
const RT_COLLECTION = "_rt";
const ROOT = "arenaV5";

let handlesPromise = null;

async function handles() {
  if (!handlesPromise) {
    handlesPromise = (async () => {
      await initStore();
      return getFirestoreHandles();
    })();
  }
  return handlesPromise;
}

const enc = (p) => encodeURIComponent(String(p).replace(/^\/+|\/+$/g, ""));
const norm = (p) => String(p || "").replace(/^\/+|\/+$/g, "");

/* ----------------------------- 공통 유틸 ----------------------------- */

function getAt(tree, path) {
  const parts = norm(path).split("/").filter(Boolean);
  let node = tree;
  for (const part of parts) {
    if (node == null || typeof node !== "object") return null;
    node = node[part];
  }
  return node === undefined ? null : node;
}

function setAt(tree, path, value) {
  const parts = norm(path).split("/").filter(Boolean);
  if (!parts.length) return value == null ? {} : value;
  let node = tree;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const key = parts[i];
    if (node[key] == null || typeof node[key] !== "object") node[key] = {};
    node = node[key];
  }
  const last = parts[parts.length - 1];
  if (value == null) delete node[last];
  else node[last] = value;
  return tree;
}

function readLocalTree() {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY) || `{"${ROOT}":{}}`);
  } catch {
    return { [ROOT]: {} };
  }
}

const localSubs = new Set();

function writeLocalTree(tree) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(tree));
  } catch (error) {
    console.warn("[rtdb] 로컬 저장 실패:", error?.message || error);
  }
  for (const fn of [...localSubs]) {
    try {
      fn();
    } catch (error) {
      console.error("[rtdb] subscriber error", error);
    }
  }
}

/* ----------------------------- Firestore 백엔드 ----------------------------- */

async function rtDoc(path) {
  const h = await handles();
  if (!h.ready) return null;
  const { doc, collection } = h.fns;
  return doc(collection(h.db, RT_COLLECTION), enc(path));
}

async function descendants(path) {
  const h = await handles();
  const { collection, getDocs, query, where } = h.fns;
  const prefix = enc(path);
  const q = query(
    collection(h.db, RT_COLLECTION),
    where("p", ">=", prefix),
    where("p", "<=", prefix + "\uf8ff"),
  );
  const snap = await getDocs(q);
  return snap.docs;
}

async function firestoreSet(path, value) {
  const h = await handles();
  const { setDoc } = h.fns;
  const p = norm(path);
  // RTDB set 은 하위 노드를 통째로 교체한다.
  const kids = await descendants(p);
  const batchOps = [];
  for (const d of kids) {
    if (d.id !== enc(p)) batchOps.push(d.ref);
  }
  const { writeBatch } = h.fns;
  const batch = writeBatch(h.db);
  for (const ref of batchOps) batch.delete(ref);
  batch.set(await rtDoc(p), { p: enc(p), path: p, v: value ?? null, updated: new Date().toISOString() });
  await batch.commit();
}

async function firestoreUpdate(path, patch) {
  const h = await handles();
  const { deleteDoc, setDoc } = h.fns;
  // 2026-12-21 KHUN92: 자식 키를 병렬로 쓴다 — Slow 3G 에서 순차 setDoc 이면
  // publishPlayer 한 번(8~13키)이 수 초씩 걸려 저장이 타임아웃됐다.
  await Promise.all(
    Object.entries(patch || {}).map(async ([key, value]) => {
      const childPath = `${norm(path)}/${key}`;
      if (value === null) {
        const kids = await descendants(childPath);
        await Promise.all(kids.map((d) => deleteDoc(d.ref).catch(() => {})));
        await deleteDoc(await rtDoc(childPath)).catch(() => {});
      } else {
        await setDoc(await rtDoc(childPath), {
          p: enc(childPath),
          path: childPath,
          v: value,
          updated: new Date().toISOString(),
        });
      }
    }),
  );
}

async function firestoreRemove(path) {
  const h = await handles();
  const { deleteDoc } = h.fns;
  const kids = await descendants(path);
  for (const d of kids) await deleteDoc(d.ref);
}

// 2026-12-25(⚡ fastscore): `_rt` 문서 묶음 → 경로의 값(트리). firestoreRead 와 rtdbSubscribe 가
// 같은 규칙으로 만들도록 한 곳에 모은다.
// 2026-12-22: 선수 노드처럼 "한 문서 스냅샷(rev 포함)"으로 통째로 쓰는 노드는,
// 그보다 오래된 자식 필드 문서(옛 방식의 분산 쓰기 잔재)를 합치지 않는다.
// 예전에는 자식 문서가 항상 own 위에 덮여, 새 스냅샷을 써도 옛 세대 필드(roundScore 0 등)가
// 섞여 보였다. rev 없는 옛 노드는 예전처럼 own + 자식을 합친다(하위 호환).
function isSnapshotValue(value) {
  return Boolean(
    value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      Number.isFinite(Number(value.rev)) &&
      Number(value.rev) > 0,
  );
}

function rtdbValueFromDocs(path, docs) {
  const npath = norm(path);
  const prefix = enc(npath);
  const self = docs.find((d) => d.id === prefix);
  const ownData = self ? self.data() : null;
  const own = ownData ? ownData.v ?? null : null;
  const ownSnapshot = isSnapshotValue(own);
  const ownUpdated = Date.parse(ownData?.updated || "") || 0;
  const tree = {};
  for (const d of docs) {
    if (d.id === prefix) continue; // 노드 자신의 값은 아래에서 따로 처리
    const data = d.data();
    const rel = norm(data.path || "").slice(npath.length).replace(/^\//, "");
    if (!rel) continue;
    if (ownSnapshot) {
      const childUpdated = Date.parse(data.updated || "") || 0;
      if (childUpdated <= ownUpdated) continue; // 더 오래된 세대의 자식 필드 무시
    }
    setAt(tree, rel, data.v ?? null);
  }
  if (own && typeof own === "object" && !Array.isArray(own)) return { ...own, ...tree };
  if (own !== null && Object.keys(tree).length === 0) return own;
  if (Object.keys(tree).length === 0) return null;
  if (own === null) return tree;
  return tree;
}

async function firestoreRead(path) {
  const h = await handles();
  const { collection, getDocs, query, where } = h.fns;
  const prefix = enc(path);
  const q = query(
    collection(h.db, RT_COLLECTION),
    where("p", ">=", prefix),
    where("p", "<=", prefix + "\uf8ff"),
  );
  const snap = await getDocs(q);
  return rtdbValueFromDocs(path, snap.docs);
}

/* ----------------------------- 공개 API ----------------------------- */

export function getRtdb() {
  return handles();
}

export function rtdbConnected() {
  return getStoreMode() === "firestore";
}

// 한 번만 읽기(RTDB 의 GET).
export async function rtdbGet(path) {
  try {
    await initStore();
    if (getStoreMode() === "firestore") return await firestoreRead(path);
    return getAt(readLocalTree(), path);
  } catch (error) {
    console.warn("[rtdb] get 실패:", error?.message || error);
    return null;
  }
}

export function rtdbSubscribe(path, callback, onError) {
  let stop = () => {};
  let cancelled = false;
  const p = norm(path);

  (async () => {
    const h = await handles();
    if (cancelled) return;
    if (h.ready) {
      const { collection, onSnapshot, query, where } = h.fns;
      const prefix = enc(p);
      const q = query(
        collection(h.db, RT_COLLECTION),
        where("p", ">=", prefix),
        where("p", "<=", prefix + "\uf8ff"),
      );
      stop = onSnapshot(
        q,
        (snap) => {
          // 2026-12-25(⚡ fastscore): 스냅샷마다 firestoreRead(범위 질의)를 다시 날리지 않는다 —
          // 방금 받은 스냅샷 문서로 바로 값을 만든다(구독 1회에 읽기 2배 → 1배).
          try {
            callback(rtdbValueFromDocs(p, snap.docs));
          } catch (error) {
            onError?.(error);
          }
        },
        (error) => {
          console.warn("[rtdb] 구독 오류:", error?.message || error);
          onError?.(error);
        },
      );
    } else {
      const fn = () => {
        try {
          callback(getAt(readLocalTree(), p));
        } catch (error) {
          console.error("[rtdb] subscriber error", error);
        }
      };
      localSubs.add(fn);
      const storageFn = (event) => {
        if (event.key === LOCAL_KEY) fn();
      };
      window.addEventListener("storage", storageFn);
      stop = () => {
        localSubs.delete(fn);
        window.removeEventListener("storage", storageFn);
      };
      fn();
    }
  })().catch((error) => {
    console.warn("[rtdb] 구독을 시작하지 못했습니다:", error?.message || error);
    onError?.(error);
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

export async function rtdbSet(path, value) {
  try {
    if (getStoreMode() === "firestore") {
      await firestoreSet(path, value);
    } else {
      const tree = readLocalTree();
      const rootPath = norm(path);
      if (rootPath === ROOT || rootPath === "") {
        writeLocalTree({ [ROOT]: value || {} });
      } else {
        writeLocalTree(setAt(tree, rootPath, value));
      }
    }
    return true;
  } catch (error) {
    console.warn("[rtdb] set 실패:", error?.message || error);
    return null;
  }
}

export async function rtdbUpdate(path, value) {
  try {
    if (getStoreMode() === "firestore") {
      await firestoreUpdate(path, value);
    } else {
      const tree = readLocalTree();
      for (const [key, child] of Object.entries(value || {})) {
        setAt(tree, `${norm(path)}/${key}`, child);
      }
      writeLocalTree(tree);
    }
    return true;
  } catch (error) {
    console.warn("[rtdb] update 실패:", error?.message || error);
    return null;
  }
}

function pushKey() {
  return `-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

export async function rtdbPush(path, value) {
  const key = pushKey();
  await rtdbSet(`${norm(path)}/${key}`, value);
  return { key };
}

export async function rtdbRemove(path) {
  try {
    if (getStoreMode() === "firestore") {
      await firestoreRemove(path);
    } else {
      const tree = readLocalTree();
      writeLocalTree(setAt(tree, path, null));
    }
    return true;
  } catch (error) {
    console.warn("[rtdb] remove 실패:", error?.message || error);
    return null;
  }
}

export async function rtdbTransaction(path, updater) {
  try {
    if (getStoreMode() === "firestore") {
      const h = await handles();
      const { runTransaction } = h.fns;
      // 2026-12-23: `_rt` 미러도 여러 기기가 같은 경로(브로드캐스트 rev·제출 수 등)를
      // 동시에 트랜잭션으로 쓰면 FAILED_PRECONDITION 이 난다. SDK 내부 재시도(2회)가
      // 끝나면 지수 백오프로 짧게 더 시도한다(최대 3번·전체 8초).
      return await withTxRetry(
        () =>
          withTimeout(
            (async () => {
              // 옛 형식(자식 문서로 쪼개진) 노드는 합쳐 읽은 값이 own(문서)보다 최신일 수 있다.
              // 새 스냅샷(rev 포함) 노드는 own 자체가 전체 값이므로 그대로 쓴다.
              const mergedBefore = await firestoreRead(path).catch(() => null);
              try {
                return await runTransaction(
                  h.db,
                  async (tx) => {
                    const ref = await rtDoc(path);
                    const snap = await tx.get(ref);
                    const own = snap.exists() ? snap.data().v ?? null : null;
                    const current = isSnapshotValue(own) ? own : mergedBefore ?? own;
                    const next = await updater(current);
                    // 2026-12-21 KHUN92: updater 가 undefined 를 돌려줘 "변경 없음(중단)"일 때,
                    // 쓰기 없이 return 하면 Firestore 가 읽기 전용 verify 커밋을 보내고, 문서가 계속
                    // 바뀌면 failed-precondition 재시도를 무한 반복한다(로그 폭주·다른 쓰기 지연).
                    // 커스텀 에러를 던져 트랜잭션을 즉시 깔끔히 abort 시킨다.
                    if (next === undefined) {
                      const abort = new Error("rtdb-transaction-abort");
                      abort.__rtdbAbort = true;
                      abort.__rtdbCurrent = current;
                      throw abort;
                    }
                    tx.set(ref, { p: enc(path), path: norm(path), v: next ?? null, updated: new Date().toISOString() });
                    return next;
                  },
                  { maxAttempts: 2 },
                );
              } catch (error) {
                if (error?.__rtdbAbort) return error.__rtdbCurrent ?? null;
                throw error;
              }
            })(),
            4000,
            `Firestore _rt ${path} 트랜잭션`,
          ),
        { attempts: 3, deadlineMs: 8000 },
      );
    }
    const tree = readLocalTree();
    const current = getAt(tree, path);
    const next = await updater(current);
    if (next === undefined) return current;
    writeLocalTree(setAt(tree, path, next));
    return next;
  } catch (error) {
    console.warn("[rtdb] transaction 실패:", error?.message || error);
    return null;
  }
}

// RTDB 의 onDisconnect 는 이 배포판에서 지원하지 않는다. 방은 서버 함수의 stale 정리로 회수된다.
export async function rtdbOnDisconnectRemove(_path) {
  return null;
}

export async function rtdbOnDisconnectCancel(_path) {
  return null;
}
