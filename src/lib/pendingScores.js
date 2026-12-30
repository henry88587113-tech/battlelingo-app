/**
 * pendingScores.js — 저장에 실패(타임아웃·오프라인)한 라운드 점수를 브라우저에
 * 남겨 두었다가 연결이 돌아오거나 다음 라운드가 시작될 때 다시 보낸다.
 *
 * 같은 라운드(roomId + email + roundIndex)는 하나의 항목으로 합친다.
 * 서버(submitRoomScore)는 같은 라운드의 재제출을 "기존 행을 max 점수로 갱신"하므로
 * 여러 번 보내도 점수가 두 번 더해지지 않는다.
 */

const QUEUE_KEY = "bl.pendingScores.v1";
const MAX_ITEMS = 40;

function readQueue() {
  if (typeof localStorage === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeQueue(list) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(list.slice(-MAX_ITEMS)));
  } catch {
    /* 저장 실패 — 다음 라운드 저장으로 대체 */
  }
}

const keyOf = (item) =>
  `${String(item?.roomId || "")}:${String(item?.email || "").toLowerCase()}:${Number(item?.roundIndex) || 1}`;

export function enqueuePendingScore(item) {
  if (!item?.roomId || !item?.email) return;
  const key = keyOf(item);
  const prev = readQueue().find((row) => keyOf(row) === key) || null;
  // 같은 라운드가 다시 들어오면: 처음 제출 시각(at/submittedAt)은 유지하고
  // 점수는 큰 쪽을 남긴다 — 지연 점수 구제 창이 재전송 때문에 밀리지 않는다.
  const queue = readQueue().filter((row) => keyOf(row) !== key);
  const at = Number(prev?.at) || Number(item.submittedAt) || Number(item.at) || Date.now();
  const submittedAt = Number(prev?.submittedAt) || Number(item.submittedAt) || at;
  queue.push({
    ...item,
    at,
    submittedAt,
    score: Math.max(Number(prev?.score) || 0, Number(item.score) || 0),
    idemKey: `${item.roomId}:${String(item.email).toLowerCase()}:${Number(item.roundIndex) || 1}`,
    tries: (Number(prev?.tries) || 0) + 1,
  });
  writeQueue(queue);
}

export function pendingScoresFor(roomId, email) {
  const room = String(roomId || "");
  const who = String(email || "").toLowerCase();
  return readQueue().filter((row) => String(row.roomId || "") === room && String(row.email || "").toLowerCase() === who);
}

export function removePendingScore(item) {
  writeQueue(readQueue().filter((row) => keyOf(row) !== keyOf(item)));
}

export function clearPendingScores(roomId, email) {
  const room = String(roomId || "");
  const who = String(email || "").toLowerCase();
  writeQueue(
    readQueue().filter((row) => !(String(row.roomId || "") === room && String(row.email || "").toLowerCase() === who)),
  );
}

/**
 * 큐에 쌓인 점수를 순서대로 다시 보낸다.
 * send(item) 이 성공하면 큐에서 지우고, 영구 실패(isPermanentError)면 버린다.
 * 타임아웃·오프라인은 큐에 남겨 다음 기회에 다시 시도한다.
 */
export async function flushPendingScores(roomId, email, send, { isPermanent = () => false } = {}) {
  const items = pendingScoresFor(roomId, email);
  if (!items.length) return { sent: 0, left: 0 };
  let sent = 0;
  let left = 0;
  for (const item of items) {
    try {
      await send(item);
      removePendingScore(item);
      sent += 1;
    } catch (error) {
      if (isPermanent(error)) {
        removePendingScore(item);
      } else {
        left += 1;
      }
    }
  }
  return { sent, left };
}

// 큐에 남은 항목 수(재전송 타이머를 돌릴지 빠르게 판단할 때 쓴다 — localStorage 읽기만).
export function pendingScoreCount(roomId, email) {
  return pendingScoresFor(roomId, email).length;
}

// 큐 전체(모든 방·모든 계정) — 앱 루트의 전역 재전송 엔진이 읽는다.
export function readPendingScoreQueue() {
  return readQueue();
}

export const PENDING_QUEUE_KEY = QUEUE_KEY;
