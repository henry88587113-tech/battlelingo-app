import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { MessagesSquare, Plus } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import ChatThreadList from "@/components/community/ChatThreadList";
import ChatWindow from "@/components/community/ChatWindow";
import NewChatPanel from "@/components/community/NewChatPanel";
import { threadParticipants } from "@/lib/community";
import { listChatThreads } from "@/lib/community-fns";
import { rtdbSubscribe } from "@/lib/firebase";
import { chatIndexPath } from "@/lib/rtdbChat";

export const Route = createFileRoute("/_authed/community/chat")({
  validateSearch: (search) => ({ thread: search.thread }),
  head: () => ({
    meta: [
      { title: "채팅 · BATTLE LINGO" },
      { name: "description", content: "친구와 매치 상대에게 메시지를 보내세요. 실시간으로 대화가 갱신됩니다." },
    ],
  }),
  component: ChatPage,
});

function ChatPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { thread } = Route.useSearch();
  const [threads, setThreads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [newOpen, setNewOpen] = useState(false);

  const me = String(user?.email || "").toLowerCase();

  const loadThreads = useCallback(
    () =>
      listChatThreads()
        .then((rows) => {
          setThreads(rows);
          setError("");
        })
        .catch((err) => setError(err?.message || "대화 목록을 불러오지 못했습니다."))
        .finally(() => setLoading(false)),
    [],
  );

  useEffect(() => {
    loadThreads();
  }, [loadThreads]);

  // New messages touch this user's chat index, so the list refreshes without polling.
  useEffect(() => {
    if (!me) return undefined;
    return rtdbSubscribe(chatIndexPath(me), () => loadThreads(), () => {});
  }, [me, loadThreads]);

  const open = (threadId) => {
    setNewOpen(false);
    navigate({ to: "/community/chat", search: { thread: threadId } });
  };
  const close = () => navigate({ to: "/community/chat", search: {} });

  const active = threads.find((row) => row.thread_id === thread);
  const otherEmail = thread ? threadParticipants(thread).find((email) => email !== me) || "" : "";
  const title = active?.other_name || otherEmail;

  return (
    <div className="grid gap-3 lg:grid-cols-[300px_minmax(0,1fr)]">
      <div className={`panel overflow-hidden ${thread ? "hidden lg:block" : ""}`}>
        <div className="flex items-center justify-between border-b border-white/5 px-3 py-2.5">
          <p className="font-display text-[10px] uppercase tracking-[0.18em] text-slate-400">대화 목록</p>
          <button
            type="button"
            onClick={() => setNewOpen((value) => !value)}
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2 py-1 text-[10px] text-slate-300 transition hover:border-cyan-400/40 hover:text-cyan-200"
          >
            <Plus className="h-3 w-3" /> 새 대화
          </button>
        </div>

        {newOpen && <NewChatPanel me={me} onStart={open} />}

        {error && <p className="px-3 py-2 text-[10.5px] text-rose-300">{error}</p>}

        <div className="max-h-[420px] overflow-y-auto lg:max-h-[520px]">
          <ChatThreadList threads={threads} activeId={thread} onSelect={(row) => open(row.thread_id)} loading={loading} />
        </div>
      </div>

      <div className={`panel overflow-hidden ${thread ? "" : "hidden lg:block"}`}>
        {thread ? (
          <ChatWindow threadId={thread} me={me} title={title} onBack={close} />
        ) : (
          <div className="flex h-[520px] flex-col items-center justify-center gap-2 text-center lg:h-[600px]">
            <MessagesSquare className="h-8 w-8 text-slate-600" />
            <p className="text-sm text-slate-300">대화를 선택하세요</p>
            <p className="max-w-[260px] text-[11px] text-slate-500">
              매치룸 코드로 같은 방에 있던 상대와 대화하거나, 이메일로 새 대화를 시작할 수 있습니다.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}