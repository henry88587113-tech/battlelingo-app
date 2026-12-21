import { rtdbTransaction } from "@/lib/firebase";
import { decideWinner, teamElapsedMs } from "@/lib/winner";
import { normalizeCountry } from "@/lib/countries";

// arenaV5/broadcast/{roomCode} — the live state the /broadcast board subscribes to.

export const BROADCAST_ROOT = "arenaV5/broadcast";
export const broadcastPath = (code) => `${BROADCAST_ROOT}/${String(code || "").trim().toUpperCase()}`;

const average = (players, side, key) => {
  const list = players.filter((player) => player.team === side);
  if (!list.length) return 0;
  return Math.round(list.reduce((sum, player) => sum + (Number(player[key]) || 0), 0) / list.length);
};

export function broadcastSnapshot({ room, players: allPlayers = [], round = 1, total = 1, question = null, ticker = [], submittedCount = 0, maxMs = 0 }) {
  // A player node without a team has no seat (e.g. a spectating host): it never
  // reaches the broadcast board as an empty card.
  const players = allPlayers.filter((player) => player && (player.team === "red" || player.team === "blue"));
  const redMs = room?.red_elapsed_ms || teamElapsedMs(players, "red", maxMs);
  const blueMs = room?.blue_elapsed_ms || teamElapsedMs(players, "blue", maxMs);
  const status = room?.status || "waiting";
  const redScore = Number(room?.red_score) || 0;
  const blueScore = Number(room?.blue_score) || 0;
  // M-3: 대기·미시작·몰수 방에 가짜 "시간 우위 승" 판정을 띄우지 않는다.
  //   · waiting/countdown → "대기 중"
  //   · 몰수/무효 종료 → "기권 승"
  //   · 진행 중인데 양 팀 모두 0점 → 판정 없음
  let decision;
  if (status === "waiting" || status === "countdown") {
    decision = { side: "", reason: "waiting", redMs: 0, blueMs: 0, detail: status === "countdown" ? "카운트다운" : "대기 중" };
  } else if (status === "finished" && (room?.winner_reason === "forfeit" || room?.result === "FORFEIT" || room?.result === "DOUBLE_FORFEIT")) {
    const side = room?.winner === "red" || room?.winner === "blue" ? room.winner : "";
    decision = {
      side,
      reason: "forfeit",
      redMs: 0,
      blueMs: 0,
      detail: room?.result === "DOUBLE_FORFEIT" ? "양 팀 미입장 · 무효" : "기권 승 · 인원 미달",
    };
  } else if (redScore === 0 && blueScore === 0 && !room?.winner_reason) {
    decision = { side: "", reason: "none", redMs: 0, blueMs: 0, detail: status === "finished" ? "무득점 종료" : "" };
  } else if (status === "finished" && (room?.winner === "red" || room?.winner === "blue") && room?.winner_reason === "manual") {
    decision = { side: room.winner, reason: "manual", redMs: Number(redMs) || 0, blueMs: Number(blueMs) || 0, detail: "운영진 확정" };
  } else {
    const picked = decideWinner({
      redScore,
      blueScore,
      redMs,
      blueMs,
      maxMs,
    });
    decision = { side: picked.side, reason: picked.reason, redMs: picked.redMs, blueMs: picked.blueMs, detail: picked.detail };
  }

  return {
    roomCode: String(room?.code || "").toUpperCase(),
    status,
    redScore,
    blueScore,
    redTeamName: room?.red_label || "RED TEAM",
    blueTeamName: room?.blue_label || "BLUE TEAM",
    timerEndsAt: room?.timer_ends_at || 0,
    countdownEndsAt: Number(room?.countdown_ends_at) || 0,
    currentQuestion: {
      index: question?.index ?? 0,
      total: question?.total ?? 1,
      prompt: question?.prompt || "",
      options: question?.options || [],
      hint: question?.hint || "",
      gameId: question?.gameId || room?.game_type || "",
    },
    readyCount: players.filter((player) => player.ready).length,
    players: players.map((player, index) => ({
      slot: index + 1,
      team: player.team === "blue" ? "blue" : "red",
      name: player.name || "",
      email: player.email || "",
      country: normalizeCountry(player.country),
      ready: !!player.ready,
      score: Number(player.score) || 0,
      // 2026-12-21 KHUN92: 이번 판 점수(진행)와 라운드 정보 — 중계 카드 점수를
      // GameScore 합계 + 상한 걸린 이번 판 점수로 계산할 수 있게 한다.
      roundScore: player.roundScore == null ? null : Number(player.roundScore) || 0,
      roundIndex: Number(player.roundIndex) || 0,
      roundMax: Number(player.roundMax) || 0,
      combo: Number(player.combo) || 0,
      accuracy: Number(player.accuracy) || 0,
      status: player.status || "waiting",
      elapsedMs: Number(player.elapsedMs) || 0,
      liveView: player.liveView || null,
    })),
    submittedCount,
    totalPlayers: players.length,
    accuracy: { red: average(players, "red", "accuracy"), blue: average(players, "blue", "accuracy") },
    decision,
    ticker: ticker.slice(0, 8),
    rev: Date.now(),
    updatedAt: Date.now(),
  };
}

export function publishBroadcast(code, payload) {
  if (!code || !payload) return Promise.resolve(null);
  // 2026-12-21 KHUN92: 진행 중인데 선수 목록이 비어 있는 스냅샷은 버린다(빈 화면 덮어쓰기 금지).
  if (payload.status === "live" && (!Array.isArray(payload.players) || payload.players.length === 0)) {
    return Promise.resolve(null);
  }
  const rev = Number(payload.rev) || Date.now();
  // rev/updatedAt monotonic guard + 종료 상태 불가역.
  // 4대의 폰이 각자 스냅샷을 올려도 더 새로운 rev만 반영하고, finished 뒤의 live 덮어쓰기는 막는다.
  return rtdbTransaction(broadcastPath(code), (current) => {
    if (current) {
      if (String(current.status || "") === "finished" && payload.status !== "finished") return undefined;
      if (Number(current.rev) > rev) return undefined;
    }
    return { ...payload, rev, updatedAt: Date.now() };
  }).catch(() => null);
}

// Spectator answers are counted once per uid inside a transaction, so a viewer
// reloading the page (or double tapping) never inflates the audience rate.
export function recordSpectatorAnswer(code, { uid, team, choice, prompt, choices, correctIndex, answer }) {
  if (!code || !uid) return Promise.resolve(null);
  return rtdbTransaction(`${broadcastPath(code)}/spectatorQuiz`, (current) => {
    const node = current || {
      id: `${code}-quiz`,
      prompt: prompt || "",
      choices: choices || [],
      counts: {},
      answers: {},
      totalAnswered: 0,
      correctIndex: correctIndex ?? -1,
      answer: answer || "",
    };
    if (node.answers && node.answers[uid]) return undefined; // duplicate: abort
    const counts = { ...(node.counts || {}) };
    counts[choice] = (counts[choice] || 0) + 1;
    return {
      ...node,
      prompt: prompt || node.prompt,
      choices: choices && choices.length ? choices : node.choices,
      correctIndex: correctIndex ?? node.correctIndex,
      answer: answer || node.answer,
      counts,
      answers: { ...(node.answers || {}), [uid]: { choice, team: team === "blue" ? "blue" : "red" } },
      totalAnswered: (Number(node.totalAnswered) || 0) + 1,
    };
  });
}