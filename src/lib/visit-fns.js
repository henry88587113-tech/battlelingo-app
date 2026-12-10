import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { recordPublicVisit } from "@/lib/public-stats.server";

// 방문 1건 기록. 로그인 없이 부르는 공개 함수라 requireUser 를 붙이지 않는다.
// 집계 실패가 화면 동작을 막지 않도록 항상 { ok } 로만 답한다.
export const logVisit = createServerFn({ method: "POST" })
  .validator(
    z.object({
      vid: z.string().min(4).max(64),
      viewId: z.string().min(4).max(64).optional(),
      path: z.string().max(160).optional(),
      lang: z.enum(["ko", "en"]).optional(),
      source: z.string().max(32).optional(),
      referrer: z.string().max(120).optional(),
      campaign: z.string().max(80).optional(),
      member: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    try {
      return await recordPublicVisit(data);
    } catch (error) {
      console.warn("[visit] record skipped:", error?.message || error);
      return { ok: false };
    }
  });
