// 2026-12-29 🚨 무한 로딩(느린 망·옛 조각 404) 복구 회귀 테스트
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/boot-recovery-1229-tests.mjs
//
// 12/29 23:08 나이지리아 2번째 선수 Android 폰이 파란 스피너 「배틀링고 불러오는 중…」에서 멈췄다.
// 뿌리 원인: index.html 이 12초마다 location.reload() → 느린 망(2G·Slow 3G)에서 2.9MB 번들을
//   받는 도중 새로고침이 걸려 다운로드를 처음부터 다시 시작 → 영원히 스피너.
// 이제: 다운로드 중에는 끊지 않고 안내(계속 기다리기/새로고침/캐시 비우고 다시 열기)만 띄우고,
//   진짜 오류(스크립트 404·조각 import 실패)일 때만 캐시·SW 를 1회 비우고 _blcb 새 주소로 자동 복구.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const sw = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");

const {
  isChunkLoadError,
  cacheBustedUrl,
  clearAppCaches,
  cleanReopen,
  recoverFromStaleChunk,
  stripBootCacheBust,
  CHUNK_RETRY_KEY,
} = await import("@/lib/bootRecovery");

function installFakeWindow(href = "https://battlelingo.com/rooms/RYTD63?lang=ko") {
  const store = new Map();
  const calls = { replaced: [], deleted: [], history: [] };
  globalThis.window = {
    location: {
      href,
      reload() {
        calls.reload = (calls.reload || 0) + 1;
      },
      replace(url) {
        calls.replaced.push(url);
      },
    },
    sessionStorage: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
    },
    history: {
      state: null,
      replaceState(_state, _title, url) {
        calls.history.push(url);
      },
    },
    caches: {
      keys: async () => ["v1", "v2"],
      delete: async (key) => {
        calls.deleted.push(key);
        return true;
      },
    },
  };
  return { store, calls };
}

