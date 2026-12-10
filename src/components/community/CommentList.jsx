import { formatDate } from "@/lib/community";

export default function CommentList({ comments, userEmail, onDelete, deletingId }) {
  if (!comments.length) {
    return <p className="px-4 py-8 text-center text-[11px] text-slate-500">아직 댓글이 없습니다. 첫 댓글을 남겨 보세요.</p>;
  }

  return (
    <div className="divide-y divide-white/5">
      {comments.map((comment) => (
        <div key={comment.id} className="px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="text-[11.5px] font-medium text-slate-200">{comment.author_name}</span>
            <span className="font-display text-[9.5px] tabular-nums text-slate-500">
              {formatDate(comment.created_date)}
            </span>
            {comment.author_email === userEmail && (
              <button
                type="button"
                onClick={() => onDelete(comment)}
                disabled={deletingId === comment.id}
                className="ml-auto text-[10px] text-slate-500 transition hover:text-rose-300 disabled:opacity-50"
              >
                {deletingId === comment.id ? "삭제 중…" : "삭제"}
              </button>
            )}
          </div>
          <p className="mt-1 whitespace-pre-line break-words text-[12.5px] leading-relaxed text-slate-300">
            {comment.body}
          </p>
        </div>
      ))}
    </div>
  );
}