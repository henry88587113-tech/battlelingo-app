/**
 * wordDefense.js — 👾 몬스터 단어 막기 (Word Defense) 배틀링고 순수 게임 규칙
 *
 * 2026-12-28 배틀링고 대회·대결 종목 탑재 — 말문클릭·영고에 라이브 배포된
 * 「몬스터 단어 막기」 로직(3색 큰 대포 · 뜻 3지선다 · 정답 정확히 1개)을 그대로 계승한다.
 *
 *  · 한국어 배틀(ko): 말문클릭 한국어 학습 은행 — 시제 45 + 뜻 66 = 111문항
 *  · 영어 배틀(en):   영고 영어 학습 은행       — 시제 45 + 뜻 66 = 111문항
 *  · 점수는 배틀링고 통일 규칙: 정답 1개 = 10점(복수 정답 0). 콤보는 표시용.
 *  · 하트 3 · 5마리 잡을 때마다 웨이브 업 · 유료 API 0원(speechSynthesis / WebAudio 만).
 */
import {
  WD_TENSE_KEYS as KO_TENSE_KEYS,
  WD_TENSE_BANK as KO_TENSE_BANK,
  WD_MEANING_BANK as KO_MEANING_BANK,
} from "@/data/wordDefenseKo";
import {
  WD_TENSE_KEYS as EN_TENSE_KEYS,
  WD_TENSE_BANK as EN_TENSE_BANK,
  WD_MEANING_BANK as EN_MEANING_BANK,
} from "@/data/wordDefenseEn";

export const WD_MAX_HEARTS = 3;
export const WD_WAVE_KILLS = 5;
export const WD_POINTS_PER_ANSWER = 10;
export const WD_DEFAULT_COUNT = 8;
export const WD_CANVAS_W = 400;
export const WD_CANVAS_H = 520;
export const WD_TENSE_KEYS = KO_TENSE_KEYS;

export const WD_BANKS = {
  ko: { tenseKeys: KO_TENSE_KEYS, tenseBank: KO_TENSE_BANK, meaningBank: KO_MEANING_BANK },
  en: { tenseKeys: EN_TENSE_KEYS, tenseBank: EN_TENSE_BANK, meaningBank: EN_MEANING_BANK },
};

export function wordDefenseBankOf(language = "ko") {
  return WD_BANKS[language === "en" ? "en" : "ko"];
}

export function wordDefenseQueueSize(language = "ko") {
  const bank = wordDefenseBankOf(language);
  return (
    bank.tenseKeys.reduce((sum, key) => sum + (bank.tenseBank[key] || []).length, 0) +
    (bank.meaningBank || []).length
  );
}

/** Fisher–Yates 섞기 — 원본 배열을 건드리지 않는다 */
export function shuffleList(list, rng = Math.random) {
  const arr = Array.isArray(list) ? list.slice() : [];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * 문제 하나를 무작위 순서의 3지선다로 만든다.
 *  - 시제: 과거(0)·현재(1)·미래(2) 대포 위치가 곧 정답 ans
 *  - 뜻  : [정답 + 오답 2개] 를 섞어 choices 로 두고 ans = 정답의 위치 (정답 정확히 1개)
 */
export function buildWordDefenseQueue({ language = "ko", limit = 0, rng = Math.random } = {}) {
  const bank = wordDefenseBankOf(language);
  const items = [];
  bank.tenseKeys.forEach((key, idx) => {
    (bank.tenseBank[key] || []).forEach((prompt) => items.push({ kind: "tense", prompt, ans: idx }));
  });
  (bank.meaningBank || []).forEach((m) => {
    const choices = shuffleList([m.answer, ...(m.wrong || [])], rng);
    items.push({ kind: "meaning", prompt: m.prompt, choices, ans: choices.indexOf(m.answer) });
  });
  const mixed = shuffleList(items, rng);
  const n = Math.max(1, Math.round(Number(limit) || 0)) || mixed.length;
  return mixed.slice(0, Math.min(n, mixed.length));
}

/** 웨이브가 오를수록 몬스터가 빨라진다 (말문클릭·영고 정식판과 같은 곡선) */
export function speedForWave(wave) {
  const w = Math.max(1, Math.floor(Number(wave) || 1));
  return 24 + (w - 1) * 5;
}

export function spawnIntervalForWave(wave) {
  const w = Math.max(1, Math.floor(Number(wave) || 1));
  return Math.max(1.6, 3.0 - (w - 1) * 0.22);
}

export function maxAliveForWave(wave) {
  return Math.max(1, Math.floor(Number(wave) || 1)) >= 4 ? 4 : 3;
}

/** 읽어주기 언어 — ko 방은 한국어 문장(ko-KR)·영어 낱말(en-US), en 방은 반대 */
export function speakLocaleFor(kind, language = "ko") {
  if (language === "en") return kind === "meaning" ? "ko-KR" : "en-US";
  return kind === "meaning" ? "en-US" : "ko-KR";
}

/** 오답일 때 보여 줄 정답 이름 — 시제는 대포 이름, 뜻은 정답 단어 */
export function answerLabelFor(item, tenseLabels) {
  if (!item) return "";
  if (item.kind === "tense") return (tenseLabels && tenseLabels[item.ans]) || "";
  return item.choices ? item.choices[item.ans] : "";
}

/** 뜻 보기 버튼 글씨 크기 — 글자가 길수록 조금 작게 */
export function cannonFontSizeFor(label) {
  const len = String(label || "").length;
  if (len <= 4) return "21px";
  if (len <= 6) return "17px";
  if (len <= 8) return "14px";
  return "12px";
}

export const WD_UI = {
  ko: {
    title: "몬스터 단어 막기",
    sub: "3색 대포로 막아라!",
    tense: ["과거", "현재", "미래"],
    score: "점수",
    combo: "콤보",
    wave: "웨이브",
    hearts: "하트",
    correct: "정답!",
    wrongPrefix: "정답:",
    reached: "집을 지켜!",
    waveUp: "웨이브 {n} 시작!",
    hint: "정답",
    prev: "이전",
    next: "다음",
    start: "시작!",
    help: "어떻게 하는지",
    guide: [
      { e: "👾", title: "몬스터가 문제를 들고 와요", desc: "맨 앞 몬스터의 문제를 눈으로 꼭 읽어요!" },
      { e: "🔫", title: "아래 3색 대포를 눌러요", desc: "과거·현재·미래 또는 알맞은 뜻을 큰 버튼에서 골라요!" },
      { e: "❤️", title: "하트 3개를 지켜요", desc: "맞히면 몬스터가 사라져요. 틀리면 하트가 하나 줄어요!" },
    ],
  },
  en: {
    title: "Word Defense",
    sub: "Guard with the 3 cannons!",
    tense: ["Past", "Present", "Future"],
    score: "Score",
    combo: "Combo",
    wave: "Wave",
    hearts: "Hearts",
    correct: "Correct!",
    wrongPrefix: "Answer:",
    reached: "Protect the house!",
    waveUp: "Wave {n}!",
    hint: "Answer",
    prev: "Back",
    next: "Next",
    start: "Start!",
    help: "How to play",
    guide: [
      { e: "👾", title: "Monsters bring the questions", desc: "Read the question on the front monster!" },
      { e: "🔫", title: "Tap one of the 3 cannons", desc: "Pick Past·Present·Future or the right meaning below!" },
      { e: "❤️", title: "Keep your 3 hearts", desc: "Correct clears the monster. Wrong costs one heart!" },
    ],
  },
};

export function wordDefenseUi(language = "ko") {
  return WD_UI[language === "en" ? "en" : "ko"];
}
