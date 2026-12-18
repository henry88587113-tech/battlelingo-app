/**
 * escapeWrongNotebook.js — 배틀링고 방탈출 오답노트 (이 기기 localStorage)
 *
 * 방탈출(혼자 연습 · 1:1/팀전 대결방 · 예선 기록전)에서 틀린 문제를
 * { 문제 · 내 답 · 정답 · 해설 } 로 모아 둔다. 마이페이지에서 다시 보고 공부한다.
 *  · ts-fsrs 망각곡선 복습(fsrsReview.js)과 같은 키 체계를 쓴다.
 *  · 대결 중에는 정답을 보여 주지 않지만, 끝난 뒤 오답노트에서 정답·해설로 공부할 수 있다.
 *  · localStorage 를 못 쓰는 브라우저에서도 게임은 멈추지 않는다.
 */
export const BL_WRONG_NOTEBOOK_KEY = "bl_escape_wrong_notebook_v1";
export const BL_WRONG_NOTEBOOK_EVENT = "bl-escape-wrong-notebook-changed";
export const ESCAPE_GAME_TYPE = "ESCAPE";
const MAX_ITEMS = 300;

const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();

function readRaw() {
  try {
    return window.localStorage.getItem(BL_WRONG_NOTEBOOK_KEY);
  } catch {
    return null;
  }
}

function writeRaw(value) {
  try {
    window.localStorage.setItem(BL_WRONG_NOTEBOOK_KEY, value);
    return true;
  } catch {
    return false;
  }
}

export function loadWrongNotebook() {
  try {
    const raw = readRaw();
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter((x) => x && x.key && x.prompt);
  } catch {
    return [];
  }
}

function persist(items) {
  writeRaw(JSON.stringify(items.slice(0, MAX_ITEMS)));
  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(new CustomEvent(BL_WRONG_NOTEBOOK_EVENT));
    } catch {
      /* noop */
    }
  }
}

export function escapeWrongKey(item) {
  return `${ESCAPE_GAME_TYPE}::${clean(item.prompt).toLowerCase()}::${clean(item.correct).toLowerCase()}`;
}

/**
 * 틀린 항목들을 누적 오답노트에 합친다. 같은 문제는 최신 답·시각으로 갱신하고
 * wrongCount(몇 번 틀렸는지)를 올린다.
 */
export function recordWrongAnswers(rawItems = []) {
  const incoming = (rawItems || [])
    .map((raw) => {
      if (!raw) return null;
      const prompt = clean(raw.prompt ?? raw.question ?? "");
      const correct = clean(raw.correct ?? raw.answer ?? "");
      if (!prompt || !correct) return null;
      const choices = Array.isArray(raw.choices)
        ? Array.from(new Set(raw.choices.map(clean).filter(Boolean)))
        : (Array.isArray(raw.options) ? Array.from(new Set(raw.options.map(clean).filter(Boolean))) : []);
      return {
        gameType: ESCAPE_GAME_TYPE,
        prompt,
        correct,
        userAnswer: clean(raw.userAnswer ?? raw.myAnswer ?? "") || "(무응답)",
        explanation: clean(raw.explanation ?? raw.why ?? ""),
        emoji: raw.emoji || "🚪",
        tier: raw.tier || "",
        kind: raw.kind || "",
        doorId: raw.doorId || "",
        choices,
      };
    })
    .filter(Boolean);
  if (!incoming.length) return loadWrongNotebook();
  const existing = loadWrongNotebook();
  const map = new Map(existing.map((it) => [it.key, it]));
  const now = Date.now();
  for (const it of incoming) {
    const key = escapeWrongKey(it);
    const prev = map.get(key);
    map.set(key, {
      key,
      gameType: ESCAPE_GAME_TYPE,
      prompt: it.prompt,
      userAnswer: it.userAnswer,
      correct: it.correct,
      explanation: it.explanation || prev?.explanation || "",
      emoji: it.emoji,
      tier: it.tier || prev?.tier || "",
      kind: it.kind || prev?.kind || "",
      doorId: it.doorId || prev?.doorId || "",
      choices: it.choices.length ? it.choices : (prev?.choices || []),
      createdAt: prev?.createdAt || now,
      lastAt: now,
      wrongCount: (prev?.wrongCount || 0) + 1,
    });
  }
  const merged = Array.from(map.values()).sort((a, b) => (b.lastAt || 0) - (a.lastAt || 0));
  persist(merged);
  return merged;
}

export function removeWrongAnswer(key) {
  const next = loadWrongNotebook().filter((it) => it.key !== key);
  persist(next);
  return next;
}

export function clearWrongNotebook() {
  persist([]);
  return [];
}

export function wrongNotebookStats(items = loadWrongNotebook()) {
  const byKind = {};
  for (const it of items) {
    const k = it.kind || "choice";
    byKind[k] = (byKind[k] || 0) + 1;
  }
  return {
    total: items.length,
    byKind,
    latest: items[0]?.lastAt || 0,
  };
}
