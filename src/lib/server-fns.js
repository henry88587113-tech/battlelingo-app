import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { QUESTION_BANK } from "@/lib/questionBank";
import { ENGLISH_BANK } from "@/lib/englishBank";
import { ENGLISH_BEGINNER_BANK } from "@/lib/englishBeginnerBank";
import { normalizeKo } from "@/lib/gameUtils";
import { GAME_TYPES } from "@/lib/gameUtils";
import { orientEnglish } from "@/lib/questionText";
import {
  clearBotSeatsFor,
  createBotRoomFor,
  createRoomFor,
  createTournamentFor,
  deleteRoomFor,
  ensureAnnouncementSeed,
  ensureArenaSeed,
  ensureEnglishSeed,
  fillBotSeatsFor,
  finishRoomFor,
  joinRoomFor,
  leaveRoomFor,
  reapStaleRoomFor,
  saveSoloScore,
  startBracketFor,
  startRoomRoundFor,
  submitBotScoreFor,
  submitRoomScore,
} from "@/lib/arena.server";
import {
  deleteQuestionFor,
  deleteTournamentFor,
  forceDrawFor,
  getBroadcastConfigFor,
  importQuestionsFor,
  recordViewerAnswerFor,
  rematchRoomFor,
  resetTournamentFor,
  resetViewerResponsesFor,
  saveBroadcastConfigFor,
  saveQuestionFor,
} from "@/lib/admin.server";
import { getMemberHistoryFor, getMemberInsightsFor } from "@/lib/insights.server";
import { aggregateEscapeRankings } from "@/lib/escapeRanking";
import { getMemberGameDetailFor, getMemberGameHistoryFor } from "@/lib/member-history.server";
import {
  cancelFriendRequestFor,
  getFriendOverviewFor,
  removeFriendFor,
  respondFriendRequestFor,
  searchMembersFor,
  sendFriendRequestByEmail as sendFriendRequestByEmailFor,
  sendFriendRequestFor,
} from "@/lib/friends.server";

const GAME_TYPE = z.enum(GAME_TYPES);
const MODE = z.enum(["1v1", "2v2", "3v3"]);
const FORMAT = z.enum(["single", "relay5"]);
const DIFFICULTY = z.enum(["all", "beginner", "intermediate", "advanced"]);
const QUESTIONS_PER_GAME = z.number().int().min(1).max(30).optional();
const RELAY = z.array(z.string()).max(8).optional();
const SCORE = z.object({
  gameType: GAME_TYPE,
  score: z.number().min(0).max(2000000),
  accuracy: z.number().min(0).max(100),
  combo: z.number().min(0).max(500),
  // 2026-12-28 🧹 싹 정리 스피드 — 남은 시간(0.1초 동점 기준) · 같은 세트 시드 검수용
  timeLeftMs: z.number().min(0).max(60000).optional(),
  tidySet: z.string().max(40).optional(),
  tidySeed: z.string().max(80).optional(),
  tidyWrong: z.number().min(0).max(99).optional(),
  tidySlots: z.array(z.string().max(60)).max(12).optional(),
});

export const getQuestions = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    await ensureArenaSeed(base44);
    const page = await base44.asServiceRole.entities.Question.list({ sort: "created_date", limit: 500 });
    const items = (page.items || []).filter((question) => question.language !== "en");
    // 문제 은행(코드)에만 있는 문항도 함께 내보낸다. DB 목록이 500건으로 잘리거나
    // 관리자가 은행 문항을 지운 경우에도 게임·비로그인 체험·관리자 화면이 같은
    // 문항 집합을 보도록, DB에 없는 은행 문항만 뒤에 붙인다(중복 없음).
    const keyOf = (question) => `${question.game_type}|${normalizeKo(question.prompt || "")}|${normalizeKo(question.answer || "")}`;
    // 같은 문항이 DB에 옛 보기로 남아 있어도 코드의 최신 보기·허용답·해설을 쓰게 합친다.
    const bankByKey = new Map(QUESTION_BANK.map((question) => [keyOf(question), question]));
    const withBank = (items || []).map((question) => {
      const bank = bankByKey.get(keyOf(question));
      if (!bank) return question;
      return {
        ...question,
        ...(Array.isArray(bank.choices) ? { choices: bank.choices } : {}),
        ...(Array.isArray(bank.accepts) ? { accepts: bank.accepts } : {}),
        ...(bank.explanation ? { explanation: bank.explanation } : {}),
        ...(bank.prompt_en ? { prompt_en: bank.prompt_en } : {}),
      };
    });
    const seen = new Set(withBank.map(keyOf));
    const extra = QUESTION_BANK.filter((question) => !seen.has(keyOf(question)));
    return withBank.length || extra.length ? [...withBank, ...extra] : QUESTION_BANK;
  });

