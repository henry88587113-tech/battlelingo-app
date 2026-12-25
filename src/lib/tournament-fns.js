import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import {
  auditListFor,
  autoAssignReservationsFor,
  createPipelineTournamentFor,
  decideEntryFor,
  importTeamsFor,
  forfeitMatchFor,
  markNoShowFor,
  pipelineFor,
  publicTournamentFor,
  publicTournamentListFor,
  purgeTournamentFor,
  registerEntryFor,
  reopenMatchFor,
  reportMatchScoreFor,
  reserveSlotFor,
  resendNoticeFor,
  setMatchPlayersFor,
  setStageStatusFor,
  setStageTimeFor,
  setTournamentOptionsFor,
  startBracketFor,
  submitQualifierScoreFor,
  verifyEntryFor,
  checkRosterAccountsFor,
  fixRosterEmailFor,
  myTournamentHeroFor,
} from "@/lib/tournament.server";
import {
  ensureMatchRoomFor,
  openMatchRoomForAdmin,
  runTournamentSchedulerFor,
  setMatchScheduleFor,
} from "@/lib/tournamentScheduler.server";
import { startRoundNowFor } from "@/lib/tournament.server";

const STAGE_KEY = z.enum(["ENTRY", "QUALIFIER", "TOP100", "TOP32", "GROUP", "R64", "R32", "R16", "QF", "SF", "FINAL"]);

function requireAdmin(user) {
  if (user?.role !== "admin") {
    throw Object.assign(new Error("관리자만 사용할 수 있습니다."), { status: 403 });
  }
}

// 대회 목록은 비로그인 게스트도 볼 수 있어야 한다(QR로 들어온 관중·대진표 열람).
// 개인정보 없는 공개용 목록을 서비스 롤로 읽어 돌려준다.
export const listTournaments = createServerFn({ method: "GET" }).handler(async ({ context }) => {
  return publicTournamentListFor(context.getBase44());
});

export const getTournament = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ tournamentId: z.string().min(1) }))
  .handler(async ({ data, context }) =>
    pipelineFor(context.getBase44(), context.user, data.tournamentId).catch((error) => {
      if (error.status === 404) return null;
      throw error;
    }),
  );

export const registerEntry = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      tournamentId: z.string().min(1),
      nickname: z.string().min(2).max(20),
      country: z.string().min(1).max(40),
      age_band: z.enum(["teens", "20s", "30s", "40s", "50s_plus"]),
      school: z.string().max(60).optional(),
      team_label: z.string().max(40).optional(),
      privacy_consent: z.boolean(),
    }),
  )
  .handler(async ({ data, context }) => registerEntryFor(context.getBase44(), context.user, data));

export const verifyEntry = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ entryId: z.string().min(1), code: z.string().min(4).max(8) }))
  .handler(async ({ data, context }) => verifyEntryFor(context.getBase44(), context.user, data));

export const reserveSlot = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      tournamentId: z.string().min(1),
      stageKey: z.enum(["QUALIFIER", "TOP100"]),
      slotAt: z.string().min(4),
    }),
  )
  .handler(async ({ data, context }) => reserveSlotFor(context.getBase44(), context.user, data));

export const submitQualifier = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      tournamentId: z.string().min(1),
      totalScore: z.number().min(0).max(2000000),
      accuracy: z.number().min(0).max(100),
      coreScore: z.number().min(0).max(2000000),
      durationMs: z.number().min(0).max(86400000),
    }),
  )
  .handler(async ({ data, context }) => submitQualifierScoreFor(context.getBase44(), context.user, data));

