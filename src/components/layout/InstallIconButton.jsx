import { Download } from "lucide-react";
import { useInstallPrompt } from "@/hooks/useInstallPrompt";
import { cn } from "@/lib/utils";

// Compact install trigger for the mobile header.
export default function InstallIconButton({ className, onInstall }) {
  const { installed } = useInstallPrompt();

  if (installed) return null;

  return (
    <button
      type="button"
      onClick={() => onInstall?.()}
      aria-label="앱 설치"
      title="앱 설치"
      className={cn(
        "grid h-9 w-9 place-items-center rounded-lg border border-cyan-400/25 text-cyan-300 transition hover:border-cyan-400/50 hover:text-cyan-200",
        className,
      )}
    >
      <Download className="h-4 w-4" />
    </button>
  );
}