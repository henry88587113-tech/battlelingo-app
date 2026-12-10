import { useState } from "react";
import { Hash, Mail } from "lucide-react";
import { dmThreadId } from "@/lib/community";
import { getRoomPeers } from "@/lib/community-fns";

export default function NewChatPanel({ me, onStart }) {
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const lookup = async (event) => {
    event.preventDefault();
    if (code.trim().length < 3) {
      setError("매치룸 코드를 입력해 주세요.");
      return;
    }
    setBusy(true);
    setError("");
    setResult(null);
    try {
      setResult(await getRoomPeers({ data: { code: code.trim().toUpperCase() } }));
    } catch (err) {
      setError(err?.message || "매치룸을 찾지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const startEmail = (event) => {
    event.preventDefault();
    const value = email.trim();
    if (!value.includes("@") || value.length < 5) {
      setError("이메일 주소를 확인해 주세요.");
      return;
    }
    setError("");
    onStart(dmThreadId(me, value));
  };

  return (
    <div className="space-y-2.5 border-b border-white/5 bg-white/[0.02] p-3">
      <form onSubmit={lookup} className="flex gap-1.5">
        <input
          value={code}
          onChange={(event) => setCode(event.target.value.toUpperCase())}
          maxLength={8}
          placeholder="매치룸 코드 (예: 2PM7G9)"
          className="min-w-0 flex-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-2 font-display text-[11px] tracking-[0.08em] text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy}
          className="shrink-0 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-3 py-2 text-[11px] text-cyan-100 transition hover:bg-cyan-400/20 disabled:opacity-50"
        >
          <Hash className="h-3.5 w-3.5" />
        </button>
      </form>

      <form onSubmit={startEmail} className="flex gap-1.5">
        <input
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="상대 이메일로 대화 시작"
          className="min-w-0 flex-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-2 text-[11px] text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
        />
        <button
          type="submit"
          className="shrink-0 rounded-lg border border-white/15 px-3 py-2 text-[11px] text-slate-300 transition hover:border-white/30"
        >
          <Mail className="h-3.5 w-3.5" />
        </button>
      </form>

      {error && <p className="text-[10.5px] text-rose-300">{error}</p>}

      {result && (
        <div className="space-y-1.5">
          <p className="font-display text-[9px] uppercase tracking-[0.16em] text-slate-500">
            {result.room.title} · {result.room.code}
          </p>
          {result.peers.length === 0 ? (
            <p className="text-[10.5px] text-slate-500">이 룸에는 아직 상대가 없습니다.</p>
          ) : (
            result.peers.map((peer) => (
              <button
                key={peer.email}
                type="button"
                onClick={() => onStart(dmThreadId(me, peer.email))}
                className="flex w-full items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-left transition hover:border-cyan-400/40"
              >
                <span className="min-w-0 flex-1 truncate text-[11.5px] text-slate-200">{peer.name}</span>
                <span className="shrink-0 text-[9px] text-slate-500">{peer.team}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}