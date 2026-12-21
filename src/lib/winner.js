// Shared winner rule used by room results, broadcast, bracket and admin.
//
// 12/19 경기규정 보강(성헌님 확정) — 동점은 절대 '무승부'로 멈추지 않는다.
//   ㉠ 점수 합계 → ㉡ 걸린 시간(ms) → ㉢ 정답 제출 시각 합(ms)
//   → ㉣ 서든데스(단일 정답 최속) → ㉤ 공개 추첨(최후, 기록 남김)
// ㉢에서 사실상 갈리므로 ㉣·㉤은 거의 쓰이지 않는다. 그래도 어떤 경우에도
// draw 로 끝나지 않게 해서 브래킷이 서는 일을 막는다.
// 화면 미리보기(preview)는 final=false 로 불러, 서버 확정 전에 임의의 승자를
// 보여 주지 않는다(추첨은 서버 확정에서만).

export function formatSeconds(ms, lang = "ko") {
  if (!Number.isFinite(Number(ms)) || Number(ms) <= 0) return "—";
  return lang === "en" ? `${(Number(ms) / 1000).toFixed(1)}s` : `${(Number(ms) / 1000).toFixed(1)}초`;
}

const msOf = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

const sumOf = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

export function decideWinner({
  redScore = 0,
  blueScore = 0,
  redMs = null,
  blueMs = null,
  maxMs = 0,
  redAnswerSum = null,
  blueAnswerSum = null,
  redFastest = null,
  blueFastest = null,
  final = false,
} = {}) {
  const red = Number(redScore) || 0;
  const blue = Number(blueScore) || 0;
  const fallback = msOf(maxMs);
  const redTime = msOf(redMs) ?? fallback;
  const blueTime = msOf(blueMs) ?? fallback;
  const base = { redMs: redTime, blueMs: blueTime, redAnswerSum: sumOf(redAnswerSum), blueAnswerSum: sumOf(blueAnswerSum) };

  // ㉠ 점수
  if (red !== blue) {
    return {
      ...base,
      side: red > blue ? "red" : "blue",
      reason: "score",
      detail: `점수 우위 · ${Math.max(red, blue).toLocaleString("en-US")} : ${Math.min(red, blue).toLocaleString("en-US")}`,
    };
  }

  // ㉡ 걸린 시간
  if (redTime && blueTime && redTime !== blueTime) {
    return {
      ...base,
      side: redTime < blueTime ? "red" : "blue",
      reason: "time",
      detail: `${formatSeconds(redTime)} vs ${formatSeconds(blueTime)} · 시간 우위 승`,
    };
  }

  // ㉢ 정답 제출 시각 합 (작은 쪽 승)
  const redSum = sumOf(redAnswerSum);
  const blueSum = sumOf(blueAnswerSum);
  if (redSum && blueSum && redSum !== blueSum) {
    return {
      ...base,
      side: redSum < blueSum ? "red" : "blue",
      reason: "answered",
      detail: `정답 제출 시각 합 ${Math.round(redSum).toLocaleString("en-US")} vs ${Math.round(blueSum).toLocaleString("en-US")} · 제출 시각 우위 승`,
    };
  }

  // ㉣ 서든데스 (단일 정답 최속)
  const redFast = msOf(redFastest);
  const blueFast = msOf(blueFastest);
  if (redFast && blueFast && redFast !== blueFast) {
    return {
      ...base,
      side: redFast < blueFast ? "red" : "blue",
      reason: "sudden",
      detail: `서든데스 · 단일 정답 최속 ${Math.round(redFast).toLocaleString("en-US")} vs ${Math.round(blueFast).toLocaleString("en-US")}`,
    };
  }

  // 미리보기에서는 여기서 멈춘다(서버 확정 전 임의 승자 금지).
  if (!final) {
    return {
      ...base,
      side: "draw",
      reason: "draw",
      detail: "점수·시간·제출 시각 동일 (확정 시 추첨)",
    };
  }

  // ㉤ 공개 추첨 — 최후의 사고 방지 장치. 결과는 기록에 남긴다.
  const picked = Math.random() < 0.5 ? "red" : "blue";
  return {
    ...base,
    side: picked,
    reason: "lottery",
    detail: `공개 추첨으로 결정됨 · ${picked === "red" ? "RED" : "BLUE"} 선택 (점수·시간·제출 시각 동일)`,
  };
}

// Team finish time: sum of members' elapsedMs; a member who never submitted
// counts as the maximum time, so a slow/unfinished player cannot win a tie.
export function teamElapsedMs(players = [], side, maxMs = 0) {
  const list = (players || []).filter((player) => player && player.team === side);
  if (!list.length) return null;
  const fallback = msOf(maxMs) || 0;
  return list.reduce((sum, player) => sum + (msOf(player.elapsedMs) ?? fallback), 0);
}

// Same rule, read from the stored score rows: every roster member's elapsed_ms
// summed; a member with no row at all counts as the maximum time. A team with
// no roster returns null so the caller can fall back to the live calculation.
export function teamElapsedFromScores(scores = [], room = {}, maxMs = 0) {
  const fallback = msOf(maxMs) || 0;
  const sumOfEmails = (emails) => {
    const roster = (emails || []).filter(Boolean);
    if (!roster.length) return null;
    return roster.reduce((teamSum, email) => {
      const rows = (scores || []).filter((row) => row?.player_email === email && msOf(row?.elapsed_ms));
      if (!rows.length) return teamSum + fallback;
      return teamSum + rows.reduce((sum, row) => sum + msOf(row.elapsed_ms), 0);
    }, 0);
  };
  return { red: sumOfEmails(room.red_emails), blue: sumOfEmails(room.blue_emails) };
}

// ㉢·㉣에 쓰는 제출 시각 통계. 정답(score > 0) 행만 센다.
// answered_at 이 없으면 created_date 로 대체한다(이 필드 도입 전 기록 호환).
export function answerStatsFromScores(scores = [], emails = []) {
  const roster = new Set((emails || []).filter(Boolean).map((value) => String(value).toLowerCase()));
  if (!roster.size) return { sum: null, fastest: null, count: 0 };
  const times = (scores || [])
    .filter((row) => roster.has(String(row?.player_email || "").toLowerCase()) && Number(row?.score) > 0)
    .map((row) => {
      const explicit = msOf(row?.answered_at) ?? Date.parse(String(row?.answered_at || ""));
      if (Number.isFinite(explicit) && explicit > 0) return explicit;
      const created = Date.parse(String(row?.created_date || ""));
      return Number.isFinite(created) && created > 0 ? created : null;
    })
    .filter((value) => Number.isFinite(value) && value > 0);
  if (!times.length) return { sum: null, fastest: null, count: 0 };
  return {
    sum: times.reduce((sum, value) => sum + value, 0),
    fastest: Math.min(...times),
    count: times.length,
  };
}
