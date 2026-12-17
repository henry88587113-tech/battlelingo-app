// 🎉 폭죽 팡파레 — canvas-confetti(1.9.4, MIT) 한 곳에서만 부른다.
// ----------------------------------------------------------------
//  · 축하는 "결정적 순간"에만 터뜨린다(탈출 성공 · 고득점 · 우승 · 시상대).
//  · prefers-reduced-motion: reduce 사용자는 애니메이션 없이 넘어간다.
//  · 캔버스를 못 만들거나 옵션이 깨져도 앱은 멈추지 않는다(장식은 실패해도 된다).
//  · 캔버스는 canvas-confetti가 body 끝에 fixed·pointer-events:none 으로 붙여
//    버튼·조이스틱 입력을 가리지 않는다. z-index만 오버레이(z-70)보다 위로 올린다.
import confetti from "canvas-confetti";

const Z_INDEX = 9000;
const GOLD = ["#f6de94", "#fbbf24", "#fde68a", "#f59e0b", "#fffbeb"];
const EMERALD = ["#34d399", "#6ee7b7", "#22d3ee", "#f6de94", "#a7f3d0"];
const COMBO = ["#67e8f9", "#22d3ee", "#f6de94", "#a5b4fc"];

let reducedMotion = false;
try {
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotion = Boolean(query.matches);
    // 사용자가 설정을 바꾸면 그때부터 따른다(한 번만 등록).
    query.addEventListener?.("change", (event) => {
      reducedMotion = Boolean(event.matches);
    });
  }
} catch {
  reducedMotion = false;
}

/** 지금 폭죽을 터뜨려도 되는 환경인가(서버 렌더·숨은 탭·모션 최소화 제외). */
export function confettiAllowed() {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  if (reducedMotion) return false;
  // 다른 탭을 보고 있을 때 터뜨리면 돌아왔을 때 이미 끝나 있다 — 그냥 건너뛴다.
  if (document.visibilityState === "hidden") return false;
  return true;
}

function safe(run) {
  try {
    run();
  } catch {
    /* 폭죽은 장식 — 실패해도 화면은 그대로 둔다 */
  }
}

/** 우승·1등 순간: 양쪽 아래에서 골드 대포 두 발 + 위에서 한 번 더. */
export function fireWinConfetti({ intensity = 1 } = {}) {
  if (!confettiAllowed()) return;
  safe(() => {
    const scale = Math.max(0.5, Math.min(2, Number(intensity) || 1));
    const base = {
      zIndex: Z_INDEX,
      disableForReducedMotion: true,
      particleCount: Math.round(46 * scale),
      spread: 78,
      startVelocity: 52,
      ticks: 190,
      scalar: 1.05,
      colors: GOLD,
    };
    confetti({ ...base, origin: { x: 0.16, y: 0.72 }, angle: 60 });
    confetti({ ...base, origin: { x: 0.84, y: 0.72 }, angle: 120 });
    confetti({
      ...base,
      particleCount: Math.round(26 * scale),
      spread: 100,
      startVelocity: 36,
      scalar: 0.9,
      origin: { x: 0.5, y: 0.3 },
    });
  });
}

/** 방탈출 탈출 성공: 바닥 가운데에서 초록·청록 폭죽이 솟는다. */
export function fireEscapeConfetti() {
  if (!confettiAllowed()) return;
  safe(() => {
    const base = {
      zIndex: Z_INDEX,
      disableForReducedMotion: true,
      particleCount: 44,
      spread: 92,
      startVelocity: 58,
      ticks: 200,
      scalar: 1.05,
      colors: EMERALD,
      origin: { x: 0.5, y: 0.86 },
    };
    confetti({ ...base, angle: 72 });
    confetti({ ...base, angle: 108 });
    confetti({
      ...base,
      particleCount: 22,
      angle: 90,
      startVelocity: 44,
      origin: { x: 0.5, y: 0.78 },
    });
  });
}

/** 고득점·신기록: 결과 카드 위에서 가볍게 한 번(과하지 않게). */
export function fireComboConfetti({ record = false } = {}) {
  if (!confettiAllowed()) return;
  safe(() => {
    const base = {
      zIndex: Z_INDEX,
      disableForReducedMotion: true,
      spread: record ? 86 : 66,
      startVelocity: record ? 46 : 34,
      ticks: record ? 170 : 120,
      scalar: record ? 1 : 0.85,
      colors: record ? GOLD : COMBO,
      origin: record ? { x: 0.5, y: 0.28 } : { x: 0.5, y: 0.22 },
    };
    confetti({ ...base, particleCount: record ? 40 : 18, angle: 90 });
    if (record) {
      confetti({ ...base, particleCount: 22, origin: { x: 0.22, y: 0.66 }, angle: 66 });
      confetti({ ...base, particleCount: 22, origin: { x: 0.78, y: 0.66 }, angle: 114 });
    }
  });
}

/* ── 개인 최고 기록(기기 저장) ──────────────────────────────────────
   서버 점수 저장과 무관하게, 이 브라우저에서 처음 넘어선 점수만 "신기록"으로 본다.
   키에는 게임·언어(필요하면 난이도)를 넣어 서로 다른 점수 체계를 섞지 않는다. */
const BEST_PREFIX = "bl.best.v1.";

/** 기록을 넘었으면 true(그리고 새 기록을 남긴다). 저장소를 못 쓰면 false. */
export function recordLocalBest(key, score) {
  const value = Math.round(Number(score) || 0);
  const id = String(key || "").trim();
  if (!id || value <= 0 || typeof window === "undefined") return false;
  try {
    const storage = window.localStorage;
    const previous = Number(storage.getItem(`${BEST_PREFIX}${id}`)) || 0;
    if (value <= previous) return false;
    storage.setItem(`${BEST_PREFIX}${id}`, String(value));
    return true;
  } catch {
    return false;
  }
}
