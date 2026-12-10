import { useEffect, useState } from "react";
import { Loader2, Pencil, Pin, PinOff, Plus, Trash2, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import AdminPushSender from "@/components/admin/AdminPushSender";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { localeOf } from "@/lib/utils";

const EMPTY = { id: "", title: "", body: "", category: "notice", pinned: false };

const CATEGORIES = [
  { id: "notice", ko: "안내" },
  { id: "tournament", ko: "대회" },
  { id: "update", ko: "업데이트" },
];

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString(localeOf(), { timeZone: "Asia/Seoul" });
}

export default function AdminAnnouncements() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pushOpen, setPushOpen] = useState(false);

  const load = async () => {
    const page = await base44.entities.Announcement.list({ sort: "-published_at", limit: 60 });
    setItems(page.items || []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const save = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const payload = {
        title: form.title.trim(),
        body: form.body.trim(),
        category: form.category,
        pinned: Boolean(form.pinned),
        author: user?.full_name || user?.email || "관리자",
      };
      if (form.id) await base44.entities.Announcement.update(form.id, payload);
      else
        await base44.entities.Announcement.create({
          ...payload,
          published_at: new Date().toISOString(),
        });
      setForm(null);
      setNotice("공지를 저장했습니다.");
      await load();
    } catch (err) {
      setError(err?.message || "공지를 저장하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (item) => {
    if (!window.confirm(`'${item.title}' 공지를 삭제할까요?`)) return;
    setBusy(true);
    try {
      await base44.entities.Announcement.delete(item.id);
      setNotice("공지를 삭제했습니다.");
      await load();
    } catch (err) {
      setError(err?.message || "삭제하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const togglePin = async (item) => {
    setBusy(true);
    try {
      await base44.entities.Announcement.update(item.id, { pinned: !item.pinned });
      await load();
    } catch (err) {
      setError(err?.message || "고정 상태를 바꾸지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Notice Control</p>
          <h2 className="mt-1.5 text-lg font-semibold text-white">공지사항 관리</h2>
          <p className="mt-1 text-xs text-slate-500">공지를 작성·수정·삭제하고 상단 고정할 수 있습니다.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPushOpen((open) => !open)}
            aria-expanded={pushOpen}
            className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-4 py-2.5 font-display text-xs font-semibold tracking-[0.1em] text-cyan-100 transition hover:bg-cyan-400/20"
          >
            🔔 공지/대회 푸시 발송
          </button>
          <button
            type="button"
            onClick={() => {
              setForm({ ...EMPTY });
              setError("");
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-xs font-semibold tracking-[0.1em] text-[#04101a] transition hover:bg-cyan-300"
          >
            <Plus className="h-4 w-4" /> 공지 작성
          </button>
        </div>
      </div>

      {pushOpen && <AdminPushSender onSent={() => load()} />}

      {error && <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">{error}</p>}
      {notice && <p className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-2.5 text-xs text-emerald-200">{notice}</p>}

      {form && (
        <div className="panel space-y-3 p-4">
          <div className="flex items-center justify-between">
            <p className="font-display text-[10px] uppercase tracking-[0.2em] text-slate-400">
              {form.id ? "공지 수정" : "새 공지"}
            </p>
            <button type="button" onClick={() => setForm(null)} className="text-slate-500 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>

          <label className="block text-[11px] text-slate-400">
            제목
            <Input
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              maxLength={80}
              className="mt-1 border-white/15 bg-white/[0.04] text-white"
            />
          </label>

          <label className="block text-[11px] text-slate-400">
            본문
            <Textarea
              value={form.body}
              onChange={(event) => setForm({ ...form, body: event.target.value })}
              rows={6}
              className="mt-1 border-white/15 bg-white/[0.04] text-sm text-white"
            />
          </label>

          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-[11px] text-slate-400">
              분류
              <select
                value={form.category}
                onChange={(event) => setForm({ ...form, category: event.target.value })}
                className="mt-1 w-full rounded-lg border border-white/15 bg-[#0a1130] px-2.5 py-2 text-xs text-white"
              >
                {CATEGORIES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.ko}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-end gap-2 pb-1 text-[11px] text-slate-400">
              <input
                type="checkbox"
                checked={Boolean(form.pinned)}
                onChange={(event) => setForm({ ...form, pinned: event.target.checked })}
                className="h-4 w-4 rounded border-white/20 bg-white/10"
              />
              상단 고정
            </label>
          </div>

          <button
            type="button"
            onClick={save}
            disabled={busy || !form.title.trim() || !form.body.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-xs font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            저장
          </button>
        </div>
      )}

      <div className="panel divide-y divide-white/5">
        {loading ? (
          <p className="px-4 py-10 text-center text-sm text-slate-500">불러오는 중…</p>
        ) : items.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-slate-400">아직 공지가 없습니다.</p>
        ) : (
          items.map((item) => (
            <div key={item.id} className="flex items-start gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {item.pinned && (
                    <span className="rounded-md border border-amber-400/40 bg-amber-400/15 px-1.5 py-0.5 text-[9px] text-amber-200">
                      고정
                    </span>
                  )}
                  <span className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[9px] text-slate-400">
                    {CATEGORIES.find((row) => row.id === item.category)?.ko || "안내"}
                  </span>
                  <span className="font-display text-[9px] tabular-nums text-slate-600">{formatDate(item.published_at)}</span>
                </div>
                <p className="mt-1 truncate text-sm text-slate-100">{item.title}</p>
                <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">{item.body}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                <button
                  type="button"
                  onClick={() => togglePin(item)}
                  disabled={busy}
                  className="rounded-md border border-amber-400/30 p-1.5 text-amber-200 transition hover:bg-amber-400/10 disabled:opacity-50"
                  aria-label="고정 전환"
                >
                  {item.pinned ? <PinOff className="h-3 w-3" /> : <Pin className="h-3 w-3" />}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      id: item.id,
                      title: item.title || "",
                      body: item.body || "",
                      category: item.category || "notice",
                      pinned: Boolean(item.pinned),
                    })
                  }
                  className="rounded-md border border-white/15 p-1.5 text-slate-300 transition hover:bg-white/5"
                >
                  <Pencil className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => remove(item)}
                  disabled={busy}
                  className="rounded-md border border-rose-400/30 p-1.5 text-rose-200 transition hover:bg-rose-500/10 disabled:opacity-50"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}