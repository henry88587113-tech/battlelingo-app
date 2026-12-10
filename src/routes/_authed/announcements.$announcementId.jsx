import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Megaphone, Pin } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAnnouncements } from "@/hooks/useAnnouncements";
import { localeOf } from "@/lib/utils";

export const Route = createFileRoute("/_authed/announcements/$announcementId")({
  head: () => ({ meta: [{ title: "공지사항 · BATTLE LINGO" }] }),
  component: AnnouncementDetail,
});

const CATEGORY_MAP = {
  tournament: { ko: "대회", tone: "border-amber-400/30 bg-amber-400/10 text-amber-200" },
  update: { ko: "업데이트", tone: "border-violet-400/30 bg-violet-500/10 text-violet-200" },
  notice: { ko: "안내", tone: "border-cyan-400/30 bg-cyan-400/10 text-cyan-200" },
};

function AnnouncementDetail() {
  const { announcementId } = Route.useParams();
  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const { markRead } = useAnnouncements();
  const marked = useRef("");

  useEffect(() => {
    let alive = true;
    base44.entities.Announcement.get(announcementId)
      .then((record) => {
        if (alive) setItem(record);
      })
      .catch(() => {
        if (alive) setItem(null);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [announcementId]);

  useEffect(() => {
    if (!item?.id || marked.current === item.id) return;
    marked.current = item.id;
    markRead(item.id);
  }, [item, markRead]);

  if (loading) {
    return <div className="panel px-5 py-14 text-center text-sm text-slate-500">공지를 불러오는 중…</div>;
  }

  if (!item) {
    return (
      <div className="panel px-5 py-14 text-center">
        <p className="text-sm text-slate-400">존재하지 않거나 삭제된 공지입니다.</p>
        <Link to="/announcements" className="mt-4 inline-flex items-center gap-1.5 text-xs text-cyan-300">
          <ArrowLeft className="h-3.5 w-3.5" /> 공지사항 목록
        </Link>
      </div>
    );
  }

  const meta = CATEGORY_MAP[item.category] || CATEGORY_MAP.notice;

  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-16">
      <Link to="/announcements" className="inline-flex items-center gap-1.5 text-xs text-slate-400 transition hover:text-white">
        <ArrowLeft className="h-3.5 w-3.5" /> 공지사항
      </Link>

      <article className="panel p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-1.5">
          {item.pinned && (
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-400/15 px-1.5 py-0.5 text-[9px] text-amber-200">
              <Pin className="h-2.5 w-2.5" /> 고정
            </span>
          )}
          <span className={`rounded-md border px-1.5 py-0.5 text-[9px] ${meta.tone}`}>{meta.ko}</span>
          <span className="ml-auto font-display text-[10px] tabular-nums text-slate-500">
            {item.published_at
              ? new Date(item.published_at).toLocaleDateString(localeOf(), { timeZone: "Asia/Seoul" })
              : "—"}
          </span>
        </div>

        <h1 className="mt-3 text-xl font-bold leading-snug text-white sm:text-2xl">{item.title}</h1>
        <p className="mt-1.5 text-[11px] text-slate-500">{item.author || "BATTLE LINGO 운영팀"}</p>

        <div className="mt-5 whitespace-pre-line border-t border-white/10 pt-5 text-sm leading-relaxed text-slate-300">
          {item.body}
        </div>
      </article>

      <Link
        to="/announcements"
        className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 font-display text-xs font-semibold text-slate-200 transition hover:border-white/30"
      >
        <Megaphone className="h-4 w-4" /> 목록으로
      </Link>
    </div>
  );
}