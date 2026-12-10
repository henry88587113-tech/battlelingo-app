const base = (import.meta.env?.BASE_URL || "/").replace(/\/$/, "");
export const PWA_ICONS = {
  icon192: `${base}/icons/icon-192.png`,
  icon512: `${base}/icons/icon-512.png`,
  maskable: `${base}/icons/icon-maskable-512.png`,
};

export const PWA_THEME_COLOR = "#0b1229";

// Already running as an installed app (home screen / standalone window)?
export function isStandalone() {
  if (typeof window === "undefined") return false;
  const matches = window.matchMedia?.("(display-mode: standalone)")?.matches;
  return Boolean(matches || window.navigator.standalone);
}

export function isIosDevice() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const touchMac = /Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1;
  return /iPhone|iPad|iPod/i.test(ua) || touchMac;
}

// The install prompt needs a registered service worker; it caches nothing.
export function registerServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  const start = () => {
    navigator.serviceWorker.register(`${base}/sw.js`).catch(() => {
      // No static hosting for /sw.js: the install button falls back to the guide dialog.
    });
  };
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
}