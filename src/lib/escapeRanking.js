// 방탈출 전용 랭킹(🔑 방탈랭킹) — 순수 로직.
//
// 일반 게임(GameScore) 누적 랭킹과 섞지 않고, 방탈출을 "완주"한 로그인 사용자의 기록만
// 별도 컬렉션(EscapeRecord)에 남겨 최단 탈출 시간 순으로 집계한다.
// 이 파일은 브라우저(랭킹 화면·방탈출 화면)와 Node 검증 스크립트가 함께 쓴다.
import { DEFAULT_TIER_COUNTS, normalizeTierCounts } from "@/lib/escapeRoom";

export const ESCAPE_RECORD_COLLECTION = "EscapeRecord";

// 코스 = 미로의 문 등급 배분. 연습 모드 프리셋(쉬움 위주·표준·보스 위주)과 같은 값이다.
export const ESCAPE_COURSE_PRESETS = {
  easy: { easy: 15, normal: 8, boss: 2 },
  standard: { ...DEFAULT_TIER_COUNTS },
  boss: { easy: 9, normal: 11, boss: 5 },
};

export const ESCAPE_COURSE_OPTIONS = [
  { id: "all", ko: "전체 코스", en: "All courses" },
  { id: "easy", ko: "쉬움 위주", en: "Easy" },
  { id: "standard", ko: "표준", en: "Standard" },
  { id: "boss", ko: "보스 위주", en: "Boss" },
  { id: "custom", ko: "직접 설정", en: "Custom" },
];

// 모드 = 방탈출을 달린 방식. 팀전(2:2·3:3)은 team_mode에 세부가 함께 남는다.
export const ESCAPE_MODE_OPTIONS = [
  { id: "all", ko: "전체 모드", en: "All modes" },
  { id: "practice", ko: "연습", en: "Practice" },
  { id: "solo", ko: "개인전", en: "Solo room" },
  { id: "team", ko: "팀전", en: "Team room" },
  { id: "qualifier", ko: "예선 기록전", en: "Qualifier" },
];

export function escapeCourseOf(tierCounts) {
  const { counts } = normalizeTierCounts(tierCounts || DEFAULT_TIER_COUNTS);
  for (const id of ["easy", "standard", "boss"]) {
    const preset = ESCAPE_COURSE_PRESETS[id];
    if (counts.easy === preset.easy && counts.normal === preset.normal && counts.boss === preset.boss) return id;
  }
  return "custom";
}

export function escapeCourseLabel(course, ko = true) {
  const found = ESCAPE_COURSE_OPTIONS.find((item) => item.id === course);
  return found ? (ko ? found.ko : found.en) : ko ? "직접 설정" : "Custom";
}

export function escapeTeamModeLabel(teamMode) {
  if (teamMode === "team2v2") return "2:2";
  if (teamMode === "team3v3") return "3:3";
  return "";
}

export function escapeModeLabel(mode, teamMode = "", ko = true) {
  const found = ESCAPE_MODE_OPTIONS.find((item) => item.id === mode);
  const base = found ? (ko ? found.ko : found.en) : ko ? "연습" : "Practice";
  const detail = mode === "team" ? escapeTeamModeLabel(teamMode) : "";
  return detail ? `${base} ${detail}` : base;
}

/**
 * 방탈출 완주 기록 목록을 필터(언어·코스·모드)로 거른 뒤,
 * 참가자별 최단 탈출 시간 · 점수 · 탈출 횟수로 집계한다.
 * 정렬은 최단 탈출 시간이 빠른 순 → 점수 높은 순 → 탈출 횟수 많은 순 → 이름 순.
 */
export function aggregateEscapeRankings(records = [], filters = {}) {
  const language = filters.language || "all";
  const course = filters.course || "all";
  const mode = filters.mode || "all";
  const all = Array.isArray(records) ? records : [];
  const valid = all
    .filter((record) => record && record.escaped_ms != null && Number.isFinite(Number(record.escaped_ms)) && Number(record.escaped_ms) > 0)
    // 테스트 봇 계정은 일반 랭킹과 마찬가지로 제외한다.
    .filter((record) => !String(record.email || "").toLowerCase().endsWith("@bot.battlelingo.local"))
    .filter((record) => {
      const recLanguage = record.language === "en" ? "en" : "ko";
      if (language !== "all" && recLanguage !== language) return false;
      const recCourse = record.course || escapeCourseOf(record.tier_counts);
      if (course !== "all" && recCourse !== course) return false;
      const recMode = record.mode || "practice";
      if (mode !== "all" && recMode !== mode) return false;
      return true;
    });

  const byPlayer = new Map();
  for (const record of valid) {
    const key = String(record.email || record.user_id || record.name || "").toLowerCase();
    if (!key) continue;
    const ms = Math.max(0, Math.round(Number(record.escaped_ms) || 0));
    const score = Math.max(0, Math.round(Number(record.score) || 0));
    const recCourse = record.course || escapeCourseOf(record.tier_counts);
    const recMode = record.mode || "practice";
    const recTeamMode = record.team_mode || "solo";
    const recLanguage = record.language === "en" ? "en" : "ko";
    const created = Date.parse(record.created_date || record.created_at || "") || Number(record.escaped_at) || 0;
    let row = byPlayer.get(key);
    if (!row) {
      row = {
        email: key,
        userId: record.user_id || "",
        name: record.name || key,
        bestMs: Infinity,
        bestScore: 0,
        escapes: 0,
        course: recCourse,
        mode: recMode,
        teamMode: recTeamMode,
        language: recLanguage,
        lastAt: 0,
      };
      byPlayer.set(key, row);
    }
    row.escapes += 1;
    row.bestScore = Math.max(row.bestScore, score);
    // 대표 기록 = 가장 빠른 탈출. 그 기록의 코스·모드를 카드에 함께 보여 준다.
    if (ms < row.bestMs) {
      row.bestMs = ms;
      row.course = recCourse;
      row.mode = recMode;
      row.teamMode = recTeamMode;
      row.language = recLanguage;
    }
    if (record.name) row.name = record.name;
    if (record.user_id) row.userId = record.user_id;
    row.lastAt = Math.max(row.lastAt, created);
  }

  const players = [...byPlayer.values()]
    .sort(
      (a, b) =>
        a.bestMs - b.bestMs ||
        b.bestScore - a.bestScore ||
        b.escapes - a.escapes ||
        String(a.name).localeCompare(String(b.name)),
    )
    .map((row, index) => ({ ...row, rank: index + 1 }));

  return { players, totalRuns: all.length, totalEscapes: valid.length };
}
