import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLang } from "@/lib/utils";
import {
  advanceTutorialStep,
  getGameTutorial,
  markTutorialSeen,
  resolveTutorialPlacement,
  tutorialArrowLabel,
  tutorialLang,
  tutorialStepText,
  tutorialUi,
} from "@/lib/gameTutorials";
import TutorialMascot from "./TutorialMascot";

// 2026-12-26 🎮 배틀링고 공통 인터랙티브 튜토리얼 오버레이
//   · 어두운 반투명 백드롭 + 대상 버튼/영역 스포트라이트(노란 발광 테두리 펄스)
//   · 움직이는 노란 화살표 + "클릭" / "입력" / "확인" 라벨 (8개 언어 자동)
//   · 귀여운 안내 캐릭터(자체 제작 SVG) + 크림색 말풍선 [다음 >] · 우상단 [건너뛰기 >]
//   · [건너뛰기] 또는 마지막 단계에서 끝내면 markTutorialSeen() 으로 localStorage 저장
// 사용: <GameTutorialOverlay gameKey="typing" open={open} onClose={() => setOpen(false)} />
// 다른 사이트에 그대로 복제 가능(의존: @/lib/gameTutorials, @/lib/utils 의 useLang).

const ARROW_ROTATE = { right: 0, left: 180, top: -90, bottom: 90 };
const ARROW_BOB = { right: "Left", left: "Right", top: "Down", bottom: "Up" };

const OVERLAY_CSS = `
@keyframes blTutPulse {
  0%, 100% { box-shadow: 0 0 0 9999px rgba(2, 6, 17, 0.80), 0 0 0 3px rgba(253, 224, 71, 0.95), 0 0 22px 4px rgba(250, 204, 21, 0.55); }
  50% { box-shadow: 0 0 0 9999px rgba(2, 6, 17, 0.80), 0 0 0 5px rgba(254, 240, 138, 1), 0 0 36px 10px rgba(250, 204, 21, 0.85); }
}
@keyframes blTutBobLeft { 0%, 100% { transform: translateX(0); } 50% { transform: translateX(-7px); } }
@keyframes blTutBobRight { 0%, 100% { transform: translateX(0); } 50% { transform: translateX(7px); } }
@keyframes blTutBobDown { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(7px); } }
@keyframes blTutBobUp { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-7px); } }
@keyframes blTutPop { from { opacity: 0; transform: scale(0.94); } to { opacity: 1; transform: scale(1); } }
`;

