// 2026-12-22 긴급 수리 회귀 테스트 — 점수 고착(필터 캐시) 버그
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/score-cache-tests.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applySnapshot, cacheGet, cacheSet, invalidate } from "@/api/queryCache";

test("onSnapshot 적용: 같은 컬렉션의 필터 캐시(name::...)까지 모두 버리고 기본 키는 스냅샷으로 맞춘다", () => {
  invalidate("GameScore");
  invalidate("MatchRoom");
  const stale = [{ id: "gs1", room_id: "r1", score: 0 }];
  const fresh = [
    { id: "gs1", room_id: "r1", score: 40 },
    { id: "gs2", room_id: "r1", score: 10 },
  ];
  const r1Key = 'GameScore::{"room_id":"r1"}';
  const r2Key = 'GameScore::{"room_id":"r2"}';
  const otherKey = 'MatchRoom::{"code":"ABCD"}';
  cacheSet(r1Key, stale);
  cacheSet(r2Key, stale);
  cacheSet(otherKey, [{ id: "room1" }]);
  cacheSet("GameScore", stale);

  // 다른 기기의 제출로 실시간 스냅샷 도착
  applySnapshot("GameScore", fresh);

  // 필터 캐시는 비워진다 → 다음 filter({room_id}) 조회는 Firestore 에서 최신 점수를 읽는다
  assert.equal(cacheGet(r1Key), null);
  assert.equal(cacheGet(r2Key), null);
  // 다른 컬렉션 캐시는 건드리지 않는다
  assert.deepEqual(cacheGet(otherKey), [{ id: "room1" }]);
  // 기본 키 캐시는 스냅샷 내용으로 신선하다
  assert.deepEqual(cacheGet("GameScore"), fresh);
});

test("localClient.subscribe onSnapshot 은 cacheSet 단독이 아니라 applySnapshot 으로 캐시를 갱신한다", () => {
  const src = readFileSync(new URL("../src/api/localClient.js", import.meta.url), "utf8");
  const subStart = src.indexOf("subscribe(callback)");
  assert.ok(subStart > 0);
  const sub = src.slice(subStart);
  const snapAt = sub.indexOf("(snap) => {");
  assert.ok(snapAt > 0);
  const snapBlock = sub.slice(snapAt, sub.indexOf("(error) =>", snapAt));
  assert.match(snapBlock, /applySnapshot\(name,\s*items\)/);
  assert.doesNotMatch(snapBlock, /^\s*cacheSet\(name,\s*items\);/m);
});

test("useRoom 은 방 점수를 필터 캐시 없이(force: true) 읽고, 읽기 전에는 scoresLoading 을 유지한다", () => {
  const src = readFileSync(new URL("../src/hooks/useArenaData.js", import.meta.url), "utf8");
  const roomSrc = src.slice(src.indexOf("export function useRoom"));
  // 2026-12-23: fetchScores 한 곳으로 합쳤다(같은 방 조용한 새로고침은 silent) — 모든 GameScore.filter 는 force: true.
  const scoreFilters = roomSrc.match(/GameScore\.filter\([\s\S]*?\);/g) || [];
  assert.ok(scoreFilters.length >= 1, "GameScore.filter 최소 1곳");
  for (const call of scoreFilters) assert.match(call, /force:\s*true/);
  // 로딩 상태·방 id 추적(0:0 무승부 플래시 방지의 기반)
  assert.match(roomSrc, /scoresLoading/);
  assert.match(roomSrc, /scoresRoomId === room\.id/);
});
