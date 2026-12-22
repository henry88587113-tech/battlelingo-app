/**
 * queryCache.js — localClient 컬렉션 조회 캐시(짧은 TTL 로 폴링 비용을 줄인다).
 *
 * 2026-12-22 긴급 수리: 실시간 스냅샷(onSnapshot)이 도착하면 기본 키(name)만
 * 갱신하지 말고 같은 컬렉션의 필터 캐시(name::...)까지 모두 버린다.
 * 예전에는 GameScore::{room_id} 캐시가 최대 2.5초 낡은 점수(40:0·뒤집힌 승자)를
 * 그대로 돌려줘 호스트 결과·선수 화면·16:9 중계·캐스터가 옛 점수에 고착됐다.
 */
export const CACHE_TTL = 2500;

const cache = new Map(); // key -> { ts, items }  (key = name 또는 name::query)
const inflight = new Map();

export function cacheGet(name, maxAge = CACHE_TTL) {
  const entry = cache.get(name);
  if (!entry) return null;
  if (Date.now() - entry.ts > maxAge) return null;
  return entry.items;
}

export function cacheSet(name, items) {
  cache.set(name, { ts: Date.now(), items });
}

// 같은 컬렉션의 전체 캐시(name)와 필터 캐시(name::...)를 모두 버린다.
export function invalidate(name) {
  for (const key of [...cache.keys()]) {
    if (key === name || key.startsWith(`${name}::`)) cache.delete(key);
  }
  for (const key of [...inflight.keys()]) {
    if (key === name || key.startsWith(`${name}::`)) inflight.delete(key);
  }
}

// 실시간 스냅샷(다른 기기가 쓴 점수 포함) 도착 시: 필터 캐시를 모두 버리고
// 기본 키는 스냅샷 내용으로 맞춘다.
export function applySnapshot(name, items) {
  invalidate(name);
  cacheSet(name, items);
}

export function inflightGet(key) {
  return inflight.get(key);
}

export function inflightSet(key, promise) {
  inflight.set(key, promise);
}

export function inflightDelete(key) {
  inflight.delete(key);
}
