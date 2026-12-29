import { ErrorComponent, Link, rootRouteId, useMatch, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { chromeOpenUrl, inAppBrowserName, isInAppBrowser } from "@/lib/inAppBrowser";
import { recoverFromStaleChunk, cleanReopen, isChunkLoadError } from "@/lib/bootRecovery";

async function copyUrl(url, setCopied) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      return;
    }
  } catch {
    /* 아래 폴백 */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = url;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
    setCopied(true);
  } catch {
    setCopied(false);
  }
}

function OpenInChromeButtons() {
  const [copied, setCopied] = useState(false);
  const url = typeof location !== "undefined" ? location.href : "";
  const appName = inAppBrowserName();
  return (
    <div className="mt-2 w-full max-w-xs rounded-2xl border border-sky-400/40 bg-sky-400/10 p-3 text-center text-xs leading-relaxed text-sky-100">
      <p>
        {appName ? `${appName} 안의 브라우저는 느리거나 멈출 수 있어요. ` : ""}
        <b>Chrome(으)로 열기</b>를 눌러 주세요.
      </p>
      <a
        href={chromeOpenUrl(url)}
        className="mt-2 block w-full rounded-xl bg-sky-400 px-4 py-3 text-[15px] font-extrabold text-[#04101a]"
      >
        🌐 Chrome(으)로 열기
      </a>
      <button
        type="button"
        onClick={() => copyUrl(url, setCopied)}
        className="mt-1.5 w-full rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-[13px] font-bold text-slate-100"
      >
        {copied ? "✓ 링크가 복사되었습니다" : "🔗 링크 복사"}
      </button>
    </div>
  );
}

// M-9: 청크 로딩 실패·오류 화면에도 큰 [다시 시도] 버튼을 둔다(휴대폰에서 멈추지 않게).
export function DefaultCatchBoundary({ error }) {
  const router = useRouter();
  const isRoot = useMatch({ strict: false, select: (state) => state.id === rootRouteId });
  const message = String(error?.message || "");
  // 2026-12-29: 조각 404 복구 뒤 다시 열린 화면에서 라우터가 다른 모양의 오류(TypeError: reading 'component' 등)를
  //   던질 때도 "조각 로딩 실패"로 본다 — 20초 안에 청크 자동 복구를 시도한 기록이 있으면 같은 화면(재시도·캐시 비우기 버튼)으로 안내.
  const recoveredRecently = (() => {
    try {
      const last = Number(sessionStorage.getItem("bl_chunk_autoretry_at") || 0) || 0;
      return Boolean(last) && Date.now() - last < 20000;
    } catch {
      return false;
    }
  })();
  const staleChunk = isChunkLoadError(message) || /reading 'component'/.test(message);
  const chunkError =
    staleChunk ||
    recoveredRecently ||
    /dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError|Failed to fetch/i.test(message);
  const inApp = isInAppBrowser();
  const [autoRetried, setAutoRetried] = useState(false);

  // 2026-12-29: 조각 로딩 실패는 새 배포 직후 옛 조각(404)을 받다 생기는 경우가 많다 —
  //   캐시·서비스워커를 1회 비우고 HTTP 캐시까지 건너뛰는 주소(_blcb)로 다시 연다(20초 쿨다운).
  //   쿨다운 안이면 자동으로 돌지 않고 아래 오류 화면의 버튼을 보여 준다.
  useEffect(() => {
    if (!staleChunk || autoRetried) return undefined;
    const key = "bl_chunk_autoretry_at";
    const timer = setTimeout(() => {
      const started = recoverFromStaleChunk(message, { key });
      if (started) setAutoRetried(true);
    }, 1200);
    return () => clearTimeout(timer);
  }, [staleChunk, autoRetried, message]);

  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 px-4 py-20 text-center">
      <div className="text-4xl">{chunkError ? "📡" : "⚠️"}</div>
      <p className="text-lg font-bold text-amber-200">
        {chunkError ? "화면을 불러오지 못했어요" : "잠깐 문제가 생겼어요"}
      </p>
      <p className="max-w-[34ch] text-xs leading-relaxed text-slate-400">
        {chunkError
          ? inApp
            ? "앱 안 브라우저라 새 버전을 받지 못했어요. Chrome으로 열거나 아래 버튼을 눌러 다시 시도해 주세요."
            : "인터넷이 잠깐 끊겼거나 새 버전을 받는 중이었어요. 잠시 뒤 자동으로 다시 시도합니다."
          : "다시 시도하면 대부분 해결됩니다."}
      </p>
      <ErrorComponent error={error} />
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => (chunkError ? cleanReopen() : router.invalidate())}
          className="rounded-2xl bg-amber-300 px-10 py-4 font-display text-lg font-black text-[#1a1204] shadow-[0_0_30px_-6px_rgba(251,191,36,0.9)] transition hover:bg-amber-200"
        >
          👉 다시 시도
        </button>
        {chunkError && (
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-xl border border-white/15 px-4 py-3 text-sm font-bold text-slate-200 transition hover:bg-white/5"
          >
            🔄 새로고침
          </button>
        )}
        <Link
          to="/"
          onClick={(e) => {
            if (!isRoot) {
              e.preventDefault();
              window.history.back();
            }
          }}
          className="rounded-xl border border-white/15 px-4 py-3 text-sm text-slate-300 transition hover:bg-white/5"
        >
          홈으로
        </Link>
      </div>
      {(inApp || chunkError) && <OpenInChromeButtons />}
    </div>
  );
}
