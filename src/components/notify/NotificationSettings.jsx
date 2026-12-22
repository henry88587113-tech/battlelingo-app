import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BellRing, BellOff, Loader2, Smartphone, Trophy } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import {
  LEAD_LABEL,
  LEAD_OPTIONS,
  disableNotifications,
  enableNotifications,
  getNotifyPrefs,
  getNotificationLog,
  logNotification,
  permissionState,
  registerThisDevice,
  showTestNotification,
  subscribeNotificationLog,
  subscribeNotifyPrefs,
  tournamentNotification,
  updateNotifyPrefs,
} from "@/lib/push";
import { cn, localeOf } from "@/lib/utils";
import { getTeamBoard } from "@/lib/team-fns";

const PERMISSION_TEXT = {
  granted: "이 기기에서 알림 허용됨",
  default: "알림 권한을 아직 허용하지 않았습니다",
  denied: "브라우저에서 알림이 차단됨",
  unsupported: "이 브라우저는 알림을 지원하지 않습니다",
};

/**
 * 알림 설정 — 공지 종(🔔) 드롭다운과 마이페이지가 같은 컴포넌트를 쓴다.
 * variant: "panel"(드롭다운 안, 좁음) | "card"(마이페이지, 넓음)
 */
export default function NotificationSettings({ variant = "panel", className = "" }) {
  const [prefs, setPrefs] = useState(() => getNotifyPrefs());
  const [permission, setPermission] = useState(() => permissionState());
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const [log, setLog] = useState(() => getNotificationLog());
  // 테스트 알림 미리보기의 대회 이름은 하드코딩하지 않고 지금 열린 대회에서 읽는다(읽기 전용).
  const [sampleTournament, setSampleTournament] = useState(null);

  useEffect(() => {
    let alive = true;
    getTeamBoard({ data: {} })
      .then((board) => {
        if (alive && board?.tournament?.name) {
          setSampleTournament({ id: board.tournament.id, name: board.tournament.name });
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => subscribeNotifyPrefs(setPrefs), []);
  useEffect(() => subscribeNotificationLog(setLog), []);
  useEffect(() => {
    const onFocus = () => setPermission(permissionState());
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  const card = variant === "card";

  const toggle = async (key, value) => {
    setBusy(key);
    setNote("");
    try {
      if (value) {
        let result = null;
        try {
          result = await enableNotifications();
        } catch (error) {
          // 브라우저가 권한을 막아도 사용자의 의도(켜기)는 기억해 두고,
          // 앱을 열어 둔 동안에는 화면 안 알림으로 대신 알려 준다.
          updateNotifyPrefs({ [key]: true });
          await registerThisDevice().catch(() => null);
          setPermission(permissionState());
          setNote(`${error?.message || "알림 권한을 받지 못했습니다."} 앱을 열어 둔 동안은 화면 안 알림으로 대신 알려 드립니다.`);
          return;
        }
        setPermission(permissionState());
        updateNotifyPrefs({ [key]: true });
        setNote(result.remote || result.fcm ? "알림을 켜고 이 기기를 구독 기기로 등록했습니다." : "이 기기에서 알림을 받습니다.");
      } else {
        updateNotifyPrefs({ [key]: false });
        const next = getNotifyPrefs();
        if (!next.notice && !next.tournament) await disableNotifications();
        setNote("알림을 껐습니다.");
      }
    } catch (error) {
      setPermission(permissionState());
      setNote(error?.message || "알림 설정에 실패했습니다.");
    } finally {
      setBusy("");
    }
  };

  const toggleLead = (lead) => {
    const current = prefs.leads || [];
    const has = current.includes(lead);
    const nextLeads = has ? current.filter((item) => item !== lead) : [...current, lead];
    if (!nextLeads.length) {
      setNote("대회 알림 시점은 하나 이상 골라야 합니다.");
      return;
    }
    updateNotifyPrefs({ leads: nextLeads });
    setNote("");
  };

  const test = async () => {
    setBusy("test");
    setNote("");
    let problem = "";
    try {
      if (permissionState() !== "granted") {
        try {
          await enableNotifications();
        } catch (error) {
          problem = error?.message || "알림 권한을 받지 못했습니다.";
        }
        setPermission(permissionState());
      }

      if (permissionState() === "granted") {
        const sample = await showTestNotification("tournament", sampleTournament);
        toast.success(sample.title, { description: sample.body });
        if (prefs.notice) {
          const notice = await showTestNotification("notice").catch(() => null);
          if (notice) toast(notice.title, { description: notice.body });
        }
        setNote("테스트 알림을 보냈습니다. 알림 센터에서 확인해 보세요.");
        logNotification({ kind: "test", title: sample.title, body: sample.body, url: sample.url });
      } else {
        // OS 알림이 막힌 환경: 앱 안 알림으로 어떻게 보이는지 미리 보여 준다.
        const preview = tournamentNotification(
          sampleTournament || { id: "test", name: "배틀링고 대회" },
          (prefs.leads || [10])[0],
        );
        toast(preview.title, { description: `${preview.body} (앱 안 알림 미리보기)` });
        logNotification({
          kind: "test",
          title: preview.title,
          body: `${preview.body} · 앱 안 미리보기`,
          url: preview.url,
        });
        setNote(`${problem} 지금은 앱 안 알림으로 미리 보여 드렸습니다.`);
      }
    } catch (error) {
      setPermission(permissionState());
      setNote(error?.message || "테스트 알림을 보내지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const rowClass = "flex items-center justify-between gap-3";
  const switchClass =
    "border border-white/10 data-[state=checked]:bg-cyan-400 data-[state=unchecked]:bg-white/20";

  return (
    <div className={cn(card ? "panel p-4" : "border-t border-white/10 bg-white/[0.02] px-3.5 py-3", className)}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className={cn("flex items-center gap-1.5 font-semibold text-slate-100", card ? "text-sm" : "text-[11px]")}>
            <BellRing className="h-3.5 w-3.5 text-cyan-300" /> 알림 설정
          </p>
          <p className="mt-0.5 text-[10px] text-slate-500">{PERMISSION_TEXT[permission]}</p>
        </div>
        {permission === "granted" ? (
          <span className="shrink-0 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 font-display text-[9px] font-bold text-emerald-200">
            ON
          </span>
        ) : prefs.notice || prefs.tournament ? (
          <span className="shrink-0 rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 font-display text-[9px] font-bold text-amber-200">
            앱 내 알림
          </span>
        ) : (
          <span className="shrink-0 rounded-full border border-white/15 px-2 py-0.5 font-display text-[9px] font-bold text-slate-400">
            OFF
          </span>
        )}
      </div>

      {/* 새 공지사항 */}
      <div className={cn(rowClass, "mt-3 rounded-lg border border-white/10 bg-black/20 px-2.5 py-2")}>
        <span className="min-w-0">
          <span className="block text-[11.5px] font-medium text-slate-200">새 공지사항 알림</span>
          <span className="block text-[10px] text-slate-500">관리자가 공지를 올리면 바로 알려 드립니다.</span>
        </span>
        <Switch
          checked={Boolean(prefs.notice)}
          onCheckedChange={(value) => toggle("notice", value)}
          disabled={busy === "notice" || permission === "unsupported"}
          aria-label="새 공지사항 알림"
          className={switchClass}
        />
      </div>

      {/* 대회 시작 시간 */}
      <div className="mt-2 rounded-lg border border-white/10 bg-black/20 px-2.5 py-2">
        <div className={rowClass}>
          <span className="min-w-0">
            <span className="flex items-center gap-1 text-[11.5px] font-medium text-slate-200">
              <Trophy className="h-3 w-3 text-amber-300" /> 대회 시작 시간 알림
            </span>
            <span className="block text-[10px] text-slate-500">대회가 시작되기 전에 미리 알려 드립니다.</span>
          </span>
          <Switch
            checked={Boolean(prefs.tournament)}
            onCheckedChange={(value) => toggle("tournament", value)}
            disabled={busy === "tournament" || permission === "unsupported"}
            aria-label="대회 시작 시간 알림"
            className={switchClass}
          />
        </div>
        <div className={cn("mt-2 grid grid-cols-3 gap-1", !prefs.tournament && "opacity-50")}>
          {LEAD_OPTIONS.map((option) => {
            const active = (prefs.leads || []).includes(option.value);
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => toggleLead(option.value)}
                aria-pressed={active}
                className={cn(
                  "rounded-md border px-1.5 py-1.5 font-display text-[10px] font-semibold transition",
                  active
                    ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-100"
                    : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-cyan-400/30 hover:text-slate-200",
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={test}
        disabled={Boolean(busy) || permission === "unsupported"}
        className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-2 font-display text-[11px] font-bold text-[#04101a] transition hover:bg-cyan-300 disabled:bg-white/10 disabled:text-slate-500"
      >
        {busy === "test" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Smartphone className="h-3.5 w-3.5" />}
        지금 테스트 알림 울리기
      </button>

      {note && (
        <p className="mt-2 flex items-start gap-1 text-[10px] leading-relaxed text-cyan-200">
          <BellOff className="mt-0.5 hidden h-3 w-3 shrink-0" />
          {note}
        </p>
      )}

      <p className="mt-2 text-[9.5px] leading-relaxed text-slate-500">
        {prefs.tournament && (prefs.leads || []).length
          ? `대회는 ${(prefs.leads || []).map((lead) => LEAD_LABEL(lead)).join(" · ")}에 알려 드립니다. `
          : ""}
        앱을 완전히 종료해도 알림이 오도록 이 기기를 원격 푸시에 등록합니다. (0원 웹 푸시 서버 · 크롬·엣지·홈 화면에 설치한 앱)
      </p>

      {log.length > 0 && (
        <div className="mt-2 rounded-lg border border-white/10 bg-black/20">
          <p className="border-b border-white/10 px-2.5 py-1 font-display text-[9px] uppercase tracking-[0.14em] text-slate-500">
            최근 알림
          </p>
          <ul className="divide-y divide-white/5">
            {log.slice(0, card ? 5 : 2).map((row) => (
              <li key={`${row.at}-${row.title}`} className="flex items-center gap-2 px-2.5 py-1 text-[10px]">
                <span className="shrink-0 tabular-nums text-slate-500">
                  {new Date(row.at).toLocaleTimeString(localeOf(), {
                    timeZone: "Asia/Seoul",
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                  })}
                </span>
                <span className="min-w-0 flex-1 truncate text-slate-300">{row.title}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
