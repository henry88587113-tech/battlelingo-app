import { useInstallPrompt } from "@/hooks/useInstallPrompt";
import { cn } from "@/lib/utils";

// Compact install trigger for the mobile header: the 📲 mark reads as "install"
// even when the label is hidden on very narrow phones (≈360px and below).
export default function InstallIconButton({ className, onInstall }) {
  const { installed } = useInstallPrompt();

  if (installed) return null;

  return (
    <button
      type="button"
      onClick={() => onInstall?.()}
      aria-label="📲 앱 설치"
      title="📲 앱 설치"
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-cyan-400/25 px-2 text-cyan-300 transition hover:border-cyan-400/50 hover:text-cyan-200",
        className,
      )}
    >
      <span aria-hidden="true" className="text-[14px] leading-none">
        📲
      </span>
      {/* 2026-12-28 header-fit: 360·390px 헤더에서 '🔑 로그인' 버튼이 잘리지 않도록 앱 설치 글자 라벨은
          sm(640px) 이상에서만 보여 주고, 좁은 폰에서는 📲 아이콘만 둔다(앱 설치 버튼은 서랍 메뉴에도 있음). */}
      <span className={cn("hidden text-[11px] font-semibold", "sm:inline")}>앱 설치</span>
    </button>
  );
}
