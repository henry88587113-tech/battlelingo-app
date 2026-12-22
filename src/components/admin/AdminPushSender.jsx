import { useCallback, useEffect, useState } from "react";
import { BellRing, Loader2, Radio, Send, Smartphone, Trophy } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { appPath } from "@/lib/basePath";
import { PUSH_ADMIN_SECRET_STORAGE, listRemotePushSubscriptions, sendRemotePush } from "@/lib/push";
import { cn, localeOf } from "@/lib/utils";

function readAdminSecret() {
  try {
    return localStorage.getItem(PUSH_ADMIN_SECRET_STORAGE) || "";
  } catch {
    return "";
  }
}
function writeAdminSecret(value) {
  try {
    if (value) localStorage.setItem(PUSH_ADMIN_SECRET_STORAGE, value);
    else localStorage.removeItem(PUSH_ADMIN_SECRET_STORAGE);
  } catch {
    /* noop */
  }
}

const KINDS = [
  { id: "notice", label: "공지", icon: BellRing },
  { id: "tournament", label: "대회", icon: Trophy },
  { id: "custom", label: "자유", icon: Radio },
];

const stamp = (value) => {
  const at = Date.parse(value || "");
  if (!Number.isFinite(at)) return "—";
  return new Date(at).toLocaleString(localeOf(), {
    timeZone: "Asia/Seoul",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
};

function initialForm(tournament) {
  if (tournament?.id) {
    return {
      kind: "tournament",
      title: `🏆 ${tournament.name || "대회"} 시작 안내`,
      body: "곧 대회가 시작됩니다. 참가 준비와 입장 시간을 확인해 주세요.",
      url: `/tournaments/${tournament.id}`,
      publishNotice: false,
    };
  }
  return { kind: "notice", title: "", body: "", url: "/announcements", publishNotice: true };
}

/**
 * 관리자 발송 — 공지사항 관리·컨트롤 타워에서 쓴다.
 *  1) `PushBroadcast` 에 기록을 남기면, 앱을 열어 둔 구독 기기가 구독(onSnapshot)으로 즉시 OS 알림을 띄운다.
 *  2) Firestore `fcm_tokens` 의 원격 웹 푸시 구독들로 0원 발송 서버(younggo-voice-api /api/push)에
 *     POST → 앱을 완전히 꺼 둔 기기에도 도착한다. 발송 비밀키는 운영진이 이 화면에서 한 번 입력하고
 *     그 기기의 localStorage 에만 저장한다(공개 번들·코드에 없음).
 */
export default function AdminPushSender({ tournament = null, className = "", onSent }) {
  const { user } = useAuth();
  const [devices, setDevices] = useState(null);
  const [remoteCount, setRemoteCount] = useState(null);
  const [secret, setSecret] = useState(() => readAdminSecret());
  const [recent, setRecent] = useState([]);
  const [form, setForm] = useState(() => initialForm(tournament));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const loadMeta = useCallback(async () => {
    const [rows, page] = await Promise.all([
      listRemotePushSubscriptions(),
      base44.entities.PushBroadcast.list({ sort: "-sent_at", limit: 5 }).catch(() => ({ items: [] })),
    ]);
    setRemoteCount(rows.length);
    // fcm_tokens 에 남은 전체 기기 수(원격 구독이 아직 없는 로컬 기기 포함)
    const all = await base44.entities.fcm_tokens.list({ sort: "-updated_at", limit: 500 }).catch(() => []);
    setDevices((Array.isArray(all) ? all : all?.items || []).length);
    setRecent(page.items || []);
  }, []);

  useEffect(() => {
    loadMeta();
    let stop = () => {};
    let stopTokens = () => {};
    try {
      stop = base44.entities.PushBroadcast.subscribe(() => loadMeta());
    } catch {
      stop = () => {};
    }
    try {
      stopTokens = base44.entities.fcm_tokens.subscribe(() => loadMeta());
    } catch {
      stopTokens = () => {};
    }
    return () => {
      try {
        stop?.();
      } catch {
        /* noop */
      }
      try {
        stopTokens?.();
      } catch {
        /* noop */
      }
    };
  }, [loadMeta]);

  useEffect(() => {
    setForm(initialForm(tournament));
  }, [tournament?.id, tournament?.name]);

  const send = async (override = null) => {
    const payload = override || form;
    const title = payload.title.trim();
    const body = payload.body.trim();
    if (!title) {
      setError("제목을 입력해 주세요.");
      return;
    }
    setBusy(true);
    setError("");
    setNote("");
    try {
      let announcement = null;
      if (payload.kind === "notice" && payload.publishNotice) {
        announcement = await base44.entities.Announcement.create({
          title,
          body,
          category: "notice",
          pinned: false,
          author: user?.full_name || user?.email || "관리자",
          published_at: new Date().toISOString(),
        });
      }
      const record = await base44.entities.PushBroadcast.create({
        title,
        body,
        kind: payload.kind,
        url: payload.url.trim() || "/",
        sent_by: user?.email || "admin",
        sent_at: new Date().toISOString(),
        devices: devices || 0,
        announcement_id: announcement?.id || null,
        audience: "web-subscribers",
      });

      // 앱을 완전히 꺼 둔 기기에도 도착하는 원격 웹 푸시(VAPID · 0원 발송 서버)
      let remote = null;
      let remoteError = "";
      try {
        remote = await sendRemotePush({
          title,
          body,
          url: payload.url.trim() || "/",
          tag: `bl-broadcast-${record?.id || Date.now()}`,
          data: { kind: "broadcast", id: record?.id || "", url: payload.url.trim() || "/" },
          secret,
        });
      } catch (err) {
        remoteError = err?.message || "원격 푸시 발송 실패";
      }
      if (record?.id && remote) {
        try {
          await base44.entities.PushBroadcast.update(record.id, {
            transport: "webpush",
            remote_total: remote.total,
            remote_sent: remote.sent,
            remote_failed: remote.failed,
            remote_expired: remote.expired,
            remote_cleaned: remote.cleaned || 0,
            remote_ok: Boolean(remote.ok),
          });
        } catch {
          /* 발송 기록 보강 실패는 발송 결과와 무관하다 */
        }
      }

      let remoteText = "";
      if (remoteError) {
        remoteText = ` · 원격 푸시 실패: ${remoteError}`;
      } else if (remote) {
        remoteText =
          remote.total === 0
            ? ` · 원격 푸시: ${remote.message || "구독 기기 없음"}`
            : ` · 앱 꺼진 기기 원격 푸시 성공 ${remote.sent}대` +
              (remote.failed ? ` · 실패 ${remote.failed}대` : "") +
              (remote.expired ? ` · 만료 정리 ${remote.expired}대` : "") +
              (remote.ok ? "" : ` · ${remote.error || "일부 실패"}`);
      }
      setNote(
        `🔔 푸시를 발송했습니다 · 앱 열린 기기 ${devices || 0}대 · 기록 ${record?.id ? "저장 완료" : "저장 실패"}` +
          (announcement ? " · 공지사항에도 게시했습니다." : "") +
          remoteText,
      );
      if (!override) {
        setForm((prev) => ({ ...prev, title: prev.kind === "notice" ? "" : prev.title, body: prev.kind === "notice" ? "" : prev.body }));
      }
      await loadMeta();
      onSent?.(record);
    } catch (err) {
      setError(err?.message || "푸시를 발송하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  // 한 번 누르면 채워서 바로 보내는 테스트 푸시(앱 꺼진 기기 도착 확인용).
  const sendTest = () => {
    const sample = {
      kind: "custom",
      title: "🔔 배틀링고 테스트 알림",
      body: "앱을 완전히 꺼 둔 기기에 이 알림이 도착하면 원격 푸시 성공입니다.",
      url: "/",
      publishNotice: false,
    };
    setForm(sample);
    send(sample);
  };

  const removeRecent = async (id) => {
    if (!window.confirm("이 발송 기록을 지울까요? (이미 기기에 뜬 알림은 그대로 남습니다)")) return;
    try {
      await base44.entities.PushBroadcast.delete(id);
      setRecent((rows) => rows.filter((row) => row.id !== id));
    } catch (err) {
      setError(err?.message || "발송 기록을 지우지 못했습니다.");
    }
  };

  const field =
    "h-9 w-full rounded-lg border border-white/12 bg-[#0b1220] px-2.5 text-[12px] text-slate-100 outline-none placeholder:text-slate-600 focus:border-cyan-400/50";

  return (
    <div className={cn("panel space-y-3 p-4", className)}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="eyebrow">Push Broadcast</p>
          <h3 className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-white">
            <BellRing className="h-4 w-4 text-cyan-300" /> 공지/대회 푸시 발송
          </h3>
          <p className="mt-0.5 text-[11px] text-slate-500">
            앱을 열어 둔 기기는 화면 안 알림으로, <b className="text-emerald-300">앱을 완전히 꺼 둔 기기는 원격 웹 푸시</b>로 받습니다. 보낸 기록은 Firestore <code className="text-slate-400">PushBroadcast</code> 에 남습니다.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-1 font-display text-[10px] font-semibold text-cyan-100">
            <Smartphone className="h-3 w-3" /> 구독 기기 {devices == null ? "…" : devices}대
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 font-display text-[10px] font-semibold text-emerald-100">
            🔔 원격 푸시 {remoteCount == null ? "…" : remoteCount}대
          </span>
        </div>
      </div>

      <div className="flex gap-1.5">
        {KINDS.map((kind) => {
          const Icon = kind.icon;
          const active = form.kind === kind.id;
          return (
            <button
              key={kind.id}
              type="button"
              onClick={() => setForm((prev) => ({ ...prev, kind: kind.id }))}
              className={cn(
                "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition",
                active
                  ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-100"
                  : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200",
              )}
            >
              <Icon className="h-3 w-3" /> {kind.label}
            </button>
          );
        })}
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <label className="space-y-1 sm:col-span-2">
          <span className="block text-[10px] font-medium uppercase tracking-[0.14em] text-slate-500">제목</span>
          <Input
            value={form.title}
            onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
            placeholder="예) 12/19 리허설 20:00 시작 안내"
            className={field}
          />
        </label>
        <label className="space-y-1 sm:col-span-2">
          <span className="block text-[10px] font-medium uppercase tracking-[0.14em] text-slate-500">내용</span>
          <Textarea
            value={form.body}
            onChange={(event) => setForm((prev) => ({ ...prev, body: event.target.value }))}
            placeholder="알림에 표시할 내용"
            rows={3}
            className="w-full rounded-lg border border-white/12 bg-[#0b1220] px-2.5 py-2 text-[12px] text-slate-100 outline-none placeholder:text-slate-600 focus:border-cyan-400/50"
          />
        </label>
        <label className="space-y-1">
          <span className="block text-[10px] font-medium uppercase tracking-[0.14em] text-slate-500">누르면 이동할 주소</span>
          <Input
            value={form.url}
            onChange={(event) => setForm((prev) => ({ ...prev, url: event.target.value }))}
            placeholder="/tournaments 또는 https://…"
            className={field}
          />
        </label>
        {form.kind === "notice" && (
          <label className="flex items-center gap-2 self-end text-[11px] text-slate-300">
            <input
              type="checkbox"
              checked={form.publishNotice}
              onChange={(event) => setForm((prev) => ({ ...prev, publishNotice: event.target.checked }))}
              className="h-3.5 w-3.5 accent-cyan-400"
            />
            공지사항 목록에도 게시
          </label>
        )}
      </div>

      <label className="block space-y-1">
        <span className="block text-[10px] font-medium uppercase tracking-[0.14em] text-slate-500">
          원격 푸시 발송 비밀키 (운영진 기기에만 저장)
        </span>
        <Input
          type="password"
          value={secret}
          onChange={(event) => {
            setSecret(event.target.value);
            writeAdminSecret(event.target.value);
          }}
          placeholder="관리자용 발송 비밀키를 한 번 입력해 두세요"
          autoComplete="off"
          data-testid="push-admin-secret"
          className={field}
        />
        <span className="block text-[9.5px] leading-relaxed text-slate-500">
          공개 코드·번들에는 들어가지 않고, 이 브라우저의 저장소에만 남습니다. 앱이 꺼진 기기로 보내는 원격 푸시(VAPID · 0원 발송 서버)에 필요합니다.
        </span>
      </label>

      {error && <p className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">{error}</p>}
      {note && <p className="rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-[11px] text-emerald-200">{note}</p>}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[9.5px] leading-relaxed text-slate-500">
          브라우저 알림을 허용한 기기는 앱을 열어 두면 즉시 OS 알림으로, 앱을 완전히 꺼 두어도 원격 웹 푸시(VAPID · 0원 발송 서버)로 받습니다.
          구독이 만료된 기기는 발송 결과에서 자동으로 정리됩니다.
        </p>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={sendTest}
            disabled={busy}
            data-testid="btn-push-test-remote"
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-400/10 px-3 py-2 font-display text-[11px] font-bold text-emerald-200 transition hover:bg-emerald-400/20 disabled:bg-white/10 disabled:text-slate-500"
          >
            📲 테스트 푸시
          </button>
          <button
            type="button"
            onClick={() => send()}
            disabled={busy}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-cyan-400 px-4 py-2 font-display text-[11px] font-bold text-[#04101a] transition hover:bg-cyan-300 disabled:bg-white/10 disabled:text-slate-500"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            🔔 푸시 발송
          </button>
        </div>
      </div>

      {recent.length > 0 && (
        <div className="rounded-lg border border-white/10 bg-black/20">
          <p className="border-b border-white/10 px-3 py-1.5 font-display text-[9px] uppercase tracking-[0.16em] text-slate-500">
            최근 발송
          </p>
          <ul className="divide-y divide-white/5">
            {recent.map((row) => (
              <li key={row.id} className="flex items-center gap-2 px-3 py-1.5 text-[11px]">
                <span className="w-14 shrink-0 tabular-nums text-slate-500">{stamp(row.sent_at || row.created_date)}</span>
                <span className="min-w-0 flex-1 truncate text-slate-200">{row.title}</span>
                <span className="shrink-0 text-[10px] text-slate-500">{row.devices ? `${row.devices}대` : "기록"}</span>
                <button
                  type="button"
                  onClick={() => removeRecent(row.id)}
                  aria-label="발송 기록 지우기"
                  className="shrink-0 rounded px-1 text-slate-600 transition hover:text-rose-300"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tournament?.id && (
        <p className="text-[9.5px] text-slate-500">
          대회 링크: <span className="text-slate-400">{appPath(`/tournaments/${tournament.id}`)}</span>
        </p>
      )}
    </div>
  );
}
