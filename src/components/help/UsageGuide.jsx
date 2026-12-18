/**
 * UsageGuide.jsx — [❓ 사용법] 버튼 + 화면별 안내 팝업 (배틀링고)
 *
 *  · 버튼을 누르면 지금 화면에 맞는 3~5단계 순서가 큰 글씨로 뜬다.
 *  · 아래 [📋 문구 복사]를 누르면 학생·참가자에게 카톡으로 그대로 보낼 안내문이 복사된다.
 *  · 안내 내용은 src/lib/usageGuides.js 한 곳에 모아 둔다(화면별 3~5단계 + 카톡 문구).
 *  · 자동 번역이 안내문을 건드려 글자가 깨지지 않도록 translate="no" · data-no-i18n 을 붙인다.
 *
 * 쓰는 법
 *   import UsageGuideButton from "@/components/help/UsageGuide";
 *   <UsageGuideButton guideId="teacher-bank" />                 // 화면 위쪽
 *   <UsageGuideButton guideId={guideIdForPath(pathname)} />     // 지금 화면에 맞춰
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { guideById, guideKakaoText } from "@/lib/usageGuides";

const PALETTES = {
  dark: {
    buttonBorder: "rgba(34, 211, 238, 0.45)",
    buttonBg: "rgba(34, 211, 238, 0.12)",
    buttonText: "#a5f3fc",
    layer: "rgba(2, 6, 23, 0.66)",
    panelBg: "#0a1128",
    panelBorder: "rgba(255, 255, 255, 0.14)",
    title: "#ffffff",
    text: "#c7d2e3",
    muted: "#8ea0bb",
    soft: "rgba(255, 255, 255, 0.05)",
    softBorder: "rgba(255, 255, 255, 0.10)",
    stepBg: "rgba(34, 211, 238, 0.16)",
    stepText: "#67e8f9",
    kakaoBg: "rgba(250, 204, 21, 0.10)",
    kakaoBorder: "rgba(250, 204, 21, 0.42)",
    kakaoText: "#fde68a",
    tipBg: "rgba(52, 211, 153, 0.10)",
    tipBorder: "rgba(52, 211, 153, 0.35)",
    tipText: "#a7f3d0",
    accent: "#22d3ee",
    accentText: "#04101a",
    closeBg: "#0b1220",
    closeBorder: "rgba(255, 255, 255, 0.6)",
    closeText: "#ffffff",
  },
  light: {
    buttonBorder: "#bfd3ea",
    buttonBg: "#eaf2fb",
    buttonText: "#0f2f4d",
    layer: "rgba(15, 23, 42, 0.45)",
    panelBg: "#ffffff",
    panelBorder: "#dbe4f0",
    title: "#0f2f4d",
    text: "#334155",
    muted: "#64748b",
    soft: "#f4f7fb",
    softBorder: "#e2e8f0",
    stepBg: "#e6f4ff",
    stepText: "#0b63b8",
    kakaoBg: "#fffbe6",
    kakaoBorder: "#f6d365",
    kakaoText: "#8a6d00",
    tipBg: "#ecfdf5",
    tipBorder: "#a7f3d0",
    tipText: "#047857",
    accent: "#0f2f4d",
    accentText: "#ffffff",
    closeBg: "#eaf2fb",
    closeBorder: "#cbd5e1",
    closeText: "#0f2f4d",
  },
};

/** 클립보드 복사 — https 가 아니거나 권한이 없어도 되도록 예비 방법까지 쓴다. */
export function copyText(text) {
  const value = String(text ?? "");
  const fallback = () => {
    try {
      const area = document.createElement("textarea");
      area.value = value;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.top = "0";
      area.style.left = "0";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.focus();
      area.select();
      const ok = typeof document.execCommand === "function" ? document.execCommand("copy") : false;
      area.remove();
      return Boolean(ok);
    } catch {
      return false;
    }
  };
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    return navigator.clipboard
      .writeText(value)
      .then(() => true)
      .catch(() => fallback());
  }
  return Promise.resolve(fallback());
}

