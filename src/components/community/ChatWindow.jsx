import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Loader2, Send } from "lucide-react";
import { formatTime } from "@/lib/community";
import { getChatMessages, sendChatMessage } from "@/lib/community-fns";
import { rtdbSubscribe } from "@/lib/firebase";
import { chatPath, pushChat, touchChatIndex } from "@/lib/rtdbChat";

export default function ChatWindow({ threadId, me, title, onBack }) {
  const [serverMessages, setServerMessages] = useState([]);
  const [live, setLive] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const endRef = useRef(null);

  const mine = String(me || "").toLowerCase();

  // Base44 copy: the fallback when the Realtime Database is unreachable.
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setServerMessages([]);
    setLive(null);
    getChatMessages({ data: { threadId } })
      .then((result) => {
        if (!alive) return;
        setServerMessages(result.messages || []);
        setError("");
      })
      .catch((err) => {
        if (alive) setError(err?.message || "메시지를 불러오지 못했습니다.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [threadId]);

  // Live messages — no polling.
  useEffect(() => {
    if (!threadId) return undefined;
    return rtdbSubscribe(
      chatPath(threadId),
      (value) => {
        const rows = Object.entries(value || {})
          .map(([id, row]) => ({
            id,
            body: row?.body || "",
            from_email: row?.senderEmail || row?.senderId || "",
            from_name: row?.senderName || "",
            created_date: row?.createdAt ? new Date(row.createdAt).toISOString() : "",
          }))
          .sort((a, b) => new Date(a.created_date) - new Date(b.created_date))
          .slice(-100);
        setLive(rows);
      },
      () => setLive(null),
    );
  }, [threadId]);

  const messages = live && live.length ? live : serverMessages;

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  const submit = async (event) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const created = await sendChatMessage({ data: { threadId, body } });
      setServerMessages((prev) => [...prev, created]);
      setDraft("");
      setError("");
      await pushChat(threadId, {
        id: created.id,
        senderId: mine,
        senderEmail: mine,
        senderName: created.from_name || mine,
        body,
        createdAt: Date.now(),
        kind: "dm",
      });
      touchChatIndex(created.to_email, threadId, body);
      touchChatIndex(mine, threadId, body);
    } catch (err) {
      setError(err?.message || "메시지를 보내지 못했습니다.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex h-[520px] flex-col lg:h-[600px]">
      <div className="flex shrink-0 items-center gap-2 border-b border-white/5 px-3 py-2.5">
        <button
          type="button"
          onClick={onBack}
          className="grid h-7 w-7 place-items-center rounded-lg border border-white/10 text-slate-400 transition hover:text-white lg:hidden"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
        </button>
        <div className="min-w-0">
          <p className="truncate text-[12.5px] font-semibold text-white">{title || "대화"}</p>
          <p className="truncate text-[10px] text-slate-500">실시간으로 새 메시지가 도착합니다</p>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 py-3">
        {loading && !messages.length ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
          </div>
        ) : messages.length === 0 ? (
          <p className="py-10 text-center text-[11.5px] text-slate-500">첫 메시지를 보내 대화를 시작하세요.</p>
        ) : (
          messages.map((message) => {
            const isMine = String(message.from_email || "").toLowerCase() === mine;
            return (
              <div key={message.id} className={`flex ${isMine ? "justify-end" : "justify-start"}`}>
                <div className="max-w-[78%]">
                  {!isMine && (
                    <p className="mb-0.5 px-1 text-[10px] text-slate-500">{message.from_name || message.from_email}</p>
                  )}
                  <div
                    className={`rounded-2xl px-3 py-2 text-[12.5px] leading-relaxed ${
                      isMine ? "bg-cyan-400/90 text-[#04101a]" : "border border-white/10 bg-white/[0.05] text-slate-200"
                    }`}
                  >
                    <p className="whitespace-pre-line break-words">{message.body}</p>
                  </div>
                  <p className={`mt-0.5 px-1 font-display text-[9px] text-slate-600 ${isMine ? "text-right" : ""}`}>
                    {formatTime(message.created_date)}
                  </p>
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {error && <p className="shrink-0 px-3 pb-1 text-[10.5px] text-rose-300">{error}</p>}

      <form onSubmit={submit} className="flex shrink-0 items-center gap-2 border-t border-white/5 p-2.5">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={500}
          placeholder="메시지를 입력하세요"
          className="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-[12.5px] text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-cyan-400 text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}