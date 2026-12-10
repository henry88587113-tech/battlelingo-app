import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Heart, MessageSquare, Trash2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import CommentList from "@/components/community/CommentList";
import PostEditorDialog from "@/components/community/PostEditorDialog";
import { CATEGORY_MAP, formatDate } from "@/lib/community";
import {
  addCommunityComment,
  deleteCommunityComment,
  deleteCommunityPost,
  getCommunityPost,
  toggleCommunityLike,
} from "@/lib/community-fns";

export const Route = createFileRoute("/_authed/community/$postId")({
  head: () => ({
    meta: [
      { title: "게시글 · BATTLE LINGO" },
      { name: "description", content: "배틀링고 커뮤니티 게시글과 댓글." },
    ],
  }),
  component: PostDetailPage,
});

const EMPTY = { loading: true, error: "", post: null, comments: [], likeCount: 0, liked: false, mine: false };

function PostDetailPage() {
  const { postId } = Route.useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState(EMPTY);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState("");
  const [actionError, setActionError] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const load = async () => {
    try {
      const result = await getCommunityPost({ data: { postId } });
      if (!result) {
        setState({ ...EMPTY, loading: false, error: "삭제되었거나 찾을 수 없는 글입니다." });
        return;
      }
      setState({ loading: false, error: "", ...result });
      setActionError("");
    } catch (err) {
      setState({ ...EMPTY, loading: false, error: err?.message || "글을 불러오지 못했습니다." });
    }
  };

  useEffect(() => {
    load();
    // Comments, likes and edits on this post refresh the page live.
    const offComment = base44.entities.Comment.subscribe((event) => {
      if (event?.data?.post_id === postId) load();
    });
    const offPost = base44.entities.Post.subscribe((event) => {
      if (event?.data?.id === postId) load();
    });
    return () => {
      offComment();
      offPost();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId]);

  const toggleLike = async () => {
    if (busy) return;
    setBusy("like");
    try {
      const result = await toggleCommunityLike({ data: { postId } });
      setState((prev) => ({ ...prev, liked: result.liked, likeCount: result.likeCount }));
      setActionError("");
    } catch (err) {
      setActionError(err?.message || "좋아요를 저장하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const submitComment = async (event) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body || busy) return;
    setBusy("comment");
    try {
      await addCommunityComment({ data: { postId, body } });
      setDraft("");
      await load();
    } catch (err) {
      setActionError(err?.message || "댓글을 등록하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const removeComment = async (comment) => {
    setBusy(comment.id);
    try {
      await deleteCommunityComment({ data: { id: comment.id } });
      await load();
    } catch (err) {
      setActionError(err?.message || "댓글을 삭제하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  const removePost = async () => {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setBusy("delete");
    try {
      await deleteCommunityPost({ data: { id: postId } });
      navigate({ to: "/community" });
    } catch (err) {
      setActionError(err?.message || "글을 삭제하지 못했습니다.");
      setBusy("");
    }
  };

  if (state.loading) {
    return (
      <div className="space-y-2.5">
        <div className="panel h-[240px] animate-pulse" />
        <div className="panel h-[160px] animate-pulse" />
      </div>
    );
  }

  if (!state.post) {
    return (
      <div className="panel flex flex-col items-center gap-3 px-5 py-14 text-center">
        <p className="text-sm text-slate-300">{state.error}</p>
        <Link
          to="/community"
          className="rounded-xl border border-white/15 px-4 py-2 text-xs text-slate-200 transition hover:border-white/30"
        >
          자유게시판으로
        </Link>
      </div>
    );
  }

  const post = state.post;
  const meta = CATEGORY_MAP[post.category] || CATEGORY_MAP.free;

  return (
    <div className="space-y-3">
      <Link
        to="/community"
        className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 transition hover:text-cyan-300"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> 자유게시판
      </Link>

      <article className="panel p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={`rounded-md border px-1.5 py-0.5 text-[9px] ${meta.tone}`}>{meta.ko}</span>
          <span className="text-[10.5px] text-slate-500">{post.author_name}</span>
          {post.team && <span className="text-[10px] text-slate-600">· {post.team}</span>}
          <span className="ml-auto font-display text-[10px] tabular-nums text-slate-500">
            {formatDate(post.created_date)}
          </span>
        </div>

        <h1 className="mt-2.5 text-lg font-bold leading-snug text-white sm:text-xl">{post.title}</h1>
        <div className="mt-3 whitespace-pre-line break-words text-[13px] leading-relaxed text-slate-300">
          {post.body}
        </div>

        {actionError && <p className="mt-3 text-[11px] text-rose-300">{actionError}</p>}

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/5 pt-3">
          <button
            type="button"
            onClick={toggleLike}
            disabled={busy === "like"}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[11.5px] transition ${
              state.liked
                ? "border-rose-400/50 bg-rose-500/15 text-rose-200"
                : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25"
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${state.liked ? "fill-rose-300 text-rose-300" : ""}`} />
            좋아요 {state.likeCount}
          </button>
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[11.5px] text-slate-400">
            <MessageSquare className="h-3.5 w-3.5" /> 댓글 {state.comments.length}
          </span>

          {state.mine && (
            <div className="ml-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="rounded-xl border border-white/10 px-3 py-2 text-[11px] text-slate-300 transition hover:border-white/25"
              >
                수정
              </button>
              <button
                type="button"
                onClick={removePost}
                onBlur={() => setConfirming(false)}
                disabled={busy === "delete"}
                className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-[11px] transition disabled:opacity-50 ${
                  confirming
                    ? "border-rose-400/60 bg-rose-500/20 text-rose-100"
                    : "border-white/10 text-slate-300 hover:border-rose-400/40 hover:text-rose-200"
                }`}
              >
                <Trash2 className="h-3 w-3" /> {confirming ? "정말 삭제할까요?" : "삭제"}
              </button>
            </div>
          )}
        </div>
      </article>

      <section className="panel overflow-hidden">
        <p className="border-b border-white/5 px-4 py-2.5 text-[12px] font-semibold text-slate-200">
          댓글 {state.comments.length}
        </p>
        <CommentList
          comments={state.comments}
          userEmail={user?.email}
          onDelete={removeComment}
          deletingId={busy}
        />
        <form onSubmit={submitComment} className="border-t border-white/5 p-3">
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={3}
            maxLength={1000}
            placeholder="댓글을 입력하세요"
            className="w-full resize-y rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-[12.5px] text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
          />
          <div className="mt-2 flex items-center justify-between">
            <span className="text-[10px] text-slate-500">{draft.length} / 1000</span>
            <button
              type="submit"
              disabled={busy === "comment" || !draft.trim()}
              className="rounded-xl bg-cyan-400 px-4 py-2 font-display text-[11px] font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-50"
            >
              {busy === "comment" ? "등록 중…" : "댓글 등록"}
            </button>
          </div>
        </form>
      </section>

      <PostEditorDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        post={post}
        onSaved={() => load()}
      />
    </div>
  );
}