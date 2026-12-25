// 2026-12-23: 봇 팀 자동 경기 회귀 테스트
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/bot-auto-match-tests.mjs
//
// 실제 tournamentScheduler.server.js · tournament.server.js · botMatch.js 를
// 인메모리 가짜 base44(Firestore 대역)로 실행한다. 외부 DB·네트워크는 전혀 건드리지 않는다.
//
// 시나리오:
//  1. 순수 시뮬레이션 — 시드 고정(같은 경기 = 같은 점수) · 5게임 · 만점 이내 · 0:0 아님 · 동점 아님
//  2. 봇 vs 봇 자동 경기 — 16팀(사람 2팀 + 봇 14팀) 대회가 R16 → QF → SF → FINAL → 우승까지
//     DOUBLE_FORFEIT·BYE 없이 실제 점수로 완주하는지 (사람 vs 봇 3경기 포함)
//  3. 사람 vs 사람 0:0 무효(DOUBLE_FORFEIT) 규칙은 그대로인지
//  4. 사람 vs 봇 — 사람 팀 미입장은 기존 규칙대로 몰수(FORFEIT, 봇 진출)인지
import test from "node:test";
import assert from "node:assert/strict";

// RTDB(로컬 트리)가 localStorage 를 쓰므로 Node 테스트에서도 같은 저장소를 쓴다.
const localStore = new Map();
globalThis.localStorage = {
  getItem: (key) => (localStore.has(key) ? localStore.get(key) : null),
  setItem: (key, value) => {
    localStore.set(key, String(value));
  },
  removeItem: (key) => {
    localStore.delete(key);
  },
};

const {
  BOT_MATCH_NOTE,
  BOT_MATCH_RESULT,
  botSeedOf,
  humanSideFinished,
  isBotSide,
  simulateBotMatch,
  teamMembersFromRoster,
  teamMembersForSide,
} = await import("@/lib/botMatch");
const { runTournamentSchedulerFor } = await import("@/lib/tournamentScheduler.server");
const { recordMatchResultFor, reportMatchScoreFor } = await import("@/lib/tournament.server");
const { rtdbUpdate } = await import("@/lib/firebase");
const { relayGamesOf } = await import("@/lib/relay");
const { requiredPlayersOf, readyStatsOf } = await import("@/lib/roomFlow");

/* ── 인메모리 base44 (Firestore 엔티티 대역) ─────────────────────────────── */
function makeBase44() {
  const collections = new Map();
  let seq = 0;
  const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
  const cmp = (a, b) => {
    if (typeof a === "number" && typeof b === "number") return a - b;
    return String(a ?? "").localeCompare(String(b ?? ""));
  };
  const matchQuery = (doc, query) => Object.entries(query || {}).every(([k, v]) => doc[k] === v);

  function entity(name) {
    if (collections.has(name)) return collections.get(name);
    const map = new Map();
    const api = {
      async get(id) {
        const doc = map.get(String(id));
        if (!doc) throw Object.assign(new Error(`${name} not found`), { status: 404 });
        return clone(doc);
      },
      async create(data) {
        const id = data?.id ? String(data.id) : `${name}_${++seq}`;
        const doc = { created_date: new Date().toISOString(), ...clone(data), id };
        map.set(id, doc);
        return clone(doc);
      },
      async bulkCreate(list) {
        const out = [];
        for (const row of list || []) out.push(await api.create(row));
        return out;
      },
      async update(id, patch) {
        const doc = map.get(String(id));
        if (!doc) throw new Error(`${name}.update: not found ${id}`);
        Object.assign(doc, clone(patch));
        return clone(doc);
      },
      async bulkUpdate(patches) {
        const out = [];
        for (const patch of patches || []) out.push(await api.update(patch.id, patch));
        return out;
      },
      async updateMany(query, { $set } = {}) {
        for (const doc of map.values()) {
          if (matchQuery(doc, query)) Object.assign(doc, clone($set || {}));
        }
        return true;
      },
      async updateIf(id, guard, patch) {
        const doc = map.get(String(id));
        if (!doc || !guard(clone(doc))) return { applied: false, current: doc ? clone(doc) : null };
        const next = typeof patch === "function" ? patch(clone(doc)) : patch || {};
        Object.assign(doc, clone(next));
        return { applied: true, current: clone(doc) };
      },
      // 결정적 ID upsert(실제 localClient 의 setMerge 와 같은 동작)
      async setMerge(id, data) {
        const key = String(id);
        const prev = map.get(key) || { id: key };
        const doc = { ...prev, ...clone(data), id: key };
        map.set(key, doc);
        return clone(doc);
      },
      async delete(id) {
        map.delete(String(id));
        return true;
      },
      async filter(query = {}, opts = {}) {
        let rows = [...map.values()].filter((doc) => matchQuery(doc, query));
        if (opts.sort) {
          const desc = String(opts.sort).startsWith("-");
          const key = String(opts.sort).replace(/^[-+]/, "");
          rows.sort((a, b) => (desc ? -1 : 1) * cmp(a[key], b[key]));
        }
        if (opts.limit) rows = rows.slice(0, opts.limit);
        return { items: clone(rows) };
      },
      async list(opts = {}) {
        let rows = [...map.values()];
        if (opts.sort) {
          const desc = String(opts.sort).startsWith("-");
          const key = String(opts.sort).replace(/^[-+]/, "");
          rows.sort((a, b) => (desc ? -1 : 1) * cmp(a[key], b[key]));
        }
        if (opts.limit) rows = rows.slice(0, opts.limit);
        return { items: clone(rows) };
      },
      async count(query = {}) {
        return [...map.values()].filter((doc) => matchQuery(doc, query)).length;
      },
      _map: map,
    };
    collections.set(name, api);
    return api;
  }

  const entities = new Proxy({}, { get: (_, name) => entity(String(name)) });
  return { asServiceRole: { entities }, _collections: collections };
}

/* ── 시드 ────────────────────────────────────────────────────────────────── */
const BASE = Date.now();
let clockOffset = 0;
const realDateNow = Date.now;
Date.now = () => BASE + clockOffset;
const at = (ms) => new Date(BASE + ms).toISOString();

const TID = "sim-botfix-16";
const HUMAN_A = "QA 1팀";
const HUMAN_B = "QA 2팀";
const botLabel = (n) => `🤖 봇 ${n}팀`;
const botEmail = (n, slot) => `sim-bot${String(n).padStart(2, "0")}-${slot}@bot.battlelingo.local`;
const humanEmail = (team, slot) => `qa-${team}-${slot}@test.battlelingo.app`;

