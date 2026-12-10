import { createFileRoute } from "@tanstack/react-router";
import { runTournamentSchedulerFor } from "@/lib/tournamentScheduler.server";

// 서버 스케줄러 진입점.
//
// Base44 예약 워크플로(`대회 스케줄러 1분`)가 1분마다 이 주소를 호출한다.
// 대회 페이지나 관리자 화면을 아무도 열지 않아도, 단계 시각이 되면
// 방 개설 · 입장 판정 · 예선 확정 후 본선 대진 생성이 서버에서 돌아간다.
//
// 하는 일은 대회 페이지의 useTournamentScheduler 와 같다(같은 함수).
// GET /api/tournament-scheduler            → 진행 중인 대회 전체
// GET /api/tournament-scheduler?tournament=<id> → 그 대회만
export const Route = createFileRoute("/api/tournament-scheduler")({
  server: {
    handlers: {
      GET: async ({ request, context }) => {
        const url = new URL(request.url);
        const tournamentId = String(url.searchParams.get("tournament") || "").trim();
        try {
          const summary = await runTournamentSchedulerFor(context.getBase44(), { email: "system" }, tournamentId);
          return Response.json({ ok: true, at: new Date().toISOString(), tournament: tournamentId || "all", summary });
        } catch (error) {
          return Response.json(
            { ok: false, at: new Date().toISOString(), error: error?.message || "scheduler failed" },
            { status: 500 },
          );
        }
      },
    },
  },
});
