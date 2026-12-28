import {
  Keyboard,
  ListOrdered,
  Type,
  TextCursorInput,
  Headphones,
  PenLine,
  Images,
  MessagesSquare,
  FileText,
  ShieldAlert,
  Eraser,
} from "lucide-react";
import { RELAY_LABELS_EN } from "@/lib/relay";

export const GAMES = [
  {
    id: "typing",
    ko: "한글 타자 배틀",
    short: "타자",
    en: "Korean Typing Battle",
    enTitle: "English Typing Battle",
    enSubtitle: "영어 문장 타이핑",
    enSub: "Type the English sentence",
    enTagline: "Speed and accuracy",
    tagline: "속도와 정확도로 승부",
    desc: "제시된 문장을 입력하고 Enter(또는 제출 버튼)로 채점하세요. 띄어쓰기만 원문과 정확히 같으면 정답입니다. 마침표·문장부호는 없어도 됩니다.",
    icon: Keyboard,
    accent: "cyan",
    duration: 60,
    // 타자는 60초 동안 문제를 계속 내므로 문항 수 대신 시간으로 안내한다.
    roundSize: 0,
  },
  {
    id: "sentence-order",
    ko: "문장 배열",
    short: "문장배열",
    en: "Sentence Order",
    enTitle: "Sentence Order",
    enSubtitle: "영어 단어 배열",
    enSub: "Tap the words in order",
    enTagline: "Build the word order",
    tagline: "어순을 직접 조립",
    desc: "흩어진 한국어 단어 칩을 올바른 순서로 탭해 완벽한 문장을 만드세요.",
    icon: ListOrdered,
    accent: "emerald",
    duration: 25,
    roundSize: 6,
  },
  {
    id: "verb-typing",
    ko: "동사 활용 타이핑",
    short: "동사활용",
    en: "Verb Conjugation Typing",
    enTitle: "Verb Conjugation",
    enSubtitle: "영어 동사 활용",
    enSub: "Type the correct form",
    enTagline: "Conjugate correctly",
    tagline: "시제·높임·부정 활용",
    desc: "동사와 조건(시제·높임·부정)을 보고 알맞게 활용한 형태를 직접 입력하세요.",
    icon: Type,
    accent: "violet",
    duration: 18,
    roundSize: 8,
  },
  {
    id: "fill-blank",
    ko: "빈칸 채우기",
    short: "빈칸",
    en: "Fill in the Blank",
    enTitle: "Fill in the Blank",
    enSubtitle: "영어 빈칸 채우기",
    enSub: "Choose the missing word",
    enTagline: "Complete the sentence",
    tagline: "문장 속 빈칸 완성",
    desc: "문장의 빈칸에 들어갈 가장 알맞은 표현을 네 개의 보기에서 고르세요.",
    icon: TextCursorInput,
    accent: "gold",
    duration: 15,
    roundSize: 6,
  },
  {
    id: "listening",
    ko: "듣기 객관식",
    short: "듣기",
    en: "Listening Multiple Choice",
    enTitle: "Listening",
    enSubtitle: "영어 듣기 객관식",
    enSub: "Listen and choose",
    enTagline: "Pick what you heard",
    tagline: "귀로 듣고 골라내기",
    desc: "한국어 문장을 듣고, 실제로 들은 문장과 일치하는 보기를 고르세요. 다시 듣기가 가능합니다.",
    icon: Headphones,
    accent: "rose",
    duration: 20,
    roundSize: 6,
  },
  {
    id: "listening-dictation",
    ko: "듣기 받아쓰기",
    short: "받아쓰기",
    en: "Listening Dictation",
    enTitle: "Dictation",
    enSubtitle: "영어 받아쓰기",
    enSub: "Listen and type",
    enTagline: "Type what you hear",
    tagline: "듣고 그대로 받아쓰기",
    desc: "들려주는 한국어 문장을 그대로 입력하세요. 띄어쓰기와 문장부호는 채점에서 제외됩니다.",
    icon: PenLine,
    accent: "cyan",
    duration: 20,
    roundSize: 6,
  },
  {
    id: "image-click",
    ko: "이미지 클릭",
    short: "이미지",
    en: "Image Click",
    enTitle: "Image Click",
    enSubtitle: "영어 단어 카드",
    enSub: "Match the word and picture",
    enTagline: "Match the picture",
    tagline: "보고 고르는 단어",
    desc: "그림 카드와 한국어 단어를 서로 맞춰 보세요. 단어를 보고 그림을, 그림을 보고 단어를 고릅니다.",
    icon: Images,
    accent: "gold",
    duration: 15,
    roundSize: 8,
  },
  {
    id: "tikkitaka",
    ko: "한국어 티키타카",
    short: "티키타카",
    en: "Korean Tikkitaka",
    enTitle: "English Tikkitaka",
    enSubtitle: "영어 상황 대화",
    enSub: "Choose the natural reply",
    enTagline: "Natural conversation",
    tagline: "상황에 맞는 대화 선택",
    desc: "실전 상황에서 가장 자연스러운 한국어 응답을 골라 대화를 이어가세요.",
    icon: MessagesSquare,
    accent: "violet",
    // 2026-12-28 뮤즈 검수 #4 — 티키타카 턴 제한시간을 여유 있게: 초급 15초(중급 13초 · 고급 11초).
    duration: 15,
    roundSize: 6,
  },
];

