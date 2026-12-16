// ================================================================
// 솔로 학습 게임 이어하기 — 새로고침(F5)해도 같은 문제 순서·문항 번호·점수에서 이어 간다.
// ----------------------------------------------------------------
//  · 키: `ko:fill-blank:beginner` 처럼 게임·난이도·(로그인 사용자)를 묶은 문자열.
//    화면(라우트)이 sessionKey 를 만들어 GamePlayer → 게임 컴포넌트로 넘긴다.
//  · 저장: 문제 id 순서(ids) · 현재 문항(index) · 점수(score) · 콤보 · 정답/오답 누계(stats)
//  · 복원: 저장된 id 순서를 그대로 다시 세워 같은 문제를 같은 순서로 보여 준다.
//    문제은행이 바뀌어 id 가 사라졌으면 그 문제만 빠지고 나머지 순서는 유지된다.
//  · 결과 화면에 들어가면(다 끝났으면) 저장을 지워 다음 판은 새로 시작한다.
// ================================================================

const PREFIX = "bl.solo.session.v1.";
const TTL_MS = 3 * 60 * 60 * 1000; // 3시간이 지난 판은 이어하지 않는다.

const storageKeyOf = (sessionKey) => `${PREFIX}${sessionKey}`;

// 새로고침(F5) 이어하기만을 위한 저장소 — 탭을 닫으면 사라지는 sessionStorage 를 쓴다.
// (localStorage 를 쓰면 며칠 뒤 다시 들어와도 예전 판의 문항 번호·점수(예: 4/6·30점)가
//  그대로 이어져 의도치 않은 이어하기가 된다 — 2026-12-17 수정.)
// 게임을 나가면(unmount) GamePlayer 가 clearSoloSession 으로 지운다.
const storeOf = () => {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage || null;
  } catch {
    return null;
  }
};

// 예전 localStorage 저장분은 더 이상 이어하지 않고 지운다.
function dropLegacyLocal(sessionKey) {
  try {
    window.localStorage.removeItem(storageKeyOf(sessionKey));
  } catch {
    /* noop */
  }
}

// 이 문서가 "새로고침(F5) 또는 뒤로가기"로 열린 것인지 — 그때만 이어하기를 허용한다.
// 주소를 새로 입력하거나 다른 화면을 거쳐 다시 들어온 경우(navigate)에는 예전 판을 버린다.
function isReloadNavigation() {
  try {
    const entries = window.performance?.getEntriesByType?.("navigation") || [];
    const type = entries[0]?.type;
    if (type) return type === "reload" || type === "back_forward";
    const legacy = window.performance?.navigation?.type;
    if (typeof legacy === "number") return legacy === 1 || legacy === 2;
  } catch {
    /* noop */
  }
  return false;
}

export function readSoloSession(sessionKey) {
  if (!sessionKey || typeof window === "undefined") return null;
  dropLegacyLocal(sessionKey);
  try {
    const store = storeOf();
    if (!store) return null;
    if (!isReloadNavigation()) {
      // 새로 들어온 판 — 지난번에 남은 이어하기 기록은 쓰지 않고 지운다.
      store.removeItem(storageKeyOf(sessionKey));
      return null;
    }
    const raw = store.getItem(storageKeyOf(sessionKey));
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (!value || typeof value !== "object") return null;
    if (!value.at || Date.now() - Number(value.at) > TTL_MS) {
      store.removeItem(storageKeyOf(sessionKey));
      return null;
    }
    if (!Array.isArray(value.ids) || !value.ids.length) return null;
    return value;
  } catch {
    return null;
  }
}

export function writeSoloSession(sessionKey, data) {
  if (!sessionKey || typeof window === "undefined") return;
  try {
    const store = storeOf();
    if (!store) return;
    store.setItem(storageKeyOf(sessionKey), JSON.stringify({ ...data, at: Date.now() }));
  } catch {
    /* 저장소를 못 써도 이번 판은 그대로 진행된다 */
  }
}

export function clearSoloSession(sessionKey) {
  if (!sessionKey || typeof window === "undefined") return;
  try {
    storeOf()?.removeItem(storageKeyOf(sessionKey));
    dropLegacyLocal(sessionKey);
  } catch {
    /* noop */
  }
}

/**
 * 문제 하나를 가리키는 안정적인 키 — 문제은행 항목에 id 가 없는 경우도 있어
 * (내장 문제 은행은 id 없이 게임종류·문제·정답으로만 구분된다) 같은 문제를 알아볼 수 있게 만든다.
 */
export function questionKeyOf(question) {
  if (!question) return "";
  if (question.id) return String(question.id);
  return [
    question.game_type || "",
    question.difficulty || "",
    question.prompt || "",
    question.answer || "",
    Array.isArray(question.tokens) ? question.tokens.join(" ") : "",
  ].join("|");
}

/**
 * 저장된 문제 id 순서를 기준으로 문제 목록을 다시 세운다. 없으면 새로 섞는다.
 * @param {Array} base 게임 종류로 거른 문제 목록(아직 섞이지 않은 상태)
 * @param {Array<string>} ids 저장된 문제 id 순서
 * @param {number} limit 한 판에 낼 문제 수(0이면 제한 없음)
 * @param {(list:Array)=>Array} shuffle 섞기 함수
 */
export function orderPoolByIds(base, ids, limit, shuffle) {
  const list = Array.isArray(base) ? base : [];
  const cap = Number(limit) > 0 ? Number(limit) : list.length;
  if (Array.isArray(ids) && ids.length) {
    const byId = new Map(list.map((question) => [questionKeyOf(question), question]));
    const restored = [];
    const seen = new Set();
    for (const id of ids) {
      const question = byId.get(id);
      if (!question || seen.has(id)) continue;
      seen.add(id);
      restored.push(question);
    }
    if (restored.length) return restored.slice(0, Math.max(cap, 1));
  }
  const shuffled = typeof shuffle === "function" ? shuffle(list) : list;
  return shuffled.slice(0, Math.max(cap, 1));
}

/** 저장된 문항 번호를 지금 문제 수 안으로 안전하게 자른다. */
export function restoreIndex(saved, length) {
  const size = Math.max(1, Number(length) || 1);
  const index = Math.max(0, Math.round(Number(saved?.index) || 0));
  return Math.min(index, size - 1);
}