export const getEnglishQuestions = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    await ensureEnglishSeed(base44);
    const page = await base44.asServiceRole.entities.Question.list({ sort: "created_date", limit: 500 });
    const items = (page.items || []).filter((question) => question.language === "en").map(orientEnglish);
    // 한국어와 같은 이유로, DB에 아직 없는 영어 문제 은행 문항도 함께 내보낸다.
    const keyOf = (question) => `${question.game_type}|${normalizeKo(question.prompt || "")}|${normalizeKo(question.answer || "")}`;
    const bankAll = ENGLISH_BANK.map(orientEnglish);
    const bankByKey = new Map(bankAll.map((question) => [keyOf(question), question]));
    const withBank = items.map((question) => {
      const bank = bankByKey.get(keyOf(question));
      if (!bank) return question;
      return {
        ...question,
        ...(Array.isArray(bank.choices) ? { choices: bank.choices } : {}),
        ...(Array.isArray(bank.accepts) ? { accepts: bank.accepts } : {}),
        ...(bank.explanation ? { explanation: bank.explanation } : {}),
        ...(bank.prompt_en ? { prompt_en: bank.prompt_en } : {}),
      };
    });
    const seen = new Set(withBank.map(keyOf));
    const extra = bankAll.filter((question) => !seen.has(keyOf(question)));
    // 초보자 전용 300문항(예선 150 / 본선 150, round 필드로 구분)도 함께 내보낸다.
    // 대회 난이도가 "초보자"일 때 이 문항들이 실제 출제 풀이 된다.
    const seenAll = new Set([...seen, ...extra.map(keyOf)]);
    const beginner = ENGLISH_BEGINNER_BANK.map(orientEnglish).filter((question) => !seenAll.has(keyOf(question)));
    return [...withBank, ...extra, ...beginner];
  });

export const getAnnouncements = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    await ensureAnnouncementSeed(base44);
    const page = await base44.entities.Announcement.list({ sort: "-published_at", limit: 60 });
    return page.items || [];
  });