export const GAME_IDS = GAMES.map((game) => game.id);

// 📝 TOPIK 실전 모드 — 8종 미니게임과 별도로 시험지형 4지선다로 진행하는 전용 모드.
// GAMES(8종 그리드·릴레이)에는 넣지 않고, 매치룸 단판·AI 봇 대결에서만 고를 수 있게
// SINGLE_GAMES로 따로 노출한다. 문제는 lib/questionBank.js의 TOPIK_BANK에서 온다.
export const TOPIK_GAME = {
  id: "topik",
  ko: "TOPIK 실전 모드",
  short: "TOPIK",
  emoji: "📝",
  en: "TOPIK Mock Test",
  enTitle: "TOPIK Mock Test",
  enSubtitle: "TOPIK exam-style 4-choice",
    enSub: "TOPIK exam style",
    enTagline: "Real exam format",
  tagline: "실제 시험지형 4지선다",
  desc: "TOPIK I·II 실제 시험 유형(어휘·문법, 순서 배열, 내용 일치, 중심 생각, 듣기)을 4지선다로 풉니다. 정답 1개당 10점, 10문제 100점 만점.",
  icon: FileText,
  accent: "violet",
  duration: 120,
  exam: true,
};

// 👾 몬스터 단어 막기 — 2026-12-28 배틀링고 대회·대결 종목 (홈 8종 그리드 GAMES 에는 넣지 않는다).
// 말문클릭·영고 정식판 로직(3색 큰 대포 · 뜻 3지선다 · 정답 정확히 1개)을 그대로 계승.
export const WORD_DEFENSE_GAME = {
  id: "word-defense",
  ko: "몬스터 단어 막기",
  short: "단어막기",
  emoji: "👾",
  en: "Word Defense",
  enTitle: "Word Defense",
  enSubtitle: "Guard words from monsters",
  enSub: "Tap the right cannon",
  enTagline: "Three big cannons",
  tagline: "3색 큰 대포로 단어 막기",
  desc: "몬스터가 들고 오는 말(과거·현재·미래 · 뜻)을 아래 3색 큰 대포에서 골라 막아요. 정답 1개 = 10점, 하트 3개.",
  icon: ShieldAlert,
  accent: "rose",
  duration: 60,
  roundSize: 8,
};

// 🧹 싹 정리 스피드 — 2026-12-28 배틀링고 대회·대결 종목 (홈 8종 그리드 GAMES 에는 넣지 않는다).
export const TIDY_SPEED_GAME = {
  id: "tidy-speed",
  ko: "싹 정리 스피드",
  short: "싹정리",
  emoji: "🧹",
  en: "Speed Tidy-Up",
  enTitle: "Speed Tidy-Up",
  enSubtitle: "Tidy 12 items in 60 seconds",
  enSub: "Pop items in the right box",
  enTagline: "60-second challenge",
  tagline: "60초 안에 싹 정리!",
  desc: "12개 물건을 60초 안에 알맞은 상자 3개에 쏙! 상자 4개를 채우면 문장 보너스. 만점 150점.",
  icon: Eraser,
  accent: "gold",
  duration: 60,
  roundSize: 15,
};

// 대회 코스(1·3·5종) 종목 풀 — 듣기·받아쓰기·티키타카는 대회 기본에서 제외 유지.
export const COURSE_GAME_POOL = ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click", "tidy-speed", "word-defense"];

// ⚡ 3초 즉시매칭(AI 라이벌) 선택지 — 기존 8종 + 새 대회 종목 2종.
export const QUICK_GAMES = [...GAMES, WORD_DEFENSE_GAME, TIDY_SPEED_GAME];

