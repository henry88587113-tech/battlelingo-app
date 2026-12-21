import { useEffect, useState } from "react";
import { AlertTriangle, Clock } from "lucide-react";
import { serverNow } from "@/lib/serverClock";
import { requiredPlayersOf } from "@/lib/roomFlow";

// C-4: 지각·정원 미달 유예 안내 배너.
//  · 유예 전: "지금 N/M명 · MM:SS 남음 — 다 모이면 정상 진행"
//  · 유예 후: "인원이 많은 팀 승리로 자동 처리됩니다 (잠시만 기다려 주세요)"
//  · 몰수 종료: "기권 승 · 인원 미달로 종료"
// 기준 시각은 서버와 같은 식: max(예정 시각, 방이 열린 시각) + 유예.
export default function RoomWalkoverNotice({ room, present = 0, status = "waiting" }) {
  const [now, setNow] = useState(() => serverNow());

  useEffect(() => {
    const timer = setInterval(() => setNow(serverNow()), 500);
    return () => clearInterval(timer);
  }, []);

  if (!room?.tournament_id || !room?.scheduled_at) return null;
  const en = room.language === "en";
  const required = requiredPlayersOf(room);
  const grace = Math.max(1, Number(room.walkover_grace_minutes) || 5);
  const sched = Date.parse(room.scheduled_at || "");
  const opened = Date.parse(room.opened_at || room.created_date || "");
  const anchor = Math.max(Number.isFinite(sched) ? sched : 0, Number.isFinite(opened) ? opened : 0);
  if (!anchor) return null;
  const deadline = anchor + grace * 60000;
  // 2026-12-21 KHUN92: 기기 시계가 크게 틀린 폰에서 유예 표시가 "135:16 남음"처럼 나왔다.
  //  · 남은 시간은 음수·한 시간 초과를 표시하지 않는다(60분 미만으로 제한, 초과 시 "잠시 후").
  const rawLeft = Math.max(0, Math.ceil((deadline - now) / 1000));
  const left = Math.min(rawLeft, 59 * 60 + 59);
  const clock = rawLeft > 59 * 60 + 59 ? (en ? "soon" : "잠시 후") : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;

  if (status === "finished") {
    if (room.winner_reason === "forfeit") {
      return (
        <div className="flex items-center gap-2 rounded-xl border border-rose-400/40 bg-rose-500/10 px-4 py-2.5 text-[12px] text-rose-100" data-testid="walkover-notice">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          {en
            ? "Win by forfeit — the match ended because one team was short of players."
            : "기권 승 · 인원 미달로 경기가 종료되었습니다."}
        </div>
      );
    }
    if (room.winner_reason === "double_forfeit") {
      return (
        <div className="flex items-center gap-2 rounded-xl border border-slate-500/40 bg-slate-500/10 px-4 py-2.5 text-[12px] text-slate-200" data-testid="walkover-notice">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          {en ? "Both teams did not show up — this match is void." : "양 팀 모두 입장하지 않아 무효 처리되었습니다."}
        </div>
      );
    }
    return null;
  }

  if (present >= required) return null;

  if (now < deadline) {
    return (
      <div
        className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-2.5 text-[12px] text-amber-100"
        data-testid="walkover-notice"
      >
        <Clock className="h-3.5 w-3.5 shrink-0" />
        <span>
          {en
            ? `${required} players are needed (now ${present}/${required}) · ${clock} left. When the grace time ends, the team with more players wins.`
            : `정원 ${required}명이 모여야 해요 (지금 ${present}/${required}명) · ${clock} 남음. 유예가 끝나면 인원이 많은 팀이 이겨요!`}
        </span>
      </div>
    );
  }

  return (
    <div
      className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-400/50 bg-rose-500/15 px-4 py-2.5 text-[12px] text-rose-100"
      data-testid="walkover-notice"
    >
      <AlertTriangle className="h-3.5 w-3.5 shrink-0 animate-pulse" />
      <span>
        {en
          ? "The grace time is over — the team with more players will be ruled the winner automatically. Please wait a moment."
          : "유예 시간이 끝났어요 — 인원이 많은 팀이 승리로 자동 처리됩니다. 잠시만 기다려 주세요!"}
      </span>
    </div>
  );
}
