import { useEffect, useRef } from "react";
import { runTournamentSchedulerPublic } from "@/lib/tournament-fns";

// 화면을 열어 둔 아무 접속자의 브라우저에서 대회 스케줄러를 돌린다.
//
// 서버 예약 실행(Base44 워크플로)은 최소 5분 간격이라, 라운드 시각에 맞춰
// 방이 열리게 하려면 참가자 화면의 tick 이 필요하다. 대회 페이지를 아무도
// 열지 않아도, 앱의 아무 화면(홈·대회·랭킹·매치룸)에 들어온 사람이 있으면 돈다.
// 서버가 꺼져 있지 않은 한 이 tick 은 멱등이다(이미 처리된 경기는 건드리지 않음).
export function useGlobalTournamentScheduler() {
  const busy = useRef(false);

  useEffect(() => {
    let alive = true;

    const tick = async () => {
      if (busy.current || !alive) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      busy.current = true;
      try {
        await runTournamentSchedulerPublic({ data: {} });
      } catch {
        // 스케줄러 tick 실패는 화면을 막지 않는다.
      } finally {
        busy.current = false;
      }
    };

    // 첫 tick 은 화면이 그려진 뒤 조금 늦게, 이후에는 30초 간격.
    const start = setTimeout(tick, 4000);
    const timer = setInterval(tick, 30000);
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      clearTimeout(start);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
}
