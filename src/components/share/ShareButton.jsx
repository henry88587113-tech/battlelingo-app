import { useEffect, useRef, useState } from "react";
import { Check, Share2 } from "lucide-react";
import { toast } from "sonner";
import { shareBattleLink } from "@/lib/games";
import { appUrl } from "@/lib/basePath";
import { cn, getLang, translateUi } from "@/lib/utils";

// 2026-12-23: 정식 도메인(https://battlelingo.com/) 루트 배포 — 지금 주소 기준으로 공유한다.
export const SITE_URL = appUrl("/");
export const SITE_TITLE = "BATTLE LINGO · 배틀링고";

// 공유 문구는 한국어를 기본으로 두고, utils 사전(8개 언어)이 화면 언어에 맞춰 바꾼다.
export const INVITE_SHARE_TEXT = "친구와 함께 배틀링고에서 언어 배틀 한 판! 8개 종목 · 실시간 대전 · 한국어 월드컵";
export const MYPAGE_SHARE_TEXT = "배틀링고에서 나와 함께 언어 배틀해요! 8개 종목 · 실시간 대전";

// 공유 링크 복사 토스트의 고정 ID — 같은 ID로 다시 띄우면 sonner 가 새로 쌓지 않고 기존 토스트를 바꾼다.
const SHARE_COPIED_TOAST_ID = "bl-share-link-copied";

const TONES = {
  // 히어로·배너 위에 올리는 밝은 시안 버튼
  solid:
    "border-cyan-300/70 bg-gradient-to-r from-cyan-300 to-cyan-400 font-semibold text-[#04121a] shadow-[0_0_28px_-8px_rgba(34,211,238,0.95)] hover:from-cyan-200 hover:to-cyan-300",
  // 히어로 하단 컨트롤 바의 다른 버튼과 같은 톤
  hero: "border-white/25 bg-black/50 font-semibold text-white backdrop-blur-md hover:border-cyan-400/70 hover:bg-black/65 hover:shadow-[0_0_28px_-6px_rgba(34,211,238,0.85)]",
  // 패널 안에 놓는 조용한 버튼
  ghost:
    "border-white/15 bg-white/[0.06] font-semibold text-slate-100 hover:border-cyan-400/50 hover:bg-cyan-400/10 hover:text-cyan-100",
};

const SIZES = {
  sm: "px-3 py-1.5 text-[11px] gap-1.5 rounded-lg",
  md: "px-4 py-2.5 text-[13px] gap-2 rounded-xl",
  hero: "px-4 py-2.5 text-[13px] gap-2 rounded-xl",
};

/**
 * 공유하기 버튼 — 휴대폰은 기본 공유 시트(navigator.share),
 * PC·미지원 브라우저는 링크 복사 + "링크가 복사되었습니다" 토스트.
 */
export default function ShareButton({
  label = "공유하기",
  title = SITE_TITLE,
  text = INVITE_SHARE_TEXT,
  url = SITE_URL,
  tone = "solid",
  size = "md",
  className = "",
  iconOnly = false,
  dataTestId,
  onShared,
}) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const share = async () => {
    if (busy) return;
    setBusy(true);
    const lang = getLang();
    const result = await shareBattleLink({
      title,
      text: translateUi(text, lang),
      url,
    });
    setBusy(false);
    if (result.status === "copied") {
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2200);
      // 고정 ID — 공유하기를 연달아 눌러도 토스트가 겹쳐 쌓이지 않고 하나만 새로 고쳐 보인다(2026-12-19).
      toast.success(translateUi("링크가 복사되었습니다", lang), {
        id: SHARE_COPIED_TOAST_ID,
        description: translateUi("붙여넣기만 하면 공유됩니다.", lang),
      });
      if (onShared) onShared(result);
      return;
    }
    if (result.status === "failed") {
      toast.error(translateUi("공유하지 못했어요.", lang), {
        description: translateUi("주소창의 주소를 복사해 친구에게 보내 주세요.", lang),
      });
      if (onShared) onShared(result);
      return;
    }
    if (onShared) onShared(result);
  };

  return (
    <button
      type="button"
      onClick={share}
      data-testid={dataTestId}
      aria-label={label}
      title={label}
      className={cn(
        "group inline-flex shrink-0 items-center justify-center border transition",
        TONES[tone] || TONES.solid,
        SIZES[size] || SIZES.md,
        iconOnly && "px-2.5",
        className,
      )}
    >
      {copied ? (
        <Check className="h-4 w-4 transition" aria-hidden="true" />
      ) : (
        <Share2 className="h-4 w-4 transition" aria-hidden="true" />
      )}
      {iconOnly ? null : <span className="whitespace-nowrap">{label}</span>}
    </button>
  );
}