// 12/22 대회와 같은 시드 순서: 사람 2팀이 양 끝, 봇 14팀이 가운데
const LABELS = [HUMAN_A, ...Array.from({ length: 14 }, (_, i) => botLabel(i + 1)), HUMAN_B];

function buildRosters() {
  const rosters = LABELS.map((label) => {
    if (label === HUMAN_A || label === HUMAN_B) {
      const team = label === HUMAN_A ? "1" : "2";
      return {
        label,
        members: ["a", "b"].map((slot, index) => ({
          name: `${label} 선수${index + 1}`,
          email: humanEmail(team, slot),
          joined: true,
        })),
      };
    }
    const n = Number(label.replace(/[^0-9]/g, ""));
    return {
      label,
      members: ["a", "b"].map((slot, index) => ({
        name: `봇${n}-${slot}`,
        email: botEmail(n, slot),
        joined: true,
      })),
    };
  });
  return rosters;
}

async function seedTournament(base44) {
  const admin = base44.asServiceRole;
  const rosters = buildRosters();
  const startIso = at(-60 * 1000); // 시작 1분 전(이미 시작된 대회)
  const tournament = await admin.entities.Tournament.create({
    id: TID,
    name: "[QA검수] 16팀 사람+봇 혼합 자동 경기 테스트",
    status: "live",
    size: 16,
    mode: "2v2",
    pipeline: "team_bracket",
    language: "ko",
    format: "relay5",
    difficulty: "beginner",
    questions_per_game: 5,
    relay_games: ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"],
    starts_at: startIso,
    ends_at: at(3 * 60 * 60 * 1000),
    registration_close_at: startIso,
    skip_qualifier: true,
    wave_size: 8,
    third_place: true,
    walkover_grace_minutes: 5,
    teams: [...LABELS],
    team_rosters: rosters,
    bracket_ready: false,
    bracket_lock_at: "",
    champion: "",
    current_round: 0,
  });
  const stageKeys = ["ENTRY", "QUALIFIER", "R16", "QF", "SF", "FINAL"];
  await admin.entities.TournamentStage.bulkCreate(
    stageKeys.map((key, index) => ({
      tournament_id: TID,
      key,
      order: index + 1,
      status: index === 0 ? "OPEN" : "LOCKED",
      // 모든 라운드 일정을 이미 지난 시각으로 둔다 → 방이 바로 열리고 유예만 지나면 진행.
      open_at: startIso,
      close_at: startIso,
      note: "",
    })),
  );
  return tournament;
}

const snap = async (base44) => {
  const admin = base44.asServiceRole;
  const matches = (
    await admin.entities.BracketMatch.filter({ tournament_id: TID }, { limit: 500 })
  ).items.sort((a, b) => String(a.match_key).localeCompare(String(b.match_key)));
  const stages = (
    await admin.entities.TournamentStage.filter({ tournament_id: TID }, { limit: 100 })
  ).items.sort((a, b) => Number(a.order) - Number(b.order));
  const tournament = await admin.entities.Tournament.get(TID);
  return { matches, stages, tournament };
};
const byKey = (matches, key) => matches.find((row) => row.match_key === key);
const roomOf = async (base44, match) => base44.asServiceRole.entities.MatchRoom.get(match.room_id);

// 사람 팀 RTDB 입장(ready) — 실제 RoomArena 가 publishPlayer 로 남기는 좌석과 같은 모양.
async function seatHumans(roomCode, emails, team) {
  const players = {};
  emails.forEach((email, index) => {
    players[`uid-${email.split("@")[0]}`] = {
      name: email.split("@")[0],
      email,
      team,
      ready: true,
      status: "ready",
    };
  });
  await rtdbUpdate(`arenaV5/rooms/${roomCode}/players`, players);
}

// 사람 팀이 방에서 5게임을 모두 제출한 것과 같은 GameScore 행을 남긴다.
async function submitHumanRounds(base44, room, emails, team, { score = 50, elapsedMs = 12000 } = {}) {
  const admin = base44.asServiceRole;
  const games = relayGamesOf(room);
  for (const email of emails) {
    for (let round = 1; round <= games.length; round += 1) {
      const id = `gs_${room.id}_${email.replace(/[^a-z0-9]/g, "_")}_${round}`;
      await admin.entities.GameScore.setMerge(id, {
        room_id: room.id,
        room_code: room.code,
        tournament_id: room.tournament_id || "",
        player_email: email,
        player_name: email.split("@")[0],
        team,
        game_type: games[round - 1],
        accuracy: 100,
        combo_max: 5,
        elapsed_ms: elapsedMs,
        round_index: round,
        score,
        mode: "tournament",
      });
    }
  }
}

async function tick(base44, elapsedMinutes) {
  clockOffset = elapsedMinutes * 60000;
  return runTournamentSchedulerFor(base44, { email: "system" }, TID);
}

/* ── 1. 순수 시뮬레이션 ───────────────────────────────────────────────────── */
test("봇 점수 시뮬레이션 — 시드 고정 · 5게임 만점 이내 · 0:0 아님 · 동점 아님", () => {
  const teamA = [
    { email: botEmail(1, "a"), name: "봇1-a" },
    { email: botEmail(1, "b"), name: "봇1-b" },
  ];
  const teamB = [
    { email: botEmail(14, "a"), name: "봇14-a" },
    { email: botEmail(14, "b"), name: "봇14-b" },
  ];
  const input = {
    seed: botSeedOf({ tournamentId: TID, matchKey: "R16-2" }),
    questionsPerGame: 5,
    relayGames: ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"],
    teamA,
    teamB,
  };
  const first = simulateBotMatch(input);
  const second = simulateBotMatch(input);
  assert.deepEqual(first, second, "같은 대회·경기(시드)는 늘 같은 점수여야 한다");
  assert.equal(first.games.length, 5);
  assert.equal(first.roundMax, 50);
  // 선수 2명 × 5게임 = 10행씩, 점수는 게임 만점(50) 이내
  assert.equal(first.rows.filter((row) => row.side === "a").length, 10);
  assert.equal(first.rows.filter((row) => row.side === "b").length, 10);
  for (const row of first.rows) {
    assert.ok(row.score >= 0 && row.score <= first.roundMax, `행 점수 ${row.score} 가 만점 50 밖`);
    assert.ok(row.accuracy >= 0 && row.accuracy <= 100);
    assert.ok(row.elapsed_ms >= 4000, "elapsed_ms 는 현실적인 값이어야 한다");
    assert.ok(row.round_index >= 1 && row.round_index <= 5);
    assert.equal(row.score, Math.round(row.score / 10) * 10, "정답 1문항 = 10점");
  }
  assert.equal(first.teamScoreA, first.scoresA.reduce((sum, v) => sum + v, 0));
  assert.equal(first.teamScoreB, first.scoresB.reduce((sum, v) => sum + v, 0));
  assert.equal(first.scoresA.length, 2);
  assert.equal(first.scoresB.length, 2);
  assert.ok(first.teamScoreA > 0 && first.teamScoreB > 0, "0:0(0점 팀)이 나오면 안 된다");
  assert.notEqual(first.teamScoreA, first.teamScoreB, "봇끼리 동점은 나오면 안 된다");
  assert.equal(first.winner, first.teamScoreA > first.teamScoreB ? "a" : "b");
  // 다른 경기는 다른 시드 → (점수가 우연히 같을 수 있어도) 시드는 달라야 한다
  assert.notEqual(
    botSeedOf({ tournamentId: TID, matchKey: "R16-2" }),
    botSeedOf({ tournamentId: TID, matchKey: "R16-3" }),
  );
});

