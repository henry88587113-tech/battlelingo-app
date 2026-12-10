import { useEffect, useRef, useState } from "react";
import { Loader2, MessagesSquare, Send } from "lucide-react";
import ProfileAvatar from "@/components/profile/ProfileAvatar";
import { useRoomChat } from "@/hooks/useRoomChat";
import { cn } from "@/lib/utils";

const MAX_LENGTH = 200;

const timeOf = (at) => {
  const date = new Date(Number(at) || Date.now());
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
};

const teamAccent = (team) =>
  team === "red" ? "border-rose-400/30 text-rose-200" : team === "blue" ? "border-cyan-400/30 text-cyan-200" : "border-white/10 text-slate-300";

export default function RoomChat({ room, user, mySide, name, photo, height = "h-[340px]", bare = false, className }) {
  const { messages, error, send } = useRoomChat(room?.code);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [localError, setLocalError] = useState("");
  const listRef = useRef(null);

  useEffect(() => {
    const node = listRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages.length]);

  const submit = async () => {
    const text = draft.trim().slice(0, MAX_LENGTH);
    if (!text || !user?.id || sending) return;
    setDraft("");
    setLocalError("");
    setSending(true);
    try {
      const at = Date.now();
      const ok = await send({
        uid: user.id,
        email: user.email || "",
        name: name || user.full_name || user.email || "PLAYER",
        photo: photo || "",
        team: mySide || "spectator",
        text,
        at,
        kind: "user",
      });
      if (!ok) setLocalError("메시지를 보내지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } catch {
      setLocalError("메시지를 보내지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSending(false);
    }
  };

  const online = (room?.live_players || []).length;
  const shownError = localError || error;

  return (
    <div className={cn("flex flex-col overflow-hidden", !bare && "panel", className)}>
      <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2.5">
        <p className="inline-flex items-center gap-2 font-display text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-200">
          <MessagesSquare className="h-3.5 w-3.5 text-cyan-300" /> 매치 채팅
        </p>
        <span className="inline-flex items-center gap-1.5 text-[10px] text-slate-500">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> 온라인 {online}명
        </span>
      </div>

      <div ref={listRef} className={cn("flex-1 space-y-2 overflow-y-auto px-3 py-3", height)}>
        {messages.length === 0 && (
          <p className="pt-8 text-center text-[11px] leading-relaxed text-slate-600">
            아직 메시지가 없습니다.
            <br />
            첫 인사를 남겨 보세요.
          </p>
        )}
        {messages.map((message) => {
          // Join / leave lines: one centered line, no name, no avatar.
          if (message.kind === "system") {
            return (
              <div key={message.id} className="flex justify-center py-0.5">
                <span className="max-w-[92%] rounded-full border border-white/10 bg-white/5 px-3 py-1 text-center text-[11px] text-slate-400">
                  {message.text}
                  <span className="ml-1.5 font-display text-[10px] tabular-nums text-slate-600">{timeOf(message.at)}</span>
                </span>
              </div>
            );
          }
          const mine = Boolean(user?.id) && message.uid === user.id;
          return (
            <div key={message.id} className={cn("flex gap-2", mine ? "flex-row-reverse" : "flex-row")}>
              <ProfileAvatar
                name={message.name}
                photo={message.photo}
                color={message.team === "red" ? "rose" : message.team === "blue" ? "cyan" : "violet"}
                className="mt-0.5 h-6 w-6 shrink-0"
                textClassName="text-[9px]"
              />
              <div className={cn("min-w-0 max-w-[78%]", mine ? "items-end text-right" : "items-start")}>
                <div className={cn("flex items-center gap-1.5", mine && "justify-end")}>
                  <span className="truncate text-[10px] font-medium text-slate-300">{message.name || "PLAYER"}</span>
                  {message.team === "spectator" && (
                    <span className="rounded-full border border-white/10 bg-white/[0.06] px-1.5 py-px text-[8px] text-slate-400">
                      관전
                    </span>
                  )}
                  <span className="font-display text-[9px] tabular-nums text-slate-600">{timeOf(message.at)}</span>
                </div>
                <p
                  className={cn(
                    "mt-0.5 inline-block whitespace-pre-wrap break-words rounded-xl border px-2.5 py-1.5 text-[12px] leading-relaxed",
                    mine
                      ? "border-cyan-400/40 bg-cyan-400/15 text-cyan-50"
                      : `bg-white/[0.04] ${teamAccent(message.team)}`,
                  )}
                >
                  {message.text}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {shownError && <p className="px-3 pb-1 text-[10px] text-rose-300">{shownError}</p>}

      <div className="flex items-center gap-1.5 border-t border-white/10 p-2.5">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              submit();
            }
          }}
          maxLength={MAX_LENGTH}
          placeholder="메시지를 입력하세요"
          className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/30 px-2.5 py-2 text-[12px] text-slate-100 placeholder:text-slate-600 focus:border-cyan-400/40 focus:outline-none"
        />
        <button
          type="button"
          onClick={submit}
          disabled={sending || !draft.trim()}
          aria-label="메시지 전송"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-cyan-400 text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-40"
        >
          {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  );
}