import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, FileText, PenLine, Search } from "lucide-react";
import PostCard from "@/components/community/PostCard";
import PostEditorDialog from "@/components/community/PostEditorDialog";
import { POST_CATEGORIES } from "@/lib/community";
import { listCommunityPosts } from "@/lib/community-fns";

export const Route = createFileRoute("/_authed/community/board")({
  head: () => ({
    meta: [
      { title: "자유게시판 · BATTLE LINGO" },
      { name: "description", content: "전략 공유, 질문, 경기 후기를 나누는 배틀링고 자유게시판." },
    ],
  }),
  component: BoardPage,
});

const SORTS = [
  { id: "new", label: "최신" },
  { id: "popular", label: "인기" },
];

function BoardPage() {
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState("new");
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], total: 0, page: 1, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    listCommunityPosts({ data: { category, sort, q: query, page } })
      .then((result) => {
        if (!alive) return;
        setData(result);
        setError("");
      })
      .catch((err) => {
        if (alive) setError(err?.message || "글을 불러오지 못했습니다.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [category, sort, query, page, reloadKey]);

  const search = (event) => {
    event.preventDefault();
    setPage(1);
    setQuery(input.trim());
  };

  const pickCategory = (id) => {
    setCategory(id);
    setPage(1);
  };

  const pickSort = (id) => {
    setSort(id);
    setPage(1);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => pickCategory("all")}
          className={`rounded-lg border px-3 py-1.5 text-[11px] transition ${
            category === "all"
              ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-100"
              : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25"
          }`}
        >
          전체
        </button>
        {POST_CATEGORIES.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => pickCategory(item.id)}
            className={`rounded-lg border px-3 py-1.5 text-[11px] transition ${
              category === item.id ? item.tone : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25"
            }`}
          >
            {item.ko}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <form onSubmit={search} className="flex min-w-[180px] flex-1 items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              maxLength={80}
              placeholder="제목·내용 검색"
              className="w-full rounded-lg border border-white/10 bg-white/[0.03] py-2 pl-8 pr-3 text-[11.5px] text-white placeholder:text-slate-500 focus:border-cyan-400/40 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="shrink-0 rounded-lg border border-white/10 px-3 py-2 text-[11px] text-slate-300 transition hover:border-white/25"
          >
            검색
          </button>
        </form>

        <div className="flex items-center gap-1">
          {SORTS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => pickSort(item.id)}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] transition ${
                sort === item.id
                  ? "border-violet-400/50 bg-violet-500/15 text-violet-100"
                  : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setEditorOpen(true)}
          className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-3.5 py-2 font-display text-[11px] font-semibold text-[#04101a] transition hover:bg-cyan-300"
        >
          <PenLine className="h-3.5 w-3.5" /> 글쓰기
        </button>
      </div>

      {loading ? (
        <div className="space-y-2.5">
          {[0, 1, 2].map((row) => (
            <div key={row} className="panel h-[104px] animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="panel flex flex-col items-center gap-2 px-5 py-12 text-center">
          <p className="text-sm text-slate-300">글을 불러오지 못했습니다.</p>
          <p className="text-[11px] text-slate-500">{error}</p>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="mt-1 rounded-xl border border-white/15 px-4 py-2 text-xs text-slate-200 transition hover:border-white/30"
          >
            다시 시도
          </button>
        </div>
      ) : data.items.length === 0 ? (
        <div className="panel flex flex-col items-center gap-2 px-5 py-14 text-center">
          <FileText className="h-7 w-7 text-slate-600" />
          <p className="text-sm text-slate-300">
            {query ? "검색 결과가 없습니다." : "이 분류에 아직 글이 없습니다."}
          </p>
          <p className="text-[11px] text-slate-500">
            {query ? "다른 검색어로 다시 찾아보세요." : "첫 글을 남겨 커뮤니티를 시작해 보세요."}
          </p>
          {!query && (
            <button
              type="button"
              onClick={() => setEditorOpen(true)}
              className="mt-1 rounded-xl bg-cyan-400 px-4 py-2 font-display text-xs font-semibold text-[#04101a] transition hover:bg-cyan-300"
            >
              글쓰기
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between px-1">
            <p className="text-[10.5px] text-slate-500">전체 {data.total}개</p>
            <p className="text-[10.5px] text-slate-500">
              {data.page} / {data.pages} 페이지
            </p>
          </div>
          <div className="space-y-2.5">
            {data.items.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
          {data.pages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                disabled={data.page <= 1}
                onClick={() => setPage(data.page - 1)}
                className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-slate-400 transition hover:text-white disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="font-display text-[11px] tabular-nums text-slate-300">
                {data.page} / {data.pages}
              </span>
              <button
                type="button"
                disabled={data.page >= data.pages}
                onClick={() => setPage(data.page + 1)}
                className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-slate-400 transition hover:text-white disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </>
      )}

      <PostEditorDialog
        open={editorOpen}
        onOpenChange={setEditorOpen}
        post={null}
        onSaved={() => {
          setPage(1);
          setQuery("");
          setInput("");
          setReloadKey((key) => key + 1);
        }}
      />
    </div>
  );
}