import { useEffect, useState } from "react";
import { BellRing, Loader2 } from "lucide-react";
import { disablePush, enablePush, pushEnabled, pushSupported, showTestNotification } from "@/lib/push";

/**
 * 공지 드롭다운 하단의 웹 푸시 스위치.
 * 알림 권한 → 서비스워커 등록 → (가능하면) FCM 토큰 저장까지 한 번에 처리한다.
 */
export default function PushToggle() {
  const [supported, setSupported] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    setSupported(pushSupported());
    setEnabled(pushEnabled());
  }, []);

  if (!supported) {
    return <p className="px-3.5 py-2.5 text-[10px] text-slate-500">이 브라우저는 알림을 지원하지 않습니다.</p>;
  }

  const toggle = async () => {
    setBusy(true);
    setNote("");
    try {
      if (enabled) {
        await disablePush();
        setEnabled(false);
        setNote("알림을 껐습니다.");
      } else {
        const result = await enablePush();
        setEnabled(true);
        setNote(result.fcm ? "FCM 구독까지 등록했습니다." : "이 기기에서 알림을 받습니다.");
      }
    } catch (error) {
      setNote(error?.message || "알림 설정에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    setNote("");
    try {
      await showTestNotification();
      setNote("테스트 알림을 보냈습니다.");
    } catch (error) {
      setNote(error?.message || "테스트 알림을 보내지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border-t border-white/10 bg-white/[0.02] px-3.5 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-200">
          <BellRing className="h-3.5 w-3.5 text-cyan-300" /> 게임 시작·공지 푸시
        </span>
        <button
          type="button"
          onClick={toggle}
          disabled={busy}
          className={`rounded-full px-2.5 py-1 font-display text-[10px] font-bold transition ${
            enabled ? "bg-cyan-400 text-[#04101a] hover:bg-cyan-300" : "border border-white/15 text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200"
          }`}
        >
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : enabled ? "켜짐" : "켜기"}
        </button>
      </div>
      <div className="mt-1 flex items-center justify-between gap-2">
        <span className="text-[10px] text-slate-500">{note || "새 공지와 경기 시작 전에 알려 드립니다."}</span>
        <button
          type="button"
          onClick={test}
          disabled={busy || !enabled}
          className="shrink-0 text-[10px] font-medium text-cyan-300 transition hover:text-cyan-200 disabled:text-slate-600"
        >
          테스트 발송
        </button>
      </div>
    </div>
  );
}
