import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { recordQuizEvent } from "@/lib/quiz-funnel.server";

// /q 퀴즈 퍼널 1건. 로그인 없이 부르는 공개 함수라 requireUser 를 붙이지 않는다.
// 집계 실패가 퀴즈 동작을 막지 않도록 항상 { ok } 로만 답한다.
export const logQuizEvent = createServerFn({ method: "POST" })
  .validator(
    z.object({
      event: z.enum(["quiz_started", "quiz_answered", "quiz_finished", "cta_clicked"]),
      score: z.number().int().min(0).max(3).optional(),
    }),
  )
  .handler(async ({ data }) => {
    try {
      return await recordQuizEvent(data);
    } catch (error) {
      console.warn("[quiz-funnel] record skipped:", error?.message || error);
      return { ok: false };
    }
  });
