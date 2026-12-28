/**
 * tidySpeed.js — 🧹 싹 정리 스피드 (Tidy-Up Speed) 배틀링고 순수 게임 규칙
 *
 * 2026-12-28 배틀링고 대회·대결 종목 탑재 — malmun-3d-town · younggo-3d-escape 의
 * `#/tidy` (v3.0-prod, 30세트 · 360장) 데이터와 규칙을 그대로 쓴다.
 *
 *  · 도전 60.0초 고정 · 같은 코스 시드 → 같은 세트 · 같은 12칸 배치 · 같은 보너스 보기 순서
 *  · 장면 카드 12장 → 상자 3개(4장씩)에 쏙! 카드 정리 +10 · 트레이 구제 +5 · 문장 보너스 +10
 *  · 만점 150점 = 15문항(카드 12 + 문장 보너스 3) × 10점 · 정답은 언제나 정확히 1개
 */
import * as EN from "@/data/tidyDataEn";
import * as KO from "@/data/tidyDataKo";
import { TIDY_BG, TIDY_ICON } from "@/data/tidyArt";
import { tidyBonusOrder, tidyDeckIndex, tidyLayoutFor } from "@/lib/courseSeed";

export { TIDY_BG, TIDY_ICON };

export const TIDY_CHALLENGE_MS = 60000;
export const TIDY_BONUS_MS = 30000;
export const TIDY_TRAY_MAX = 7;
export const TIDY_ROUND_QUESTIONS = 15;
export const TIDY_MAX_SCORE = 150;
export const TIDY_POINTS = { place: 10, rescue: 5, bonus: 10 };

export const TIDY_ROOM_NAMES = {
  ko: {
    kitchen: "부엌 정리", store: "편의점 진열", travel: "여행 가방", school: "학교·교실", market: "마트 장보기",
    hospital: "병원·약국", home: "집·생활", cafe: "카페·식당", transit: "교통·길찾기", feel: "감정·날씨", verbs: "동사 시제 정리",
  },
  en: {
    kitchen: "Kitchen", store: "Convenience Store", travel: "Travel Packing", school: "School", market: "Supermarket",
    hospital: "Hospital & Pharmacy", home: "Home & Living", cafe: "Café & Restaurant", transit: "Transit & Directions",
    feel: "Feelings & Weather", verbs: "Verb Tenses",
  },
};

export const TIDY_UI = {
  ko: {
    title: "싹 정리 스피드",
    sub: "60초 안에 12개 물건을 알맞은 상자에 쏙!",
    score: "점수",
    combo: "콤보",
    placeHint: "물건을 누르고 → 알맞은 상자에 쏙!",
    pickHint: "먼저 물건을 콕 눌러요!",
    placedHint: "쏙! {w} ✓",
    wrongHint: "{w} → {c} 상자에 쏙!",
    trayFull: "😱 트레이가 가득! 먼저 트레이 물건을 정리해요",
    rescueHint: "{w} 구출 성공! 🎉",
    tray: "임시 트레이",
    bonusTitle: "짝꿍 문장 보너스!",
    bonusSub: "{c} 상자 완성! 빈칸에 알맞은 말을 골라요",
    bonusRight: "정답! 🎉",
    bonusWrong: "아쉬워요! 정답은:",
    bonusContinue: "계속 정리하기",
    timeUp: "시간 종료!",
    timeUpSub: "60초가 끝났어요. 지금까지 점수로 마무리해요",
    allClear: "싹 정리 완료!",
    help: "어떻게 하는지",
    prev: "이전",
    next: "다음",
    start: "시작!",
    guide: [
      { e: "👆", title: "물건 카드를 콕 눌러요", desc: "12개 물건 카드 중 하나를 손가락으로 눌러요." },
      { e: "📦", title: "알맞은 상자에 쏙!", desc: "음료·간식·즉석식품처럼 같은 종류 상자를 골라요. 틀리면 트레이로 가요!" },
      { e: "⏱", title: "60초 안에 다 정리해요", desc: "상자 4개를 채우면 문장 보너스 +10점! 다 정리하면 남은 시간이 빠른 사람이 이겨요." },
    ],
  },
  en: {
    title: "Speed Tidy-Up",
    sub: "Tidy 12 items into the right boxes in 60 seconds!",
    score: "Score",
    combo: "Combo",
    placeHint: "Tap an item → pop it in the right box!",
    pickHint: "Tap an item first!",
    placedHint: "Snap! {w} ✓",
    wrongHint: "{w} goes in {c}!",
    trayFull: "😱 Tray full! Clear a tray item first.",
    rescueHint: "{w} rescued! 🎉",
    tray: "Holding Tray",
    bonusTitle: "Sentence Bonus!",
    bonusSub: "{c} box complete! Pick the word for the blank",
    bonusRight: "Correct! 🎉",
    bonusWrong: "Not quite! The answer is:",
    bonusContinue: "Keep tidying",
    timeUp: "Time's up!",
    timeUpSub: "60 seconds are over — scoring what you tidied",
    allClear: "All tidy!",
    help: "How to play",
    prev: "Back",
    next: "Next",
    start: "Start!",
    guide: [
      { e: "👆", title: "Tap an item card", desc: "Tap one of the 12 item cards with your finger." },
      { e: "📦", title: "Pop it in the right box", desc: "Pick the matching box. A wrong box sends it to the tray!" },
      { e: "⏱", title: "Tidy everything in 60 s", desc: "Fill a box of 4 for a sentence bonus +10! Finish early to win on time left." },
    ],
  },
};

