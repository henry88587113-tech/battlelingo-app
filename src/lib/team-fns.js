import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import {
  confirmTeamMemberFor,
  decideTeamFor,
  registerTeamFor,
  swapReserveFor,
  teamBoardFor,
  updateTeamFor,
} from "@/lib/team.server";

const MEMBER = z.object({
  name: z.string().max(30),
  email: z.string().max(120),
});

function requireAdmin(user) {
  if (user?.role !== "admin") {
    throw Object.assign(new Error("관리자만 사용할 수 있습니다."), { status: 403 });
  }
}

// 공개 보드: 로그인하지 않아도 팀 신청 현황을 볼 수 있다.
export const getTeamBoard = createServerFn({ method: "GET" })
  .validator(z.object({ tournamentId: z.string().max(60).optional() }).optional())
  .handler(async ({ data, context }) => {
    // 로그인한 방문자면 자기 정보·관리자 여부를 함께 넘긴다(비로그인은 빈 값).
    let user = null;
    try {
      user = await context.getBase44().auth.me();
    } catch {
      user = null;
    }
    return teamBoardFor(context.getBase44(), {
      tournamentId: data?.tournamentId || "",
      viewerEmail: user?.email || "",
      viewerRole: user?.role || "",
      viewerName: user?.full_name || "",
    });
  });

export const registerTeam = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      tournamentId: z.string().max(60).optional(),
      teamName: z.string().min(1).max(30),
      // 한글 팀명(선택) — 입력하지 않으면 빈 문자열/생략.
      teamNameKo: z.string().max(30).optional(),
      // 3명(주전 3명)만 신청한다. 후보·예비 선수는 받지 않는다.
      // 실제 정원(1:1=1명·2:2=2명·3:3=3명)은 팀 서버가 대회 모드로 판정한다.
      members: z.array(MEMBER).min(1).max(3),
    }),
  )
  .handler(async ({ data, context }) =>
    registerTeamFor(context.getBase44(), context.user, {
      tournamentId: data.tournamentId || "",
      teamName: data.teamName,
      teamNameKo: data.teamNameKo || "",
      members: data.members,
    }),
  );

// 후보 1명 투입(경기 시작 전 1회). 팀장·운영진이 사용한다.
export const swapReserve = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      registrationId: z.string().min(1).max(60),
      outEmail: z.string().max(120).optional(),
    }),
  )
  .handler(async ({ data, context }) => swapReserveFor(context.getBase44(), context.user, data));

export const confirmTeamMember = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ code: z.string().min(4).max(10), name: z.string().max(30).optional() }))
  .handler(async ({ data, context }) => confirmTeamMemberFor(context.getBase44(), context.user, data));

export const adminAddTeam = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      tournamentId: z.string().max(60).optional(),
      teamName: z.string().min(1).max(30),
      teamNameKo: z.string().max(30).optional(),
      // 대회 모드에 맞는 정원(1~3명)은 registerTeamFor 가 대회 문서로 검증한다.
      members: z.array(MEMBER).min(1).max(3),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return registerTeamFor(context.getBase44(), context.user, {
      tournamentId: data.tournamentId || "",
      teamName: data.teamName,
      teamNameKo: data.teamNameKo || "",
      members: data.members,
      bypassDeadline: true,
    });
  });

export const adminUpdateTeam = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      registrationId: z.string().min(1),
      teamName: z.string().min(1).max(30),
      teamNameKo: z.string().max(30).optional(),
      // 대회 모드에 맞는 정원(1~3명)은 updateTeamFor 가 대회 문서로 검증한다.
      members: z.array(MEMBER).min(1).max(3),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return updateTeamFor(context.getBase44(), context.user, data);
  });

export const adminDecideTeam = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      registrationId: z.string().min(1),
      status: z.enum(["APPROVED", "REJECTED", "PENDING"]),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return decideTeamFor(context.getBase44(), context.user, data);
  });