export default function GameTutorialOverlay({ gameKey, open, onClose, lang: langProp }) {
  const [uiLang] = useLang();
  const lang = tutorialLang(langProp || uiLang);
  const tutorial = getGameTutorial(gameKey);
  const total = tutorial?.steps?.length || 0;

  const [stepIndex, setStepIndex] = useState(0);
  const [placement, setPlacement] = useState(null);
  const [bubbleH, setBubbleH] = useState(150);
  const bubbleRef = useRef(null);

  // 열릴 때마다 첫 단계부터
  useEffect(() => {
    if (open) setStepIndex(0);
  }, [open, gameKey]);

  const safeIndex = Math.max(0, Math.min(total - 1, stepIndex));
  const step = total ? tutorial.steps[safeIndex] : null;

  // 말풍선 실제 높이 재기(글자 수·언어마다 다름)
  useLayoutEffect(() => {
    if (!open || !bubbleRef.current) return;
    const h = bubbleRef.current.offsetHeight;
    if (h && Math.abs(h - bubbleH) > 1) setBubbleH(h);
  }, [open, safeIndex, lang, bubbleH]);

  // 대상 요소(data-tutorial)의 화면 위치를 재서 스포트라이트·화살표·말풍선 자리 계산
  useEffect(() => {
    if (!open || !step || typeof window === "undefined") return undefined;
    let alive = true;
    let timer = 0;
    let raf = 0;
    let tries = 0;
    const measure = () => {
      if (!alive) return;
      const el = document.querySelector(`[data-tutorial="${step.target}"]`);
      const vw = window.innerWidth || 390;
      const vh = window.innerHeight || 844;
      const bubbleW = Math.min(340, Math.max(220, vw - 24));
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.width > 2 && r.height > 2) {
          const next = resolveTutorialPlacement({
            rect: { left: r.left, top: r.top, width: r.width, height: r.height },
            viewport: { width: vw, height: vh },
            bubble: { width: bubbleW, height: bubbleH },
          });
          if (next) setPlacement(next);
          return;
        }
      }
      tries += 1;
      if (tries < 30) {
        timer = window.setTimeout(measure, 120);
      } else {
        setPlacement(null); // 대상을 못 찾아도 가운데 말풍선은 띄운다
      }
    };
    measure();
    const onResize = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };
    window.addEventListener("resize", onResize);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, [open, step, bubbleH]);

  const finish = useCallback(() => {
    markTutorialSeen(gameKey);
    onClose?.();
  }, [gameKey, onClose]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") finish();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, finish]);

  if (!open || !tutorial || !step || typeof document === "undefined") return null;

  const isLast = safeIndex + 1 >= total;
  const box = placement;
  const spot = box?.spot || null;
  const bubble = box?.bubble || null;
  const arrow = box?.arrow || null;
  const vp = box?.viewport || null;
  const vh = (typeof window !== "undefined" && window.innerHeight) || 844;

  const bubbleStyle = bubble
    ? { left: bubble.left, top: bubble.top, width: bubble.width }
    : { left: 12, right: 12, top: Math.max(16, Math.round((vh - bubbleH) / 2)) };

  // 화살표 옆 라벨 자리 — 화살표 반대편에 글자를 둔다
  let labelStyle = null;
  if (arrow) {
    const labelOnRight = arrow.side === "left"
      ? false
      : arrow.side === "right"
        ? true
        : arrow.left + arrow.size + 70 <= ((vp && vp.width) || 390);
    labelStyle = labelOnRight
      ? { left: arrow.left + arrow.size + 4, top: arrow.top + 11 }
      : { right: ((vp && vp.width) || 390) - arrow.left + 4, top: arrow.top + 11 };
  }

  const handleNext = () => {
    const res = advanceTutorialStep(safeIndex, total);
    if (res.finished) finish();
    else setStepIndex(res.index);
  };

  const node = (
    <div
      className="notranslate"
      translate="no"
      data-no-i18n
      data-testid="game-tutorial"
      role="dialog"
      aria-modal="true"
      aria-label={tutorialUi("help", lang)}
      style={{ position: "fixed", inset: 0, zIndex: 9990 }}
    >
      <style>{OVERLAY_CSS}</style>

      {/* 뒤 화면을 실수로 누르지 못하게 막는 투명 막 — 스포트라이트·말풍선·버튼만 클릭 통과 */}
      <div
        data-testid="tutorial-backdrop"
        onClick={(event) => event.stopPropagation()}
        style={{
          position: "fixed",
          inset: 0,
          background: spot ? "transparent" : "rgba(2, 6, 17, 0.80)",
        }}
      />

      {/* 노란 발광 스포트라이트 — 바깥은 box-shadow 로 어둡게 가린다 */}
      {spot && (
        <div
          data-testid="tutorial-spotlight"
          style={{
            position: "fixed",
            left: spot.left,
            top: spot.top,
            width: spot.width,
            height: spot.height,
            borderRadius: 18,
            pointerEvents: "none",
            animation: "blTutPulse 1.5s ease-in-out infinite",
          }}
        />
      )}

      {/* 움직이는 노란 화살표 + 라벨(클릭/입력/확인) */}
      {arrow && (
        <div
          data-testid="tutorial-arrow"
          data-side={arrow.side}
          style={{
            position: "fixed",
            left: arrow.left,
            top: arrow.top,
            width: arrow.size,
            height: arrow.size,
            zIndex: 2,
            pointerEvents: "none",
            animation: `blTutBob${ARROW_BOB[arrow.side]} 0.7s ease-in-out infinite`,
          }}
        >
          <svg
            viewBox="0 0 64 64"
            aria-hidden="true"
            style={{
              width: "100%",
              height: "100%",
              transform: `rotate(${ARROW_ROTATE[arrow.side]}deg)`,
              filter: "drop-shadow(0 0 10px rgba(250,204,21,0.95)) drop-shadow(0 2px 2px rgba(90,45,0,0.9))",
            }}
          >
            <defs>
              <linearGradient id="blTutArrowGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#FFF59D" />
                <stop offset="0.55" stopColor="#FDD835" />
                <stop offset="1" stopColor="#F9A825" />
              </linearGradient>
            </defs>
            <path
              d="M58 23 H32 V10 L6 32 L32 54 V41 H58 Z"
              fill="url(#blTutArrowGrad)"
              stroke="#FFF7C2"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}
      {arrow && labelStyle && (
        <span
          data-testid="tutorial-arrow-label"
          style={{
            position: "fixed",
            ...labelStyle,
            zIndex: 2,
            pointerEvents: "none",
            color: "#FFE066",
            fontSize: 16,
            fontWeight: 800,
            letterSpacing: "0.02em",
            whiteSpace: "nowrap",
            textShadow: "0 2px 0 rgba(90,45,0,0.95), 0 0 14px rgba(250,204,21,0.85)",
          }}
        >
          {tutorialArrowLabel(step.arrow, lang)}
        </span>
      )}

      {/* 크림색 말풍선 + 귀여운 안내 캐릭터 + [다음 >] */}
      <div
        data-testid="tutorial-bubble"
        style={{ position: "fixed", zIndex: 1, ...bubbleStyle, animation: "blTutPop 0.18s ease-out" }}
      >
        <div
          ref={bubbleRef}
          className="relative rounded-[22px] border-2 border-amber-300 bg-[#FFFBE6] px-4 pb-3 pt-3.5 shadow-[0_14px_40px_-8px_rgba(0,0,0,0.65)]"
        >
          <div className="absolute -bottom-[9px] left-8 h-4 w-4 rotate-45 border-b-2 border-r-2 border-amber-300 bg-[#FFFBE6]" />
          <TutorialMascot className="pointer-events-none absolute -top-[46px] right-2 h-[58px] w-[58px] drop-shadow-[0_4px_6px_rgba(0,0,0,0.45)]" />
          <p
            data-testid="tutorial-text"
            aria-live="polite"
            className="pr-11 text-[15px] font-bold leading-relaxed text-[#5B3711]"
            style={{ wordBreak: "keep-all" }}
          >
            {tutorialStepText(step.text, lang)}
          </p>
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {tutorial.steps.map((_, i) => (
                <span
                  key={i}
                  className={`h-1.5 rounded-full transition-all ${
                    i === safeIndex ? "w-5 bg-amber-500" : "w-1.5 bg-amber-300/70"
                  }`}
                />
              ))}
              <span className="ml-1 font-display text-[11px] font-bold tabular-nums text-amber-700">
                {safeIndex + 1}/{total}
              </span>
            </div>
            <button
              type="button"
              data-testid="tutorial-next"
              onClick={handleNext}
              className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-4 py-1.5 font-display text-[13px] font-extrabold text-[#3B2408] shadow-[0_3px_0_#B45309] transition hover:bg-amber-300 active:translate-y-[1px] active:shadow-none"
            >
              {isLast ? tutorialUi("start", lang) : tutorialUi("next", lang)}
              <span aria-hidden="true">›</span>
            </button>
          </div>
        </div>
      </div>

      {/* 우상단 [건너뛰기 >] */}
      <button
        type="button"
        data-testid="tutorial-skip"
        onClick={finish}
        style={{ position: "fixed", right: 12, top: "max(12px, env(safe-area-inset-top))", zIndex: 3 }}
        className="rounded-xl border-2 border-white bg-[#0B1220]/90 px-3.5 py-1.5 font-display text-[13px] font-bold text-white shadow-lg transition hover:bg-[#0B1220]"
      >
        {tutorialUi("skip", lang)} <span aria-hidden="true">›</span>
      </button>
    </div>
  );

  return createPortal(node, document.body);
}
