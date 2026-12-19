import { ErrorComponent, Link, rootRouteId, useMatch, useRouter } from "@tanstack/react-router";

// M-9: 청크 로딩 실패·오류 화면에도 큰 [다시 시도] 버튼을 둔다(휴대폰에서 멈추지 않게).
export function DefaultCatchBoundary({ error }) {
  const router = useRouter();
  const isRoot = useMatch({ strict: false, select: (state) => state.id === rootRouteId });
  const message = String(error?.message || "");
  const chunkError = /dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError|Failed to fetch/i.test(message);

  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 px-4 py-20 text-center">
      <div className="text-4xl">{chunkError ? "📡" : "⚠️"}</div>
      <p className="text-lg font-bold text-amber-200">
        {chunkError ? "화면을 불러오지 못했어요" : "잠깐 문제가 생겼어요"}
      </p>
      <p className="max-w-[34ch] text-xs leading-relaxed text-slate-400">
        {chunkError
          ? "인터넷이 잠깐 끊겼거나 새 버전을 받는 중이었어요. 아래 큰 버튼을 눌러 다시 시도해 주세요."
          : "다시 시도하면 대부분 해결됩니다."}
      </p>
      <ErrorComponent error={error} />
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => (chunkError ? window.location.reload() : router.invalidate())}
          className="rounded-2xl bg-amber-300 px-10 py-4 font-display text-lg font-black text-[#1a1204] shadow-[0_0_30px_-6px_rgba(251,191,36,0.9)] transition hover:bg-amber-200"
        >
          👉 다시 시도
        </button>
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
    </div>
  );
}
