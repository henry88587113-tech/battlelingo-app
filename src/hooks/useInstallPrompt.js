import { useSyncExternalStore } from "react";
import { installState, installVersion, promptNativeInstall, subscribeInstall } from "@/lib/installPrompt";

// getSnapshot returns the version number, so React re-renders only when the store
// actually notifies; installed / canPrompt / ios are derived during render.
export function useInstallPrompt() {
  const version = useSyncExternalStore(subscribeInstall, installVersion, () => 0);
  return { ...installState(), version, promptInstall: promptNativeInstall };
}