export function tidyUiOf(language = "ko") {
  return TIDY_UI[language === "en" ? "en" : "ko"];
}

export function tidyPackOf(language = "ko") {
  return language === "en" ? EN : KO;
}

export function tidyUiText(ui, template, vars = {}) {
  let s = String(template || "");
  Object.entries(vars || {}).forEach(([k, v]) => {
    s = s.replaceAll(`{${k}}`, String(v));
  });
  return s;
}

/** 세트 ID(예: "store:1")로 세트·방 정보를 찾는다 */
export function tidySetByKey(pack, setKey) {
  const [roomId, setId] = String(setKey || "").split(":");
  const room = pack.TIDY_ROOMS.find((r) => r.id === roomId) || pack.TIDY_ROOMS[0];
  const set = room.sets.find((s) => s.id === String(setId)) || room.sets[0];
  return { room, set, setKey: `${room.id}:${set.id}` };
}

/**
 * 대회 라운드 하나의 tidy 문제를 만든다.
 *  · seed 가 있으면(방·코스) 모든 선수가 같은 세트·같은 12칸 배치·같은 보너스 순서를 받는다.
 *  · seed 가 없으면 라운드 번호로만 결정(연습용).
 */
export function buildTidyRound({ language = "ko", seed = "", roundIndex = 1 } = {}) {
  const pack = tidyPackOf(language);
  const r = Math.max(1, Math.round(Number(roundIndex) || 1));
  const effSeed = String(seed || `practice-${language}-${r}`);
  const flat = pack.TIDY_FLAT;
  const deckIdx = tidyDeckIndex(effSeed, r, flat.length);
  const pick = flat[deckIdx] || flat[0];
  const { room, set, setKey } = tidySetByKey(pack, `${pick.roomId}:${pick.setId}`);
  const cardIds = set.cards.map((c) => c.id);
  const layout = tidyLayoutFor(effSeed, r, cardIds);
  const cards = layout.map((id) => set.cards.find((c) => c.id === id)).filter(Boolean);
  const catOrder = pack.TIDY_CAT_ORDER[room.id] || [...new Set(set.cards.map((c) => c.cat))];
  const bonusOrder = {};
  catOrder.forEach((cat) => {
    bonusOrder[cat] = tidyBonusOrder(effSeed, r, cat);
  });
  const roomName = (TIDY_ROOM_NAMES[language === "en" ? "en" : "ko"][room.id]) || room.id;
  return { pack, room, roomName, set, setKey, cards, cats: catOrder, bonusOrder, seed: effSeed, roundIndex: r };
}

/** 상자 이름 — tidy-data 의 name 배열은 [ko, en, …] */
export function tidyCatName(pack, cat, language = "ko") {
  const row = pack.TIDY_CATS?.[cat];
  if (!row) return cat;
  if (typeof row.name === "string") return row.name;
  return row.name[language === "en" ? 1 : 0] ?? row.name[0] ?? cat;
}
