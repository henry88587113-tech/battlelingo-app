// quickMatch.js — ⚡ 3초 즉시매칭(AI 라이벌) · 실제 사람 전환 — 순수 함수 모음.
//
// 2026-12-28: 배틀링고 자유 매치에 「3초 대기 → 사람이 없으면 로컬 AI 라이벌 즉시 출발 →
// 실제 사람이 들어오면 원클릭 대결 전환」을 붙이면서, 대기열 판정 규칙을 화면과 분리해
// 단위 테스트가 가능하게 모았다.
//
// 원칙:
//  · 외부 유료 AI API 0건 — AI 라이벌은 기존 로컬 봇(@bot.battlelingo.local · 초급/중급/고수)이 전부다.
//  · 공개 대기열은 Firebase RTDB 미러(arenaV5/quickmatch/<lang>/<uid>)에 "내 항목 1개"만 둔다.
//    (가벼운 단일 리스너 1개로 읽고, 항목은 3~45초 TTL 로 저절로 무시된다.)
//  · 공식 대회(tournament_id) 방은 이 대기열에 절대 들어오지 않는다.
import { serverNow } from "@/lib/serverClock";

export const QUICK_WAIT_SECONDS = 3;
// 3초가 지났는데 이미 다른 AI 라이벌 방에 있는 실제 사람(ai 상태)이 대기열에 보이면, 그 사람이
// [대결하기]를 누를 수 있게 잠깐만 더(최대 6초) 기다린다. 사람이 아예 없으면 정확히 3초 만에 AI 출발.
export const QUICK_WAIT_EXTENDED_MS = 6000;
export const QUICK_QUEUE_ROOT = "arenaV5/quickmatch";
// searching 항목 유효 시간 — 3초 대기 + 늦은 스냅샷 여유. 브라우저를 닫은 사람의 항목은 이 뒤 무시된다.
export const QUICK_SEARCH_TTL_MS = 8000;
// ai(연습 중) 항목 유효 시간 — 20초 하트비트로 갱신한다.
export const QUICK_AI_TTL_MS = 45000;
// matched(방 초대) 항목 유효 시간 — 상대가 입장할 시간.
export const QUICK_MATCHED_TTL_MS = 30000;
// ⚡ 빠른 대전 한 판의 문항 수 — 3초에 시작해도 금방 끝나는 짧은 한 판.
export const QUICK_PER_GAME_QUESTIONS = 4;

export const QUICK_LEVELS = [
  { id: "beginner", ko: "초급", desc: "정답률 55% · 느린 풀이" },
  { id: "intermediate", ko: "중급", desc: "정답률 75% · 보통 속도" },
  { id: "advanced", ko: "고수", desc: "정답률 92% · 빠른 풀이" },
];

export function quickLevelOf(id) {
  return QUICK_LEVELS.find((item) => item.id === id) || QUICK_LEVELS[1];
}

export function quickQueuePath(language) {
  return `${QUICK_QUEUE_ROOT}/${language === "en" ? "en" : "ko"}`;
}

export function quickEntryPath(language, uid) {
  return `${quickQueuePath(language)}/${uid}`;
}

// 대기열 한 항목(내 항목 1개 = _rt 문서 1개). rtdbSet 으로 통째로 쓴다.
export function createQuickEntry(user, {
  name = "",
  language = "ko",
  gameId = "typing",
  difficulty = "intermediate",
  status = "searching",
  roomCode = "",
  partnerUid = "",
  joinedAt = 0,
  now = serverNow(),
} = {}) {
  const uid = String(user?.id || user?.uid || "");
  const email = String(user?.email || "").trim().toLowerCase();
  return {
    uid,
    email,
    name: String(name || user?.nickname || user?.full_name || email || "PLAYER").trim(),
    language: language === "en" ? "en" : "ko",
    gameId: String(gameId || "typing"),
    difficulty: ["beginner", "intermediate", "advanced"].includes(difficulty) ? difficulty : "intermediate",
    status: ["searching", "ai", "matched"].includes(status) ? status : "searching",
    roomCode: String(roomCode || "").toUpperCase(),
    partnerUid: String(partnerUid || ""),
    joinedAt: Number(joinedAt) || now,
    updatedAt: now,
  };
}

// RTDB(미러) 구독 값 → 대기열 항목 배열 (joinedAt, uid 순). 자기 자신의 이전 값을 걸러 낼 수 있게 uid 를 채운다.
export function liveQuickEntries(tree) {
  if (!tree || typeof tree !== "object") return [];
  return Object.entries(tree)
    .filter(([, value]) => value && typeof value === "object" && !Array.isArray(value))
    .map(([key, value]) => ({ ...value, uid: String(value.uid || key) }))
    .filter((entry) => entry.uid && entry.email)
    .sort(compareEntries);
}

