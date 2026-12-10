import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { badgeByNumberFor, badgesForUser } from "@/lib/badge.server";

// 마이페이지 "내 등록증": 내가 팀원으로 있는 대회마다 내 배지 한 장.
export const getMyBadges = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    return badgesForUser(context.getBase44(), context.user);
  });

// 운영진 스캔용 본인 확인: 참가번호로 이름·팀명·대회를 조회한다. 비로그인 공개.
export const getBadgeByNumber = createServerFn({ method: "GET" })
  .validator(z.object({ number: z.string().min(3).max(40) }))
  .handler(async ({ data, context }) => {
    return badgeByNumberFor(context.getBase44(), data.number);
  });
