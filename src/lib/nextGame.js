// 2027-01-01 🔁 다음 1판 바로 하기 — 솔로 연습을 마치면 다음 종목으로 자연스럽게 이어 준다(이탈 0 · 서버 0 · ₩0).
//   · 지금 주소가 솔로 연습 화면(/korean-battle/typing · /english-battle/fill-blank · /korean-battle/topik)일 때만
//     다음 종목을 계산한다. 매치룸·예선·대회 주소에서는 null → 버튼을 그리지 않는다(공식 경기 흐름 무변경).
//   · 종목 순서는 GAMES 와 같다: 타자 → 문장 배열 → 동사 활용 → 빈칸 → 듣기 → 받아쓰기 → 그림 → 티키타카 → (처음으로).
import { GAMES, GAME_MAP } from "@/lib/games";

export const SOLO_GAME_ORDER = GAMES.map((game) => game.id);
export const SOLO_DIFFICULTIES = ["beginner", "intermediate", "advanced"];
const SOLO_GAME_IDS = [...SOLO_GAME_ORDER, "topik"];

const SOLO_ROUTE_RE = /^\/(korean|english)-battle\/([a-z-]+)\/?$/;

// 지금 주소가 솔로 연습 화면이면 { lang, gameId }, 아니면 null.
export function soloRouteInfo(pathname) {
  const m = SOLO_ROUTE_RE.exec(String(pathname || ""));
  if (!m) return null;
  const gameId = m[2];
  if (!SOLO_GAME_IDS.includes(gameId)) return null;
  return { lang: m[1] === "english" ? "en" : "ko", gameId };
}

// 이 종목 다음에 이어서 할 종목(마지막 종목이면 처음으로 돌아온다). TOPIK 실전 뒤에는 타자 배틀.
export function nextGameIdAfter(gameId) {
  const i = SOLO_GAME_ORDER.indexOf(gameId);
  if (i < 0) return SOLO_GAME_ORDER[0];
  return SOLO_GAME_ORDER[(i + 1) % SOLO_GAME_ORDER.length];
}

export function nextSoloGame(lang, gameId) {
  const key = lang === "en" ? "en" : "ko";
  const nextId = nextGameIdAfter(gameId);
  const game = GAME_MAP[nextId];
  return {
    gameId: nextId,
    to: key === "en" ? "/english-battle/$gameId" : "/korean-battle/$gameId",
    title: key === "en" ? game?.enTitle || game?.en || nextId : game?.ko || nextId,
  };
}

// 다음 종목도 지금과 같은 난이도로 시작한다(TOPIK 급수 topik1·topik2 는 초급으로).
export function soloLevelOf(lastPlay) {
  const d = lastPlay?.difficulty;
  return SOLO_DIFFICULTIES.includes(d) ? d : "beginner";
}