// 문제 은행(서버 Question) 대신 컴포넌트 안의 무료 데이터로 노는 종목.
export const LOCAL_BANK_GAME_IDS = ["word-defense", "tidy-speed"];

// 매치룸·AI 봇 대결의 '단판 종목' 선택지: 8종 + 새 대회 종목 2종 + TOPIK 실전 모드.
export const SINGLE_GAMES = [...GAMES, WORD_DEFENSE_GAME, TIDY_SPEED_GAME, TOPIK_GAME];

export const GAME_MAP = [...GAMES, WORD_DEFENSE_GAME, TIDY_SPEED_GAME, TOPIK_GAME].reduce((acc, game) => {
  acc[game.id] = game;
  return acc;
}, {});

export { RELAY_DEFAULT, RELAY_SIZE, RELAY_LABELS, RELAY_LABELS_EN, relayGamesOf, relayLabelOf } from "@/lib/relay";

// 방의 언어에 맞는 종목 이름: 영어 방은 enTitle, 한국어 방은 ko.
export function gameTitleOf(gameId, language = "ko") {
  const game = GAME_MAP[gameId];
  if (!game) return gameId || "";
  return language === "en" ? game.enTitle || game.en || game.ko : game.ko;
}

// 카드·배너처럼 눈에 띄어야 하는 자리에서 쓰는 이모지 포함 이름.
export function gameLabelOf(gameId, language = "ko") {
  const game = GAME_MAP[gameId];
  if (!game) return gameId || "";
  const name = gameTitleOf(gameId, language);
  return game.emoji ? `${game.emoji} ${name}` : name;
}

export function gameShortOf(gameId, language = "ko") {
  const game = GAME_MAP[gameId];
  if (!game) return gameId || "";
  if (language === "en") return RELAY_LABELS_EN[gameId] || game.enTitle || game.en || game.ko;
  return game.short || game.ko;
}

export const ACCENTS = {
  cyan: {
    text: "text-cyan-300",
    chip: "bg-cyan-400/10 text-cyan-200 border-cyan-400/30",
    glow: "from-cyan-400/25",
    bar: "bg-cyan-400",
    border: "hover:border-cyan-400/45",
  },
  violet: {
    text: "text-violet-300",
    chip: "bg-violet-400/10 text-violet-200 border-violet-400/30",
    glow: "from-violet-500/25",
    bar: "bg-violet-400",
    border: "hover:border-violet-400/45",
  },
  gold: {
    text: "text-amber-300",
    chip: "bg-amber-400/10 text-amber-200 border-amber-400/30",
    glow: "from-amber-400/25",
    bar: "bg-amber-400",
    border: "hover:border-amber-400/45",
  },
  emerald: {
    text: "text-emerald-300",
    chip: "bg-emerald-400/10 text-emerald-200 border-emerald-400/30",
    glow: "from-emerald-400/25",
    bar: "bg-emerald-400",
    border: "hover:border-emerald-400/45",
  },
  rose: {
    text: "text-rose-300",
    chip: "bg-rose-400/10 text-rose-200 border-rose-400/30",
    glow: "from-rose-400/25",
    bar: "bg-rose-400",
    border: "hover:border-rose-400/45",
  },
};

// 방 초대·경기 결과 공유: 휴대폰은 기본 공유 시트(navigator.share),
// 미지원 PC 브라우저는 클립보드에 문구+링크를 복사한다.
// 반환값 status: "shared" | "cancelled" | "copied" | "failed"
export async function shareBattleLink({ title, text, url } = {}) {
  const payload = { title: title || "배틀링고", text: text || "", url: url || "" };
  const fullText = [payload.text, payload.url].filter(Boolean).join("\n");
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share(payload);
      return { status: "shared" };
    } catch (error) {
      // 사용자가 공유 시트를 그냥 닫은 경우는 조용히 넘어간다.
      if (error?.name === "AbortError") return { status: "cancelled" };
      // 그 밖의 공유 실패는 복사로 대체한다.
    }
  }
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(fullText);
      return { status: "copied" };
    } catch {
      // 권한이 없는 브라우저는 아래 예비 방식으로 넘어간다.
    }
  }
  if (typeof document !== "undefined") {
    try {
      const area = document.createElement("textarea");
      area.value = fullText;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      if (ok) return { status: "copied" };
    } catch {
      // 복사도 실패하면 알림만 남긴다.
    }
  }
  return { status: "failed" };
}