export const createPipelineTournament = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      name: z.string().min(2).max(80),
      description: z.string().max(400).optional(),
      size: z.number().int().min(2).max(64),
      mode: z.enum(["1v1", "2v2", "3v3"]),
      pipeline: z.enum(["team_bracket", "open"]),
      format: z.enum(["single", "relay5"]).optional(),
      // 영어 대회(language: "en")가 zod 에서 잘려 ko 로 저장되던 문제 수정 — 대회 언어를 그대로 통과시킨다.
      language: z.enum(["ko", "en"]).optional(),
      difficulty: z.enum(["all", "beginner", "intermediate", "advanced"]).optional(),
      relayGames: z.array(z.string().max(40)).max(8).optional(),
      questionsPerGame: z.number().int().min(1).max(30).optional(),
      teams: z.array(z.string().max(40)).max(64).optional(),
      teamCapacity: z.number().int().min(2).max(64).optional(),
      thirdPlace: z.boolean().optional(),
      skipQualifier: z.boolean().optional(),
      waveSize: z.number().int().min(1).max(32).optional(),
      walkoverGraceMinutes: z.number().int().min(1).max(30).optional(),
      starts_at: z.string().max(40).optional(),
      ends_at: z.string().max(40).optional(),
      registration_close_at: z.string().max(40).optional(),
      eligibility: z.string().max(200).optional(),
      prize: z.string().max(200).optional(),
      rules: z.string().max(600).optional(),
      target_players: z.number().min(0).max(100000).optional(),
      max_concurrent: z.number().min(0).max(100000).optional(),
      ops_hours: z.string().max(80).optional(),
      country_note: z.string().max(120).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return createPipelineTournamentFor(context.getBase44(), context.user, {
      ...data,
      relay_games: data.relayGames,
    });
  });

// 운영진 명단 붙여넣기: 팀·팀원·참가 승인을 한 번에 처리한다.
export const adminImportTeams = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ tournamentId: z.string().min(1), text: z.string().min(1).max(20000) }))
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return importTeamsFor(context.getBase44(), context.user, data);
  });

// 라운드 전체를 지금 동시에 시작(방 병렬 개설).
export const adminStartRoundNow = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ tournamentId: z.string().min(1), stageKey: z.string().max(20).optional() }))
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return startRoundNowFor(context.getBase44(), context.user, data);
  });

export const adminDecideEntry = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      entryId: z.string().min(1),
      decision: z.enum(["APPROVED", "REJECTED", "REVIEW", "DISQUALIFIED"]),
      reason: z.string().max(200).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return decideEntryFor(context.getBase44(), context.user, data);
  });

export const adminAutoAssign = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ tournamentId: z.string().min(1), stageKey: z.enum(["QUALIFIER", "TOP100"]) }))
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return autoAssignReservationsFor(context.getBase44(), context.user, data);
  });

export const adminSetStageStatus = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      tournamentId: z.string().min(1),
      key: STAGE_KEY,
      status: z.enum(["LOCKED", "OPEN", "IN_PROGRESS", "PROVISIONAL", "CONFIRMED"]),
      reason: z.string().max(200).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return setStageStatusFor(context.getBase44(), context.user, data);
  });

export const adminSetStageTime = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      tournamentId: z.string().min(1),
      key: STAGE_KEY,
      openAt: z.string().max(40).optional(),
      closeAt: z.string().max(40).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return setStageTimeFor(context.getBase44(), context.user, data);
  });

export const adminStartBracket = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ tournamentId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return startBracketFor(context.getBase44(), context.user, data.tournamentId);
  });

// 3·4위전·웨이브 크기 등 대회 옵션 변경(64강 규모는 3·4위전 기본 OFF).
export const adminSetTournamentOptions = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      tournamentId: z.string().min(1),
      thirdPlace: z.boolean().optional(),
      skipQualifier: z.boolean().optional(),
      waveSize: z.number().int().min(1).max(32).optional(),
      qualifyTeams: z.number().int().min(2).max(64).optional(),
      walkoverGraceMinutes: z.number().int().min(1).max(30).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return setTournamentOptionsFor(context.getBase44(), context.user, data);
  });

// H-3b: 명단 이메일 ↔ 실제 가입 계정 대조
export const adminCheckRosterAccounts = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ tournamentId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return checkRosterAccountsFor(context.getBase44(), context.user, data);
  });

// H-3b: 명단 이메일 원클릭 수정(계정·신청·방 좌석까지 함께 갱신)
export const adminFixRosterEmail = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      tournamentId: z.string().min(1),
      teamLabel: z.string().max(80),
      oldEmail: z.string().max(120),
      newEmail: z.string().min(3).max(120),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return fixRosterEmailFor(context.getBase44(), context.user, data);
  });