test("봇 팀 판별 — @bot.battlelingo.local 로스터만 봇, 사람 이메일은 사람", () => {
  const rosters = buildRosters();
  const tournament = { team_rosters: rosters };
  const botMatch = { team_a: botLabel(1), team_b: botLabel(14), players_a: ["봇1-a", "봇1-b"], players_b: ["봇14-a", "봇14-b"] };
  const humanMatch = { team_a: HUMAN_A, team_b: HUMAN_B };
  const mixed = { team_a: HUMAN_A, team_b: botLabel(8) };
  assert.equal(isBotSide({ tournament, match: botMatch, side: "a" }), true);
  assert.equal(isBotSide({ tournament, match: botMatch, side: "b" }), true);
  assert.equal(isBotSide({ tournament, match: humanMatch, side: "a" }), false);
  assert.equal(isBotSide({ tournament, match: humanMatch, side: "b" }), false);
  assert.equal(isBotSide({ tournament, match: mixed, side: "a" }), false);
  assert.equal(isBotSide({ tournament, match: mixed, side: "b" }), true);
  // 방 좌석 이메일로도 판별(로스터가 없을 때)
  assert.equal(isBotSide({ match: botMatch, room: { red_emails: [botEmail(1, "a")] }, side: "a" }), true);
  assert.equal(isBotSide({ match: humanMatch, room: { red_emails: [humanEmail("1", "a")] }, side: "a" }), false);
  assert.equal(teamMembersFromRoster(tournament, HUMAN_A).some((m) => m.isBot), false);
  assert.equal(teamMembersFromRoster(tournament, botLabel(3)).length, 2);
  const room = { red_emails: [humanEmail("1", "a"), humanEmail("1", "b")], red_names: ["A", "B"] };
  assert.deepEqual(teamMembersForSide({ tournament, match: humanMatch, room, side: "a" }).map((m) => m.email), [
    humanEmail("1", "a"),
    humanEmail("1", "b"),
  ]);
});

test("사람 진영 완주 판정 — 기록된 선수 전원이 1..5 라운드 제출이어야 완주", () => {
  const room = { red_emails: [humanEmail("1", "a"), humanEmail("1", "b")], blue_emails: [botEmail(1, "a")] };
  const row = (email, round, team = "red") => ({ player_email: email, round_index: round, team });
  assert.equal(humanSideFinished([], room, "a", 5), false);
  const onePlayer = Array.from({ length: 5 }, (_, i) => row(humanEmail("1", "a"), i + 1));
  assert.equal(humanSideFinished(onePlayer, room, "a", 5), true, "점수가 있는 선수(1명)가 5게임을 마쳤으면 완주");
  const partial = onePlayer.slice(0, 4);
  assert.equal(humanSideFinished(partial, room, "a", 5), false, "4게임만 하면 아직 완주 아님");
});

