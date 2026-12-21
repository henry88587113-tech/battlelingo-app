import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, Send, X } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { reportUserBug } from "@/lib/errorReporter";
import { getLang } from "@/lib/utils";

// ── 🐛 1초 문항 신고 ────────────────────────────────────────────────
// 게임을 하다가 문제가 이상하면(오타·정답 오류·보기 오류) 한 번 눌러 바로 알린다.
// 플레이어가 직접 타이핑할 필요 없이 지금 화면에 떠 있는 문제 문장이 자동으로 담긴다.
const REASONS = [
  { id: "typo", label: "오타·문장 이상" },
  { id: "answer", label: "정답이 틀림" },
  { id: "choices", label: "보기·힌트 오류" },
  { id: "other", label: "기타" },
];

export default function QuestionReportButton({ prompt = "", answer = "", gameId = "", language = "ko", roomCode = "" }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("typo");
  const [memo, setMemo] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const lastPrompt = useRef("");

  useEffect(() => {
    if (prompt) lastPrompt.current = prompt;
  }, [prompt]);

  const shown = String(prompt || lastPrompt.current || "").trim();

  const submit = async () => {
    if (sending || !shown) return;
    setSending(true);
    try {
      const payload = {
        prompt: shown.slice(0, 400),
        answer: String(answer || "").slice(0, 200),
        game_type: gameId || "",
        language: language || "ko",
        reason,
        memo: String(memo || "").slice(0, 300),
        room_code: roomCode || "",
        status: "open",
        source: "1초 문항 신고",
      };
      const [created, reported] = await Promise.all([
        base44.entities.QuestionReport.create(payload).then(() => true).catch(() => false),
        // 관제탑(배움누리 오류 잡는 귀신)의 🐛 신고함에도 같이 올려 운영진이 바로 본다.
        reportUserBug({
          site: "battlelingo",
          message: `[1초 문항 신고] ${reason} · ${gameId || "game"} · "${shown}"${memo ? ` · ${memo}` : ""}`,
        })
          .then((result) => Boolean(result?.ok))
          .catch(() => false),
      ]);
      if (!created && !reported) {
        toast.error("신고를 보내지 못했습니다. 잠시 뒤 다시 눌러 주세요.");
        return;
      }
      setSent(true);
      toast.success("문항 신고 접수! 운영진이 바로 확인합니다.");
      window.setTimeout(() => {
        setOpen(false);
        setSent(false);
        setMemo("");
      }, 1100);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <button
        type="button"
        id="bl-qreport-btn"
        onClick={() => setOpen(true)}
        title={getLang() === "en" ? "Report a problem in 1 second" : "문제가 이상하면 1초 만에 신고"}
        style={{ bottom: "calc(var(--bl-float-bars, 0px) + 64px + env(safe-area-inset-bottom))" }}
        className="fixed right-3 z-[60] inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-[#1a1204]/90 px-3 py-2 font-display text-[11px] font-bold text-amber-100 shadow-[0_8px_30px_-10px_rgba(246,222,148,0.7)] backdrop-blur transition hover:bg-[#241a06]"
      >
        <span aria-hidden="true">🐛</span>
        <span className="bl-qr-label">{getLang() === "en" ? "Report" : "1초 문항 신고"}</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/55 p-3 sm:items-center">
          <div className="w-full max-w-[380px] rounded-2xl border border-amber-300/35 bg-[#0a1224] p-3 shadow-2xl">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-300" />
              <p className="text-[13px] font-bold text-white">문항 신고</p>
              <button type="button" onClick={() => setOpen(false)} className="ml-auto rounded p-1 text-slate-500 hover:text-white" aria-label="닫기">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-2 text-[12px] text-slate-200">
              {shown || "지금 화면의 문제를 불러오는 중입니다. 문제가 뜬 뒤 다시 눌러 주세요."}
            </p>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {REASONS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setReason(item.id)}
                  className={`rounded-lg border px-2 py-1.5 text-[11px] transition ${
                    reason === item.id
                      ? "border-amber-400/60 bg-amber-400/15 text-amber-100"
                      : "border-white/12 bg-white/[0.03] text-slate-300"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <input
              value={memo}
              onChange={(event) => setMemo(event.target.value)}
              placeholder="어떤 점이 이상한가요? (선택)"
              className="mt-2 w-full rounded-lg border border-white/12 bg-black/30 px-2.5 py-2 text-[12px] text-white outline-none placeholder:text-slate-600"
            />
            <button
              type="button"
              onClick={submit}
              disabled={sending || !shown || sent}
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-300 px-3 py-2.5 font-display text-[12px] font-bold text-[#1a1204] disabled:opacity-50"
            >
              {sent ? <Check className="h-4 w-4" /> : <Send className="h-4 w-4" />}
              {sent ? "접수 완료" : sending ? "보내는 중…" : "신고 보내기"}
            </button>
            <p className="mt-1.5 text-center text-[10px] text-slate-500">신고는 익명으로 처리되며 점수에 영향이 없습니다.</p>
          </div>
        </div>
      )}
    </>
  );
}
