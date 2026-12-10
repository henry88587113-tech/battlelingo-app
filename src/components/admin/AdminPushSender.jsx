import { useCallback, useEffect, useState } from "react";
import { BellRing, Loader2, Radio, Send, Smartphone, Trophy } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { appPath } from "@/lib/basePath";
import { cn, localeOf } from "@/lib/utils";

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
 * `PushBroadcast` 에 기록을 남기면, 앱을 열어 둔 구독 기기가 구독(onSnapshot)으로 즉시 OS 알림을 띄운다.
 * 무료 Spark 에는 FCM 발송 서버(Cloud Functions)가 없어 앱이 완전히 꺼진 기기로는 보낼 수 없다.
 */
export default function AdminPushSender({ tournament = null, className = "", onSent }) {
  const { user } = useAuth();
  const [devices, setDevices] = useState(null);
  const [recent, setRecent] = useState([]);
  const [form, setForm] = useState(() => initialForm(tournament));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const loadMeta = useCallback(async () => {
    const [count, page] = await Promise.all([
      base44.entities.PushToken.count().catch(() => 0),
      base44.entities.PushBroadcast.list({ sort: "-sent_at", limit: 5 }).catch(() => ({ items: [] })),
    ]);
    setDevices(count);
    setRecent(page.items || []);
  }, []);

  useEffect(() => {
    loadMeta();
    let stop = () => {};
    try {
      stop = base44.entities.PushToken.subscribe(() => loadMeta());
    } catch {
      stop = () => {};
    }
    return () => {
      try {
        stop?.();
      } catch {
        /* noop */
      }
    };
  }, [loadMeta]);

  useEffect(() => {
    setForm(initialForm(tournament));
  }, [tournament?.id, tournament?.name]);

  const send = async () => {
    const title = form.title.trim();
    const body = form.body.trim();
    if (!title) {
      setError("제목을 입력해 주세요.");
      return;
    }
    setBusy(true);
    setError("");
    setNote("");
    try {
      let announcement = null;
      if (form.kind === "notice" && form.publishNotice) {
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
        kind: form.kind,
        url: form.url.trim() || "/",
        sent_by: user?.email || "admin",
        sent_at: new Date().toISOString(),
        devices: devices || 0,
        announcement_id: announcement?.id || null,
        audience: "web-subscribers",
      });
      setNote(
        `🔔 푸시를 발송했습니다 · 구독 기기 ${devices || 0}대 · 기록 ${record?.id ? "저장 완료" : "저장 실패"}` +
          (announcement ? " · 공지사항에도 게시했습니다." : ""),
      );
      setForm((prev) => ({ ...prev, title: prev.kind === "notice" ? "" : prev.title, body: prev.kind === "notice" ? "" : prev.body }));
      await loadMeta();
      onSent?.(record);
    } catch (err) {
      setError(err?.message || "푸시를 발송하지 못했습니다.");
    } finally {
      setBusy(false);
    }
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
            앱을 열어 둔 기기에 즉시 알림이 뜹니다. 보낸 기록은 Firestore <code className="text-slate-400">PushBroadcast</code> 에 남습니다.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-1 font-display text-[10px] font-semibold text-cyan-100">
          <Smartphone className="h-3 w-3" /> 구독 기기 {devices == null ? "…" : devices}대
        </span>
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

      {error && <p className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">{error}</p>}
      {note && <p className="rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-[11px] text-emerald-200">{note}</p>}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[9.5px] leading-relaxed text-slate-500">
          브라우저 알림을 허용한 기기는 OS 알림으로, 나머지 기기는 앱을 열어 둔 동안 화면 안 알림으로 받습니다.
          무료 Spark 에는 앱이 완전히 꺼진 기기로 보내는 발송 서버(Cloud Functions)가 없습니다.
        </p>
        <button
          type="button"
          onClick={send}
          disabled={busy}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-cyan-400 px-4 py-2 font-display text-[11px] font-bold text-[#04101a] transition hover:bg-cyan-300 disabled:bg-white/10 disabled:text-slate-500"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          🔔 푸시 발송
        </button>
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
