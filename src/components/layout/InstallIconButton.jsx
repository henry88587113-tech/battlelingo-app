import { useInstallPrompt } from "@/hooks/useInstallPrompt";
import { cn, useLang } from "@/lib/utils";

// Compact install trigger for the mobile header: the 📲 mark reads as "install"
// even when the label is hidden on very narrow phones (≈360px and below).
export default function InstallIconButton({ className, onInstall }) {
  const { installed } = useInstallPrompt();
  const [lang] = useLang();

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
      {/* 다른 언어의 긴 라벨(Install App·Pasang Aplikasi…)은 390px 헤더에서 넘치므로 sm 이상에서만 보여 준다. */}
      <span className={cn("hidden text-[11px] font-semibold", lang === "ko" ? "min-[380px]:inline" : "sm:inline")}>앱 설치</span>
    </button>
  );
}
