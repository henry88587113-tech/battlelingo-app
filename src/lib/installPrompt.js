// One module-level store shared by every install button.
// The snapshot handed to useSyncExternalStore is a NUMBER (version), never an
// object: a fresh object on each read makes React re-render forever.
let deferredPrompt = null;
let installed = false;
let version = 0;
const listeners = new Set();

function notify() {
  version += 1;
  listeners.forEach((listener) => listener());
}

function readStandalone() {
  if (typeof window === "undefined") return false;
  const media = window.matchMedia?.("(display-mode: standalone)");
  return Boolean(media?.matches || window.navigator.standalone === true);
}

// Browser listeners are registered exactly once, at module load, never during render.
if (typeof window !== "undefined") {
  installed = readStandalone();

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event;
    notify();
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    installed = true;
    notify();
  });

  window
    .matchMedia?.("(display-mode: standalone)")
    ?.addEventListener?.("change", () => {
      installed = readStandalone();
      notify();
    });
}

export function subscribeInstall(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Primitive snapshot: the version counter.
export function installVersion() {
  return version;
}

// Derived values are computed on every render from the current module state.
export function installState() {
  const ios =
    typeof window !== "undefined" && /iPad|iPhone|iPod/.test(window.navigator.userAgent || "");
  return { installed, canPrompt: Boolean(deferredPrompt), ios };
}

// Returns true only when the browser's own install sheet opened and the user
// accepted. Any other outcome (no event, dismissed, thrown) returns false so the
// caller shows the guide modal instead of doing nothing.
export async function promptNativeInstall() {
  const prompt = deferredPrompt;
  deferredPrompt = null;
  if (!prompt) return false;
  try {
    await prompt.prompt();
    const choice = await prompt.userChoice;
    notify();
    return choice?.outcome === "accepted";
  } catch {
    notify();
    return false;
  }
}