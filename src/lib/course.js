// course.js — 🏆 배틀링고 「대회 코스」 프리셋 (1종 단판 · 3종 미니 릴레이 · 5종 풀 릴레이) 공용 규칙
//
// 설계서 COURSE_PRESET_DESIGN.md §4·§5·§6 구현.
//  · 참가자 동선: 「오늘의 대회」 카드 1개 → [참가] → [입장] (새 메뉴 0개)
//  · 관리자: 프리셋 버튼 3개 중 하나 → 날짜만 넣고 [오픈]
//  · 스탬프 합산: 종목 하나 끝날 때마다 GameScore 도장 1개(round_index) → 총점 = 도장 합
//  · 문항 수 × 10점 = 라운드 만점 (tidy-speed 는 15문항 = 150점)
import { COURSE_GAME_POOL, GAME_MAP, gameTitleOf } from "@/lib/games";
import { pickRoomQuestions, roomDifficultyOf } from "@/lib/relay";
import { QUESTION_BANK } from "@/lib/questionBank";

export const COURSE_PIPELINE = "course";
export const COURSE_SCOPE = "course";
export const POINTS_PER_QUESTION = 10;

// 프리셋 3종 — 버튼 하나로 종목·시간·문항 수·시드가 자동 입력된다.
export const COURSE_PRESETS = [
  {
    id: "single1",
    emoji: "1️⃣",
    ko: "1종 단판전",
    en: "Single Game",
    line: "3분 컷 · 1종목",
    hint: "싹정리 · 단어막기 · 타자 · TOPIK 중 1개",
    minutes: 3,
    rounds: 1,
    difficulty: "beginner",
    questions: 10,
    defaultGames: ["tidy-speed"],
    nameKo: "오늘의 대회 · 1종 단판전",
    nameEn: "Today's Event · Single",
  },
  {
    id: "relay3",
    emoji: "2️⃣",
    ko: "3종 미니 릴레이",
    en: "3-Game Mini Relay",
    line: "7분 컷 · 3종목",
    hint: "문장배열 · 단어막기 · 싹정리 (탭만: 자판 차이 0)",
    minutes: 7,
    rounds: 3,
    difficulty: "beginner",
    questions: 10,
    defaultGames: ["sentence-order", "word-defense", "tidy-speed"],
    nameKo: "오늘의 대회 · 3종 미니 릴레이",
    nameEn: "Today's Event · 3-Game Relay",
  },
  {
    id: "relay5",
    emoji: "3️⃣",
    ko: "5종 풀 릴레이",
    en: "5-Game Full Relay",
    line: "15분 컷 · 5종목",
    hint: "타자 · 문장배열 · 빈칸 · 동사활용 · 싹정리",
    minutes: 15,
    rounds: 5,
    difficulty: "intermediate",
    questions: 10,
    defaultGames: ["typing", "sentence-order", "fill-blank", "verb-typing", "tidy-speed"],
    nameKo: "오늘의 대회 · 5종 풀 릴레이",
    nameEn: "Today's Event · 5-Game Relay",
  },
];

export function coursePresetOf(id) {
  return COURSE_PRESETS.find((p) => p.id === id) || null;
}

export function courseFormatOf(presetId) {
  return presetId === "single1" ? "single" : "relay5";
}

/** 프리셋 종목을 풀(7종) 기준으로 정리 — 길이는 반드시 프리셋 라운드 수. */
export function normalizeCourseGames(presetId, games) {
  const preset = coursePresetOf(presetId) || COURSE_PRESETS[0];
  const rounds = preset.rounds;
  const picked = (Array.isArray(games) ? games : preset.defaultGames).filter((id) => COURSE_GAME_POOL.includes(id));
  const out = [];
  picked.forEach((id) => {
    if (out.length < rounds && !out.includes(id)) out.push(id);
  });
  if (out.length < rounds) {
    preset.defaultGames.forEach((id) => {
      if (out.length < rounds && !out.includes(id)) out.push(id);
    });
  }
  COURSE_GAME_POOL.forEach((id) => {
    if (out.length < rounds && !out.includes(id)) out.push(id);
  });
  return out.slice(0, rounds);
}

/** 한 라운드의 문항 수(게임 컴포넌트 limit 과 같은 값) — 라운드 만점 = 문항 수 × 10점. */
export function courseRoundCount(gameId, { questionsPerGame = 10, difficulty = "all" } = {}) {
  if (gameId === "tidy-speed") return 15;
  if (gameId === "word-defense") {
    const q = Number(questionsPerGame) || 8;
    return Math.max(1, Math.min(20, Math.round(q)));
  }
  const q = Number(questionsPerGame) || 0;
  const pool = pickRoomQuestions(QUESTION_BANK, gameId, roomDifficultyOf(difficulty), q || 30);
  const len = pool.length || q || 0;
  return q > 0 ? Math.min(q, len) : len;
}

export function courseRoundMax(gameId, opts) {
  return courseRoundCount(gameId, opts) * POINTS_PER_QUESTION;
}

export function courseGameLabel(gameId, language = "ko") {
  return gameTitleOf(gameId, language) || gameId;
}

/** 라운드 한 줄 설명(참가자 화면 · 초1도 읽는 짧은 문장). */
export function courseRoundHint(gameId, language = "ko") {
  const en = language === "en";
  const game = GAME_MAP[gameId];
  if (!game) return "";
  return en ? game.enTagline || game.enSub || game.enTitle || gameId : game.tagline || game.ko;
}

/** KST 날짜 문자열 YYYY-MM-DD */
export function kstDateString(ms = Date.now()) {
  const d = new Date(ms + 9 * 60 * 60 * 1000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

/** KST 오늘 23:59:59 종료 시각(ISO) */
export function kstEndOfTodayIso(ms = Date.now()) {
  const d = new Date(ms + 9 * 60 * 60 * 1000);
  const endUtc = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 14, 59, 59);
  return new Date(endUtc).toISOString();
}

/** 카드에 보여 줄 짧은 코스 이름: "🎯 5종 풀 릴레이" */
export function courseHeadline(course, language = "ko") {
  const preset = coursePresetOf(course?.course_preset);
  const n = (course?.relay_games || []).length || preset?.rounds || 1;
  const en = language === "en";
  if (n === 1) return en ? "🎯 Single Game" : "🎯 1종 단판전";
  if (n === 3) return en ? "🎯 3-Game Mini Relay" : "🎯 3종 미니 릴레이";
  if (n === 5) return en ? "🎯 5-Game Full Relay" : "🎯 5종 풀 릴레이";
  return en ? `🎯 ${n}-Game Relay` : `🎯 ${n}종 릴레이`;
}

export function courseStampState({ status, entry, stampCount = 0, total = 1, startsAt = 0, now = Date.now() }) {
  // 반환: upcoming | open | joined | resume | done | closed
  const st = String(status || "open");
  if (st === "closed" || st === "finished") return stampCount >= total && total > 0 ? "done" : "closed";
  if (startsAt && now < startsAt) return "upcoming";
  if (!entry) return "open";
  if (stampCount >= total && total > 0) return "done";
  return stampCount > 0 ? "resume" : "joined";
}
