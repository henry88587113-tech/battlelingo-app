import { useEffect, useRef, useState } from "react";
import { Loader2, Send } from "lucide-react";
import { CountryFlag } from "@/components/profile/CountryFlag";
import InviteCard from "@/components/community-global/InviteCard";
import { sendCommunityMessage, subscribeRoomChat } from "@/lib/communityHub";
import { localeOf } from "@/lib/utils";

const clock = (at) => {
  const time = Number(at) || 0;
  if (!time) return "";
  return new Date(time).toLocaleTimeString(localeOf(), { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit" });
};

export default function CommunityRoomChat({ room, roomId, me }) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => subscribeRoomChat(roomId, setMessages), [roomId]);

  useEffect(() => {
    const box = boxRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [messages.length]);

  const send = async () => {
    const body = text.trim();
    if (!body || sending || !me?.uid) return;
    setSending(true);
    try {
      await sendCommunityMessage(roomId, me, body);
      setText("");
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="panel flex flex-col rounded-3xl border border-white/10 bg-card">
      <div ref={boxRef} className="no-scrollbar h-[420px] space-y-2.5 overflow-y-auto px-4 py-4">
        {messages.length === 0 ? (
          <p className="py-16 text-center text-[11.5px] text-slate-500">첫 메시지를 남겨 대화를 시작해 보세요.</p>
        ) : (
          messages.map((message) => {
            if (message.kind === "system") {
              return (
                <p key={message.id} className="text-center text-[10.5px] text-slate-500">
                  {message.text}
                </p>
              );
            }
            if (message.kind === "invite") {
              return (
                <div key={message.id} className="max-w-[320px]">
                  <InviteCard
                    invite={{
                      ...(message.invite || {}),
                      fromUid: message.uid,
                      hostName: message.invite?.hostName || message.name,
                      at: message.at,
                    }}
                    roomId={roomId}
                    me={me}
                  />
                </div>
              );
            }

            const mine = Boolean(me?.uid) && message.uid === me.uid;
            return (
              <div key={message.id} className={`flex gap-2 ${mine ? "justify-end" : "justify-start"}`}>
                {!mine && (
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-full bg-white/10 font-display text-[10px] text-slate-300">
                    {message.photo ? (
                      <img src={message.photo} alt="" className="h-7 w-7 object-cover" />
                    ) : (
                      (message.name || "?").slice(0, 1)
                    )}
                  </span>
                )}
                <div className={`max-w-[78%] ${mine ? "items-end text-right" : ""}`}>
                  <p className={`flex items-center gap-1.5 text-[10px] text-slate-500 ${mine ? "justify-end" : ""}`}>
                    {!mine && <CountryFlag code={message.country} className="h-2.5 w-3.5" />}
                    <span className="truncate text-slate-400">{mine ? "나" : message.name || "플레이어"}</span>
                    <span>{clock(message.at)}</span>
                  </p>
                  <p
                    className={`mt-1 whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-[12px] leading-relaxed ${
                      mine
                        ? "bg-cyan-400/15 text-cyan-50 ring-1 ring-cyan-400/30"
                        : "bg-[#101a36] text-slate-200 ring-1 ring-white/10"
                    }`}
                  >
                    {message.text}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="border-t border-white/10 p-3">
        {!me?.uid ? (
          <p className="py-2 text-center text-[11px] text-slate-500">로그인하면 채팅에 참여할 수 있습니다.</p>
        ) : (
          <div className="flex items-end gap-2">
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value.slice(0, 500))}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  send();
                }
              }}
              rows={1}
              maxLength={500}
              placeholder={`${room?.name || "방"}에 메시지 보내기`}
              className="max-h-24 min-h-[38px] flex-1 resize-none rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[12px] text-white placeholder:text-slate-500 focus:border-cyan-400/40 focus:outline-none"
            />
            <button
              type="button"
              onClick={send}
              disabled={sending || !text.trim()}
              className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-xl bg-cyan-400 text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-50"
              aria-label="전송"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          </div>
        )}
        <p className="mt-1 text-right font-display text-[9.5px] tabular-nums text-slate-600">{text.length}/500</p>
      </div>
    </section>
  );
}