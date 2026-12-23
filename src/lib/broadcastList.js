/**
 * broadcastList.js — /broadcast 중계 목록(레일)에 무엇을 몇 번 그릴지 정하는 순수 규칙.
 *
 * 2026-12-24 뮤즈 교차검수 FAIL 2건 수리:
 *  ① ?code= 딥링크는 목록(최근 80방)·15분 신선도 창과 무관하게 그 방을 코드로 직접 찾는다.
 *  ② 같은 대진 슬롯(BracketMatch)은 목록에 딱 한 번만 — 실제 점수가 있는 권위 행을 남긴다.
 *  ③ 대회 경기 목록은 기본으로 "지금 대회"(live → 없으면 가장 최근 대회)만 보여 준다.
 *     (지난 테스트 대회들의 봇 이름은 서로 같아서 R16-2 봇 1팀 vs 봇 14팀 같은 카드가
 *      여러 대회에서 똑같이 보여 "중복 카드"처럼 읽혔다 — DB 행은 진짜 다른 대회 것.)
 *
 * 화면(routes/broadcast.jsx)과 회귀 테스트(qa-gate/muse-rn2z7u-fix-tests.mjs)가 같이 쓴다.
 */

const upper = (value) => String(value || "").trim().toUpperCase();

/** 대진 슬롯의 고유 키: 대회 + 경기 키(없으면 문서 id). */
export function bracketSlotKey(match) {
  const tournament = String(match?.tournament_id || "");
  const slot = String(match?.match_key || match?.stage_key || match?.id || "");
  if (!tournament && !slot) return "";
  return `${tournament}::${slot}`;
}

const timeOf = (record) => {
  const raw = Date.parse(record?.updated_date || record?.created_date || "");
  return Number.isFinite(raw) ? raw : 0;
};

// 권위(실제 결과가 담긴 행) 우선순위 — 점수가 있으면 최우선, 다음 종료·승자·방 연결, 마지막 최신 갱신.
function authorityOf(match) {
  const a = Number(match?.team_score_a) || 0;
  const b = Number(match?.team_score_b) || 0;
  return [
    a + b > 0 ? 1 : 0,
    String(match?.status || "") === "finished" ? 1 : 0,
    match?.winner ? 1 : 0,
    match?.room_code && match?.room_id ? 1 : 0,
  ];
}

function moreAuthoritative(next, prev) {
  const x = authorityOf(next);
  const y = authorityOf(prev);
  for (let i = 0; i < x.length; i += 1) {
    if (x[i] !== y[i]) return x[i] > y[i];
  }
  return timeOf(next) > timeOf(prev);
}

/**
 * 같은 대회·같은 슬롯의 BracketMatch 행이 여러 개(리허설 때 만들어진 복제 문서 등)면
 * 실제 점수·승자가 있는 행 하나만 남긴다. DB 는 건드리지 않는다.
 */
export function dedupeBracketMatches(matches) {
  const best = new Map();
  for (const match of matches || []) {
    if (!match) continue;
    const key = bracketSlotKey(match);
    if (!key) continue;
    const prev = best.get(key);
    if (!prev || moreAuthoritative(match, prev)) best.set(key, match);
  }
  return [...best.values()];
}

/** 지금 중계 목록에 기본으로 보여 줄 대회: 진행 중(live) → 없으면 가장 최근에 만든 대회. */
export function pickFeaturedTournament(tournaments) {
  const list = (tournaments || []).filter(
    (row) => row && row.id && row.pipeline !== "sim" && row.scope !== "rental",
  );
  if (!list.length) return null;
  const newestFirst = [...list].sort((a, b) => timeOf(b) - timeOf(a));
  const live = newestFirst.find((row) => String(row.status || "").toLowerCase() === "live");
  return live || newestFirst[0];
}

/**
 * ?code= 로 직접 연 방을 찾는다.
 *  · 목록에 있으면 구독으로 갱신되는 그 방(가장 신선)을 쓴다.
 *  · 목록은 최근 80방·15분 신선도 창에 잘리지만, 직접 조회(directRoom)는 오래 전에 끝난 방도 그대로 찾는다.
 *  · 둘 다 없으면 null(그때는 라이브 피드 기록 → 마지막에 로딩 안내 카드).
 */
export function linkedRoomOf(code, roomByCode, directRoom) {
  const key = upper(code);
  if (!key) return null;
  const listed = roomByCode?.get?.(key);
  if (listed) return listed;
  if (directRoom && upper(directRoom.code) === key) return directRoom;
  return null;
}

/**
 * 2026-12-24 뮤즈 FAIL #1 (모바일 3회 재현): 모바일(<1024px) 중계 화면은 목록이 먼저 보이고
 * 스코어보드는 mobileOpen 전체화면에만 있었다. ?code= 딥링크로 들어오면 모바일에서도
 * 그 방의 보드(490:240 · 한국어 1팀 승리! · 5게임 기록지)를 바로 열어야 한다.
 *  · 데스크톱은 이미 보드가 본문이라 열 필요 없음(false).
 *  · code 가 없으면 일반 목록 화면 그대로(false).
 */
export function shouldAutoOpenMobileBoard(isDesktop, code) {
  return !isDesktop && Boolean(upper(code));
}

/** 목록 카드에 보여 줄 점수 — 방 요약(DB)과 라이브 피드 중 큰 값(권위 값). */
export function scoreOfRoomAndLive(room, live) {
  return {
    red: Math.max(Number(room?.red_score) || 0, Number(live?.redScore) || 0),
    blue: Math.max(Number(room?.blue_score) || 0, Number(live?.blueScore) || 0),
  };
}
