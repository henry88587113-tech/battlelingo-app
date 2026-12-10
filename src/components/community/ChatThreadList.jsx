import { MessageSquare } from "lucide-react";
import { formatTime } from "@/lib/community";

export default function ChatThreadList({ threads, activeId, onSelect, loading }) {
  if (loading) {
    return (
      <div className="space-y-2 p-3">
        {[0, 1, 2].map((row) => (
          <div key={row} className="h-14 animate-pulse rounded-xl bg-white/[0.04]" />
        ))}
      </div>
    );
  }

  if (!threads.length) {
    return (
      <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
        <MessageSquare className="h-6 w-6 text-slate-600" />
        <p className="text-[11.5px] text-slate-400">아직 대화가 없습니다.</p>
        <p className="text-[10.5px] text-slate-500">매치룸 코드나 이메일로 새 대화를 시작해 보세요.</p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-white/5">
      {threads.map((thread) => {
        const active = thread.thread_id === activeId;
        return (
          <button
            key={thread.thread_id}
            type="button"
            onClick={() => onSelect(thread)}
            className={`flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition ${
              active ? "bg-cyan-400/10" : "hover:bg-white/[0.03]"
            }`}
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/[0.06] font-display text-[11px] text-cyan-200">
              {(thread.other_name || thread.other_email || "?").slice(0, 1).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span className={`min-w-0 flex-1 truncate text-[12px] ${active ? "text-cyan-100" : "text-slate-200"}`}>
                  {thread.other_name || thread.other_email}
                </span>
                <span className="shrink-0 font-display text-[9px] tabular-nums text-slate-500">
                  {formatTime(thread.last_at)}
                </span>
              </span>
              <span className="mt-0.5 block truncate text-[10.5px] text-slate-500">
                {thread.room_code ? `[${thread.room_code}] ` : ""}
                {thread.last_body}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}