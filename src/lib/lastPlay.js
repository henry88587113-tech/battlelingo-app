// 2026-12-26 🃏 고스톱식 "탭 = 즉시 시작" — 마지막으로 고른 언어·종목·난이도를 기억한다.
//   · 솔로 연습(한국어 배틀 / 영어 배틀)에서만 쓴다. 공식 대회·매치룸 흐름은 건드리지 않는다.
//   · 저장소(localStorage)가 막혀 있어도 항상 기본값으로 안전하게 돌아간다.
import { GAMES } from "@/lib/games";
import { DIFFICULTIES, DIFFICULTY_MAP } from "@/lib/categories";

export const LAST_PLAY_KEY = "bl.lastPlay.v1";
export const LAST_PLAY_LANGS = ["ko", "en"];
export const LAST_PLAY_DIFFICULTIES = ["beginner", "intermediate", "advanced", "topik1", "topik2"];
export const DEFAULT_LAST_PLAY = Object.freeze({ lang: "ko", gameId: "typing", difficulty: "beginner" });

const GAME_IDS = [...GAMES.map((game) => game.id), "topik"];

function safeStorage() {
  try {
    return typeof globalThis !== "undefined" ? globalThis.localStorage : undefined;
  } catch {
    return undefined;
  }
}

export function normalizeLastPlay(value) {
  const src = value && typeof value === "object" ? value : {};
  const lang = LAST_PLAY_LANGS.includes(src.lang) ? src.lang : DEFAULT_LAST_PLAY.lang;
  const gameId = GAME_IDS.includes(src.gameId) ? src.gameId : DEFAULT_LAST_PLAY.gameId;
  const difficulty = LAST_PLAY_DIFFICULTIES.includes(src.difficulty) ? src.difficulty : DEFAULT_LAST_PLAY.difficulty;
  return { lang, gameId, difficulty };
}

export function readLastPlay(storage = safeStorage()) {
  try {
    const raw = storage && typeof storage.getItem === "function" ? storage.getItem(LAST_PLAY_KEY) : null;
    if (!raw) return { ...DEFAULT_LAST_PLAY };
    return normalizeLastPlay(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_LAST_PLAY };
  }
}

export function writeLastPlay(patch, storage = safeStorage()) {
  const current = readLastPlay(storage);
  const next = normalizeLastPlay({ ...current, ...(patch && typeof patch === "object" ? patch : {}) });
  try {
    if (storage && typeof storage.setItem === "function") storage.setItem(LAST_PLAY_KEY, JSON.stringify(next));
  } catch {
    /* 저장소 장애 — 기억만 못 할 뿐 게임은 그대로 진행 */
  }
  return next;
}

// 홈의 [▶ 바로 한 판] 이 바로 열 주소 — 마지막 언어(한국어/영어)·종목·난이도 그대로.
export function lastPlayRoute(value) {
  const last = normalizeLastPlay(value);
  return {
    to: last.lang === "en" ? "/english-battle/$gameId" : "/korean-battle/$gameId",
    params: { gameId: last.gameId },
    search: { level: last.difficulty },
  };
}

const DIFFICULTY_EN = DIFFICULTIES.reduce((acc, item) => {
  acc[item.id] = item.en;
  return acc;
}, {});

export function lastPlayLabel(value, uiLang = "ko") {
  const last = normalizeLastPlay(value);
  const en = String(uiLang || "ko").toLowerCase().startsWith("en");
  const game = GAMES.find((item) => item.id === last.gameId);
  const title = last.gameId === "topik" ? (en ? "TOPIK Exam" : "TOPIK 실전") : en ? game?.enTitle || last.gameId : game?.ko || last.gameId;
  const langName = last.lang === "en" ? (en ? "English" : "영어") : en ? "Korean" : "한국어";
  const diffKo = DIFFICULTY_MAP[last.difficulty]?.ko || (last.difficulty === "topik1" ? "TOPIK I" : last.difficulty === "topik2" ? "TOPIK II" : "초급");
  const diffEn = DIFFICULTY_EN[last.difficulty] || (last.difficulty === "topik1" ? "TOPIK I" : last.difficulty === "topik2" ? "TOPIK II" : "Beginner");
  return `${langName} · ${title} · ${en ? diffEn : diffKo}`;
}
