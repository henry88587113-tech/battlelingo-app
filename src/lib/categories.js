// Category system shared by the game arena, solo practice, match rooms and tournaments.

export const AREAS = [
  { id: "listening", ko: "듣기", en: "Listening" },
  { id: "reading", ko: "읽기", en: "Reading" },
  { id: "writing", ko: "쓰기", en: "Writing" },
  { id: "speaking", ko: "말하기", en: "Speaking" },
];

export const AREA_MAP = AREAS.reduce((acc, area) => {
  acc[area.id] = area;
  return acc;
}, {});

export const GAME_AREA = {
  listening: "listening",
  "listening-dictation": "listening",
  "sentence-order": "reading",
  "fill-blank": "reading",
  "image-click": "reading",
  typing: "writing",
  "verb-typing": "writing",
  tikkitaka: "speaking",
  "word-defense": "reading",
  "tidy-speed": "reading",
};

export const DIFFICULTIES = [
  { id: "beginner", ko: "초급", en: "Beginner", topik: "topik1" },
  { id: "intermediate", ko: "중급", en: "Intermediate", topik: "topik2" },
  { id: "advanced", ko: "고급", en: "Advanced", topik: "topik2" },
];

export const DIFFICULTY_MAP = DIFFICULTIES.reduce((acc, item) => {
  acc[item.id] = item;
  return acc;
}, {});

export const TOPIK_LEVELS = [
  { id: "topik1", ko: "TOPIK I", en: "1~2급" },
  { id: "topik2", ko: "TOPIK II", en: "3~6급" },
];

export const TOPIK_MAP = TOPIK_LEVELS.reduce((acc, item) => {
  acc[item.id] = item;
  return acc;
}, {});

export function areaOf(gameType) {
  return GAME_AREA[gameType] || "reading";
}

export function levelOf(difficulty) {
  return DIFFICULTY_MAP[difficulty]?.topik || "topik2";
}

// Official BATTLE LINGO stage flow.
export const STAGES = [
  "예선",
  "TOP100",
  "TOP32",
  "32강 조별리그",
  "16강",
  "8강",
  "4강",
  "결승",
];

export function tournamentStage(tournament) {
  if (!tournament) return "예선";
  if (tournament.status === "finished" || tournament.champion) return "결승";
  const bracket = tournament.bracket || [];
  const round = tournament.current_round || 0;
  const match = bracket.find((item) => item.round === round);
  if (match?.round_label && STAGES.includes(match.round_label)) return match.round_label;
  return "예선";
}