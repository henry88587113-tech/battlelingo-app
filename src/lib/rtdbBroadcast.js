import { rtdbTransaction, rtdbUpdate } from "@/lib/firebase";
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
  const decision = decideWinner({
    redScore: room?.red_score || 0,
    blueScore: room?.blue_score || 0,
    redMs,
    blueMs,
    maxMs,
  });

  return {
    roomCode: String(room?.code || "").toUpperCase(),
    status: room?.status || "waiting",
    redScore: room?.red_score || 0,
    blueScore: room?.blue_score || 0,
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
      combo: Number(player.combo) || 0,
      accuracy: Number(player.accuracy) || 0,
      status: player.status || "waiting",
      elapsedMs: Number(player.elapsedMs) || 0,
      liveView: player.liveView || null,
    })),
    submittedCount,
    totalPlayers: players.length,
    accuracy: { red: average(players, "red", "accuracy"), blue: average(players, "blue", "accuracy") },
    decision: { side: decision.side, reason: decision.reason, redMs: decision.redMs, blueMs: decision.blueMs, detail: decision.detail },
    ticker: ticker.slice(0, 8),
    updatedAt: Date.now(),
  };
}

export function publishBroadcast(code, payload) {
  if (!code) return Promise.resolve(null);
  return rtdbUpdate(broadcastPath(code), payload);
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