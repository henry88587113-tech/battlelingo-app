// bootRecovery.js — 2026-12-29 🚨 무한 로딩(느린 망·옛 조각 404) 복구 도우미.
//
// index.html 인라인 부팅 스크립트와 같은 일을 앱 안(라우터·오류 경계·main.jsx)에서도 한다:
//  · 옛 서비스워커/조각 404·동적 import 실패 → CacheStorage + 서비스워커를 1회 비우고
//    주소에 _blcb 를 붙여(HTTP 캐시 건너뛰기) 다시 연다. 20초 쿨다운.
//  · [캐시 비우고 다시 열기] 버튼 — 사용자가 직접 누를 때.
//  · 앱이 열리면 _blcb 를 주소에서 지운다.
//  ※ 느린 망에서 다운로드 중인 페이지를 자동으로 새로고침하지 않는다(그게 무한 로딩의 원인이었다).

export const CHUNK_RETRY_KEY = "bl_chunk_autoretry_at";
export const CHUNK_RETRY_COOLDOWN_MS = 20000;

export function isChunkLoadError(errorOrMessage) {
  const message =
    typeof errorOrMessage === "string"
      ? errorOrMessage
      : String(errorOrMessage?.message || errorOrMessage?.reason?.message || errorOrMessage || "");
  // ※ 일반 "Failed to fetch" 는 잡지 않는다 — 통계·외부 리소스 요청 실패까지 새로고침을 부르게 된다.
  //   조각 로딩 실패의 메시지는 "Failed to fetch dynamically imported module: ..." (아래 첫 패턴에 걸림).
  return /dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError|error loading dynamically imported module/i.test(
    message,
  );
}

export function cacheBustedUrl() {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set("_blcb", String(Date.now()));
    return url.toString();
  } catch {
    return typeof window !== "undefined" ? window.location.href : "";
  }
}

/** CacheStorage + 서비스워커 등록을 정리한다(최대 1.2초 기다림 — 저장소가 멈춰도 진행). */
export async function clearAppCaches() {
  if (typeof window === "undefined") return;
  const jobs = [];
  try {
    if (window.caches?.keys) {
      jobs.push(
        window.caches
          .keys()
          .then((keys) => Promise.all(keys.map((key) => window.caches.delete(key))))
          .catch(() => {}),
      );
    }
  } catch {
    /* noop */
  }
  try {
    if (navigator.serviceWorker?.getRegistrations) {
      jobs.push(
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((reg) => reg.unregister())))
          .catch(() => {}),
      );
    }
  } catch {
    /* noop */
  }
  if (!jobs.length) return;
  await Promise.race([
    Promise.all(jobs).catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, 1200)),
  ]);
}

/** [🧹 캐시 비우고 다시 열기] — 캐시·SW 정리 뒤 HTTP 캐시를 건너뛰는 주소로 다시 연다.
 *  keepRetryKey=true 면 자동 복구 쿨다운 기록(bl_chunk_autoretry_at)을 남겨 둔다 — 다시 열린 뒤 또 실패하면
 *  두 번째는 자동으로 돌지 않고 버튼 있는 오류 화면을 바로 보여 주기 위해서다. */
export async function cleanReopen({ keepRetryKey = false } = {}) {
  if (typeof window === "undefined") return;
  try {
    if (!keepRetryKey) {
      window.sessionStorage.removeItem(CHUNK_RETRY_KEY);
      window.sessionStorage.removeItem("bl_boot_autoretry_at");
    }
  } catch {
    /* noop */
  }
  await clearAppCaches();
  try {
    window.location.replace(cacheBustedUrl());
  } catch {
    window.location.reload();
  }
}

/**
 * 옛 조각 로딩 실패에서 1회 자동 복구(캐시 비우고 _blcb 새 주소로 다시 열기).
 * 쿨다운 안이면 false — 호출자는 오류 화면(버튼)을 보여 주면 된다.
 */
export function recoverFromStaleChunk(errorOrMessage, { key = CHUNK_RETRY_KEY, cooldownMs = CHUNK_RETRY_COOLDOWN_MS } = {}) {
  if (typeof window === "undefined") return false;
  let last = 0;
  try {
    last = Number(window.sessionStorage.getItem(key) || 0) || 0;
  } catch {
    last = 0;
  }
  const now = Date.now();
  if (last && now - last < cooldownMs) return false;
  try {
    window.sessionStorage.setItem(key, String(now));
  } catch {
    /* noop */
  }
  const reason = typeof errorOrMessage === "string" ? errorOrMessage : String(errorOrMessage?.message || "");
  // eslint-disable-next-line no-console
  console.warn("[bootRecovery] 옛 조각/스크립트 로딩 실패 — 캐시를 비우고 다시 엽니다:", reason.slice(0, 160));
  cleanReopen({ keepRetryKey: true }).catch(() => {});
  return true;
}

/** 자동 복구로 붙인 ?_blcb=… 를 주소에서 지운다(앱이 열린 뒤 한 번). */
export function stripBootCacheBust() {
  if (typeof window === "undefined" || !window.history?.replaceState) return;
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("_blcb")) return;
    url.searchParams.delete("_blcb");
    window.history.replaceState(window.history.state, "", url.pathname + (url.search || "") + url.hash);
  } catch {
    /* noop */
  }
}