/* ── 2. 16팀 사람+봇 대회 전 라운드 완주 ─────────────────────────────────── */
test("16팀(사람 2 + 봇 14) 대회가 R16 → QF → SF → FINAL → 우승까지 실제 점수로 완주한다", async () => {
  const base44 = makeBase44();
  const admin = base44.asServiceRole;
  await seedTournament(base44);

  // ── 틱 0 (시작 직후): 예선 건너뛰기 확정 → 16팀 브래킷 생성 → R16 8방 개설
  const t0 = await tick(base44, 0);
  let s = await snap(base44);
  // (autoAdvanceStages ④ checkBracket 은 이미 만들어진 대진을 세므로 bracket 플래그는 false — 대진 행으로 확인)
  assert.equal(s.matches.length, 16, "16팀 브래킷이 자동 생성돼야 한다");
  const r16 = s.matches.filter((m) => m.stage_key === "R16");
  assert.equal(r16.length, 8);
  assert.ok(r16.every((m) => m.room_id && m.room_code), "R16 8경기 방이 모두 열려야 한다");
  assert.equal(byKey(s.matches, "R16-1").team_a, HUMAN_A);
  assert.equal(byKey(s.matches, "R16-1").team_b, HUMAN_B);
  assert.equal(byKey(s.matches, "R16-2").team_a, botLabel(1));
  assert.equal(byKey(s.matches, "R16-2").team_b, botLabel(14));
  assert.equal(byKey(s.matches, "R16-8").next_match_key, "QF-1");
  assert.equal(byKey(s.matches, "R16-8").next_slot, "b");

  // ── R16-1 사람끼리: 4명 입장(ready) → 아직 안 끝났을 때(유예 전)는 판정 없음
  const r1Room = await roomOf(base44, byKey(s.matches, "R16-1"));
  await seatHumans(r1Room.code, [humanEmail("1", "a"), humanEmail("1", "b")], "red");
  await seatHumans(r1Room.code, [humanEmail("2", "a"), humanEmail("2", "b")], "blue");
  const early = await tick(base44, 1); // 유예 5분 전
  assert.equal(early.bot, 0);
  s = await snap(base44);
  assert.ok(s.matches.every((m) => !["finished", "void"].includes(m.status)), "유예 전에는 아무 경기도 끝나지 않는다");

  // ── 틱 1 (유예 5분 경과): 봇끼리 R16 7경기가 DOUBLE_FORFEIT 대신 실제 점수로 끝난다
  const t1 = await tick(base44, 6);
  s = await snap(base44);
  assert.equal(t1.bot, 7, "봇끼리 R16 7경기가 자동 시뮬레이션으로 끝나야 한다");
  assert.equal(t1.noShow, 0, "봇 경기에 DOUBLE_FORFEIT(noShow)가 나오면 안 된다");
  for (const key of ["R16-2", "R16-3", "R16-4", "R16-5", "R16-6", "R16-7", "R16-8"]) {
    const m = byKey(s.matches, key);
    assert.equal(m.status, "finished", `${key} finished`);
    assert.equal(m.result, BOT_MATCH_RESULT, `${key} result NORMAL`);
    assert.equal(m.note, BOT_MATCH_NOTE, `${key} note '봇 자동 경기'`);
    assert.ok(m.winner === m.team_a || m.winner === m.team_b, `${key} winner`);
    assert.ok(m.team_score_a > 0 && m.team_score_b > 0, `${key} 양 팀 득점 > 0 (${m.team_score_a}:${m.team_score_b})`);
    assert.notEqual(m.team_score_a, m.team_score_b, `${key} 동점 아님`);
    assert.equal(m.scores_a.length, 2, `${key} A팀 선수별 점수 2개`);
    assert.equal(m.scores_b.length, 2, `${key} B팀 선수별 점수 2개`);
    assert.equal(m.team_score_a, m.scores_a.reduce((a, b) => a + b, 0));
    assert.equal(m.team_score_b, m.scores_b.reduce((a, b) => a + b, 0));
    assert.equal(m.decided_by, "auto");
    const room = await roomOf(base44, m);
    assert.equal(room.status, "finished");
    assert.equal(room.winner_reason, "score", "봇 자동 경기도 점수 우위 승(score)으로 남는다");
    assert.equal(room.red_score, m.team_score_a);
    assert.equal(room.blue_score, m.team_score_b);
    // GameScore: 봇 선수 4명(2팀×2명) × 5게임 = 20행, 만점(5문항×10점=50) 이내
    const rows = (await admin.entities.GameScore.filter({ room_id: room.id }, { limit: 100 })).items || [];
    assert.equal(rows.length, 20, `${key} GameScore 20행`);
    assert.equal(rows.filter((r) => r.team === "red").length, 10, `${key} RED 10행`);
    assert.equal(rows.filter((r) => r.team === "blue").length, 10, `${key} BLUE 10행`);
    assert.ok(rows.every((r) => r.score >= 0 && r.score <= 50), `${key} 라운드 만점 이내`);
    assert.ok(rows.every((r) => r.elapsed_ms > 0 && r.accuracy >= 0 && r.accuracy <= 100));
    const rounds = new Set(rows.map((r) => r.round_index));
    assert.deepEqual([...rounds].sort((a, b) => a - b), [1, 2, 3, 4, 5]);
  }
  // R16-1 사람 경기는 아직 진행 중(봇 로직이 사람 경기를 가로채지 않는다)
  assert.equal(byKey(s.matches, "R16-1").status, "ready");
  assert.ok(s.matches.filter((m) => m.stage_key === "R16").every((m) => m.result !== "DOUBLE_FORFEIT"));
  // 중복 경기 0
  assert.equal(new Set(s.matches.map((m) => m.match_key)).size, 16);
  // 아직 QF 방은 열리지 않는다(R16-1 미완료)
  assert.ok(s.matches.filter((m) => m.stage_key === "QF").every((m) => !m.room_id));

  // ── R16-1 사람끼리 정상 종료(방 자동 확정과 같은 경로) → QF 4방 개설
  await submitHumanRounds(base44, r1Room, [humanEmail("1", "a"), humanEmail("1", "b")], "red", { score: 50 });
  await submitHumanRounds(base44, r1Room, [humanEmail("2", "a"), humanEmail("2", "b")], "blue", { score: 20 });
  await reportMatchScoreFor(base44, { email: "system" }, {
    matchId: byKey(s.matches, "R16-1").id,
    scoresA: [250, 250],
    scoresB: [100, 100],
    winner: "a",
    reason: "경기방 자동 확정",
    decided_by: "auto",
  });
  s = await snap(base44);
  assert.equal(byKey(s.matches, "R16-1").status, "finished");
  assert.equal(byKey(s.matches, "R16-1").winner, HUMAN_A);
  assert.equal(s.stages.find((x) => x.key === "R16").status, "CONFIRMED");
  assert.equal(s.stages.find((x) => x.key === "QF").status, "IN_PROGRESS");
  const qf = s.matches.filter((m) => m.stage_key === "QF");
  assert.equal(qf.length, 4);
  assert.ok(qf.every((m) => m.team_a && m.team_b && m.room_id && m.room_code), "QF 4경기 팀 확정 + 방 개설");
  // QF-1 = R16-1 승자(QA 1팀) vs R16-8 승자(봇)
  assert.equal(byKey(s.matches, "QF-1").team_a, HUMAN_A);
  const qf1Room = await roomOf(base44, byKey(s.matches, "QF-1"));
  assert.equal(isBotSide({ tournament: s.tournament, match: byKey(s.matches, "QF-1"), room: qf1Room, side: "b" }), true);
  assert.equal(isBotSide({ tournament: s.tournament, match: byKey(s.matches, "QF-1"), room: qf1Room, side: "a" }), false);

  // ── 틱 2 (QF 유예 경과): QF-2·3·4(봇끼리)는 끝나고, QF-1(사람 vs 봇)은 사람을 기다린다
  const qfHumanEmails = (qf1Room.red_emails || []).filter((e) => !e.endsWith("@bot.battlelingo.local"));
  await seatHumans(qf1Room.code, qfHumanEmails, "red");
  const t2 = await tick(base44, 12);
  s = await snap(base44);
  assert.equal(t2.bot, 3, "QF 봇끼리 3경기 자동 종료");
  for (const key of ["QF-2", "QF-3", "QF-4"]) {
    const m = byKey(s.matches, key);
    assert.equal(m.status, "finished");
    assert.equal(m.result, BOT_MATCH_RESULT);
    assert.ok(m.team_score_a > 0 && m.team_score_b > 0 && m.team_score_a !== m.team_score_b);
  }
  assert.equal(byKey(s.matches, "QF-1").status, "ready", "사람 vs 봇은 사람이 완주하기 전에는 끝나지 않는다");
  assert.equal(byKey(s.matches, "QF-1").result, "");

  // ── QF-1: 사람 팀이 5게임 완주 → 다음 틱에 봇 점수 기록 + 정상 승부
  await submitHumanRounds(base44, qf1Room, qfHumanEmails, "red", { score: 50 });
  const t3 = await tick(base44, 13);
  s = await snap(base44);
  assert.equal(t3.bot, 1);
  const qf1 = byKey(s.matches, "QF-1");
  assert.equal(qf1.status, "finished");
  assert.equal(qf1.result, BOT_MATCH_RESULT);
  assert.equal(qf1.note, BOT_MATCH_NOTE);
  assert.equal(qf1.team_score_a, 500, "사람 2명 × 5게임 × 50점");
  assert.ok(qf1.team_score_b > 0, "봇 진영도 0점이 아니다");
  assert.equal(qf1.winner, HUMAN_A);
  const qf1Rows = (await admin.entities.GameScore.filter({ room_id: qf1Room.id }, { limit: 100 })).items || [];
  assert.equal(qf1Rows.length, 20, "사람 10행 + 봇 10행");
  assert.equal(qf1Rows.filter((r) => r.team === "blue").length, 10, "봇 진영 GameScore 10행");
  assert.equal((await roomOf(base44, qf1)).winner_reason, "score");
  // QF 확정 → SF 2경기 + 3·4위전 팀 채워짐 + SF 방 개설
  s = await snap(base44);
  assert.equal(s.stages.find((x) => x.key === "QF").status, "CONFIRMED");
  const sf1 = byKey(s.matches, "SF-1");
  const sf2 = byKey(s.matches, "SF-2");
  assert.equal(sf1.team_a, HUMAN_A);
  assert.equal(isBotSide({ tournament: s.tournament, match: sf1, side: "b" }), true, "SF-1 상대는 봇");
  assert.ok(sf2.team_a && sf2.team_b, "SF-2 봇 vs 봇");
  assert.ok(sf1.room_code && sf2.room_code, "SF 방 2개 개설");

  // ── 틱 3 (SF 유예 경과): SF-2 봇끼리 종료, SF-1 사람 vs 봇은 대기
  const sf1Room = await roomOf(base44, sf1);
  const sfHumanEmails = (sf1Room.red_emails || []).filter((e) => !e.endsWith("@bot.battlelingo.local"));
  await seatHumans(sf1Room.code, sfHumanEmails, "red");
  const t4 = await tick(base44, 19);
  s = await snap(base44);
  assert.equal(t4.bot, 1, "SF-2 봇끼리 1경기 자동 종료");
  assert.equal(byKey(s.matches, "SF-2").status, "finished");
  assert.equal(byKey(s.matches, "SF-2").result, BOT_MATCH_RESULT);
  assert.notEqual(byKey(s.matches, "SF-2").team_score_a, byKey(s.matches, "SF-2").team_score_b);
  assert.equal(byKey(s.matches, "SF-1").status, "ready");

  // ── SF-1 완주 → 결승 진출 + 결승 방 개설
  await submitHumanRounds(base44, sf1Room, sfHumanEmails, "red", { score: 50 });
  const t5 = await tick(base44, 20);
  s = await snap(base44);
  assert.equal(t5.bot, 1);
  const sf1After = byKey(s.matches, "SF-1");
  assert.equal(sf1After.status, "finished");
  assert.equal(sf1After.result, BOT_MATCH_RESULT);
  assert.equal(sf1After.winner, HUMAN_A);
  assert.equal(s.stages.find((x) => x.key === "SF").status, "CONFIRMED");
  // 3·4위전: 4강 패자 2팀(둘 다 봇)이 채워진다 — 그리고 (N3) 준결승이 확정된 이 순간
  // 사건 기반으로 바로 정산된다(예정 시각·유예·스케줄러 틱을 기다리지 않는다).
  assert.ok(byKey(s.matches, "SF3-1").team_a && byKey(s.matches, "SF3-1").team_b, "3·4위전 양 팀(4강 패자) 채워짐");
  const sf3Now = byKey(s.matches, "SF3-1");
  assert.equal(sf3Now.status, "finished", "3·4위전은 준결승 확정 순간 즉시 정산(사건 기반)");
  assert.equal(sf3Now.result, BOT_MATCH_RESULT);
  assert.ok(sf3Now.team_score_a > 0 && sf3Now.team_score_b > 0 && sf3Now.team_score_a !== sf3Now.team_score_b);
  assert.ok(sf3Now.room_id && sf3Now.room_code, "3·4위전 방도 그 순간 열린다");
  const fin = byKey(s.matches, "FINAL-1");
  assert.equal(fin.team_a, HUMAN_A);
  assert.equal(isBotSide({ tournament: s.tournament, match: fin, side: "b" }), true, "결승 상대는 SF-2 승자 봇");
  assert.ok(fin.room_code, "결승 방 개설");

  // ── 틱 4 (결승 유예 경과 · 사람 완주 전): 결승은 아직 대기
  const finRoom = await roomOf(base44, fin);
  const finHumanEmails = (finRoom.red_emails || []).filter((e) => !e.endsWith("@bot.battlelingo.local"));
  await seatHumans(finRoom.code, finHumanEmails, "red");
  const t6 = await tick(base44, 26);
  s = await snap(base44);
  assert.equal(t6.bot, 0, "사람이 완주하기 전에는 결승(사람 vs 봇)이 끝나지 않는다");
  assert.equal(byKey(s.matches, "FINAL-1").status, "ready");
  // 3·4위전은 이미 SF-1 확정 순간 정산됐다 — 방도 그때 열렸다(유예 틱을 기다리지 않음).
  assert.equal(byKey(s.matches, "SF3-1").status, "finished", "3·4위전은 추가 틱 없이도 이미 종료");

  // ── 결승: 사람 팀 완주 → 봇 점수 기록 → 우승·대회 종료
  await submitHumanRounds(base44, finRoom, finHumanEmails, "red", { score: 50 });
  const t7 = await tick(base44, 27);
  s = await snap(base44);
  assert.equal(t7.bot, 1, "결승(사람 vs 봇) 자동 종료 — 3·4위전은 이미 사건 기반으로 정산됨");
  const finalRow = byKey(s.matches, "FINAL-1");
  assert.equal(finalRow.status, "finished");
  assert.equal(finalRow.result, BOT_MATCH_RESULT, "결승도 BYE 가 아니라 실제 승부");
  assert.equal(finalRow.winner, HUMAN_A);
  assert.equal(finalRow.team_score_a, 500);
  assert.ok(finalRow.team_score_b > 0);
  assert.equal(s.tournament.status, "finished");
  assert.equal(s.tournament.champion, HUMAN_A);

  // ── 전체 검증: 8 R16 + 4 QF + 2 SF + FINAL-1 모두 실제 점수로 종료, DOUBLE_FORFEIT·BYE 없음
  s = await snap(base44);
  const rounds = ["R16-1", "R16-2", "R16-3", "R16-4", "R16-5", "R16-6", "R16-7", "R16-8",
    "QF-1", "QF-2", "QF-3", "QF-4", "SF-1", "SF-2", "FINAL-1"];
  for (const key of rounds) {
    const m = byKey(s.matches, key);
    assert.equal(m.status, "finished", `${key} finished`);
    assert.notEqual(m.result, "DOUBLE_FORFEIT", `${key} DOUBLE_FORFEIT 금지`);
    assert.notEqual(m.result, "BYE", `${key} 부전승(BYE) 금지`);
    assert.ok(m.team_score_a > 0 && m.team_score_b > 0, `${key} 실점수 (${m.team_score_a}:${m.team_score_b})`);
    assert.ok(m.winner, `${key} winner`);
  }
  // 3·4위전(4강 패자 봇 2팀)도 봇끼리 자동 경기로 정상 종료
  const sf3 = byKey(s.matches, "SF3-1");
  assert.equal(sf3.status, "finished");
  assert.equal(sf3.result, BOT_MATCH_RESULT);
  assert.ok(sf3.team_score_a > 0 && sf3.team_score_b > 0 && sf3.team_score_a !== sf3.team_score_b);
  // 모든 본선 단계 CONFIRMED · 잔여 미종결(결정전) 0
  for (const key of ["R16", "QF", "SF", "FINAL"]) {
    assert.equal(s.stages.find((x) => x.key === key).status, "CONFIRMED", `${key} CONFIRMED`);
  }
  const openDeciding = s.matches.filter((m) => m.match_key !== "SF3-1" && !["finished", "void"].includes(m.status));
  assert.equal(openDeciding.length, 0, "미종결 경기 0");
  // 경기 수 고유 16 · 중복 없음
  assert.equal(s.matches.length, 16);
  assert.equal(new Set(s.matches.map((m) => m.match_key)).size, 16);
  // 멱등: 한 번 더 돌려도 아무것도 다시 쓰지 않는다
  const t8 = await tick(base44, 28);
  assert.equal(t8.bot, 0);
  assert.equal(t8.noShow, 0);
  const s2 = await snap(base44);
  assert.deepEqual(
    s2.matches.map((m) => [m.match_key, m.status, m.result, m.winner, m.team_score_a, m.team_score_b]),
    s.matches.map((m) => [m.match_key, m.status, m.result, m.winner, m.team_score_a, m.team_score_b]),
  );
});