export const getRankings = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(
    z.object({
      language: z.enum(["all", "ko", "en"]).optional(),
      gameType: z.string().max(40).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const [scorePage, roomPage] = await Promise.all([
      base44.entities.GameScore.list({ sort: "-created_date", limit: 1000 }),
      base44.entities.MatchRoom.list({ sort: "-created_date", limit: 200 }),
    ]);

    // 테스트 봇의 기록은 랭킹에서 제외한다. 봇이 앉은 방(AI 봇 연습 대결)에서 사람이
    // 낸 점수도 공식 랭킹의 경기 수·누적·최고점에 넣지 않는다.
    const isBotEmail = (email) => String(email || "").toLowerCase().endsWith("@bot.battlelingo.local");
    const botRoomIds = new Set(
      (roomPage.items || [])
        .filter((room) => [...(room.red_emails || []), ...(room.blue_emails || [])].some(isBotEmail))
        .map((room) => room.id),
    );
    const scores = (scorePage.items || [])
      .filter((score) => !isBotEmail(score.player_email))
      .filter((score) => !botRoomIds.has(score.room_id))
      .filter((score) => {
        if (data.language && data.language !== "all" && (score.language || "ko") !== data.language) return false;
        if (data.gameType && data.gameType !== "all" && score.game_type !== data.gameType) return false;
        return true;
      });
    const rooms = (roomPage.items || [])
      .filter((room) => ![...(room.red_emails || []), ...(room.blue_emails || [])].some(isBotEmail))
      .filter((room) => {
        if (data.language && data.language !== "all" && (room.language || "ko") !== data.language) return false;
        return true;
      });

    const players = new Map();
    scores.forEach((score) => {
      const key = score.player_email || score.player_name;
      if (!key) return;
      const row = players.get(key) || {
        email: key,
        name: score.player_name || key,
        games: 0,
        total: 0,
        best: 0,
        wins: 0,
        losses: 0,
        matches: 0,
      };
      row.games += 1;
      row.total += score.score || 0;
      row.best = Math.max(row.best, score.score || 0);
      if (score.player_name) row.name = score.player_name;
      players.set(key, row);
    });

    const finished = rooms.filter((room) => room.status === "finished");
    finished.forEach((room) => {
      const sides = [
        { side: "red", label: room.red_label, emails: room.red_emails || [] },
        { side: "blue", label: room.blue_label, emails: room.blue_emails || [] },
      ];
      sides.forEach(({ side, label, emails }) => {
        emails.forEach((email) => {
          const row = players.get(email);
          if (!row) return;
          row.matches += 1;
          if (label && label !== "RED TEAM" && label !== "BLUE TEAM") row.team = label;
          if (room.winner === side) row.wins += 1;
          else if (room.winner === "blue" || room.winner === "red") row.losses += 1;
        });
      });
    });

    const ranked = [...players.values()]
      .map((row) => ({ ...row, winRate: row.matches ? Math.round((row.wins / row.matches) * 100) : 0 }))
      .sort((a, b) => b.total - a.total || b.best - a.best)
      .slice(0, 20)
      .map((row, index) => ({ ...row, rank: index + 1 }));

    // The player's current nickname and photo win over the historical score name.
    const profilePage = ranked.length
      ? await base44.asServiceRole.entities.PlayerProfile.filter(
          { email: { $in: ranked.map((row) => row.email) } },
          { limit: 50 },
        )
      : { items: [] };
    const profilesByEmail = new Map((profilePage.items || []).map((item) => [item.email, item]));
    const personal = ranked.map((row) => {
      const profile = profilesByEmail.get(row.email);
      return {
        ...row,
        name: profile?.nickname || row.name,
        avatar: profile?.profile_image_url || "",
        team: profile?.team || row.team || "",
      };
    });

    const teamMap = new Map();
    finished.forEach((room) => {
      const pairs = [
        [room.red_label, room.red_score || 0, room.winner === "red"],
        [room.blue_label, room.blue_score || 0, room.winner === "blue"],
      ];
      pairs.forEach(([label, points, won]) => {
        if (!label || label === "RED TEAM" || label === "BLUE TEAM") return;
        const row = teamMap.get(label) || { name: label, games: 0, wins: 0, points: 0 };
        row.games += 1;
        row.points += points;
        if (won) row.wins += 1;
        teamMap.set(label, row);
      });
    });

    const teams = [...teamMap.values()]
      .map((row) => ({ ...row, winRate: row.games ? Math.round((row.wins / row.games) * 100) : 0 }))
      .sort((a, b) => b.points - a.points)
      .slice(0, 10)
      .map((row, index) => ({ ...row, rank: index + 1 }));

    return { personal, teams, totalRuns: scores.length };
  });

// 🔑 방탈랭킹 — 방탈출 완주 기록만 별도 컬렉션(EscapeRecord)에서 집계한다.
// 일반 게임(GameScore) 누적 랭킹과 섞지 않으며, 최단 탈출 시간 순으로 정렬한다.
export const getEscapeRankings = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(
    z.object({
      language: z.enum(["all", "ko", "en"]).optional(),
      course: z.enum(["all", "easy", "standard", "boss", "custom"]).optional(),
      mode: z.enum(["all", "practice", "solo", "team", "qualifier"]).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const base44 = context.getBase44();
    const page = await base44.entities.EscapeRecord.list({ sort: "-created_date", limit: 2000 });
    const records = page.items || page || [];
    const { players, totalRuns, totalEscapes } = aggregateEscapeRankings(records, data || {});
    const top = players.slice(0, 50);
    // 최신 닉네임·프로필 사진은 프로필(PlayerProfile)을 우선한다(개인 랭킹과 같은 규칙).
    const profilePage = top.length
      ? await base44.asServiceRole.entities.PlayerProfile.filter(
          { email: { $in: top.map((row) => row.email) } },
          { limit: 50 },
        ).catch(() => ({ items: [] }))
      : { items: [] };
    const profilesByEmail = new Map((profilePage.items || []).map((item) => [String(item.email || "").toLowerCase(), item]));
    return {
      players: top.map((row) => {
        const profile = profilesByEmail.get(row.email);
        return {
          ...row,
          name: profile?.nickname || row.name,
          avatar: profile?.profile_image_url || "",
        };
      }),
      totalRuns,
      totalEscapes,
    };
  });

export const createRoom = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      title: z.string().max(60).optional(),
      mode: MODE,
      format: FORMAT,
      difficulty: DIFFICULTY.optional(),
      questionsPerGame: QUESTIONS_PER_GAME,
      language: z.enum(["ko", "en"]).optional(),
      gameId: GAME_TYPE.optional(),
      relayGames: RELAY,
      // ⚡ 빠른 대전(자유 매치) 표시용 — 공식 대회 방과 구분한다.
      quickMatch: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) =>
    createRoomFor(context.getBase44(), context.user, { ...data, relay_games: data.relayGames }),
  );

