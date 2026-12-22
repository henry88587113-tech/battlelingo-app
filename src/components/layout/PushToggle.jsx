import { useEffect, useState } from "react";
import { BellRing, Loader2 } from "lucide-react";
import {
  disableNotifications,
  enableNotifications,
  getNotifyPrefs,
  notificationsOn,
  notificationsSupported,
  showTestNotification,
  subscribeNotifyPrefs,
  updateNotifyPrefs,
} from "@/lib/push";
import { translateUi, useLang } from "@/lib/utils";

/**
 * 웹 푸시 스위치 (마이페이지 · 공지사항 화면에 바로 보이게 마운트).
 * 2026-12-22: lib/push.js 의 실제 API(notificationsSupported / enableNotifications /
 * updateNotifyPrefs …)에 맞춰 다시 연결했다 — 예전에는 없는 export 를 import 해 빌드가 깨졌었다.
 */
export default function PushToggle() {
  const [lang] = useLang();
  const t = (text) => translateUi(text, lang);
  const [supported, setSupported] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    setSupported(notificationsSupported());
    setEnabled(notificationsOn());
    return subscribeNotifyPrefs(() => setEnabled(notificationsOn()));
  }, []);

  if (!supported) {
    return <p className="px-3.5 py-2.5 text-[10px] text-slate-500">{t("이 브라우저는 알림을 지원하지 않습니다.")}</p>;
  }

  const toggle = async () => {
    setBusy(true);
    setNote("");
    try {
      if (enabled) {
        updateNotifyPrefs({ notice: false, tournament: false });
        await disableNotifications().catch(() => {});
        setEnabled(false);
        setNote(t("알림을 껐습니다."));
      } else {
        let result = null;
        try {
          result = await enableNotifications();
        } catch (error) {
          // 브라우저 권한이 막혀도 사용자의 의도(켜기)는 기억해 두고, 앱을 열어 둔 동안은
          // 화면 안 알림으로 대신 알려 준다(NotificationSettings 와 같은 동작).
          updateNotifyPrefs({ notice: true, tournament: true });
          setEnabled(true);
          setNote(error?.message || t("알림 설정에 실패했습니다."));
          return;
        }
        updateNotifyPrefs({ notice: true, tournament: true });
        setEnabled(true);
        setNote(result?.remote || result?.fcm ? t("앱을 꺼도 오는 원격 푸시까지 등록했습니다.") : t("이 기기에서 알림을 받습니다."));
      }
    } catch (error) {
      setNote(error?.message || t("알림 설정에 실패했습니다."));
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    setNote("");
    try {
      await showTestNotification("tournament");
      setNote(t("테스트 알림을 보냈습니다."));
    } catch (error) {
      setNote(error?.message || t("테스트 알림을 보내지 못했습니다."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border-t border-white/10 bg-white/[0.02] px-3.5 py-2.5" data-testid="push-toggle">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-200">
          <BellRing className="h-3.5 w-3.5 text-cyan-300" /> {t("게임 시작·공지 푸시")}
        </span>
        <button
          type="button"
          onClick={toggle}
          disabled={busy}
          data-testid="btn-push-toggle"
          data-enabled={enabled ? "1" : "0"}
          aria-pressed={enabled}
          className={`rounded-full px-2.5 py-1 font-display text-[10px] font-bold transition ${
            enabled ? "bg-cyan-400 text-[#04101a] hover:bg-cyan-300" : "border border-white/15 text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200"
          }`}
        >
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : enabled ? t("켜짐") : t("켜기")}
        </button>
      </div>
      <div className="mt-1 flex items-center justify-between gap-2">
        <span className="text-[10px] text-slate-500">{note || t("새 공지와 경기 시작 전에 알려 드립니다. 앱을 꺼도 도착합니다.")}</span>
        <button
          type="button"
          onClick={test}
          disabled={busy || !enabled}
          data-testid="btn-push-test"
          className="shrink-0 text-[10px] font-medium text-cyan-300 transition hover:text-cyan-200 disabled:text-slate-600"
        >
          {t("테스트 발송")}
        </button>
      </div>
    </div>
  );
}