/* ── 3. 사람 vs 사람 0:0 무효는 그대로 ──────────────────────────────────── */
function makeHumanOnlyBase44() {
  const base44 = makeBase44();
  return base44;
}

test("사람 vs 사람 — 양 팀 미입장은 예전 그대로 DOUBLE_FORFEIT(2틱 연속 판정)", async () => {
  const base44 = makeBase44();
  const admin = base44.asServiceRole;
  // 사람 2팀만: 로스터 이메일이 사람(@test.battlelingo.app)
  const labels = ["사람 1팀", "사람 2팀"];
  const rosters = labels.map((label, index) => ({
    label,
    members: [
      { name: `${label} 선수1`, email: `human${index + 1}-a@test.battlelingo.app`, joined: true },
      { name: `${label} 선수2`, email: `human${index + 1}-b@test.battlelingo.app`, joined: true },
    ],
  }));
  const startIso = at(-60 * 1000);
  await admin.entities.Tournament.create({
    id: "sim-human-2",
    name: "사람끼리 2팀",
    status: "live",
    size: 2,
    mode: "2v2",
    pipeline: "team_bracket",
    language: "ko",
    format: "relay5",
    difficulty: "beginner",
    questions_per_game: 5,
    starts_at: startIso,
    ends_at: at(3 * 60 * 60 * 1000),
    registration_close_at: startIso,
    skip_qualifier: true,
    wave_size: 8,
    third_place: false,
    walkover_grace_minutes: 5,
    teams: labels,
    team_rosters: rosters,
    bracket_ready: false,
  });
  await admin.entities.TournamentStage.bulkCreate(
    ["ENTRY", "QUALIFIER", "FINAL"].map((key, index) => ({
      tournament_id: "sim-human-2",
      key,
      order: index + 1,
      status: index === 0 ? "OPEN" : "LOCKED",
      open_at: startIso,
      close_at: startIso,
      note: "",
    })),
  );

  clockOffset = 0;
  await runTournamentSchedulerFor(base44, { email: "system" }, "sim-human-2");
  let rows = (await admin.entities.BracketMatch.filter({ tournament_id: "sim-human-2" })).items || [];
  assert.equal(rows.length, 1);
  assert.equal(rows[0].match_key, "FINAL-1");
  assert.ok(rows[0].room_code, "방 개설");

  // 유예 5분 경과 — 1틱: 판정 저장만(연속 2틱 규칙), 아직 void 아님
  clockOffset = 6 * 60000;
  const tick1 = await runTournamentSchedulerFor(base44, { email: "system" }, "sim-human-2");
  rows = (await admin.entities.BracketMatch.filter({ tournament_id: "sim-human-2" })).items || [];
  assert.equal(tick1.noShow, 0);
  assert.equal(tick1.bot, 0);
  assert.equal(rows[0].status, "ready");
  assert.equal(rows[0].walkover_verdict, "BOTH_OUT");

  // 2틱째: DOUBLE_FORFEIT 확정
  clockOffset = 7 * 60000;
  const tick2 = await runTournamentSchedulerFor(base44, { email: "system" }, "sim-human-2");
  rows = (await admin.entities.BracketMatch.filter({ tournament_id: "sim-human-2" })).items || [];
  assert.equal(tick2.noShow, 1);
  assert.equal(tick2.bot, 0);
  assert.equal(rows[0].status, "void");
  assert.equal(rows[0].result, "DOUBLE_FORFEIT");
  assert.equal(rows[0].winner, "");
});

