// course-fns.js — 🏆 「오늘의 대회」 코스 서버 함수 껍데기 (createServerFn)
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import {
  adminCourseListFor,
  closeCourseFor,
  createCourseFromPresetFor,
  getCourseStateFor,
  getTodayCourseFor,
  joinCourseFor,
  startCourseFor,
  submitCourseRoundFor,
} from "@/lib/course.server";

function requireAdmin(user) {
  if (user?.role !== "admin") {
    throw Object.assign(new Error("관리자만 사용할 수 있습니다."), { status: 403 });
  }
}

// 홈·마이페이지 맨 위 「오늘의 대회」 카드 1개 — 비로그인도 읽는다(로그인했으면 내 도장 포함).
export const getTodayCourse = createServerFn({ method: "GET" }).handler(async ({ context }) => {
  let user = null;
  try {
    user = await context.getBase44().auth.me();
  } catch {
    user = null;
  }
  return getTodayCourseFor(context.getBase44(), user);
});

export const getCourseState = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ courseId: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => getCourseStateFor(context.getBase44(), context.user, data));

export const joinCourse = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ courseId: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => joinCourseFor(context.getBase44(), context.user, data));

export const startCourse = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ courseId: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => startCourseFor(context.getBase44(), context.user, data));

export const submitCourseRound = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      courseId: z.string().min(1).max(80),
      roundIndex: z.number().int().min(1).max(10),
      score: z.number().min(0).max(1000),
      accuracy: z.number().min(0).max(100).optional(),
      combo: z.number().min(0).max(500).optional(),
      elapsedMs: z.number().min(0).max(3600000).optional(),
      timeLeftMs: z.number().min(0).max(60000).optional(),
      tidySet: z.string().max(40).optional(),
      tidyWrong: z.number().min(0).max(99).optional(),
      tidySlots: z.array(z.string().max(60)).max(12).optional(),
    }),
  )
  .handler(async ({ data, context }) => submitCourseRoundFor(context.getBase44(), context.user, data));

// ── 관리자 ──
export const createCoursePreset = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      preset: z.enum(["single1", "relay3", "relay5"]),
      name: z.string().max(60).optional(),
      games: z.array(z.string().max(40)).max(8).optional(),
      language: z.enum(["ko", "en"]).optional(),
      difficulty: z.enum(["all", "beginner", "intermediate", "advanced"]).optional(),
      questionsPerGame: z.number().int().min(1).max(30).optional(),
      timeBudgetMin: z.number().int().min(1).max(60).optional(),
      startsAt: z.string().max(60).optional(),
      endsAt: z.string().max(60).optional(),
      seed: z.string().max(80).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return createCourseFromPresetFor(context.getBase44(), context.user, data);
  });

export const closeCourse = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ courseId: z.string().min(1).max(80) }))
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return closeCourseFor(context.getBase44(), context.user, data);
  });

export const listAdminCourses = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context.user);
    return adminCourseListFor(context.getBase44(), context.user);
  });
