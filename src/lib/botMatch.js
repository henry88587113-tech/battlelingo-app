// botMatch.js — 봇 팀 판별 + 봇 경기 점수 자동 시뮬레이션(순수 함수).
//
// 2026-12-23: 12/22 23:00 대회에서 봇 14팀이 아무도 방에 들어오지 않아 봇끼리 7경기가
// 전부 DOUBLE_FORFEIT(0:0) → 8강·4강·결승이 VOID → 사람 팀이 부전승으로 우승하는 일이 났다.
// 이제 봇 팀(로스터 이메일 @bot.battlelingo.local · isBot)은 서버 스케줄러가 실제 점수를
// 시뮬레이션해 사람 팀과 같은 규칙(점수 우위 승)으로 경기를 끝낸다.
// 사람 팀끼리의 기권·무효 규칙은 손대지 않는다.
import { isBotEmail } from "@/lib/bots";
import { roomSideForSlot } from "@/lib/bracketPromotion";
import {
  normalizeQuestionsPerGame,
  relayGamesOf,
  TOURNAMENT_QUESTIONS_PER_GAME,
  typingSecondsFor,
} from "@/lib/relay";
import { POINTS_PER_QUESTION } from "@/lib/scoreMath";

export const BOT_MATCH_NOTE = "봇 자동 경기";
// 브래킷 결과 값 — BYE/FORFEIT/DOUBLE_FORFEIT 와 구분되는 정상 승부.
export const BOT_MATCH_RESULT = "NORMAL";

