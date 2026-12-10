import { Loader2, LogOut } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

// The wording depends on who is leaving: a host takes the room with them,
// unless it is a tournament room that the bracket still points at.
export default function LeaveRoomDialog({ open, onOpenChange, isHost, tournament, busy, onConfirm }) {
  const description = isHost
    ? tournament
      ? "대회 경기 방이라 방은 유지됩니다. 방장 자리에서 빠지고 남은 참가자에게 안내가 표시됩니다."
      : "방장이 나가면 방이 삭제됩니다. 계속하시겠습니까?"
    : "방에서 나가시겠습니까? 슬롯에서 빠지고 대기실로 이동합니다.";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-white/10 bg-[#070d24] sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-display text-lg text-white">방 나가기</DialogTitle>
          <DialogDescription className="text-xs leading-relaxed text-slate-400">{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            disabled={busy}
            className="rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/[0.08] disabled:opacity-60"
          >
            취소
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/15 px-4 py-2 font-display text-xs font-semibold text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LogOut className="h-3.5 w-3.5" />}
            나가기
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}