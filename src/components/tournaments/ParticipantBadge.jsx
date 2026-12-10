import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Download, IdCard, Loader2 } from "lucide-react";
import { BADGE_H, BADGE_W, boldRatioFor, drawBadge } from "@/components/tournaments/badge-draw";

// 참가 등록증 — 브라우저에서 캔버스로 그려 PNG 로 저장한다(서버 이미지 라이브러리 불필요).
// 디자인은 대표님이 주신 레퍼런스(보라·오렌지 출입증) 그대로: 웨이브 헤더 + 농구 골대 + 사진 + 이름/소속 + PARTICIPANT + QR.
async function waitForFonts(sample) {
  if (typeof document === "undefined" || !document.fonts) return;
  const hangul = `가나다라마바사아자차카타파하 ${sample || ""}`;
  const timeout = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load("italic 900 72px 'Chakra Petch'", "BATTLE LINGO PARTICIPANT"),
        document.fonts.load("900 72px 'Chakra Petch'", "BATTLE LINGO"),
        document.fonts.load("900 64px 'Noto Sans KR'", hangul),
        document.fonts.load("700 24px 'Noto Sans KR'", hangul),
        document.fonts.load("800 42px 'Noto Sans KR'", hangul),
      ]).catch(() => {}),
      timeout(2500),
    ]);
    await Promise.race([document.fonts.ready, timeout(1000)]);
  } catch {
    /* 폰트가 없으면 기본 글꼴로 그린다 */
  }
}

async function verifyQr(badge) {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://battlelingo.com";
  const verifyUrl = `${origin}/verify/${encodeURIComponent(badge?.number || "")}`;
  try {
    return await QRCode.toDataURL(verifyUrl, {
      margin: 1,
      width: 620,
      errorCorrectionLevel: "M",
      color: { dark: "#0b1020", light: "#ffffff" },
    });
  } catch {
    return "";
  }
}

export default function ParticipantBadge({ badge, compact = false }) {
  const canvasRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    const canvas = canvasRef.current;
    if (!canvas || !badge) return undefined;
    setReady(false);
    (async () => {
      const qrUrl = await verifyQr(badge);
      if (!alive) return;
      await drawBadge(canvas, badge, qrUrl); // 1차: 바로 보여 준다
      await waitForFonts(`${badge?.name || ""} ${badge?.team || ""} ${badge?.tournament?.name || ""}`);
      if (!alive) return;
      // 이 기기의 한글 글꼴이 굵은 자체를 그리는지 보고 두께를 보정한다.
      const { hasBold } = boldRatioFor();
      await drawBadge(canvas, badge, qrUrl, { boldRatio: hasBold ? 0.012 : 0.05 }); // 2차: 최종본
    })()
      .then(() => alive && setReady(true))
      .catch(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, [badge]);

  const download = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setBusy(true);
    try {
      await new Promise((resolve) => {
        canvas.toBlob((blob) => {
          if (!blob) return resolve();
          const link = document.createElement("a");
          const safeName = String(badge?.name || "participant").replace(/[\\/:*?"<>|]/g, "").trim() || "participant";
          link.href = URL.createObjectURL(blob);
          link.download = `${badge?.number || "BL"}_${safeName}.png`;
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(link.href), 4000);
          resolve();
        }, "image/png");
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="relative overflow-hidden rounded-xl border border-white/10 bg-black/30">
        <canvas ref={canvasRef} width={BADGE_W} height={BADGE_H} className="h-auto w-full" />
        {!ready && (
          <div className="absolute inset-0 grid place-items-center bg-black/40 text-slate-300">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        )}
      </div>
      {!compact && (
        <button
          type="button"
          onClick={download}
          disabled={!ready || busy}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-400/45 bg-cyan-400/15 px-4 py-2.5 font-display text-[12px] font-semibold text-cyan-100 transition hover:bg-cyan-400/25 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          등록증 PNG 다운로드
        </button>
      )}
      {compact && (
        <button
          type="button"
          onClick={download}
          disabled={!ready || busy}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-3 py-1.5 font-display text-[11px] font-semibold text-cyan-100 transition hover:bg-cyan-400/20 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <IdCard className="h-3.5 w-3.5" />}
          PNG
        </button>
      )}
    </div>
  );
}