export const createBotRoom = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      language: z.enum(["ko", "en"]).optional(),
      difficulty: DIFFICULTY.optional(),
      questionsPerGame: QUESTIONS_PER_GAME,
      gameId: GAME_TYPE.optional(),
      format: FORMAT.optional(),
      relayGames: RELAY,
      // ⚡ 3초 즉시매칭 — 사람이 없을 때 자동 출발한 로컬 AI 라이벌 방
      quickMatch: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) => createBotRoomFor(context.getBase44(), context.user, data));

export const joinRoom = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      code: z.string().min(3).max(12),
      team: z.enum(["red", "blue"]).optional(),
    }),
  )
  .handler(async ({ data, context }) => joinRoomFor(context.getBase44(), context.user, data));

export const startRoomRound = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      roomId: z.string().min(1),
      gameType: GAME_TYPE,
      roundIndex: z.number().min(1).max(20).optional(),
    }),
  )
  .handler(async ({ data, context }) => startRoomRoundFor(context.getBase44(), data));

export const submitScore = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    SCORE.extend({
      roomId: z.string().min(1),
      roundIndex: z.number().min(1).max(20).optional(),
      elapsedMs: z.number().min(0).max(3600000).optional(),
      // 2026-12-30 (R16-1 P1④): elapsedMs = 실제 경과(rawElapsed). 부정 방지용 상한값은 별도 필드로 남긴다.
      cappedElapsedMs: z.number().min(0).max(3600000).optional(),
      timedOut: z.boolean().optional(),
      // 2026-12-23: 여기에 없으면 zod 가 말없이 지운다(모르는 키는 strip).
      //  submittedAt = 폰이 라운드를 마친 시각(대기큐에 쌓인 시각) — 지연 점수 구제 창 판정에 쓴다.
      submittedAt: z.union([z.number(), z.string()]).optional(),
      total: z.number().min(0).max(1000).optional(),
      idemKey: z.string().max(200).optional(),
    }),
  )
  .handler(async ({ data, context }) => submitRoomScore(context.getBase44(), context.user, data));

export const saveSolo = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    SCORE.extend({
      language: z.enum(["ko", "en"]).optional(),
      difficulty: DIFFICULTY.optional(),
      // 📊 통합 학습 관리 — 플레이 시간(분) 계산용(선택)
      elapsedMs: z.number().min(0).max(3600000).optional(),
    }),
  )
  .handler(async ({ data, context }) => saveSoloScore(context.getBase44(), context.user, data));

export const finishRoom = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      roomId: z.string().min(1),
      winner: z.enum(["red", "blue"]).optional(),
      redScore: z.number().min(0).max(2000000).optional(),
      blueScore: z.number().min(0).max(2000000).optional(),
      redElapsedMs: z.number().min(0).max(3600000).optional(),
      blueElapsedMs: z.number().min(0).max(3600000).optional(),
    }),
  )
  .handler(async ({ data, context }) => finishRoomFor(context.getBase44(), context.user, data));

export const leaveRoom = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ code: z.string().min(3).max(12) }))
  .handler(async ({ data, context }) => leaveRoomFor(context.getBase44(), context.user, data.code));

export const deleteRoom = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ code: z.string().min(3).max(12) }))
  .handler(async ({ data, context }) => deleteRoomFor(context.getBase44(), context.user, data.code));

export const reapStaleRoom = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ roomId: z.string().min(1) }))
  .handler(async ({ data, context }) => reapStaleRoomFor(context.getBase44(), context.user, data));