function StepRow({ index, text, palette }) {
  return (
    <li style={{ display: "flex", gap: 10, alignItems: "flex-start", listStyle: "none" }}>
      <span
        aria-hidden="true"
        style={{
          flexShrink: 0,
          width: 22,
          height: 22,
          marginTop: 1,
          borderRadius: 999,
          background: palette.stepBg,
          color: palette.stepText,
          fontSize: 11,
          fontWeight: 900,
          display: "grid",
          placeItems: "center",
        }}
      >
        {index + 1}
      </span>
      <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, lineHeight: 1.62, color: palette.text, wordBreak: "keep-all" }}>
        {String(text).replace(/^[①-⑩]\s*/, "")}
      </span>
    </li>
  );
}

export function UsageGuideDialog({ guide, vars = {}, theme = "dark", onClose }) {
  const palette = PALETTES[theme] || PALETTES.dark;
  const titleId = useId();
  const closeRef = useRef(null);
  const [copied, setCopied] = useState("");
  const [copyFailed, setCopyFailed] = useState(false);

  const steps = Array.isArray(guide?.steps) ? guide.steps : [];
  const kakao = useMemo(() => guideKakaoText(guide, vars), [guide, vars]);

  const close = useCallback(() => onClose?.(), [onClose]);

  // Esc 로 닫기 + 뒤 화면 스크롤 잠금
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    const prevPadRight = document.body.style.paddingRight;
    // 스크롤바가 사라지며 배경 화면이 가로로 밀려 잘리던 문제 — 그 폭만큼 오른쪽 여백을 채운다.
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`;
    closeRef.current?.focus?.();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
      document.body.style.paddingRight = prevPadRight;
    };
  }, [close]);

  const onCopy = async () => {
    if (!kakao) return;
    const ok = await copyText(kakao);
    setCopyFailed(!ok);
    setCopied(ok ? "복사됨" : "");
    if (ok) window.setTimeout(() => setCopied(""), 1800);
  };

  // 카드 안(.panel 은 backdrop-filter 를 쓴다)에 그리면 position:fixed 가 카드에 갇혀
  // 잘리므로, 팝업은 항상 document.body 에 붙인다.
  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-testid="usage-guide-dialog"
      data-no-i18n
      translate="no"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 2147483000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "14px",
        background: palette.layer,
        backdropFilter: "blur(3px)",
        WebkitBackdropFilter: "blur(3px)",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 560,
          maxHeight: "88vh",
          overflowY: "auto",
          borderRadius: 20,
          background: palette.panelBg,
          border: `1px solid ${palette.panelBorder}`,
          boxShadow: "0 24px 70px rgba(0, 0, 0, 0.45)",
          padding: "16px 16px 14px",
          color: palette.text,
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
          <span aria-hidden="true" style={{ fontSize: 24, lineHeight: "28px" }}>
            {guide?.emoji || "❓"}
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 10, fontWeight: 800, letterSpacing: "0.14em", textTransform: "uppercase", color: palette.muted }}>
              사용법 · {guide?.eyebrow || "안내"}
            </p>
            <h2 id={titleId} style={{ margin: "3px 0 0", fontSize: 18, fontWeight: 900, lineHeight: 1.35, color: palette.title, wordBreak: "keep-all" }}>
              {guide?.title || "사용법"}
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={close}
            aria-label="사용법 닫기"
            data-testid="usage-guide-close"
            style={{
              flexShrink: 0,
              width: 34,
              height: 34,
              borderRadius: 10,
              border: `1px solid ${palette.closeBorder}`,
              background: palette.closeBg,
              color: palette.closeText,
              fontSize: 16,
              fontWeight: 800,
              lineHeight: 1,
              display: "inline-grid",
              placeItems: "center",
              cursor: "pointer",
            }}
          >
            ✕
          </button>
        </div>

        {guide?.intro ? (
          <p style={{ margin: "10px 0 0", fontSize: 12.5, lineHeight: 1.6, color: palette.muted, wordBreak: "keep-all" }}>{guide.intro}</p>
        ) : null}

        <ol style={{ margin: "12px 0 0", padding: 0, display: "flex", flexDirection: "column", gap: 9 }}>
          {steps.map((step, index) => (
            <StepRow key={index} index={index} text={step} palette={palette} />
          ))}
        </ol>

        {guide?.tip ? (
          <p
            style={{
              margin: "12px 0 0",
              borderRadius: 12,
              border: `1px solid ${palette.tipBorder}`,
              background: palette.tipBg,
              color: palette.tipText,
              padding: "9px 11px",
              fontSize: 12,
              lineHeight: 1.55,
              wordBreak: "keep-all",
            }}
          >
            💡 {guide.tip}
          </p>
        ) : null}

        {kakao ? (
          <div style={{ marginTop: 14 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
              <p style={{ margin: 0, fontSize: 11, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: palette.kakaoText }}>
                📋 카톡으로 보낼 안내문
              </p>
              <button
                type="button"
                onClick={onCopy}
                data-testid="usage-guide-copy"
                style={{
                  flexShrink: 0,
                  borderRadius: 10,
                  border: `1px solid ${palette.kakaoBorder}`,
                  background: copied ? palette.tipBg : palette.kakaoBg,
                  color: copied ? palette.tipText : palette.kakaoText,
                  padding: "6px 10px",
                  fontSize: 11.5,
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                {copied ? "✓ 복사됨" : "문구 복사"}
              </button>
            </div>
            <pre
              data-testid="usage-guide-kakao"
              style={{
                margin: 0,
                maxHeight: 190,
                overflow: "auto",
                borderRadius: 12,
                border: `1px solid ${palette.softBorder}`,
                background: palette.soft,
                color: palette.text,
                padding: "10px 12px",
                fontSize: 11.5,
                lineHeight: 1.6,
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                userSelect: "text",
                WebkitUserSelect: "text",
              }}
            >
              {kakao}
            </pre>
            {copyFailed ? (
              <p style={{ margin: "6px 0 0", fontSize: 11, color: palette.kakaoText }}>
                자동 복사가 막혔습니다. 위 글자를 길게 눌러 복사해 주세요.
              </p>
            ) : null}
            {kakao.includes("○○○○○○") ? (
              <p style={{ margin: "6px 0 0", fontSize: 10.5, color: palette.muted }}>
                ○ 자리에 6자리 코드가 들어 있습니다. 우리 세트 코드로 바꿔 보내면 됩니다.
              </p>
            ) : null}
          </div>
        ) : null}

        <p style={{ margin: "14px 0 0", fontSize: 10.5, color: palette.muted, lineHeight: 1.5 }}>
          이 안내는 화면마다 다릅니다. 다른 화면에서는 그 화면의 [❓ 사용법]을 눌러 주세요.
        </p>
      </div>
    </div>,
    document.body,
  );
}

export default function UsageGuideButton({
  guideId = "home",
  vars = {},
  theme = "dark",
  label = "사용법",
  showLabel = true,
  className = "",
  style,
  testId,
  title,
}) {
  const palette = PALETTES[theme] || PALETTES.dark;
  const [open, setOpen] = useState(false);
  const guide = useMemo(() => guideById(guideId), [guideId]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-testid={testId || "usage-guide-open"}
        data-guide={guide.id}
        aria-haspopup="dialog"
        aria-label={title || `${guide.title} 사용법 보기`}
        title={title || `${guide.title} 사용법`}
        className={className}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 5,
          borderRadius: 999,
          border: `1px solid ${palette.buttonBorder}`,
          background: palette.buttonBg,
          color: palette.buttonText,
          padding: showLabel ? "6px 11px" : "6px 9px",
          fontSize: 12,
          fontWeight: 800,
          lineHeight: 1.2,
          whiteSpace: "nowrap",
          cursor: "pointer",
          ...style,
        }}
      >
        <span aria-hidden="true" style={{ fontSize: 12 }}>
          ❓
        </span>
        {showLabel ? <span>{label}</span> : null}
      </button>
      {open ? <UsageGuideDialog guide={guide} vars={vars} theme={theme} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
