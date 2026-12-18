/**
 * fsrsReview.js — 방탈출 오답노트 망각곡선 자동 복습 (FSRS, ts-fsrs)
 *
 * 왜 필요한가
 *  · 오답노트는 "틀린 문제를 모아 두는 곳"에서 끝나면, 한 번 맞힌 문제도 곧 잊는다.
 *  · FSRS(Free Spaced Repetition Scheduler, Anki 가 쓰는 최신 알고리즘)는
 *    문제마다 '기억 안정성(stability)·난이도(difficulty)'를 계산해
 *    "언제 다시 보여 줘야 가장 잘 남는가"를 정한다. (1일 뒤 · 3일 뒤 · 6일 뒤 …)
 *  · 상태는 이 기기의 localStorage 에만 남는다(오답노트와 같은 저장소 · 같은 키 체계).
 *
 * 화면에서 쓰는 것
 *   const map = syncReviewCards(items);            // 오답 항목 ↔ FSRS 카드 맞추기
 *   dueCount(items)                                // 📅 오늘 복습할 문제 N개
 *   gradeReview(key, 'good')                       // 다시/어려움/좋음/쉬움
 *   previewReview(key)                             // 네 버튼에 미리 보여 줄 다음 복습일
 *   formatInterval(dueAt, Date.now(), lang)        // "3일 뒤" / "in 3 days"
 */
import { createEmptyCard, fsrs, Rating, State } from 'ts-fsrs';

export const FSRS_STORAGE_KEY = 'bl_escape_fsrs_cards_v1';
export const FSRS_EVENT = 'bl-escape-fsrs-changed';

/** 오답노트 졸업 기준 — 이만큼 벌어지고(14일) 이만큼 맞히면(3회) 오답노트에서 뺀다. */
export const GRADUATE_MIN_DAYS = 14;
export const GRADUATE_MIN_REPS = 3;

/**
 * 목표 기억률 95% (기본 90% 보다 자주 복습 — 학습용이라 조금 더 자주 보는 쪽).
 * enable_short_term: false → 첫 복습이 '몇 분 뒤'가 아니라 '1일 뒤'로 잡힌다(학생 화면에 자연스럽게).
 */
const scheduler = fsrs({
  request_retention: 0.95,
  enable_fuzz: false,
  enable_short_term: false,
  maximum_interval: 365,
});

const RATINGS = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy };
export const REVIEW_GRADES = ['again', 'hard', 'good', 'easy'];

/** 한·영 라벨 (ko / en) */
const TEXT = {
  ko: {
    dueBadge: '오늘 복습할 문제',
    dueUnit: '개',
    start: '지금 복습 시작',
    dueHint: '지금 복습하면 기억이 오래가요',
    nextUp: '다음 복습',
    noDue: '오늘 복습할 문제가 없어요',
    again: '다시',
    hard: '어려움',
    good: '좋음',
    easy: '쉬움',
    nextReview: '다음 복습',
    graduated: '오답노트 졸업!',
    now: '지금',
    minutes: '분 뒤',
    hours: '시간 뒤',
    days: '일 뒤',
    months: '개월 뒤',
    years: '년 뒤',
    today: '오늘',
    tomorrow: '내일',
    scheduled: '복습 예정',
    reviewDone: '오늘 복습 완료',
    nextSoon: '가장 빠른 다음 복습',
    autoGood: '정답! 다음 복습일을 늘렸어요',
    autoAgain: '아직 헷갈려요 — 곧 다시 볼게요',
    gradeHint: '얼마나 잘 기억했나요?',
  },
  en: {
    dueBadge: 'Due for review today',
    dueUnit: '',
    start: 'Start review now',
    dueHint: 'Reviewing now makes it stick',
    nextUp: 'Next review',
    noDue: 'Nothing due today',
    again: 'Again',
    hard: 'Hard',
    good: 'Good',
    easy: 'Easy',
    nextReview: 'Next review',
    graduated: 'Graduated!',
    now: 'now',
    minutes: 'min',
    hours: 'h',
    days: 'days',
    months: 'months',
    years: 'years',
    today: 'today',
    tomorrow: 'tomorrow',
    scheduled: 'Scheduled',
    reviewDone: 'Review complete',
    nextSoon: 'Earliest next review',
    autoGood: 'Correct! Next review scheduled',
    autoAgain: 'Not yet — we will show it again soon',
    gradeHint: 'How well did you remember?',
  },
};

/** 언어 코드(ko·en·ja·vi…)를 지원 언어로 — 한국어만 ko, 나머지는 en */
export function fsrsLang(lang) {
  return String(lang || '').toLowerCase().startsWith('ko') ? 'ko' : 'en';
}

export function fsrsText(lang) {
  return TEXT[fsrsLang(lang)];
}