export const createTournament = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      name: z.string().min(1).max(60),
      description: z.string().max(200).optional(),
      size: z.union([z.literal(4), z.literal(8), z.literal(16)]),
      teams: z.array(z.string().min(1).max(40)).min(4).max(16),
      mode: MODE.optional(),
      format: FORMAT.optional(),
      difficulty: DIFFICULTY.optional(),
      questionsPerGame: QUESTIONS_PER_GAME,
      language: z.enum(["ko", "en"]).optional(),
      relayGames: RELAY,
    }),
  )
  .handler(async ({ data, context }) =>
    createTournamentFor(context.getBase44(), context.user, { ...data, relay_games: data.relayGames }),
  );

export const startTournament = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ tournamentId: z.string().min(1) }))
  .handler(async ({ data, context }) => startBracketFor(context.getBase44(), data.tournamentId));

// ---------------------------------------------------------------- broadcast

export const getBroadcastConfig = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const base44 = context.getBase44();
    await ensureArenaSeed(base44);
    return getBroadcastConfigFor(base44);
  });

export const saveBroadcastConfig = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      sponsor_text: z.string().max(120).optional(),
      quiz_prompt: z.string().max(300).optional(),
      quiz_choices: z.array(z.string().max(120)).max(6).optional(),
      quiz_answer: z.string().max(120).optional(),
      quiz_open: z.boolean().optional(),
      quiz_reveal: z.boolean().optional(),
      quiz_streak: z.number().min(0).max(9999).optional(),
      sponsors: z
        .array(
          z.object({
            brand: z.string().max(60).optional(),
            headline: z.string().max(160).optional(),
            subcopy: z.string().max(160).optional(),
            accent: z.string().max(20).optional(),
            image: z.string().max(600).optional(),
            link: z.string().max(400).optional(),
            active: z.boolean().optional(),
            order: z.number().min(0).max(99).optional(),
            placements: z.array(z.string().max(24)).max(8).optional(),
            // 언어별 오버라이드: { ko|en|id|ar|ja|zh|my|vi: { brand, headline, subcopy, image, link } }
            translations: z
              .record(
                z.string(),
                z.object({
                  brand: z.string().max(60).optional(),
                  headline: z.string().max(160).optional(),
                  subcopy: z.string().max(160).optional(),
                  image: z.string().max(600).optional(),
                  link: z.string().max(400).optional(),
                }),
              )
              .optional(),
          }),
        )
        .max(12)
        .optional(),
    }),
  )
  .handler(async ({ data, context }) => saveBroadcastConfigFor(context.getBase44(), data));

export const submitViewerAnswer = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ choice: z.string().min(1).max(120), team: z.enum(["red", "blue"]) }))
  .handler(async ({ data, context }) => recordViewerAnswerFor(context.getBase44(), context.user, data));

export const adminResetViewerResponses = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    if (context.user.role !== "admin") {
      throw Object.assign(new Error("관리자만 사용할 수 있습니다."), { status: 403 });
    }
    return resetViewerResponsesFor(context.getBase44());
  });

// -------------------------------------------------------------------- admin

export const adminDeleteTournament = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ tournamentId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    if (context.user?.role !== "admin") {
      throw Object.assign(new Error("관리자만 사용할 수 있습니다."), { status: 403 });
    }
    return deleteTournamentFor(context.getBase44(), data.tournamentId, context.user);
  });

export const adminResetTournament = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ tournamentId: z.string().min(1) }))
  .handler(async ({ data, context }) => resetTournamentFor(context.getBase44(), data.tournamentId));

export const adminRematchRoom = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ roomId: z.string().min(1) }))
  .handler(async ({ data, context }) => rematchRoomFor(context.getBase44(), data.roomId));

export const adminForceDraw = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ roomId: z.string().min(1) }))
  .handler(async ({ data, context }) => forceDrawFor(context.getBase44(), data.roomId));

export const adminSaveQuestion = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      id: z.string().optional(),
      game_type: GAME_TYPE,
      language: z.enum(["ko", "en"]).optional(),
      prompt: z.string().min(1).max(400),
      prompt_en: z.string().max(400).optional(),
      answer: z.string().min(1).max(400),
      choices: z.array(z.string().max(200)).max(8).optional(),
      tokens: z.array(z.string().max(60)).max(12).optional(),
      cards: z.array(z.object({ emoji: z.string().max(8), label: z.string().max(60) })).max(6).optional(),
      image: z.string().max(8).optional(),
      explanation: z.string().max(400).optional(),
      hint: z.string().max(200).optional(),
      topic: z.string().max(40).optional(),
      difficulty: z.enum(["beginner", "intermediate", "advanced"]),
      points: z.number().min(0).max(10000).optional(),
    }),
  )
  .handler(async ({ data, context }) => saveQuestionFor(context.getBase44(), data));

