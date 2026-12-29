// RTDB 방 상태를 Base44(MatchRoom) 문서 위에 합치는 순수 함수.
// (rtdbArena.js 에서 분리 — firebase 의존 없는 단위 테스트용·재사용)

// 2026-12-23: 대진표·방 생성 시 깔린 임시 이름("1팀 선수1" …) — 사람 이름이 아니다.
const PLACEHOLDER_NAME = /^\d+\s*팀\s*선수\s*\d+$/;
export const isPlaceholderName = (value) => PLACEHOLDER_NAME.test(String(value || "").trim());

export function mergeLiveRoom(room, live) {
  if (!room || !live) return room;

  const livePlayers = Object.entries(live.players || {})
    .map(([uid, player]) => ({ uid, ...player }))
    .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));

  const side = (emails, names, team) => {
    // 명단의 이름이 플레이스홀더면 비워 둔 뒤, 실시간 선수 노드의 실제 닉네임 → 이메일 앞부분 순으로 채운다.
    const list = (emails || []).map((email, index) => {
      const raw = String((names || [])[index] || "").trim();
      return { email, name: raw && !isPlaceholderName(raw) ? raw : "", team };
    });
    livePlayers
      .filter((player) => player.team === team)
      .forEach((player) => {
        if (!player.email) return;
        const liveName = String(player.name || "").trim();
        const existing = list.find((entry) => entry.email === player.email);
        if (existing) {
          if (!existing.name && liveName && !isPlaceholderName(liveName)) existing.name = liveName;
          return;
        }
        list.push({ email: player.email, name: liveName && !isPlaceholderName(liveName) ? liveName : player.email.split("@")[0], team });
      });
    list.forEach((entry) => {
      if (!entry.name || isPlaceholderName(entry.name)) entry.name = String(entry.email || "").split("@")[0] || entry.name;
    });
    return list;
  };

  const red = side(room.red_emails, room.red_names, "red");
  const blue = side(room.blue_emails, room.blue_names, "blue");

  // 2026-12-21 KHUN92: finished 는 DB·RTDB 어느 쪽에 있든 항상 이긴다.
  // 종료 확정 중 RTDB 에 남은 status:"live" · timerEndsAt:0 이 방을 waiting 으로
  // 되살려 대회 경기가 다시 시작되던 문제를 막는다.
  const dbFinished = String(room.status || "") === "finished";
  const liveFinished = String(live.status || "") === "finished";
  const mergedStatus = dbFinished || liveFinished ? "finished" : live.status || room.status;
  const dbRound = Number(room.round_index) || 0;
  const liveRound = Number(live.currentRound) || 0;
  const mergedRound = dbFinished ? dbRound || room.round_index : Math.max(dbRound, liveRound) || room.round_index;

  // 2026-12-30: RTDB 만 finished 로 먼저 도착한 순간(pushRoomFinished 가 공식 최종 점수
  // redScore/blueScore 를 싣는다 · Firestore 방 문서 갱신보다 먼저 온다)에도 방 점수가
  // 직전 라이브 값(봇 0점 등)으로 남지 않게 RTDB 의 공식 최종 점수를 쓴다.
  // Firestore 방 문서가 이미 finished 면 DB 공식 점수가 우선(기존 규칙).
  const mergedScoreOf = (dbKey, liveKey) => {
    if (mergedStatus !== "finished") return live[liveKey] ?? room[dbKey];
    if (dbFinished && room[dbKey] != null) return room[dbKey];
    const liveValue = live[liveKey] == null ? NaN : Number(live[liveKey]);
    if (liveFinished && Number.isFinite(liveValue)) return liveValue;
    return room[dbKey];
  };

  return {
    ...room,
    // DB 원래 상태를 따로 남긴다 — resolveRoomStatus 가 finished 를 최우선으로 본다.
    db_status: room.status,
    status: mergedStatus,
    red_score: mergedScoreOf("red_score", "redScore"),
    blue_score: mergedScoreOf("blue_score", "blueScore"),
    round_index: mergedRound,
    red_names: red.map((player) => player.name),
    red_emails: red.map((player) => player.email),
    blue_names: blue.map((player) => player.name),
    blue_emails: blue.map((player) => player.email),
    live_players: livePlayers,
    // Shared game clock: every screen computes its remaining time from this.
    live_game_id: live.gameId || "",
    live_phase: live.phase || "",
    timer_ends_at: live.timerEndsAt || 0,
    // 2026-12-22: 60초 마감 시각도 RTDB 에 있으면 함께 반영(절대 시각이라 불변).
    finish_deadline_at:
      mergedStatus === "finished"
        ? 0
        : Number(room.finish_deadline_at) || Number(live.finishDeadlineAt) || room.finish_deadline_at,
    countdown_ends_at: Number(live.countdownEndsAt) || 0,
    pending_game_id: live.pendingGameId || "",
    started_at: Number(live.startedAt) || 0,
    started_by: live.startedBy || "",
    current_question_index: live.currentQuestionIndex || 0,
    submitted_count: live.submittedCount || 0,
  };
}
