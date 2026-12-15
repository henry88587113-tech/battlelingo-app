import { useEffect } from "react";
import { QrCode, X } from "lucide-react";

// ================================================================
// 관중 접속 QR — 작은 카드 + 화면 중앙 초대형 모달
// ----------------------------------------------------------------
//  중계 보드는 1920×1080 을 화면 크기에 맞춰 축소(transform scale)하므로
//  사이드바의 QR 이 순식간에 "개미코구멍"만 해져 휴대폰으로 찍을 수 없었다.
//  → 기본 카드부터 QR 을 112px 이상으로 키우고,
//    카드(또는 QR)를 누르면 보드 전체를 덮는 초대형 QR(560px)이 중앙에 뜬다.
//    ESC 키 · X 버튼 · 바깥(어두운 곳) 클릭으로 닫힌다.
//  같은 부품을 방탈출 보드(EscapeBroadcastBoard)와 일반 중계 사이드바가 함께 쓴다.
// ================================================================

export function qrImageUrl(siteUrl, size = 560) {
  if (!siteUrl) return "";
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=0&bgcolor=ffffff&color=050a1c&ecc=M&data=${encodeURIComponent(siteUrl)}`;
}

// 확대 QR 모달 — position:fixed 로 보드(1920×1080, transform 축소 랩퍼) 전체를 덮는다.
// 사이드바·패널의 overflow-hidden 에 잘리지 않고 항상 화면 중앙에 뜬다.
// (보드가 scale 로 줄어 있어도 중앙·비율이 그대로 유지된다.)
export default function AudienceQrModal({ open, onClose, siteUrl = "", code = "", label = "관중 참여 QR" }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape" || event.key === "Esc") {
        event.stopPropagation();
        onClose?.();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, onClose]);

  if (!open) return null;
  const src = qrImageUrl(siteUrl, 560);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onClick={onClose}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-[#04060f]/92 backdrop-blur-[3px]"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="bt-gold relative flex flex-col items-center gap-4 px-12 pb-8 pt-7 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)]"
      >
        <div className="pointer-events-none absolute inset-x-24 top-0 h-px bg-gradient-to-r from-transparent via-amber-100/70 to-transparent" />

        <button
          type="button"
          onClick={onClose}
          autoFocus
          aria-label="QR 크게 보기 닫기 (ESC)"
          className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full border border-amber-200/40 bg-black/40 text-amber-100 transition hover:border-amber-200/80 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex flex-col items-center gap-1">
          <p className="font-display text-[12px] uppercase tracking-[0.3em] text-amber-100/70">Join the audience</p>
          <p className="font-display text-[30px] font-black leading-none gold-text">{label}</p>
        </div>

        {src ? (
          <img
            src={src}
            alt="배틀링고 접속 QR 크게 보기"
            className="h-[560px] w-[560px] rounded-2xl border border-amber-200/40 bg-white p-5"
          />
        ) : (
          <span className="grid h-[560px] w-[560px] place-items-center rounded-2xl border border-amber-200/40 text-slate-500">
            <QrCode className="h-24 w-24" />
          </span>
        )}

        <div className="flex flex-col items-center gap-1.5">
          <p className="text-[19px] font-bold text-white">휴대폰 카메라로 QR을 찍으면 중계·참여 화면이 바로 열립니다</p>
          {siteUrl ? (
            <p className="max-w-[620px] truncate font-display text-[13px] tracking-[0.03em] text-amber-200/70">{siteUrl}</p>
          ) : null}
          <p className="font-display text-[12px] text-slate-500">
            {code ? `CODE ${code} · ` : ""}ESC 또는 바깥을 누르면 닫힙니다
          </p>
        </div>
      </div>
    </div>
  );
}