export const adminReportMatch = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      matchId: z.string().min(1),
      scoresA: z.array(z.number().min(0).max(2000000)).max(3),
      scoresB: z.array(z.number().min(0).max(2000000)).max(3),
      winner: z.enum(["a", "b"]).optional(),
      reason: z.string().max(200).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return reportMatchScoreFor(context.getBase44(), context.user, data);
  });

// 마이페이지 맨 위 "내 경기 바로 입장" 히어로(지금 할 일 딱 하나 + 단계 불빛 막대 데이터).
// 로그인한 사람의 참가 행만 이메일 조건으로 읽는다(300명 명단 통째 읽기 금지).
// fresh: true → 대진표·단계 캐시를 건너뛰고 방금 읽는다(경기방에서 막 나온 직후).
export const getMyTournamentHero = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ fresh: z.boolean().optional() }).optional())
  .handler(async ({ data, context }) => myTournamentHeroFor(context.getBase44(), context.user, { fresh: Boolean(data?.fresh) }));

// 게스트(비로그인)용 대회 상세: 대진표·예선 순위·일정 읽기 전용.
export const getPublicTournament = createServerFn({ method: "GET" })
  .validator(z.object({ tournamentId: z.string().min(1).max(60) }))
  .handler(async ({ data, context }) => publicTournamentFor(context.getBase44(), data.tournamentId));

export const adminForfeit = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      matchId: z.string().min(1),
      side: z.enum(["a", "b"]),
      reason: z.string().max(200).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return forfeitMatchFor(context.getBase44(), context.user, data);
  });

export const adminNoShow = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      matchId: z.string().min(1),
      side: z.enum(["a", "b"]),
      reason: z.string().max(200).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return markNoShowFor(context.getBase44(), context.user, data);
  });

export const adminReopenMatch = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ matchId: z.string().min(1), reason: z.string().max(200).optional() }))
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return reopenMatchFor(context.getBase44(), context.user, data);
  });

export const adminSetMatchPlayers = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      matchId: z.string().min(1),
      side: z.enum(["a", "b"]),
      names: z.array(z.string().max(30)).max(3),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return setMatchPlayersFor(context.getBase44(), context.user, data);
  });

export const adminResendNotice = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ tournamentId: z.string().min(1), message: z.string().max(400).optional() }))
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return resendNoticeFor(context.getBase44(), context.user, data);
  });

export const adminPurgeTournament = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ tournamentId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return purgeTournamentFor(context.getBase44(), context.user, data.tournamentId);
  });

// Opens (or returns) a scheduled tournament room for a player.
export const ensureMatchRoom = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ matchId: z.string().min(1) }))
  .handler(async ({ data, context }) => ensureMatchRoomFor(context.getBase44(), data.matchId));

// Client tick: opens due rooms and rules no-shows. Idempotent.
// 비로그인 방문자(관중·QR 입장)의 화면에서도 스케줄러가 돌 수 있게 하는 공개 진입점.
// 하는 일은 로그인 사용자의 것과 같고(멱등), 대회 페이지를 아무도 열지 않아도
// 참가자·관중 중 한 명이라도 접속해 있으면 라운드가 진행된다.
export const runTournamentSchedulerPublic = createServerFn({ method: "POST" })
  .validator(z.object({ tournamentId: z.string().max(60).optional() }))
  .handler(async ({ data, context }) => {
    return runTournamentSchedulerFor(context.getBase44(), { email: "system" }, data?.tournamentId || "");
  });

export const runTournamentScheduler = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ tournamentId: z.string().max(60).optional() }))
  .handler(async ({ data, context }) =>
    runTournamentSchedulerFor(context.getBase44(), context.user, data.tournamentId || ""),
  );

export const adminSetMatchSchedule = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ matchId: z.string().min(1), scheduledAt: z.string().min(4).max(40) }))
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    const updated = await setMatchScheduleFor(context.getBase44(), context.user, data);
    const summary = await runTournamentSchedulerFor(context.getBase44(), context.user, updated.tournament_id);
    return { match: updated, summary };
  });

export const adminOpenMatchRoom = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ matchId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return openMatchRoomForAdmin(context.getBase44(), context.user, data);
  });

export const listAuditLogs = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(
    z.object({
      tournamentId: z.string().max(60).optional(),
      action: z.string().max(60).optional(),
      search: z.string().max(60).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context.user);
    return auditListFor(context.getBase44(), data);
  });