/* ── 4. 사람 vs 봇 — 사람 팀이 끝내 안 오면 기존 규칙대로 몰수(봇 진출) ───────── */
test("사람 vs 봇 — 사람 팀이 안 오면 기존 몰수 규칙대로 FORFEIT, 봇이 올라간다", async () => {
  const base44 = makeBase44();
  const admin = base44.asServiceRole;
  const tid = "sim-human-vs-bot-2";
  const human = "사람 1팀";
  const bot = botLabel(1);
  const rosters = [
    {
      label: human,
      members: [
        { name: "사람1-a", email: "human1-a@test.battlelingo.app", joined: true },
        { name: "사람1-b", email: "human1-b@test.battlelingo.app", joined: true },
      ],
    },
    {
      label: bot,
      members: [
        { name: "봇1-a", email: botEmail(1, "a"), joined: true },
        { name: "봇1-b", email: botEmail(1, "b"), joined: true },
      ],
    },
  ];
  const startIso = at(-60 * 1000);
  await admin.entities.Tournament.create({
    id: tid,
    name: "사람 vs 봇 2팀",
    status: "live",
    size: 2,
    mode: "2v2",
    pipeline: "team_bracket",
    language: "ko",
    format: "relay5",
    difficulty: "beginner",
    questions_per_game: 5,
    starts_at: startIso,
    ends_at: at(3 * 60 * 60 * 1000),
    registration_close_at: startIso,
    skip_qualifier: true,
    wave_size: 8,
    third_place: false,
    walkover_grace_minutes: 5,
    teams: [human, bot],
    team_rosters: rosters,
    bracket_ready: false,
  });
  await admin.entities.TournamentStage.bulkCreate(
    ["ENTRY", "QUALIFIER", "FINAL"].map((key, index) => ({
      tournament_id: tid,
      key,
      order: index + 1,
      status: index === 0 ? "OPEN" : "LOCKED",
      open_at: startIso,
      close_at: startIso,
      note: "",
    })),
  );

  clockOffset = 0;
  await runTournamentSchedulerFor(base44, { email: "system" }, tid);
  let rows = (await admin.entities.BracketMatch.filter({ tournament_id: tid })).items || [];
  assert.equal(rows.length, 1);
  assert.equal(rows[0].match_key, "FINAL-1");
  assert.equal(rows[0].team_a, human);
  assert.equal(rows[0].team_b, bot);
  assert.ok(rows[0].room_code, "방 개설");

  // 유예 경과 1틱: 사람 팀 0명(미입장) vs 봇(출전 팀으로 셈) → 판정 저장만(연속 2틱 규칙)
  clockOffset = 6 * 60000;
  const tick1 = await runTournamentSchedulerFor(base44, { email: "system" }, tid);
  rows = (await admin.entities.BracketMatch.filter({ tournament_id: tid })).items || [];
  assert.equal(tick1.noShow, 0);
  assert.equal(tick1.bot, 0, "사람 미입장은 봇 자동 경기로 덮지 않는다 — 기존 몰수 규칙");
  assert.equal(rows[0].status, "ready");
  assert.equal(rows[0].walkover_verdict, "B_WIN");

  // 2틱째: 몰수 확정 — 사람 팀 몰수패, 봇 승리, 대회 종료·우승 봇
  clockOffset = 7 * 60000;
  const tick2 = await runTournamentSchedulerFor(base44, { email: "system" }, tid);
  rows = (await admin.entities.BracketMatch.filter({ tournament_id: tid })).items || [];
  assert.equal(tick2.noShow, 1);
  assert.equal(rows[0].status, "finished");
  assert.equal(rows[0].result, "FORFEIT");
  assert.equal(rows[0].absent_side, "a");
  assert.equal(rows[0].winner, bot);
  const tournament = await admin.entities.Tournament.get(tid);
  assert.equal(tournament.status, "finished");
  assert.equal(tournament.champion, bot);
});

