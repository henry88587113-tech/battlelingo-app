import { Link } from "@tanstack/react-router";
import { Heart, MessageSquare, Pin } from "lucide-react";
import { CATEGORY_MAP, formatDate } from "@/lib/community";

export default function PostCard({ post }) {
  const meta = CATEGORY_MAP[post.category] || CATEGORY_MAP.free;
  return (
    <Link
      to="/community/$postId"
      params={{ postId: post.id }}
      className={`panel panel-hover block p-4 ${post.pinned ? "border-amber-400/30" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        {post.pinned && (
          <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-400/15 px-1.5 py-0.5 text-[9px] text-amber-200">
            <Pin className="h-2.5 w-2.5" /> 고정
          </span>
        )}
        <span className={`rounded-md border px-1.5 py-0.5 text-[9px] ${meta.tone}`}>{meta.ko}</span>
        <span className="ml-auto font-display text-[10px] tabular-nums text-slate-500">
          {formatDate(post.created_date)}
        </span>
      </div>
      <h3 className="mt-2 text-sm font-semibold leading-snug text-white">{post.title}</h3>
      <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-slate-400">{post.body}</p>
      <div className="mt-2.5 flex items-center gap-2 text-[10.5px] text-slate-500">
        <span className="truncate">{post.author_name}</span>
        {post.team && <span className="hidden truncate text-slate-600 sm:inline">· {post.team}</span>}
        <span className="ml-auto inline-flex shrink-0 items-center gap-1">
          <Heart className="h-3 w-3" /> {post.like_count || 0}
        </span>
        <span className="inline-flex shrink-0 items-center gap-1">
          <MessageSquare className="h-3 w-3" /> {post.comment_count || 0}
        </span>
      </div>
    </Link>
  );
}