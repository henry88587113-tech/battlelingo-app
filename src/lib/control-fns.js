import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { controlBoardFor, controlMatchDetailFor, controlTournamentListFor } from "@/lib/control.server";

// 컨트롤 타워는 운영진 전용 화면이다. 서버 함수에서도 관리자만 통과시킨다
// (비로그인은 requireUser 가 401, 로그인 일반 회원은 아래 requireAdmin 이 403).
function requireAdmin(user) {
  if (user?.role !== "admin") {
    throw Object.assign(new Error("관리자만 사용할 수 있습니다."), { status: 403 });
  }
}

export const listControlTournaments = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context.user);
    return controlTournamentListFor(context.getBase44());
  });

export const getControlBoard = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ tournamentId: z.string().min(1).max(60) }))
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return controlBoardFor(context.getBase44(), data.tournamentId);
  });

export const getControlMatchDetail = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ matchId: z.string().min(1).max(60) }))
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return controlMatchDetailFor(context.getBase44(), data);
  });