/* ── 5. 사람 vs 봇 방 준비 정원 — 봇 자리는 정원에서 뺀다 ─────────────────── */
test("사람 vs 봇 방은 사람 인원만 준비하면 시작된다(봇 자리는 준비 정원 제외)", () => {
  const human2v2 = {
    team_size: 2,
    red_emails: [humanEmail("1", "a"), humanEmail("1", "b")],
    blue_emails: [humanEmail("2", "a"), humanEmail("2", "b")],
  };
  const mixed2v2 = {
    team_size: 2,
    red_emails: [humanEmail("1", "a"), humanEmail("1", "b")],
    blue_emails: [botEmail(7, "a"), botEmail(7, "b")],
  };
  const mixed1v1 = { team_size: 1, red_emails: [humanEmail("1", "a")], blue_emails: [botEmail(1, "a")] };
  assert.equal(requiredPlayersOf(human2v2), 4, "사람끼리 2v2 는 예전 그대로 4명");
  assert.equal(requiredPlayersOf(mixed2v2), 2, "사람 vs 봇 2v2 는 사람 2명만");
  assert.equal(requiredPlayersOf(mixed1v1), 1, "사람 vs 봇 1v1 은 사람 1명만");
  const players = [
    { email: humanEmail("1", "a"), ready: true, team: "red" },
    { email: humanEmail("1", "b"), ready: true, team: "red" },
  ];
  const stats = readyStatsOf(players, mixed2v2, Date.now());
  assert.equal(stats.allReady, true, "사람 2명이 준비되면 사람 vs 봇 방은 시작 가능");
  const humanStats = readyStatsOf(players, human2v2, Date.now());
  assert.equal(humanStats.allReady, false, "사람끼리 2v2 는 4명이 준비돼야 시작");
});

/* ── 2026-12-24 QF-1(PM5LEP) 회귀: 사람 vs 봇 조기 완주 → 봇 0점 종료 사고 ─────────
 *  · 유예(graceDeadline) 전이라도 사람 진영이 5게임을 모두 마치면 스케줄러가 즉시 봇 점수를 계산한다.
 *  · 방 마감(finalizeRoom → finishRoomFor)이 스케줄러보다 먼저 와도 봇 진영 점수가 기록된 뒤 확정된다.
 */
async function setupQf1BeforeGrace(base44) {
  const admin = base44.asServiceRole;
  await seedTournament(base44);
  await tick(base44, 0);
  let s = await snap(base44);
  const r1 = byKey(s.matches, "R16-1");
  const r1Room = await roomOf(base44, r1);
  // R16-1 사람 4명 입장 — 유예(5분)가 지나도 사람 경기는 몰수되지 않고 진행 중으로 남는다
  await seatHumans(r1Room.code, [humanEmail("1", "a"), humanEmail("1", "b")], "red");
  await seatHumans(r1Room.code, [humanEmail("2", "a"), humanEmail("2", "b")], "blue");
  // R16 봇끼리 7경기 정산(유예 5분 경과) — R16-1 사람 경기는 아직 진행 중
  await tick(base44, 6);
  // R16-1 사람끼리 종료 → QF 방 4개 개설
  await submitHumanRounds(base44, r1Room, [humanEmail("1", "a"), humanEmail("1", "b")], "red", { score: 50 });
  await submitHumanRounds(base44, r1Room, [humanEmail("2", "a"), humanEmail("2", "b")], "blue", { score: 20 });
  await reportMatchScoreFor(base44, { email: "system" }, {
    matchId: r1.id,
    scoresA: [250, 250],
    scoresB: [100, 100],
    winner: "a",
    reason: "경기방 자동 확정",
    decided_by: "auto",
  });
  s = await snap(base44);
  // (테스트 시계 보정: 가짜 base44 의 created_date 는 실제 시각이라 유예 기준이 어긋난다)
  // QF 라운드 예정 시각 = 시작+12분 · 방 열린 시각 = 시작+6분 → 유예 마감 = 시작+17분.
  for (const m of s.matches.filter((row) => row.stage_key === "QF" && row.room_id)) {
    await admin.entities.BracketMatch.update(m.id, { scheduled_at: at(12 * 60000) });
    await admin.entities.MatchRoom.update(m.room_id, { opened_at: at(6 * 60000) });
  }
  s = await snap(base44);
  const qf1 = byKey(s.matches, "QF-1");
  const qf1Room = await roomOf(base44, qf1);
  const humanEmails = (qf1Room.red_emails || []).filter((e) => !e.endsWith("@bot.battlelingo.local"));
  await seatHumans(qf1Room.code, humanEmails, "red");
  // 사람 2명 × 5게임 완주 — QF-1 유예 마감(개설+5분+유예 5분) 전(6분 시점)
  await submitHumanRounds(base44, qf1Room, humanEmails, "red", { score: 50 });
  return { s, qf1, qf1Room, humanEmails };
}