test("① index.html — 다운로드 중 자동 새로고침(12초 reload)을 없앴고, 느린 연결 안내 + 버튼을 띄운다", () => {
  // 예전 12초 자동 재시도 블록(location.reload 를 부르던 if (!last || now - last > 20000) ... reload)이 없다
  assert.doesNotMatch(html, /if \(!last \|\| now - last > 20000\)\s*\{/);
  assert.doesNotMatch(html, /연결이 느려 자동으로 다시 불러오는 중/);
  // 12초에는 문구만 바꾼다
  assert.match(html, /느린 연결이에요 · 거의 다 됐어요/);
  assert.match(html, /불러오는 중… 조금만 더 기다려 주세요/);
  // 느린 연결 안내 패널 + 버튼 3개
  assert.match(html, /function showSlowHelp\(\)/);
  assert.match(html, /계속 기다리기/);
  assert.match(html, /🧹 캐시 비우고 다시 열기/);
  assert.match(html, /👉 새로고침/);
  assert.match(html, /slowLimit/);
  assert.match(html, /effectiveType/);
  // 자동 복구: 캐시·서비스워커 비우기 + HTTP 캐시 건너뛰기(_blcb) + 20초 쿨다운
  assert.match(html, /function recoverOnce\(reason\)/);
  assert.match(html, /caches\.delete/);
  assert.match(html, /getRegistrations/);
  assert.match(html, /_blcb/);
  assert.match(html, /RETRY_COOLDOWN_MS = 20000/);
  assert.match(html, /bl_boot_autoretry_at/);
  // 부팅 완료 신호로 타이머를 끈다
  assert.match(html, /window\.__blBootDone = function/);
  // 오류 화면 버튼: 새로고침 + 캐시 비우고 다시 열기 + 인앱(크롬 열기/링크 복사)
  assert.match(html, /boot-clean/);
  assert.match(html, /boot-retry/);
  assert.match(html, /boot-open-chrome/);
  assert.match(html, /boot-copy-link/);
  // 조각 로딩 실패(vite:preloadError 포함)를 잡는다
  assert.match(html, /vite:preloadError/);
  assert.match(html, /target\.tagName === "SCRIPT"/);
  assert.match(html, /dynamically imported module/);
  // 자동 복구 뒤 _blcb 를 주소에서 지운다
  assert.match(html, /searchParams\.delete\("_blcb"\)/);
});

test("② main.jsx — 부팅 완료 신호(__blBootDone) · _blcb 정리 · vite:preloadError 자동 복구", () => {
  const main = src("main.jsx");
  assert.match(main, /window\.__blBootDone\?\.\(\)/);
  assert.match(main, /stripBootCacheBust\(\)/);
  assert.match(main, /vite:preloadError/);
  assert.match(main, /recoverFromStaleChunk/);
  assert.match(main, /isChunkLoadError/);
});

test("③ 라우터 pending · 오류 경계 — [다시 시도] + [🧹 캐시 비우고 다시 열기] · 느린 망에서는 안내를 더 늦게", () => {
  const router = src("router.jsx");
  assert.match(router, /cleanReopen/);
  assert.match(router, /캐시 비우고 다시 열기/);
  assert.match(router, /pendingSlowMs/);
  assert.match(router, /slow-2g/);
  const boundary = src("components/DefaultCatchBoundary.jsx");
  assert.match(boundary, /bl_chunk_autoretry_at/);
  assert.match(boundary, /recoverFromStaleChunk/);
  assert.match(boundary, /cleanReopen/);
  assert.match(boundary, /isChunkLoadError/);
});

test("④ isChunkLoadError — 조각/스크립트 로딩 실패 메시지 판별", () => {
  for (const msg of [
    "Failed to fetch dynamically imported module: https://battlelingo.com/assets/RoomArena-abc.js",
    "Importing a module script failed.",
    "Loading chunk 42 failed",
    "ChunkLoadError: something",
    "error loading dynamically imported module",
  ]) {
    assert.equal(isChunkLoadError(msg), true, msg);
    assert.equal(isChunkLoadError(new Error(msg)), true, `Error(${msg})`);
  }
  assert.equal(isChunkLoadError("Cannot read properties of undefined"), false);
  assert.equal(isChunkLoadError(new Error("timeout")), false);
});

test("⑤ bootRecovery — 옛 조각 실패 시 캐시·SW 를 비우고 _blcb 새 주소로 1회만 자동 복구(20초 쿨다운)", async () => {
  const { store, calls } = installFakeWindow("https://battlelingo.com/rooms/RYTD63?lang=ko");
  assert.equal(cacheBustedUrl().includes("_blcb="), true);
  assert.equal(cacheBustedUrl().includes("lang=ko"), true, "기존 주소 파라미터 보존");

  const first = recoverFromStaleChunk("Failed to fetch dynamically imported module: RoomArena-old.js", {
    key: CHUNK_RETRY_KEY,
  });
  assert.equal(first, true, "첫 실패 → 자동 복구 시작");
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.deepEqual(calls.deleted.sort(), ["v1", "v2"], "CacheStorage 전부 삭제");
  assert.equal(calls.replaced.length, 1, "새 주소로 다시 연다");
  assert.match(calls.replaced[0], /[?&]_blcb=\d+/, "HTTP 캐시 건너뛰기 파라미터");
  assert.match(calls.replaced[0], /\/rooms\/RYTD63/, "같은 경로 유지");
  assert.ok(store.get(CHUNK_RETRY_KEY), "재시도 시각 기록");

  // 20초 안의 두 번째 실패는 자동 복구하지 않는다(오류 화면 버튼을 보여 주게)
  const second = recoverFromStaleChunk("Importing a module script failed", { key: CHUNK_RETRY_KEY });
  assert.equal(second, false, "쿨다운 안 → 자동 복구 안 함");
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(calls.replaced.length, 1, "추가 이동 없음");
});

test("⑥ cleanReopen — [캐시 비우고 다시 열기] 는 재시도 기록을 지우고 캐시·SW 정리 뒤 새 주소로 연다", async () => {
  const { store, calls } = installFakeWindow("https://battlelingo.com/rooms/RYTD63");
  store.set(CHUNK_RETRY_KEY, String(Date.now()));
  store.set("bl_boot_autoretry_at", String(Date.now()));
  await cleanReopen();
  assert.equal(store.has(CHUNK_RETRY_KEY), false, "청크 재시도 기록 삭제");
  assert.equal(store.has("bl_boot_autoretry_at"), false, "부팅 재시도 기록 삭제");
  assert.deepEqual(calls.deleted.sort(), ["v1", "v2"]);
  assert.equal(calls.replaced.length, 1);
  assert.match(calls.replaced[0], /_blcb=/);
  // clearAppCaches 직접 호출도 안전
  await clearAppCaches();
});

test("⑦ stripBootCacheBust — 앱이 열리면 주소에서 _blcb 만 지운다(나머지 파라미터·해시 유지)", () => {
  const { calls } = installFakeWindow("https://battlelingo.com/rooms/RYTD63?lang=ko&_blcb=1767000000000#top");
  stripBootCacheBust();
  assert.equal(calls.history.length, 1);
  assert.equal(calls.history[0], "/rooms/RYTD63?lang=ko#top");
  // _blcb 가 없으면 history 를 건드리지 않는다
  const b = installFakeWindow("https://battlelingo.com/rooms/RYTD63?lang=ko");
  stripBootCacheBust();
  assert.equal(b.calls.history.length, 0);
});

test("⑧ SW_VERSION 이 2026-12-29-matchfix.1 이상이다", () => {
  assert.match(sw, /const SW_VERSION = "(?:2026-12-29-(?:visitorui|spellingbee|matchfix)\.\d+|2026-12-30-(?:botlive|geo|r16fix)\.\d+|2026-12-31-muse\d+\.\d+|2027-01-01-(?:audit|dwell)\d*\.\d+)";/);
  // 2026-12-29-matchfix.1(SW 범프) 이상을 이어받아 2026-12-30-botlive.1 로 배포한다.
  assert.match(sw, /const SW_VERSION = "(?:2026-12-29-matchfix\.1|2026-12-30-(?:botlive|geo|r16fix)\.\d+|2026-12-31-muse\d+\.\d+|2027-01-01-(?:audit|dwell)\d*\.\d+)";/);
});
