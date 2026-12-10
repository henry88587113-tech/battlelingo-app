import { Download } from "lucide-react";
import { useInstallPrompt } from "@/hooks/useInstallPrompt";
import { cn } from "@/lib/utils";

// The guide modal lives at the layout root: this button only asks for it.
export default function InstallAppButton({ className, onDone, onInstall }) {
  const { installed } = useInstallPrompt();

  if (installed) return null;

  const handleClick = () => {
    onDone?.();
    onInstall?.();
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className={cn(
        "flex w-full items-center gap-3 rounded-xl border border-cyan-400/25 bg-cyan-400/[0.07] px-3 py-2.5 text-sm font-medium text-cyan-200 transition hover:border-cyan-400/50 hover:bg-cyan-400/[0.12] hover:text-cyan-100",
        className,
      )}
    >
      <Download className="h-4 w-4" />
      <span className="flex-1 text-left">앱 설치</span>
      <span className="font-display text-[9px] uppercase tracking-[0.18em] text-cyan-400/70">APP</span>
    </button>
  );
}