test("사람 vs 봇 조기 완주 — 유예 전(6분)에도 봇 5게임 점수가 계산되어 0점으로 닫히지 않는다", async () => {
  const base44 = makeBase44();
  const admin = base44.asServiceRole;
  const { qf1, qf1Room } = await setupQf1BeforeGrace(base44);
  // QF 방은 방금 개설됨 — 유예(마감) 전이다(6분 + 개설 대기 5분 + 유예 5분 = 16분 이후).
  const res = await tick(base44, 7);
  const s = await snap(base44);
  const after = byKey(s.matches, "QF-1");
  assert.equal(after.status, "finished", "유예 전이라도 사람 완주 → 즉시 정산·종료");
  assert.equal(after.result, BOT_MATCH_RESULT);
  assert.equal(after.note, BOT_MATCH_NOTE);
  assert.equal(after.team_score_a, 500, "사람 2명 × 5게임 × 50점");
  assert.ok(after.team_score_b > 0, `봇 진영 점수 > 0 (실제 ${after.team_score_b}) — 0점 종료 사고 재발 방지`);
  assert.ok(after.team_score_a !== after.team_score_b || after.team_score_b > 0);
  assert.equal(after.winner, HUMAN_A, "500 : 봇점수 — 사람 팀 승");
  const rows = (await admin.entities.GameScore.filter({ room_id: qf1Room.id }, { limit: 100 })).items || [];
  assert.equal(rows.filter((r) => r.team === "blue").length, 10, "봇 진영 2명 × 5게임 = 10행");
  assert.equal(rows.filter((r) => r.team === "red").length, 10, "사람 진영 10행");
  assert.ok(res.bot >= 1, "스케줄러가 봇 자동 경기로 집계");
  assert.equal(qf1.room_id, after.room_id);
  // 같은 틱에서 봇끼리 QF-2~4 는 아직 유예 전이라 그대로 대기 — QF-1 만 조기 완주로 먼저 끝났다.
  for (const key of ["QF-2", "QF-3", "QF-4"]) {
    assert.notEqual(byKey(s.matches, key).status, "finished", `${key} 는 아직 유예 전(대기) — QF-1 조기 정산이 유예 게이트보다 먼저 돈 증거`);
  }
  // 멱등 — 다시 돌려도 점수가 두 배가 되지 않는다
  const again = await tick(base44, 7.5);
  assert.equal(again.bot, 0);
  const rows2 = (await admin.entities.GameScore.filter({ room_id: qf1Room.id }, { limit: 100 })).items || [];
  assert.equal(rows2.length, rows.length);
  const s2 = await snap(base44);
  assert.equal(byKey(s2.matches, "QF-1").team_score_b, after.team_score_b);
});

test("방 마감(finalizeRoom)이 스케줄러보다 먼저 와도 사람 vs 봇 봇 점수가 함께 확정된다", async () => {
  const base44 = makeBase44();
  const admin = base44.asServiceRole;
  const { qf1Room } = await setupQf1BeforeGrace(base44);
  const { finishRoomFor, settleBotScoresForRoom } = {
    ...(await import("@/lib/arena.server")),
    ...(await import("@/lib/botSettlement.server")),
  };
  // 방을 live 로 두고, 유예 전에 방 마감(60초 선완주 마감 경로와 같은 함수)을 호출한다.
  await admin.entities.MatchRoom.update(qf1Room.id, { status: "live", red_score: 500, blue_score: 0 });
  const liveRoom = await admin.entities.MatchRoom.get(qf1Room.id);
  // 1) 공용 정산 함수 단독: 사람 완주 → 봇 행 기록, 두 번 불러도 같은 값(멱등)
  const first = await settleBotScoresForRoom(base44, liveRoom);
  assert.equal(first.finished, true);
  assert.equal(first.botSide, "b");
  assert.equal(first.written, 10);
  const beforeRows = (await admin.entities.GameScore.filter({ room_id: qf1Room.id }, { limit: 100 })).items || [];
  const blueBefore = beforeRows.filter((r) => r.team === "blue").reduce((sum, r) => sum + Number(r.score || 0), 0);
  assert.ok(blueBefore > 0, "봇 진영 합계 > 0");
  const second = await settleBotScoresForRoom(base44, liveRoom);
  const afterRows = (await admin.entities.GameScore.filter({ room_id: qf1Room.id }, { limit: 100 })).items || [];
  const blueAfter = afterRows.filter((r) => r.team === "blue").reduce((sum, r) => sum + Number(r.score || 0), 0);
  assert.equal(second.written, 10);
  assert.equal(afterRows.length, beforeRows.length, "결정적 문서 ID — 중복 행 0");
  assert.equal(blueAfter, blueBefore, "같은 시드 → 같은 봇 점수");

  // 2) 방 마감 경로: 봇 행이 아직 없는 새 방으로 같은 finalizeRoom 경로를 탄다.
  const base2 = makeBase44();
  const admin2 = base2.asServiceRole;
  const second2 = await setupQf1BeforeGrace(base2);
  const { finishRoomFor: finish2 } = await import("@/lib/arena.server");
  await admin2.entities.MatchRoom.update(second2.qf1Room.id, { status: "live", red_score: 500, blue_score: 0 });
  const fin = await finish2(base2, { email: "admin@test.battlelingo.app", role: "admin" }, { roomId: second2.qf1Room.id });
  assert.equal(fin.room.status, "finished");
  assert.equal(fin.room.red_score, 500);
  assert.ok(fin.room.blue_score > 0, `finalizeRoom 이 봇 점수를 포함해 확정 (blue=${fin.room.blue_score})`);
  assert.equal(fin.room.winner, "red");
  const bm = await admin2.entities.BracketMatch.get(second2.qf1.id);
  assert.ok(bm.team_score_b > 0, "브래킷에도 봇 점수 기록");
});