export function gradeLabel(grade, lang) {
  return fsrsText(lang)[grade] || grade;
}

/* ── 저장소 ─────────────────────────────────────────────────────────── */

function readStore() {
  try {
    const raw = window.localStorage.getItem(FSRS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const cards = parsed && typeof parsed === 'object' && parsed.cards ? parsed.cards : parsed;
    return cards && typeof cards === 'object' ? cards : {};
  } catch (e) {
    return {};
  }
}

function writeStore(cards) {
  try {
    window.localStorage.setItem(FSRS_STORAGE_KEY, JSON.stringify({ v: 1, cards }));
    if (typeof window !== 'undefined') {
      try { window.dispatchEvent(new CustomEvent(FSRS_EVENT)); } catch (e) { /* noop */ }
    }
    return true;
  } catch (e) {
    return false;
  }
}

function toRow(card, extra = {}) {
  return {
    due: new Date(card.due).toISOString(),
    stability: Number(card.stability) || 0,
    difficulty: Number(card.difficulty) || 0,
    elapsed_days: Number(card.elapsed_days) || 0,
    scheduled_days: Number(card.scheduled_days) || 0,
    learning_steps: Number(card.learning_steps) || 0,
    reps: Number(card.reps) || 0,
    lapses: Number(card.lapses) || 0,
    state: typeof card.state === 'number' ? card.state : State.New,
    last_review: card.last_review ? new Date(card.last_review).toISOString() : null,
    ...extra,
  };
}

function fromRow(row) {
  if (!row || !row.due) return null;
  return {
    due: new Date(row.due),
    stability: Number(row.stability) || 0,
    difficulty: Number(row.difficulty) || 0,
    elapsed_days: Number(row.elapsed_days) || 0,
    scheduled_days: Number(row.scheduled_days) || 0,
    learning_steps: Number(row.learning_steps) || 0,
    reps: Number(row.reps) || 0,
    lapses: Number(row.lapses) || 0,
    state: typeof row.state === 'number' ? row.state : State.New,
    last_review: row.last_review ? new Date(row.last_review) : undefined,
  };
}

export function loadReviewCards() {
  return readStore();
}

export function getReviewCard(key, cards) {
  const map = cards || readStore();
  return map[key] ? fromRow(map[key]) : null;
}

/**
 * 오답노트 항목과 FSRS 카드를 맞춘다.
 *  · 새 오답 → '지금 복습할 카드'로 만든다.
 *  · 같은 문제를 게임에서 또 틀리면(item.lastAt 이 더 최신) → 다시 오늘 복습으로 당긴다.
 *  · 오답노트에서 사라진 문제(졸업·삭제) → 카드도 정리한다.
 */
export function syncReviewCards(items = [], nowMs = Date.now()) {
  const cards = readStore();
  const now = new Date(nowMs);
  const keys = new Set();
  let changed = false;
  for (const item of items) {
    if (!item || !item.key) continue;
    keys.add(item.key);
    const prev = cards[item.key];
    if (!prev) {
      const fresh = createEmptyCard(now);
      cards[item.key] = toRow(fresh, { lastWrongAt: Number(item.lastAt) || nowMs, createdAt: nowMs });
      changed = true;
      continue;
    }
    // 게임에서 같은 문제를 또 틀렸다 → 기억이 흐려졌다는 신호, 오늘 다시 보여 준다.
    const lastWrongAt = Number(prev.lastWrongAt) || 0;
    const itemLastAt = Number(item.lastAt) || 0;
    if (itemLastAt > lastWrongAt) {
      cards[item.key] = { ...prev, due: now.toISOString(), lastWrongAt: itemLastAt };
      changed = true;
    }
  }
  for (const key of Object.keys(cards)) {
    if (!keys.has(key)) {
      delete cards[key];
      changed = true;
    }
  }
  if (changed) writeStore(cards);
  return cards;
}

/** 카드가 있으면 FSRS 카드, 없으면 지금 복습할 새 카드(저장은 syncReviewCards 가 한다) */
function cardFor(key, cards, now) {
  const existing = getReviewCard(key, cards);
  return existing || createEmptyCard(now);
}

/* ── 오늘 복습할 문제 ──────────────────────────────────────────────── */

function dueOf(key, cards) {
  const row = cards[key];
  if (!row || !row.due) return 0;
  return Date.parse(row.due) || 0;
}

/** due 시각이 지난(=오늘 복습할) 오답 항목 — 오래된 것부터 */
export function dueItems(items = [], nowMs = Date.now(), cardsInput) {
  const cards = cardsInput || readStore();
  return items
    .filter((it) => it && it.key && dueOf(it.key, cards) <= nowMs)
    .sort((a, b) => dueOf(a.key, cards) - dueOf(b.key, cards));
}

export function dueCount(items = [], nowMs = Date.now(), cardsInput) {
  return dueItems(items, nowMs, cardsInput).length;
}

/** 가장 빠른 '앞으로의' 복습 시각 — 오늘 복습할 게 없을 때 안내에 쓴다. */
export function nextDueAt(items = [], nowMs = Date.now(), cardsInput) {
  const cards = cardsInput || readStore();
  let next = 0;
  for (const it of items) {
    if (!it || !it.key) continue;
    const at = dueOf(it.key, cards);
    if (at > nowMs && (!next || at < next)) next = at;
  }
  return next || 0;
}

export function isGraduated(card) {
  if (!card) return false;
  return Number(card.scheduled_days) >= GRADUATE_MIN_DAYS
    && Number(card.reps) >= GRADUATE_MIN_REPS
    && card.state === State.Review;
}

/* ── 평가 ──────────────────────────────────────────────────────────── */

function resultOf(nextCard, nowMs) {
  const dueAt = new Date(nextCard.due).getTime();
  return {
    ok: true,
    card: nextCard,
    dueAt,
    intervalMs: Math.max(0, dueAt - nowMs),
    graduated: isGraduated(nextCard),
  };
}

/** 다시/어려움/좋음/쉬움 으로 다음 복습일을 정한다. */
export function gradeReview(key, grade, nowMs = Date.now()) {
  if (!key) return { ok: false };
  const rating = RATINGS[grade];
  if (!rating) return { ok: false };
  const cards = readStore();
  const now = new Date(nowMs);
  const card = cardFor(key, cards, now);
  const { card: nextCard } = scheduler.next(card, now, rating);
  const row = toRow(nextCard, { lastWrongAt: Number(cards[key]?.lastWrongAt) || nowMs, gradedAt: nowMs, lastGrade: grade });
  cards[key] = row;
  writeStore(cards);
  return resultOf(fromRow(row), nowMs);
}

/** 네 버튼에 미리 보여 줄 다음 복습일 — 저장하지 않는다. */
export function previewReview(key, nowMs = Date.now()) {
  const cards = readStore();
  const now = new Date(nowMs);
  const card = cardFor(key, cards, now);
  const out = {};
  for (const grade of REVIEW_GRADES) {
    const { card: nextCard } = scheduler.next(card, now, RATINGS[grade]);
    out[grade] = {
      dueAt: new Date(nextCard.due).getTime(),
      scheduledDays: Number(nextCard.scheduled_days) || 0,
      graduated: isGraduated(nextCard),
    };
  }
  return out;
}

/** 오답노트에서 뺄 때 카드도 함께 지운다 */
export function forgetReviewCard(key) {
  if (!key) return;
  const cards = readStore();
  if (cards[key]) {
    delete cards[key];
    writeStore(cards);
  }
}

/* ── 사람이 읽는 날짜·간격 ─────────────────────────────────────────── */

/** 3일 뒤 · 2시간 뒤 · in 3 days */
export function formatInterval(dueAt, nowMs = Date.now(), lang = 'ko') {
  const t = fsrsText(lang);
  const ko = fsrsLang(lang) === 'ko';
  const en = (n, unit) => `in ${n} ${unit}${n === 1 ? '' : 's'}`;
  const ms = Number(dueAt) - Number(nowMs);
  if (!Number.isFinite(ms) || ms <= 0) return t.now;
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return ko ? `${Math.max(1, minutes)}${t.minutes}` : en(Math.max(1, minutes), 'min');
  const hours = Math.round(minutes / 60);
  if (hours < 24) return ko ? `${hours}${t.hours}` : en(hours, 'hour');
  const days = Math.round(hours / 24);
  if (days < 31) return ko ? `${days}${t.days}` : en(days, 'day');
  const months = Math.round(days / 30);
  if (days < 365) return ko ? `${months}${t.months}` : en(months, 'month');
  const years = Math.round(days / 365);
  return ko ? `${years}${t.years}` : en(years, 'year');
}

/** 12월 20일 · Dec 20 */
export function formatDueDate(dueAt, lang = 'ko') {
  const d = new Date(Number(dueAt));
  if (!Number.isFinite(d.getTime())) return '';
  if (fsrsLang(lang) === 'ko') return `${d.getMonth() + 1}월 ${d.getDate()}일`;
  try {
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  } catch (e) {
    return `${d.getMonth() + 1}/${d.getDate()}`;
  }
}

/** "3일 뒤 (12월 20일)" 한 줄 */
export function formatReviewWhen(dueAt, nowMs = Date.now(), lang = 'ko') {
  if (!dueAt) return '';
  return `${formatInterval(dueAt, nowMs, lang)} (${formatDueDate(dueAt, lang)})`;
}