export const adminDeleteQuestion = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data, context }) => deleteQuestionFor(context.getBase44(), data.id));

export const adminImportQuestions = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ rows: z.array(z.record(z.string(), z.unknown())).min(1).max(400) }))
  .handler(async ({ data, context }) => importQuestionsFor(context.getBase44(), data.rows));

// --------------------------------------------------------------- test bots

export const fillRoomBots = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ roomId: z.string().min(1), mode: z.enum(["fill", "spectate"]) }))
  .handler(async ({ data, context }) =>
    fillBotSeatsFor(context.getBase44(), context.user, { roomId: data.roomId, mode: data.mode }),
  );

export const clearRoomBots = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ roomId: z.string().min(1) }))
  .handler(async ({ data, context }) => clearBotSeatsFor(context.getBase44(), context.user, { roomId: data.roomId }));

export const submitBotScore = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      roomId: z.string().min(1),
      botEmail: z.string().email().max(160),
      botName: z.string().max(60).optional(),
      gameType: z.string().min(1),
      roundIndex: z.number().int().min(1).max(5).optional(),
      score: z.number().min(0).max(100000),
      accuracy: z.number().min(0).max(100),
      combo: z.number().min(0).max(999).optional(),
      elapsedMs: z.number().min(0).max(3600000).optional(),
    }),
  )
  .handler(async ({ data, context }) => submitBotScoreFor(context.getBase44(), context.user, data));

// ---------------------------------------------------------------- insights

export const getMemberInsights = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    if (context.user.role !== "admin") {
      throw Object.assign(new Error("관리자만 사용할 수 있습니다."), { status: 403 });
    }
    return getMemberInsightsFor(context.getBase44());
  });

export const getMemberHistory = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ email: z.string().email().max(160) }))
  .handler(async ({ data, context }) => {
    if (context.user.role !== "admin") {
      throw Object.assign(new Error("관리자만 사용할 수 있습니다."), { status: 403 });
    }
    return getMemberHistoryFor(context.getBase44(), data.email);
  });

// ------------------------------------------------ member game history (read-only)

export const getMemberGameHistory = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    if (context.user.role !== "admin") {
      throw Object.assign(new Error("관리자만 사용할 수 있습니다."), { status: 403 });
    }
    return getMemberGameHistoryFor(context.getBase44());
  });

export const getMemberGameDetail = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ email: z.string().email().max(160) }))
  .handler(async ({ data, context }) => {
    if (context.user.role !== "admin") {
      throw Object.assign(new Error("관리자만 사용할 수 있습니다."), { status: 403 });
    }
    return getMemberGameDetailFor(context.getBase44(), data.email);
  });

// ----------------------------------------------------------- global community

export const getFriendOverview = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => getFriendOverviewFor(context.getBase44(), context.user));

export const searchMembers = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(z.object({ q: z.string().max(60).optional() }))
  .handler(async ({ data, context }) => searchMembersFor(context.getBase44(), context.user, data.q || ""));

export const sendFriendRequest = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ userId: z.string().min(1).max(160) }))
  .handler(async ({ data, context }) =>
    sendFriendRequestFor(context.getBase44(), context.user, { userId: data.userId }),
  );

export const sendFriendRequestByEmail = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ email: z.string().email().max(160) }))
  .handler(async ({ data, context }) =>
    sendFriendRequestByEmailFor(context.getBase44(), context.user, { email: data.email }),
  );

export const respondFriendRequest = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ friendshipId: z.string().min(1).max(160), accept: z.boolean() }))
  .handler(async ({ data, context }) =>
    respondFriendRequestFor(context.getBase44(), context.user, {
      friendshipId: data.friendshipId,
      accept: data.accept,
    }),
  );

export const cancelFriendRequest = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ friendshipId: z.string().min(1).max(160) }))
  .handler(async ({ data, context }) =>
    cancelFriendRequestFor(context.getBase44(), context.user, { friendshipId: data.friendshipId }),
  );

export const removeFriend = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ friendshipId: z.string().min(1).max(160) }))
  .handler(async ({ data, context }) =>
    removeFriendFor(context.getBase44(), context.user, { friendshipId: data.friendshipId }),
  );