function compareEntries(a, b) {
  const diff = (Number(a.joinedAt) || 0) - (Number(b.joinedAt) || 0);
  if (diff !== 0) return diff;
  return String(a.uid || "").localeCompare(String(b.uid || ""));
}

export function quickEntryFresh(entry, now = serverNow()) {
  if (!entry) return false;
  const updated = Number(entry.updatedAt || entry.joinedAt) || 0;
  if (!updated) return false;
  const age = now - updated;
  // 미래 시각(기기 시계 오차)은 1분까지 허용한다.
  if (age > QUICK_AI_TTL_MS || age < -60000) return false;
  if (entry.status === "matched") return age <= QUICK_MATCHED_TTL_MS;
  if (entry.status === "ai") return age <= QUICK_AI_TTL_MS;
  return age <= QUICK_SEARCH_TTL_MS;
}

export function quickSearchingEntries(entries, now = serverNow()) {
  return (entries || [])
    .filter((entry) => entry && entry.status === "searching" && quickEntryFresh(entry, now))
    .sort(compareEntries);
}

export function isSamePerson(entry, user) {
  if (!entry || !user) return false;
  const myUid = String(user.id || user.uid || "");
  const myEmail = String(user.email || "").trim().toLowerCase();
  if (myUid && String(entry.uid) === myUid) return true;
  if (myEmail && String(entry.email || "").trim().toLowerCase() === myEmail) return true;
  return false;
}

// searching 항목이 2명 이상이면 (joinedAt, uid) 순으로 앞의 두 명이 짝이 된다.
// 두 명 모두 같은 계산을 하므로 먼저 대기한 사람(creator)이 방을 만들고, 다른 사람은 그 방 초대를 기다린다.
// 3명 이상이면 앞의 두 명만 짝이 되고 나머지는 다음 차례(또는 3초 뒤 AI)를 기다린다.
export function pickQuickPair(entries, myUid, now = serverNow()) {
  const uid = String(myUid || "");
  if (!uid) return null;
  const searching = quickSearchingEntries(entries, now);
  if (!searching.some((entry) => String(entry.uid) === uid)) return null;
  if (searching.length < 2) return null;
  const pair = searching.slice(0, 2);
  if (!pair.some((entry) => String(entry.uid) === uid)) return null;
  const creator = pair[0];
  const partner = String(creator.uid) === uid ? pair[1] : creator;
  return { partner, creatorUid: creator.uid, iAmCreator: String(creator.uid) === uid };
}

// 다른 사람이 "내 uid 를 짝으로 지목해 만든 방" 초대 — 3초 대기 중이면 자동 입장한다.
export function findQuickInvite(entries, myUid, now = serverNow()) {
  const uid = String(myUid || "");
  if (!uid) return null;
  return (
    (entries || []).find(
      (entry) =>
        entry &&
        entry.status === "matched" &&
        String(entry.partnerUid) === uid &&
        String(entry.uid) !== uid &&
        entry.roomCode &&
        quickEntryFresh(entry, now),
    ) || null
  );
}

// 대기열에 "지금 AI 라이벌과 놀고 있는 다른 실제 사람"이 있는지 — 있으면 3초를 조금 연장한다.
export function hasQuickAiChallenger(entries, myUid, now = serverNow(), myEmail = "") {
  const uid = String(myUid || "");
  const email = String(myEmail || "").trim().toLowerCase();
  if (!uid) return false;
  return (entries || []).some(
    (entry) =>
      entry &&
      entry.status === "ai" &&
      String(entry.uid) !== uid &&
      (!email || String(entry.email || "").trim().toLowerCase() !== email) &&
      quickEntryFresh(entry, now),
  );
}

// AI 라이벌 방에 있는 내 화면에 "실제 도전자"가 나타났는지.
//   kind "invited"    → 상대가 이미 방을 만들어 나를 기다림 (그 방 코드로 바로 입장)
//   kind "challenger" → 대기 중(searching) 또는 다른 AI 방(ai)에 있는 실제 사람 → 내가 방을 만들어 초대
export function findQuickChallenger(entries, myUid, now = serverNow(), myEmail = "") {
  const uid = String(myUid || "");
  if (!uid) return null;
  const email = String(myEmail || "").trim().toLowerCase();
  const others = (entries || [])
    .filter((entry) => entry && String(entry.uid) !== uid)
    .filter((entry) => !email || String(entry.email || "").trim().toLowerCase() !== email)
    .filter((entry) => quickEntryFresh(entry, now));
  const invited = others.find((entry) => entry.status === "matched" && String(entry.partnerUid) === uid && entry.roomCode);
  if (invited) return { kind: "invited", entry: invited };
  const waiting = others
    .filter((entry) => entry.status === "searching" || entry.status === "ai")
    .sort(compareEntries);
  return waiting.length ? { kind: "challenger", entry: waiting[0] } : null;
}
