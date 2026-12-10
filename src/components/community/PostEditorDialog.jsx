import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { POST_CATEGORIES } from "@/lib/community";
import { createCommunityPost, updateCommunityPost } from "@/lib/community-fns";

export default function PostEditorDialog({ open, onOpenChange, post, onSaved }) {
  const [form, setForm] = useState({ title: "", body: "", category: "free" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setForm({ title: post?.title || "", body: post?.body || "", category: post?.category || "free" });
    setError("");
  }, [open, post]);

  const submit = async (event) => {
    event.preventDefault();
    if (form.title.trim().length < 2 || form.body.trim().length < 2) {
      setError("제목과 내용을 2자 이상 입력해 주세요.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const saved = post
        ? await updateCommunityPost({ data: { id: post.id, ...form } })
        : await createCommunityPost({ data: form });
      onSaved?.(saved);
      onOpenChange(false);
    } catch (err) {
      setError(err?.message || "저장에 실패했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto border-white/10 bg-[#0a1130] text-slate-100 sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-base text-white">{post ? "글 수정" : "글쓰기"}</DialogTitle>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {POST_CATEGORIES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setForm({ ...form, category: item.id })}
                className={`rounded-lg border px-3 py-1.5 text-[11px] transition ${
                  form.category === item.id
                    ? item.tone
                    : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25"
                }`}
              >
                {item.ko}
              </button>
            ))}
          </div>

          <input
            value={form.title}
            onChange={(event) => setForm({ ...form, title: event.target.value })}
            maxLength={80}
            placeholder="제목을 입력하세요"
            className="w-full rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
          />

          <textarea
            value={form.body}
            onChange={(event) => setForm({ ...form, body: event.target.value })}
            rows={9}
            maxLength={4000}
            placeholder="내용을 입력하세요"
            className="w-full resize-y rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2.5 text-sm leading-relaxed text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
          />

          {error && <p className="text-[11px] text-rose-300">{error}</p>}

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[10.5px] text-slate-500">{form.body.length} / 4000</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs text-slate-300 transition hover:border-white/25"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-cyan-400 px-4 py-2 font-display text-xs font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-60"
              >
                {saving ? "저장 중…" : post ? "수정 저장" : "등록"}
              </button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}