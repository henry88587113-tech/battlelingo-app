import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Share, Smartphone, X } from "lucide-react";
import { useInstallPrompt } from "@/hooks/useInstallPrompt";

const STEPS = [
  {
    key: "android",
    icon: Smartphone,
    title: "안드로이드 크롬",
    body: "우측 상단 ⋮ → 앱 설치 / 홈 화면에 추가",
  },
  {
    key: "ios",
    icon: Share,
    title: "아이폰 사파리",
    body: "하단 공유(□↑) → 홈 화면에 추가",
  },
  {
    key: "desktop",
    icon: Download,
    title: "PC 크롬 · 엣지",
    body: "주소창 오른쪽 설치 아이콘",
  },
];

// Rendered once at the layout root and portaled to <body>, so closing a drawer
// never unmounts it and it always sits above the drawer (z-40) and header (z-30).
export default function InstallGuideDialog({ open, onClose }) {
  const { ios } = useInstallPrompt();
  const [mounted, setMounted] = useState(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    setMounted(true);
  }, []);

  // Only scroll lock and ESC, keyed on `open` alone: no setState and no notify here.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event) => {
      if (event.key === "Escape") closeRef.current?.();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!mounted || !open) return null;

  const steps = ios ? [STEPS[1], STEPS[0], STEPS[2]] : STEPS;

  return createPortal(
    <div translate="no" className="notranslate fixed inset-0 z-[200] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="설치 안내 닫기"
        onClick={onClose}
        className="absolute inset-0 bg-[#05091a]/80 backdrop-blur-sm"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-guide-title"
        className="relative z-[201] w-full max-w-md rounded-2xl border border-cyan-400/25 bg-[#070d22] p-5 text-slate-100 shadow-[0_0_70px_-12px_rgba(34,211,238,0.5)]"
      >
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="eyebrow text-[9px]">Install</p>
            <h2 id="install-guide-title" className="mt-1 font-display text-lg font-bold text-white">
              앱 설치
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              배틀링고를 홈 화면에 추가하면 주소창 없이 전체 화면으로 실행됩니다.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 text-slate-400 transition hover:border-cyan-400/40 hover:text-cyan-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-2.5">
          {steps.map((step) => (
            <div
              key={step.key}
              className="flex gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3"
            >
              <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-cyan-400/15 text-cyan-300">
                <step.icon className="h-3.5 w-3.5" />
              </span>
              <div className="leading-relaxed">
                <p className="text-xs font-semibold text-slate-100">{step.title}</p>
                <p className="text-[12px] text-slate-400">{step.body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}