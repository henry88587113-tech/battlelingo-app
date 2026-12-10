import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "@/lib/auth-middleware";
import { honorBadgesFor } from "@/lib/honor.server";

// 마이페이지 명예 등록증: 참가자 등록증 + 랭킹 1·2·3위 30일 유지 메달 등록증.
export const getMyHonorBadges = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    return honorBadgesFor(context.getBase44(), context.user);
  });
