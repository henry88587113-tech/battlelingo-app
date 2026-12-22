// RTDB 방 상태를 Base44(MatchRoom) 문서 위에 합치는 순수 함수.
// (rtdbArena.js 에서 분리 — firebase 의존 없는 단위 테스트용·재사용)

export function mergeLiveRoom(room, live) {
  if (!room || !live) return room;

  const livePlayers = Object.entries(live.players || {})
    .map(([uid, player]) => ({ uid, ...player }))
    .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));

  const side = (emails, names, team) => {
    const list = (emails || []).map((email, index) => ({
      email,
      name: (names || [])[index] || email,
      team,
    }));
    livePlayers
      .filter((player) => player.team === team)
      .forEach((player) => {
        if (!player.email || list.some((entry) => entry.email === player.email)) return;
        list.push({ email: player.email, name: player.name || player.email, team });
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

  return {
    ...room,
    // DB 원래 상태를 따로 남긴다 — resolveRoomStatus 가 finished 를 최우선으로 본다.
    db_status: room.status,
    status: mergedStatus,
    red_score: mergedStatus === "finished" && room.red_score != null ? room.red_score : live.redScore ?? room.red_score,
    blue_score: mergedStatus === "finished" && room.blue_score != null ? room.blue_score : live.blueScore ?? room.blue_score,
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