// 문자열 → 32bit 해시(FNV-1a). 같은 대회·경기는 늘 같은 봇 점수를 만든다.
export function hashString(value) {
  const text = String(value ?? "");
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

// 시드 고정 난수(mulberry32) — 0 이상 1 미만.
export function seededRandom(seed) {
  let state = (Number(seed) || 0) >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function botSeedOf({ tournamentId = "", matchKey = "", salt = "" } = {}) {
  return hashString(`${tournamentId}|${matchKey}|${salt}`);
}

// 대회 로스터(team_rosters)에서 그 팀의 멤버 목록(이메일·이름·봇 여부)을 찾는다.
export function teamMembersFromRoster(tournament, label) {
  const wanted = String(label || "").trim();
  if (!wanted) return [];
  const roster = (tournament?.team_rosters || []).find(
    (row) => String(row?.label || "").trim() === wanted,
  );
  return (roster?.members || [])
    .map((member) => {
      const email = String(member?.email || "").trim().toLowerCase();
      return {
        email,
        name: String(member?.name || "").trim(),
        isBot: member?.isBot === true || isBotEmail(email),
      };
    })
    .filter((member) => member.email || member.name);
}

// 봇 팀 판별 — 로스터 멤버 중 봇(@bot.battlelingo.local 또는 isBot)이 한 명이라도 있으면 봇 팀.
// 방(MatchRoom)이 이미 있으면 방 좌석 이메일에서도 같은 기준으로 확인한다.
// 이메일 근거가 하나도 없으면 사람 팀으로 본다(공식 기권 규칙을 바꾸지 않기 위해).
export function isBotSide({ tournament, match, room, side } = {}) {
  const isA = side === "a";
  const label = isA ? match?.team_a : match?.team_b;
  const rosterMembers = teamMembersFromRoster(tournament, label);
  if (rosterMembers.some((member) => member.isBot)) return true;
  // 2026-12-25: 방 진영(red/blue)과 대진표 슬롯(a/b)을 이름으로 맞춰 읽는다 —
  // red === team_a 라고 가정하지 않는다(방 라벨이 뒤집혀도 올바른 좌석을 본다).
  const roomSide = roomSideForSlot(room, match, isA ? "a" : "b");
  const roomEmails = (roomSide === "red" ? room?.red_emails : room?.blue_emails) || [];
  if (roomEmails.some((email) => isBotEmail(email))) return true;
  return false;
}

// 그 진영의 선수 명단([{email, name}]) — 방 좌석(이메일·이름) 우선, 없으면 로스터.
export function teamMembersForSide({ tournament, match, room, side } = {}) {
  const isA = side === "a";
  const label = isA ? match?.team_a : match?.team_b;
  const roster = teamMembersFromRoster(tournament, label);
  const rosterByEmail = new Map(roster.map((member) => [member.email, member]));
  // 방 진영은 라벨(red_label/blue_label ↔ team_a/team_b) 이름으로 고른다.
  const roomSide = roomSideForSlot(room, match, isA ? "a" : "b");
  const emails = (roomSide === "red" ? room?.red_emails : room?.blue_emails) || [];
  const names = (roomSide === "red" ? room?.red_names : room?.blue_names) || [];
  const bracketNames = (isA ? match?.players_a : match?.players_b) || [];
  const out = [];
  const seen = new Set();
  emails.forEach((email, index) => {
    const key = String(email || "").trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    const fromRoster = rosterByEmail.get(key);
    out.push({
      email: key,
      name: fromRoster?.name || String(names[index] || "").trim() || String(bracketNames[index] || "").trim() || key.split("@")[0],
    });
  });
  if (!out.length) {
    roster.forEach((member) => {
      if (!member.email || seen.has(member.email)) return;
      seen.add(member.email);
      out.push({ email: member.email, name: member.name || member.email.split("@")[0] });
    });
  }
  return out;
}

const GAME_LIMIT_SECONDS = {
  "sentence-order": 25,
  "verb-typing": 18,
  "fill-blank": 15,
  listening: 20,
  "listening-dictation": 20,
  "image-click": 15,
  tikkitaka: 20,
};

function gameLimitMsOf(gameId, questionCount) {
  if (gameId === "typing") return typingSecondsFor(questionCount) * 1000;
  return (GAME_LIMIT_SECONDS[gameId] || 20) * 1000;
}

// 문항별 정답 여부 배열에서 가장 긴 연속 정답(콤보) 길이.
export function maxRunOf(outcomes = []) {
  let best = 0;
  let run = 0;
  for (const ok of outcomes) {
    run = ok ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

// 한 선수가 한 게임에서 맞힌 문항 수 → 점수(정답 1개 = 10점) · 정답률 · 최대 콤보.
// 2026-12-30: 문항별 정답/오답(outcomes)도 함께 남긴다 — 난수 소비 순서는 예전과 완전히
// 같아서(문항당 rng() 1회) 종료 정산 점수는 한 점도 바뀌지 않는다. 중계화면의 봇 실시간
// 풀이(정답/오답 배지·콤보·Q 진행)를 정산과 같은 시드로 그릴 때 쓴다.
function rollRound(rng, { count, probability, limitMs }) {
  let correct = 0;
  let combo = 0;
  let maxCombo = 0;
  const outcomes = [];
  for (let q = 0; q < count; q += 1) {
    const ok = rng() < probability;
    outcomes.push(ok);
    if (ok) {
      correct += 1;
      combo += 1;
      maxCombo = Math.max(maxCombo, combo);
    } else {
      combo = 0;
    }
  }
  return {
    score: correct * POINTS_PER_QUESTION,
    correct,
    accuracy: count > 0 ? Math.round((correct / count) * 100) : 0,
    combo_max: maxCombo,
    outcomes,
    // 실제 풀이 시간처럼: 제한 시간의 35%~85% 사이, 최소 4초.
    elapsed_ms: Math.max(4000, Math.round(limitMs * (0.35 + rng() * 0.5))),
  };
}

/**
 * 봇 경기(봇 vs 봇 · 사람 vs 봇의 봇 진영) 점수를 시드 고정으로 시뮬레이션한다.
 *
 * @returns {{
 *   count:number, roundMax:number, games:string[],
 *   rows:Array<{side:"a"|"b", player_email:string, player_name:string, team:"red"|"blue",
 *               round_index:number, game_type:string, score:number, accuracy:number,
 *               combo_max:number, elapsed_ms:number}>,
 *   scoresA:number[], scoresB:number[], teamScoreA:number, teamScoreB:number,
 *   elapsedA:number, elapsedB:number, winner:"a"|"b"
 * }}
 */
export function simulateBotMatch({
  seed = "",
  questionsPerGame = TOURNAMENT_QUESTIONS_PER_GAME,
  relayGames = [],
  teamA = [],
  teamB = [],
} = {}) {
  const count = normalizeQuestionsPerGame(questionsPerGame, TOURNAMENT_QUESTIONS_PER_GAME);
  const games = relayGamesOf({ relay_games: relayGames });
  const roundMax = count * POINTS_PER_QUESTION;
  const rng = seededRandom(hashString(`bot-match|${seed}`));
  const sides = [
    { key: "a", team: "red", members: Array.isArray(teamA) ? teamA : [] },
    { key: "b", team: "blue", members: Array.isArray(teamB) ? teamB : [] },
  ];

  const rows = [];
  const playerTotals = { a: [], b: [] };
  const sideElapsed = { a: 0, b: 0 };
  const sideSkill = { a: 0, b: 0 };

  sides.forEach(({ key, team, members }) => {
    members.forEach((member, memberIndex) => {
      const email = String(member?.email || "").trim().toLowerCase();
      const name = String(member?.name || "").trim() || email.split("@")[0] || "BOT";
      // 선수마다 실력(정답률)이 다르다 — 0.60 ~ 0.86.
      const skill = 0.6 + seededRandom(hashString(`bot-skill|${seed}|${email}`))() * 0.26;
      sideSkill[key] += skill;
      let total = 0;
      games.forEach((gameId, index) => {
        const round = index + 1;
        const limitMs = gameLimitMsOf(gameId, count);
        // 라운드마다 컨디션 편차(±0.07)를 준다.
        const probability = Math.max(0.35, Math.min(0.92, skill + (rng() * 0.14 - 0.07)));
        const rolled = rollRound(rng, { count, probability, limitMs });
        total += rolled.score;
        sideElapsed[key] += rolled.elapsed_ms;
        rows.push({
          side: key,
          team,
          member_index: memberIndex,
          player_email: email,
          player_name: name,
          round_index: round,
          game_type: gameId,
          score: rolled.score,
          accuracy: rolled.accuracy,
          combo_max: rolled.combo_max,
          outcomes: [...rolled.outcomes],
          elapsed_ms: rolled.elapsed_ms,
        });
      });
      playerTotals[key].push(total);
    });
    // 선수가 한 명도 없는 봇 팀(비정상 데이터)이라도 빈 배열로 두어 합계가 0 이 되게 한다.
  });

  const sumOf = (key) => playerTotals[key].reduce((sum, value) => sum + value, 0);
  const bump = (row, delta) => {
    const nextCorrect = Math.max(0, Math.min(count, Math.round(row.score / POINTS_PER_QUESTION) + delta));
    const before = row.score;
    // 문항별 결과(outcomes)도 점수와 같은 개수가 되게 함께 고친다 — 중계의 라이브 풀이가
    // 최종 정산 점수·콤보와 정확히 같은 모양이 되도록.
    if (Array.isArray(row.outcomes) && row.outcomes.length === count) {
      const cur = row.outcomes.filter(Boolean).length;
      if (nextCorrect > cur) {
        const idx = row.outcomes.findIndex((value) => !value);
        if (idx >= 0) row.outcomes = row.outcomes.map((value, i) => (i === idx ? true : value));
      } else if (nextCorrect < cur) {
        const idx = row.outcomes.lastIndexOf(true);
        if (idx >= 0) row.outcomes = row.outcomes.map((value, i) => (i === idx ? false : value));
      }
    }
    row.score = nextCorrect * POINTS_PER_QUESTION;
    row.accuracy = count > 0 ? Math.round((nextCorrect / count) * 100) : 0;
    row.combo_max = Array.isArray(row.outcomes)
      ? Math.max(maxRunOf(row.outcomes), nextCorrect > 0 ? 1 : 0)
      : Math.max(row.combo_max, nextCorrect > 0 ? 1 : 0);
    return row.score - before;
  };

  // ① 양 팀 모두 최소 1문항은 맞혀 0점 팀이 나오지 않게 한다(0:0 방지).
  sides.forEach(({ key }) => {
    if (sumOf(key) > 0) return;
    const row = rows.find((item) => item.side === key);
    if (row) {
      const delta = bump(row, 1);
      playerTotals[key][row.member_index] += delta;
    }
  });

  // ② 동점이면 실력이 높은(시드로 정해진) 쪽에 1문항을 더해 승부를 가른다. 무승부·추첨 없음.
  let totalA = sumOf("a");
  let totalB = sumOf("b");
  if (totalA === totalB) {
    const preferred = sideSkill.a !== sideSkill.b ? (sideSkill.a > sideSkill.b ? "a" : "b") : rng() < 0.5 ? "a" : "b";
    const other = preferred === "a" ? "b" : "a";
    const addable = rows.find(
      (item) => item.side === preferred && Math.round(item.score / POINTS_PER_QUESTION) < count,
    );
    if (addable) {
      playerTotals[preferred][addable.member_index] += bump(addable, 1);
    } else {
      // 상대 팀이 1문항(10점)을 빼도 0점이 되지 않을 때만 1문항을 덜어 낸다.
      const removable =
        sumOf(other) > POINTS_PER_QUESTION
          ? rows.find((item) => item.side === other && Math.round(item.score / POINTS_PER_QUESTION) > 0)
          : null;
      if (removable) {
        playerTotals[other][removable.member_index] += bump(removable, -1);
      }
    }
    totalA = sumOf("a");
    totalB = sumOf("b");
  }

  return {
    count,
    roundMax,
    games,
    rows,
    scoresA: [...playerTotals.a],
    scoresB: [...playerTotals.b],
    teamScoreA: totalA,
    teamScoreB: totalB,
    elapsedA: sideElapsed.a,
    elapsedB: sideElapsed.b,
    winner: totalA >= totalB ? "a" : "b",
  };
}

// 사람 진영이 릴레이 5게임을 모두 마쳤는지 — 방에 점수가 기록된(=실제로 들어온) 선수만 본다.
// RoomArena 의 레이스 규칙(sideDone: 점수 행이 있는 선수 전원이 1..N 라운드 제출)과 같은 기준.
export function humanSideFinished(scores, room, side, totalRounds = 5, match = null) {
  // match 가 있으면 방 라벨 ↔ 대진표 팀 이름으로 진영을 고른다(없으면 기존 기본값 a=red).
  const sideKey = match ? roomSideForSlot(room, match, side === "a" ? "a" : "b") : side === "a" ? "red" : "blue";
  const emails = ((sideKey === "red" ? room?.red_emails : room?.blue_emails) || [])
    .map((email) => String(email || "").trim().toLowerCase())
    .filter(Boolean);
  const rows = (scores || []).filter(
    (row) =>
      String(row?.team || "") === sideKey ||
      emails.includes(String(row?.player_email || "").trim().toLowerCase()),
  );
  const present = emails.filter((email) =>
    rows.some((row) => String(row?.player_email || "").trim().toLowerCase() === email),
  );
  if (!present.length) return false;
  const need = Math.max(1, Number(totalRounds) || 5);
  return present.every((email) => {
    const done = new Set(
      rows
        .filter((row) => String(row?.player_email || "").trim().toLowerCase() === email)
        .map((row) => Number(row?.round_index) || 1),
    );
    for (let round = 1; round <= need; round += 1) if (!done.has(round)) return false;
    return true;
  });
}
