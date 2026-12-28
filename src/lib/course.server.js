// course.server.js — 🏆 「대회 코스」 서버 함수 (base44 서비스 롤 · 정적 배포 shim 에서 그대로 실행)
//
//  · 관리자: 프리셋 1클릭 [오픈] → Tournament(pipeline: "course") 문서 1개 · [닫기] 1클릭
//  · 참가자: [참가] → TournamentEntry 1행(입력 폼 0개) · [입장] → /course/$courseId
//  · 스탬프: 종목 하나 끝날 때마다 GameScore 도장 1행(결정적 ID · max 유지) → 총점 = 도장 합
//  · 읽기: 오늘의 대회 카드 1쿼리 + 내 도장 1쿼리만 (15초 폴링 없음)
import {
  COURSE_PIPELINE,
  COURSE_SCOPE,
  COURSE_PRESETS,
  POINTS_PER_QUESTION,
  courseFormatOf,
  coursePresetOf,
  courseRoundCount,
  kstDateString,
  kstEndOfTodayIso,
  normalizeCourseGames,
} from "@/lib/course";
import { relayGamesOf, TOURNAMENT_QUESTIONS_PER_GAME, roomDifficultyOf } from "@/lib/relay";

function fail(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

const emailKeyOf = (email) => String(email || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "_");
const normalizeEmail = (email) => String(email || "").trim().toLowerCase();
const isoOrEmpty = (value) => {
  if (!value) return "";
  const ms = typeof value === "number" ? value : Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : "";
};
const num = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

function requireCourseAdmin(user) {
  if (user?.role !== "admin") throw fail("관리자만 사용할 수 있습니다.", 403);
}

function courseOf(tournament) {
  return tournament && tournament.pipeline === COURSE_PIPELINE ? tournament : null;
}

function courseInfo(course) {
  const games = relayGamesOf(course).slice(0, Math.max(1, Number(course.round_count) || (course.relay_games || []).length || 1));
  const perGame = Number(course.questions_per_game) || TOURNAMENT_QUESTIONS_PER_GAME;
  const rounds = games.map((gameId, index) => ({
    roundIndex: index + 1,
    gameId,
    count: courseRoundCount(gameId, { questionsPerGame: perGame, difficulty: course.difficulty }),
    maxScore:
      courseRoundCount(gameId, { questionsPerGame: perGame, difficulty: course.difficulty }) * POINTS_PER_QUESTION,
  }));
  return { ...course, games, rounds, roundCount: rounds.length };
}

async function scoresOfCourse(admin, courseId) {
  const page = await admin.entities.GameScore.filter({ tournament_id: courseId }, { limit: 500, force: true }).catch(() => ({ items: [] }));
  return (page.items || []).filter((row) => row && row.tournament_id === courseId && row.mode === "course");
}

function stampsOfRows(rows, email) {
  const key = normalizeEmail(email);
  return (rows || [])
    .filter((row) => normalizeEmail(row.player_email) === key)
    .map((row) => ({
      roundIndex: Number(row.round_index) || 1,
      gameId: row.game_type || "",
      score: Number(row.score) || 0,
      accuracy: Number(row.accuracy) || 0,
      elapsedMs: Number(row.elapsed_ms) || 0,
      timeLeftMs: row.time_left_ms != null ? Number(row.time_left_ms) : null,
      tidySet: row.tidy_set || "",
      updatedAt: row.answered_at || row.updated_date || "",
    }))
    .sort((a, b) => a.roundIndex - b.roundIndex);
}

function boardOfRows(rows) {
  const byEmail = new Map();
  (rows || []).forEach((row) => {
    const key = normalizeEmail(row.player_email);
    if (!key) return;
    const row2 = byEmail.get(key) || { email: key, name: row.player_name || key, total: 0, stamps: 0 };
    row2.total += Number(row.score) || 0;
    row2.stamps += 1;
    if (row.player_name) row2.name = row.player_name;
    byEmail.set(key, row2);
  });
  return [...byEmail.values()].sort((a, b) => b.total - a.total || b.stamps - a.stamps);
}

async function entryOf(admin, courseId, email) {
  const key = normalizeEmail(email);
  if (!key) return null;
  const page = await admin.entities.TournamentEntry.filter(
    { tournament_id: courseId, email: key },
    { limit: 1, force: true },
  ).catch(() => ({ items: [] }));
  return (page.items || [])[0] || null;
}

/** 오늘의 대회 고르기: 열린 코스 우선 → 없으면 오늘 만든/마감된 최근 코스(내 기록이 있을 때만 카드에 보여 준다). */
function pickCourse(courses, now) {
  const list = (courses || []).filter((c) => c && c.pipeline === COURSE_PIPELINE);
  const open = list.find((c) => ["open", "live"].includes(String(c.status || "")) && !c.deleted_at);
  if (open) return { course: open, closed: false };
  const today = kstDateString(now);
  const recent = list.find((c) => {
    const created = kstDateString(Date.parse(c.created_date || c.starts_at || "") || 0);
    const ends = Date.parse(c.ends_at || "") || 0;
    return created === today || (ends > 0 && ends > now - 6 * 60 * 60 * 1000);
  });
  return recent ? { course: recent, closed: true } : { course: null, closed: false };
}

async function listsCourses(admin) {
  const page = await admin.entities.Tournament.list({ sort: "-created_date", limit: 30 }).catch(() => ({ items: [] }));
  return (page.items || []).filter((row) => row && row.pipeline === COURSE_PIPELINE);
}

/* ────────────────────────────── 관리자 ────────────────────────────── */

export async function createCourseFromPresetFor(base44, user, input = {}) {
  requireCourseAdmin(user);
  const admin = base44.asServiceRole;
  const preset = coursePresetOf(input.preset) || COURSE_PRESETS[0];
  const games = normalizeCourseGames(preset.id, input.games);
  const now = Date.now();
  const startsAt = isoOrEmpty(input.startsAt) || new Date(now).toISOString();
  const endsAt = isoOrEmpty(input.endsAt) || kstEndOfTodayIso(now);
  const language = input.language === "en" ? "en" : "ko";
  const difficulty = roomDifficultyOf(input.difficulty || preset.difficulty);
  const questions = Math.max(1, Math.min(30, Math.round(num(input.questionsPerGame, preset.questions))));
  const day = kstDateString(now);

  // 이미 열린 코스가 있으면 닫는다(관리자가 확인 후 [오픈] → 덮어쓰기).
  const existing = await listsCourses(admin);
  const openOnes = existing.filter((c) => ["open", "live"].includes(String(c.status || "")));
  for (const open of openOnes) {
    await admin.entities.Tournament.update(open.id, { status: "closed", closed_at: new Date(now).toISOString() }).catch(() => null);
  }
  const sameDayCount = existing.filter((c) => kstDateString(Date.parse(c.created_date || c.starts_at || "") || 0) === day).length;
  const seed = String(input.seed || `${day}-${preset.id}-${sameDayCount + 1}`).slice(0, 80);
  const baseName = language === "en" ? preset.nameEn : preset.nameKo;
  const name = String(input.name || `${baseName} · ${day.slice(5).replace("-", "/")}`).slice(0, 60);

  const record = await admin.entities.Tournament.create({
    name,
    description: `${preset.ko} · ${games.length}종목 · ${preset.minutes}분 컷 · 문제당 10점`,
    size: 0,
    status: "open",
    pipeline: COURSE_PIPELINE,
    scope: COURSE_SCOPE,
    course_preset: preset.id,
    format: courseFormatOf(preset.id),
    relay_games: games,
    round_count: games.length,
    seed,
    time_budget_min: Math.max(1, Math.min(60, Math.round(num(input.timeBudgetMin, preset.minutes)))),
    questions_per_game: questions,
    difficulty,
    language,
    host_email: user.email,
    host_name: user.full_name || user.email,
    champion: "",
    current_round: 0,
    starts_at: startsAt,
    ends_at: endsAt,
    opened_at: new Date(now).toISOString(),
  });
  return courseInfo(record);
}

export async function closeCourseFor(base44, user, { courseId } = {}) {
  requireCourseAdmin(user);
  const admin = base44.asServiceRole;
  const course = await admin.entities.Tournament.get(courseId).catch(() => null);
  if (!course || course.pipeline !== COURSE_PIPELINE) throw fail("오늘의 대회를 찾을 수 없습니다.", 404);
  const updated = await admin.entities.Tournament.update(course.id, {
    status: "closed",
    closed_at: new Date().toISOString(),
  });
  return courseInfo(updated);
}

/** 관리자 패널용: 최근 코스 목록(열린 것 + 오늘 것). */
export async function adminCourseListFor(base44, user) {
  requireCourseAdmin(user);
  const admin = base44.asServiceRole;
  const courses = await listsCourses(admin);
  const out = [];
  for (const course of courses.slice(0, 8)) {
    const entries = await admin.entities.TournamentEntry.filter(
      { tournament_id: course.id },
      { limit: 500, maxAge: 15000 },
    ).catch(() => ({ items: [] }));
    out.push({
      ...courseInfo(course),
      players: new Set((entries.items || []).map((e) => normalizeEmail(e.email))).size,
    });
  }
  return out;
}

/* ────────────────────────────── 참가자 ────────────────────────────── */

function courseStatePayload({ course, entry, rows, email, now }) {
  const info = courseInfo(course);
  const stamps = stampsOfRows(rows, email);
  const total = stamps.reduce((sum, s) => sum + s.score, 0);
  const nextRound = Math.min(info.roundCount, stamps.length + 1);
  const startedAt = Number(entry?.course_started_at) || 0;
  const budgetMs = (Number(course.time_budget_min) || 0) * 60 * 1000;
  const budgetEndsAt = startedAt && budgetMs ? startedAt + budgetMs : 0;
  const remainingMs = budgetEndsAt ? Math.max(0, budgetEndsAt - now) : budgetMs;
  const board = boardOfRows(rows);
  const myIdx = board.findIndex((b) => b.email === normalizeEmail(email));
  return {
    course: info,
    entry: entry || null,
    stamps,
    stampCount: stamps.length,
    total,
    nextRound,
    rank: myIdx >= 0 ? myIdx + 1 : null,
    players: board.length,
    budgetEndsAt,
    remainingMs,
    budgetExpired: Boolean(budgetEndsAt && now > budgetEndsAt),
    serverNow: now,
  };
}

/** 홈·마이페이지 맨 위 「오늘의 대회」 카드 1개용 상태. 비로그인도 읽는다. */
export async function getTodayCourseFor(base44, user) {
  const admin = base44.asServiceRole;
  const now = Date.now();
  const courses = await listsCourses(admin);
  if (!courses.length) return { course: null };
  const picked = pickCourse(courses, now);
  if (!picked.course) return { course: null };
  const course = picked.course;
  const email = normalizeEmail(user?.email || "");
  const entry = email ? await entryOf(admin, course.id, email) : null;
  // 닫힌(지난) 코스는 내가 참가한 적이 있을 때만 카드로 보여 준다.
  if (picked.closed && !entry) return { course: null };
  const rows = await scoresOfCourse(admin, course.id);
  const payload = courseStatePayload({ course, entry, rows, email, now });
  const st = String(course.status || "open");
  const open = ["open", "live"].includes(st);
  return { ...payload, closed: !open, open };
}

/** 참가자 코스 화면(/course/$courseId) 상태. */
export async function getCourseStateFor(base44, user, { courseId } = {}) {
  const admin = base44.asServiceRole;
  const course = await admin.entities.Tournament.get(courseId).catch(() => null);
  if (!course || course.pipeline !== COURSE_PIPELINE) throw fail("오늘의 대회를 찾을 수 없습니다.", 404);
  const now = Date.now();
  const email = normalizeEmail(user?.email || "");
  const entry = await entryOf(admin, course.id, email);
  const rows = await scoresOfCourse(admin, course.id);
  const payload = courseStatePayload({ course, entry, rows, email, now });
  const board = boardOfRows(rows)
    .slice(0, 20)
    .map((b) => ({
      email: b.email === email ? b.email : "",
      name: b.email === email ? b.name : b.name,
      total: b.total,
      stamps: b.stamps,
      me: b.email === email,
    }));
  const st = String(course.status || "open");
  return { ...payload, closed: !["open", "live"].includes(st), board };
}

export async function joinCourseFor(base44, user, { courseId } = {}) {
  const admin = base44.asServiceRole;
  const email = normalizeEmail(user?.email);
  if (!email) throw fail("로그인이 필요합니다.", 401);
  const course = await admin.entities.Tournament.get(courseId).catch(() => null);
  if (!course || course.pipeline !== COURSE_PIPELINE) throw fail("오늘의 대회를 찾을 수 없습니다.", 404);
  if (!["open", "live"].includes(String(course.status || ""))) throw fail("오늘 대회가 마감되었습니다.", 400);
  const existing = await entryOf(admin, course.id, email);
  if (existing) return existing;
  const nickname = String(user.full_name || user.nickname || email.split("@")[0]).slice(0, 40);
  const entry = await admin.entities.TournamentEntry.create({
    tournament_id: course.id,
    email,
    nickname,
    status: "JOINED",
    joined_at: new Date().toISOString(),
    course_started_at: 0,
  });
  return entry;
}

/** 첫 [시작] 순간 — 코스 예산 시계가 여기서부터 흐른다(개인별). */
export async function startCourseFor(base44, user, { courseId } = {}) {
  const admin = base44.asServiceRole;
  const email = normalizeEmail(user?.email);
  const entry = await entryOf(admin, courseId, email);
  if (!entry) throw fail("먼저 [참가]를 눌러 주세요.", 400);
  if (Number(entry.course_started_at) > 0) return entry;
  return admin.entities.TournamentEntry.update(entry.id, { course_started_at: Date.now() });
}

/** 종목 하나 완료 → 도장 1개 저장(결정적 ID · max 유지 · 이중 합산 0). */
export async function submitCourseRoundFor(base44, user, data = {}) {
  const admin = base44.asServiceRole;
  const email = normalizeEmail(user?.email);
  if (!email) throw fail("로그인이 필요합니다.", 401);
  const course = await admin.entities.Tournament.get(data.courseId).catch(() => null);
  if (!course || course.pipeline !== COURSE_PIPELINE) throw fail("오늘의 대회를 찾을 수 없습니다.", 404);
  const entry = await entryOf(admin, course.id, email);
  if (!entry) throw fail("먼저 [참가]를 눌러 주세요.", 400);
  const info = courseInfo(course);
  const roundIndex = Math.round(num(data.roundIndex, 0));
  if (roundIndex < 1 || roundIndex > info.roundCount) throw fail("라운드 번호가 올바르지 않습니다.", 400);
  const round = info.rounds[roundIndex - 1];
  const gameId = round.gameId;
  const elapsedMs = Math.max(0, Math.min(3600000, Math.round(num(data.elapsedMs, 0))));
  const score = Math.max(0, Math.min(round.maxScore, Math.round(num(data.score, 0))));
  const now = Date.now();
  const scoreId = `gs_course_${course.id}_${emailKeyOf(email)}_${roundIndex}`;

  const patch = {
    room_id: `course_${course.id}`,
    room_code: "",
    tournament_id: course.id,
    player_email: email,
    player_name: entry.nickname || user.full_name || email,
    team: "",
    game_type: gameId,
    round_index: roundIndex,
    accuracy: Math.max(0, Math.min(100, Math.round(num(data.accuracy, 0)))),
    combo_max: Math.max(0, Math.round(num(data.combo, 0))),
    elapsed_ms: elapsedMs,
    answered_at: new Date(now).toISOString(),
    client_submitted_at: new Date(now).toISOString(),
    language: course.language === "en" ? "en" : "ko",
    difficulty: course.difficulty || "beginner",
    mode: COURSE_SCOPE,
    idempotency_key: `course:${course.id}:${email}:${roundIndex}`,
  };
  if (gameId === "tidy-speed") {
    const clampedLeft = Math.max(0, Math.min(60000, Math.round(num(data.timeLeftMs, 0))));
    const finalLeft = Math.abs(elapsedMs + clampedLeft - 60000) > 1500 ? Math.max(0, 60000 - elapsedMs) : clampedLeft;
    patch.time_left_ms = finalLeft;
    patch.tidy_set = String(data.tidySet || "").slice(0, 40);
    patch.tidy_seed = String(course.seed || "").slice(0, 80);
    patch.tidy_wrong = Math.max(0, Math.min(99, Math.round(num(data.tidyWrong, 0))));
    if (Array.isArray(data.tidySlots)) patch.tidy_slots = data.tidySlots.slice(0, 12).map((s) => String(s).slice(0, 60));
  }

  let existing = null;
  try {
    existing = await admin.entities.GameScore.get(scoreId);
  } catch {
    existing = null;
  }
  const prevBest = Math.max(num(existing?.score, 0), 0);
  const nextScore = existing ? Math.max(prevBest, score) : score;
  await admin.entities.GameScore.setMerge(scoreId, { ...patch, score: nextScore });

  // 첫 [시작] 기록이 없으면 지금을 시작 시각으로 남긴다(예산 시계).
  let nextEntry = entry;
  if (!num(entry.course_started_at, 0)) {
    nextEntry = await admin.entities.TournamentEntry.update(entry.id, { course_started_at: now }).catch(() => entry);
  }

  const rows = await scoresOfCourse(admin, course.id);
  const payload = courseStatePayload({ course, entry: nextEntry, rows, email, now });
  return { ...payload, savedRound: roundIndex, savedScore: nextScore, roundMax: round.maxScore, complete: payload.stampCount >= info.roundCount };
}
