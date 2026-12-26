// 2026-12-25 ⚡ 라운드 종료 즉시 다음 라운드 자동 오픈(instant_next_round) 회귀 테스트
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/instant-next-round-tests.mjs
//
// 사용자 지시: "원스톱으로 게임 끝나면 기다림 없이 바로 바로 진행"
//  · instant_next_round === true 인 대회에서만: 직전 본선 라운드가 CONFIRMED(모든 경기 종료)되는 순간
//      다음 라운드 경기의 scheduled_at 을 now 로 당기고 방을 바로 연다. (4강 → 결승 + 3·4위전 함께)
//      봇 vs 봇 경기는 유예(walkover_grace_minutes)를 기다리지 않고 방이 열린 틱에 바로 정산한다.
//  · 첫 본선 라운드(R16) 시작 시각은 그대로 정시(stage open_at) — 미리 열리지 않는다.
//  · instant_next_round 가 없는(undefined/false) 다른 대회의 동작은 바뀌지 않는다.
import test from "node:test";
import assert from "node:assert/strict";

const localStore = new Map();
globalThis.localStorage = {
  getItem: (key) => (localStore.has(key) ? localStore.get(key) : null),
  setItem: (key, value) => localStore.set(key, String(value)),
  removeItem: (key) => localStore.delete(key),
};

const { runTournamentSchedulerFor } = await import("@/lib/tournamentScheduler.server");
const { reportMatchScoreFor, instantOpenNextRoundFor, instantNextRoundEnabled } = await import("@/lib/tournament.server");
const { rtdbUpdate } = await import("@/lib/firebase");
const { relayGamesOf } = await import("@/lib/relay");
const { buildTournamentHero } = await import("@/lib/tournamentHero");
const { BOT_MATCH_RESULT } = await import("@/lib/botMatch");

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
      async deleteMany(query) {
        for (const [id, doc] of [...map.entries()]) if (matchQuery(doc, query)) map.delete(id);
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

/* ── 시계: 23:00 KST(=14:00Z) 시작, 단계 open_at 10분 간격(라이브 2:2 대회와 같음) ── */
const T0 = Date.parse("2026-12-25T14:00:00.000Z"); // 23:00 KST
let clockOffset = 0;
// 2026-12-26: Date.now 만 바꾸면 `new Date()` (opened_at 등)는 실제 시계를 써서
// 테스트를 돌리는 날이 지나면 유예 시각이 미래로 밀려 결과가 깨졌다 → Date 자체도 고정한다.
const RealDate = Date;
class FixedDate extends RealDate {
  constructor(...args) {
    if (args.length === 0) super(T0 + clockOffset);
    else super(...args);
  }
  static now() {
    return T0 + clockOffset;
  }
}
globalThis.Date = FixedDate;
const iso = (ms) => new Date(T0 + ms).toISOString();
const MIN = 60000;
const SEC = 1000;

const TID = "sim-instant-2v2-16";
const HUMAN_A = "한국어 1팀";
const HUMAN_B = "나이지리아 1팀";
const botLabel = (n) => `🤖 봇 ${n}팀`;
const botEmail = (n, slot) => `sim-instant-bot${String(n).padStart(2, "0")}-${slot}@bot.battlelingo.local`;
const humanEmail = (team, slot) => `instant-${team}-${slot}@test.battlelingo.app`;
const LABELS = [HUMAN_A, ...Array.from({ length: 14 }, (_, i) => botLabel(i + 1)), HUMAN_B];

function buildRosters() {
  return LABELS.map((label) => {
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
}

async function seedTournament(base44, { instant = true } = {}) {
  const admin = base44.asServiceRole;
  const startIso = iso(0);
  const tournament = await admin.entities.Tournament.create({
    id: TID,
    name: "[QA검수] 23:00 2:2 라운드 종료 즉시 오픈 테스트",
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
    ends_at: iso(40 * MIN),
    registration_close_at: startIso,
    skip_qualifier: true,
    auto_approve: true,
    wave_size: 8,
    third_place: true,
    walkover_grace_minutes: 10,
    qualify_teams: 16,
    teams: [...LABELS],
    team_rosters: buildRosters(),
    bracket_ready: false,
    bracket_lock_at: "",
    champion: "",
    current_round: 0,
    ...(instant ? { instant_next_round: true } : {}),
  });
  // 라이브 2:2 대회와 같은 시간표: ENTRY OPEN ~23:00 → R16 23:00 → QF 23:10 → SF 23:20 → FINAL 23:30
  const stages = [
    { key: "ENTRY", order: 1, status: "OPEN", open_at: iso(-150 * MIN), close_at: iso(0) },
    { key: "QUALIFIER", order: 2, status: "LOCKED", open_at: iso(0), close_at: iso(0) },
    { key: "R16", order: 8, status: "LOCKED", open_at: iso(0), close_at: iso(10 * MIN) },
    { key: "QF", order: 9, status: "LOCKED", open_at: iso(10 * MIN), close_at: iso(20 * MIN) },
    { key: "SF", order: 10, status: "LOCKED", open_at: iso(20 * MIN), close_at: iso(30 * MIN) },
    { key: "FINAL", order: 11, status: "LOCKED", open_at: iso(30 * MIN), close_at: iso(40 * MIN) },
  ];
  await admin.entities.TournamentStage.bulkCreate(
    stages.map((row) => ({ tournament_id: TID, note: "", ...row })),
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
  const audits = (await admin.entities.AuditLog.filter({ tournament_id: TID }, { limit: 500 })).items || [];
  return { matches, stages, tournament, audits };
};
const byKey = (matches, key) => matches.find((row) => row.match_key === key);
const stageOf = (stages, key) => stages.find((row) => row.key === key);
const roomOf = async (base44, match) => base44.asServiceRole.entities.MatchRoom.get(match.room_id);

async function seatHumans(roomCode, emails, team) {
  const players = {};
  emails.forEach((email) => {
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

async function submitHumanRounds(base44, room, emails, team, { score = 50 } = {}) {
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
        elapsed_ms: 12000,
        round_index: round,
        score,
        mode: "tournament",
      });
    }
  }
}

async function tickAt(base44, offsetMs) {
  clockOffset = offsetMs;
  return runTournamentSchedulerFor(base44, { email: "system" }, TID);
}

const humanEmailsOf = (room) => (room.red_emails || []).filter((e) => !e.endsWith("@bot.battlelingo.local"));

/* ── 0. 플래그 판별 ────────────────────────────────────────────────────── */
test("instantNextRoundEnabled — instant_next_round === true 인 대회에서만 켜진다", () => {
  assert.equal(instantNextRoundEnabled({ instant_next_round: true }), true);
  assert.equal(instantNextRoundEnabled({ instant_next_round: "true" }), false, "문자열은 켜지 않는다");
  assert.equal(instantNextRoundEnabled({ instant_next_round: false }), false);
  assert.equal(instantNextRoundEnabled({}), false);
  assert.equal(instantNextRoundEnabled(null), false);
});

/* ── 1. 시작 전: R16 정시 시작 유지 (미리 열리지 않는다) ─────────────────── */
test("instant_next_round 대회 — 23:00 시작 전(5분 전)에는 아무것도 열리지 않고, 정시에 R16 만 정시 시작한다", async () => {
  const base44 = makeBase44();
  await seedTournament(base44, { instant: true });

  const before = await tickAt(base44, -5 * MIN);
  let s = await snap(base44);
  assert.equal(s.matches.length, 0, "시작 전에는 대진표가 만들어지지 않는다");
  assert.equal(stageOf(s.stages, "R16").status, "LOCKED");
  assert.equal(before.opened, 0);

  await tickAt(base44, 0);
  s = await snap(base44);
  assert.equal(s.matches.length, 16, "23:00 정시에 16팀 브래킷 생성");
  const r16 = s.matches.filter((m) => m.stage_key === "R16");
  assert.equal(r16.length, 8);
  // R16 은 stage open_at(23:00) 그대로 — 당겨지지 않는다.
  assert.ok(r16.every((m) => m.scheduled_at === iso(0)), "R16 예정 시각 = 23:00(stage open_at 그대로)");
  assert.ok(r16.every((m) => m.room_id && m.room_code), "R16 8방 개설");
  assert.equal(r16[0].team_a, HUMAN_A);
  assert.equal(byKey(s.matches, "R16-1").team_b, HUMAN_B);
});

/* ── 2. R16 종료 → QF 즉시 → SF 즉시 → SF3-1+FINAL 즉시 → 우승 ───────────── */
test("instant_next_round — R16 8경기 종료 즉시 QF · QF 4경기 종료 즉시 SF · SF 종료 즉시 SF3-1+FINAL 이 대기 없이 열린다", async () => {
  const base44 = makeBase44();
  const admin = base44.asServiceRole;
  await seedTournament(base44, { instant: true });

  // ── 23:00 정시: 브래킷 생성 + R16 방 8개 + 봇 vs 봇 7경기는 유예를 기다리지 않고 바로 정산 ──
  const t0 = await tickAt(base44, 0);
  let s = await snap(base44);
  assert.equal(s.matches.length, 16);
  assert.equal(t0.bot, 7, "R16 봇 vs 봇 7경기는 방이 열린 그 틱에 바로 정산된다(유예 10분 대기 없음)");
  for (const key of ["R16-2", "R16-3", "R16-4", "R16-5", "R16-6", "R16-7", "R16-8"]) {
    const m = byKey(s.matches, key);
    assert.equal(m.status, "finished", `${key} finished`);
    assert.equal(m.result, BOT_MATCH_RESULT);
    assert.ok(m.winner === m.team_a || m.winner === m.team_b);
  }
  assert.equal(byKey(s.matches, "R16-1").status, "ready", "사람 vs 사람 R16-1 은 사람이 아직 안 끝났다");
  assert.equal(stageOf(s.stages, "R16").status, "IN_PROGRESS");
  // 아직 QF 은 열리지 않는다: 봇끼리 QF 대진은 채워졌어도 예정 시각은 원래 23:10, 방 없음
  assert.equal(stageOf(s.stages, "QF").status, "LOCKED");
  assert.ok(s.matches.filter((m) => m.stage_key === "QF").every((m) => !m.room_id), "QF 방은 아직 없다");
  assert.ok(s.matches.filter((m) => m.stage_key === "QF").every((m) => m.scheduled_at === iso(10 * MIN)), "QF 예정 시각은 아직 23:10");

  // ── 23:03 사람 R16-1 종료 → R16 CONFIRMED → QF 즉시(대기 없음) ──
  clockOffset = 3 * MIN;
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
  assert.equal(stageOf(s.stages, "R16").status, "CONFIRMED");
  assert.equal(stageOf(s.stages, "QF").status, "IN_PROGRESS", "QF 단계가 즉시 열린다");
  const qf = s.matches.filter((m) => m.stage_key === "QF");
  assert.equal(qf.length, 4);
  assert.equal(byKey(s.matches, "QF-1").team_a, HUMAN_A);
  assert.ok(qf.every((m) => m.team_a && m.team_b), "QF 4경기 진출팀 확정");
  assert.ok(qf.every((m) => m.scheduled_at === iso(3 * MIN)), "QF 예정 시각이 23:10 → 지금(23:03)으로 당겨진다");
  assert.ok(qf.every((m) => m.room_id && m.room_code), "QF 4방 즉시 개설");
  assert.ok(qf.every((m) => m.scheduled_at < iso(10 * MIN)), "원래 open_at(23:10)을 기다리지 않는다");
  for (const m of qf) {
    const room = await roomOf(base44, m);
    assert.equal(room.scheduled_at, iso(3 * MIN), "방 예정 시각도 같이 당겨진다(유예 기준 now+10분)");
    assert.equal(room.walkover_grace_minutes, 10, "유예는 walkover_grace_minutes(10분) 그대로");
  }
  const instantAuditQf = s.audits.filter((a) => a.action === "stage.instant_open");
  assert.equal(instantAuditQf.length, 1, "QF 즉시 오픈 감사로그 1회");
  assert.match(instantAuditQf[0].target, /8강/);

  // 다음 틱(23:03:15): QF 봇 vs 봇 3경기 바로 정산, QF-1(사람 vs 봇)은 사람을 기다린다
  const t1 = await tickAt(base44, 3 * MIN + 15 * SEC);
  s = await snap(base44);
  assert.equal(t1.bot, 3, "QF 봇 vs 봇 3경기 즉시 정산");
  for (const key of ["QF-2", "QF-3", "QF-4"]) assert.equal(byKey(s.matches, key).status, "finished");
  assert.equal(byKey(s.matches, "QF-1").status, "ready");

  // ── 23:05 사람 QF-1 완주 → QF CONFIRMED → SF 즉시 ──
  const qf1Room = await roomOf(base44, byKey(s.matches, "QF-1"));
  const qfHumanEmails = humanEmailsOf(qf1Room);
  await seatHumans(qf1Room.code, qfHumanEmails, "red");
  await submitHumanRounds(base44, qf1Room, qfHumanEmails, "red", { score: 50 });
  const t2 = await tickAt(base44, 5 * MIN);
  s = await snap(base44);
  assert.equal(t2.bot, 1);
  assert.equal(byKey(s.matches, "QF-1").status, "finished");
  assert.equal(byKey(s.matches, "QF-1").winner, HUMAN_A);
  assert.equal(stageOf(s.stages, "QF").status, "CONFIRMED");
  assert.equal(stageOf(s.stages, "SF").status, "IN_PROGRESS");
  const sf = s.matches.filter((m) => m.stage_key === "SF" && /^SF-\d+$/.test(m.match_key));
  assert.equal(sf.length, 2);
  assert.equal(byKey(s.matches, "SF-1").team_a, HUMAN_A);
  assert.ok(sf.every((m) => m.team_a && m.team_b));
  assert.ok(sf.every((m) => m.scheduled_at === iso(5 * MIN)), "SF 예정 시각 23:20 → 23:05 로 당겨짐");
  assert.ok(sf.every((m) => m.room_id && m.room_code), "SF 방 2개 즉시 개설");
  assert.equal(byKey(s.matches, "FINAL-1").scheduled_at, iso(30 * MIN), "결승은 아직(23:30 그대로)");
  assert.equal(byKey(s.matches, "FINAL-1").room_id, "", "결승 방은 아직 없다");

  // 다음 틱: SF-2(봇 vs 봇) 즉시 정산
  const t3 = await tickAt(base44, 5 * MIN + 15 * SEC);
  s = await snap(base44);
  assert.equal(t3.bot, 1, "SF-2 봇 vs 봇 즉시 정산");
  assert.equal(byKey(s.matches, "SF-2").status, "finished");
  assert.equal(byKey(s.matches, "SF-1").status, "ready");

  // ── 23:07 사람 SF-1 완주 → SF CONFIRMED → FINAL 과 SF3-1 둘 다 즉시 ──
  const sf1Room = await roomOf(base44, byKey(s.matches, "SF-1"));
  const sfHumanEmails = humanEmailsOf(sf1Room);
  await seatHumans(sf1Room.code, sfHumanEmails, "red");
  await submitHumanRounds(base44, sf1Room, sfHumanEmails, "red", { score: 50 });
  const t4 = await tickAt(base44, 7 * MIN);
  s = await snap(base44);
  assert.equal(t4.bot, 1);
  assert.equal(byKey(s.matches, "SF-1").winner, HUMAN_A);
  assert.equal(stageOf(s.stages, "SF").status, "CONFIRMED");
  assert.equal(stageOf(s.stages, "FINAL").status, "IN_PROGRESS");
  const fin = byKey(s.matches, "FINAL-1");
  assert.equal(fin.team_a, HUMAN_A);
  assert.ok(fin.team_b);
  assert.equal(fin.scheduled_at, iso(7 * MIN), "결승 예정 시각 23:30 → 23:07 로 당겨짐");
  assert.ok(fin.room_id && fin.room_code, "결승 방 즉시 개설");
  const third = byKey(s.matches, "SF3-1");
  assert.ok(third.team_a && third.team_b, "3·4위전 양 팀(4강 패자) 채워짐");
  assert.equal(third.scheduled_at, iso(7 * MIN), "3·4위전 예정 시각도 23:07 로 당겨짐");
  assert.ok(third.room_id && third.room_code, "3·4위전 방도 즉시 개설");
  assert.equal(third.status, "finished", "3·4위전은 봇끼리라 준결승 확정 순간 즉시 정산");
  assert.equal(third.result, BOT_MATCH_RESULT);
  assert.ok(third.team_score_a > 0 && third.team_score_b > 0 && third.team_score_a !== third.team_score_b);
  const finRoomSched = await roomOf(base44, fin);
  assert.equal(finRoomSched.scheduled_at, iso(7 * MIN));
  const instantAudits = s.audits.filter((a) => a.action === "stage.instant_open");
  assert.equal(instantAudits.length, 3, "stage.instant_open 감사로그: QF · SF · FINAL+SF3-1 각 1회");
  assert.match(instantAudits[2].target, /결승 \+ 3·4위전/);

  // ── 23:09 사람 결승 완주 → 우승·종료 ──
  const finRoom = await roomOf(base44, fin);
  const finHumanEmails = humanEmailsOf(finRoom);
  await seatHumans(finRoom.code, finHumanEmails, "red");
  await submitHumanRounds(base44, finRoom, finHumanEmails, "red", { score: 50 });
  const t5 = await tickAt(base44, 9 * MIN);
  s = await snap(base44);
  assert.equal(t5.bot, 1);
  assert.equal(byKey(s.matches, "FINAL-1").winner, HUMAN_A);
  assert.equal(s.tournament.status, "finished");
  assert.equal(s.tournament.champion, HUMAN_A);
  // 원래 시간표(결승 23:30 시작 + 유예 10분 → 23:40)보다 31분 먼저 끝났다
  assert.ok(clockOffset < 10 * MIN, `총 소요 ${Math.round(clockOffset / MIN)}분 < 10분 (원래 40분)`);
  assert.equal(clockOffset, 9 * MIN);

  // 멱등: 한 번 더 돌려도 아무것도 다시 쓰지 않는다(감사로그·예정 시각 그대로)
  const snapshot = s.matches.map((m) => [m.match_key, m.status, m.scheduled_at, m.room_code]);
  const t6 = await tickAt(base44, 10 * MIN);
  s = await snap(base44);
  assert.equal(t6.bot, 0);
  assert.equal(t6.stages, 0, "이미 지난 라운드의 예정 시각을 다시 당기지 않는다");
  assert.deepEqual(
    s.matches.map((m) => [m.match_key, m.status, m.scheduled_at, m.room_code]),
    snapshot,
  );
  assert.equal(s.audits.filter((a) => a.action === "stage.instant_open").length, 3, "감사로그 중복 없음");
});

/* ── 3. 4강에서 사람이 지면: 3·4위전도 즉시 열리고 결승도 즉시 열린다 ─────── */
test("instant_next_round — 4강 패자(사람)의 3·4위전도 결승과 함께 즉시 열린다(방 코드·now)", async () => {
  const base44 = makeBase44();
  await seedTournament(base44, { instant: true });

  await tickAt(base44, 0); // R16 생성 + 봇 7경기 즉시
  let s = await snap(base44);
  clockOffset = 3 * MIN;
  await reportMatchScoreFor(base44, { email: "system" }, {
    matchId: byKey(s.matches, "R16-1").id,
    scoresA: [250, 250],
    scoresB: [100, 100],
    winner: "a",
  });
  await tickAt(base44, 3 * MIN + 15 * SEC); // QF 봇 3경기
  s = await snap(base44);
  const qf1Room = await roomOf(base44, byKey(s.matches, "QF-1"));
  const qfHumanEmails = humanEmailsOf(qf1Room);
  await seatHumans(qf1Room.code, qfHumanEmails, "red");
  await submitHumanRounds(base44, qf1Room, qfHumanEmails, "red", { score: 50 });
  await tickAt(base44, 5 * MIN); // QF-1 사람 승
  await tickAt(base44, 5 * MIN + 15 * SEC); // SF-2 봇
  s = await snap(base44);

  // SF-1: 사람이 낮은 점수로 완주 → 봇 승 (사람은 3·4위전으로)
  const sf1Room = await roomOf(base44, byKey(s.matches, "SF-1"));
  const sfHumanEmails = humanEmailsOf(sf1Room);
  await seatHumans(sf1Room.code, sfHumanEmails, "red");
  await submitHumanRounds(base44, sf1Room, sfHumanEmails, "red", { score: 0 });
  await tickAt(base44, 7 * MIN);
  s = await snap(base44);
  assert.equal(byKey(s.matches, "SF-1").status, "finished");
  assert.notEqual(byKey(s.matches, "SF-1").winner, HUMAN_A, "SF-1 사람 패");
  assert.equal(stageOf(s.stages, "SF").status, "CONFIRMED");
  const third = byKey(s.matches, "SF3-1");
  assert.ok(third.team_a === HUMAN_A || third.team_b === HUMAN_A, "3·4위전에 4강 패자(사람 팀)가 들어간다");
  assert.equal(third.status, "ready", "사람이 있는 3·4위전은 바로 정산하지 않고 방만 열어 사람을 기다린다");
  assert.equal(third.scheduled_at, iso(7 * MIN), "3·4위전 예정 시각이 지금으로 당겨진다");
  assert.ok(third.room_id && third.room_code, "3·4위전 방이 즉시 열린다(people can enter)");
  const thirdRoom = await roomOf(base44, third);
  assert.equal(thirdRoom.scheduled_at, iso(7 * MIN), "3·4위전 방 예정 시각도 당겨짐");
  const fin = byKey(s.matches, "FINAL-1");
  assert.equal(fin.scheduled_at, iso(7 * MIN), "결승도 즉시");
  assert.ok(fin.room_id && fin.room_code, "결승 방 즉시");
  assert.equal(fin.status, "ready");
  // 다음 틱: 결승(봇 vs 봇) 즉시 정산, 3·4위전(사람 vs 봇)은 사람을 기다린다
  const t = await tickAt(base44, 7 * MIN + 15 * SEC);
  s = await snap(base44);
  assert.ok(t.bot >= 1, "결승 봇 vs 봇 즉시 정산");
  assert.equal(byKey(s.matches, "FINAL-1").status, "finished");
  assert.equal(byKey(s.matches, "SF3-1").status, "ready", "3·4위전은 사람 완주를 기다린다(몰수 유예 10분 그대로)");
  assert.equal(byKey(s.matches, "SF3-1").result, "");
});

/* ── 4. 플래그 없는 대회는 기존 그대로(유예 10분 대기 · 예정 시각 안 당김) ──── */
test("instant_next_round 가 없는 대회 — 기존 동작 그대로(봇 경기 유예 10분 · QF open_at 유지 · 감사로그 없음)", async () => {
  const base44 = makeBase44();
  await seedTournament(base44, { instant: false });

  const t0 = await tickAt(base44, 0);
  let s = await snap(base44);
  assert.equal(s.matches.length, 16);
  assert.equal(t0.bot, 0, "플래그 없는 대회는 봇 vs 봇도 유예 10분을 기다린다");

  // 23:03 사람 R16-1 종료 — 봇 경기가 아직이라 R16 미확정 · QF 안 열림 · 예정 시각 그대로
  clockOffset = 3 * MIN;
  await reportMatchScoreFor(base44, { email: "system" }, {
    matchId: byKey(s.matches, "R16-1").id,
    scoresA: [250, 250],
    scoresB: [100, 100],
    winner: "a",
  });
  s = await snap(base44);
  assert.equal(stageOf(s.stages, "R16").status, "IN_PROGRESS");
  assert.equal(stageOf(s.stages, "QF").status, "LOCKED");
  assert.ok(s.matches.filter((m) => m.stage_key === "QF").every((m) => !m.room_id));
  assert.ok(s.matches.filter((m) => m.stage_key === "QF").every((m) => m.scheduled_at === iso(10 * MIN)));

  // 23:09 유예 전: 봇 경기 아직 정산 안 됨
  const t1 = await tickAt(base44, 9 * MIN + 50 * SEC);
  s = await snap(base44);
  assert.equal(t1.bot, 0, "유예(23:10) 전에는 봇 경기를 정산하지 않는다");
  assert.equal(byKey(s.matches, "QF-1").room_id, "");

  // 23:10 유예 경과: 봇 7경기 정산 → R16 확정 → QF 방 개설(예정 시각 23:10 그대로)
  const t2 = await tickAt(base44, 10 * MIN + 10 * SEC);
  s = await snap(base44);
  assert.equal(t2.bot, 7, "유예 경과 후 봇 7경기 정산(기존)");
  assert.equal(stageOf(s.stages, "R16").status, "CONFIRMED");
  assert.equal(stageOf(s.stages, "QF").status, "IN_PROGRESS");
  assert.ok(s.matches.filter((m) => m.stage_key === "QF").every((m) => m.scheduled_at === iso(10 * MIN)), "예정 시각은 그대로 23:10");
  assert.ok(s.matches.filter((m) => m.stage_key === "QF").every((m) => m.room_id), "기존처럼 다음 라운드 방은 열린다");
  assert.equal(s.audits.filter((a) => a.action === "stage.instant_open").length, 0, "플래그 없는 대회는 즉시 오픈 감사로그가 없다");

  // 23:10:25 QF 봇 3경기는 유예 10분(23:20)을 기다린다 — 기존 10분 간격 그대로
  const t3 = await tickAt(base44, 10 * MIN + 25 * SEC);
  s = await snap(base44);
  assert.equal(t3.bot, 0, "플래그 없는 대회는 QF 봇 경기도 유예를 기다린다");
  assert.equal(byKey(s.matches, "QF-2").status, "ready");
});

/* ── 5. instantOpenNextRoundFor 단독: 플래그 OFF 면 아무것도 안 한다 ──────── */
test("instantOpenNextRoundFor — instant_next_round 가 없으면 아무것도 바꾸지 않는다", async () => {
  const base44 = makeBase44();
  const admin = base44.asServiceRole;
  const tournament = await seedTournament(base44, { instant: false });
  const res = await instantOpenNextRoundFor(base44, tournament, "R16", null, T0 + 3 * MIN);
  assert.deepEqual(res, { stage: "", pulled: 0, opened: 0 });
  assert.equal((await admin.entities.BracketMatch.filter({ tournament_id: TID })).items.length, 0);
});

/* ── 6. 스케줄러 틱 안전망: 자동 진행 단계(③-b)에서도 놓친 다음 라운드를 당긴다 ── */
test("instant_next_round — 스케줄러 틱(autoAdvanceStages)도 CONFIRMED 라운드의 다음 라운드 예정 시각을 now 로 당긴다", async () => {
  const base44 = makeBase44();
  const admin = base44.asServiceRole;
  await seedTournament(base44, { instant: true });
  await tickAt(base44, 0);
  let s = await snap(base44);
  clockOffset = 3 * MIN;
  await reportMatchScoreFor(base44, { email: "system" }, {
    matchId: byKey(s.matches, "R16-1").id,
    scoresA: [250, 250],
    scoresB: [100, 100],
    winner: "a",
  });
  // (가정) 어떤 경로로든 QF-3 예정 시각이 원래 23:10 으로 남아 있는 상태를 만든다.
  await admin.entities.BracketMatch.update(byKey(s.matches, "QF-3").id, { scheduled_at: iso(10 * MIN) });
  const t = await tickAt(base44, 4 * MIN);
  s = await snap(base44);
  assert.ok(t.stages >= 1, "틱 자동 진행이 변경을 보고한다(화면 새로고침 트리거)");
  assert.equal(byKey(s.matches, "QF-3").scheduled_at, iso(4 * MIN), "틱이 QF-3 예정 시각을 now 로 당긴다");
  // 같은 틱에서 QF 봇 vs 봇 3경기가 즉시 정산된다.
  assert.equal(t.bot, 3);
  s = await snap(base44);
  assert.ok(s.matches.filter((m) => ["QF-2", "QF-3", "QF-4"].includes(m.match_key)).every((m) => m.status === "finished"));
});

/* ── 7. 마이페이지 히어로: instant_next_round 대기 화면 ───────────────────── */
const NOW = Date.parse("2026-12-25T14:03:00Z"); // 23:03 KST (R16 종료 직후)

function heroTeamTournament(extra = {}) {
  const members = ["a", "b"].map((slot, i) => ({ name: `한국어 1팀 선수${i + 1}`, email: humanEmail("1", slot), joined: true }));
  return {
    id: "t-instant",
    name: "[12/25 23:00 2:2 테스트] 한국어 16강 배틀",
    pipeline: "team_bracket",
    mode: "2v2",
    size: 16,
    status: "live",
    language: "ko",
    qualify_teams: 16,
    third_place: true,
    team_rosters: [{ label: HUMAN_A, ko: HUMAN_A, members }],
    ...extra,
  };
}

function heroEntry() {
  return { email: humanEmail("1", "a"), nickname: "선수1", status: "APPROVED", team_label: HUMAN_A };
}

function heroMatch(extra = {}) {
  return {
    tournament_id: "t-instant",
    match_key: "R16-1",
    stage_key: "R16",
    round: 1,
    round_label: "16강",
    team_a: HUMAN_A,
    team_b: HUMAN_B,
    players_a: ["한국어 1팀 선수1", "한국어 1팀 선수2"],
    players_b: ["나이지리아 1팀 선수1", "나이지리아 1팀 선수2"],
    team_score_a: 0,
    team_score_b: 0,
    winner: "",
    status: "ready",
    result: "",
    room_code: "",
    scheduled_at: iso(0),
    ...extra,
  };
}

function heroStages(overrides = {}) {
  return [
    { key: "ENTRY", status: "CONFIRMED" },
    { key: "QUALIFIER", status: "CONFIRMED" },
    { key: "R16", status: "IN_PROGRESS", open_at: iso(0) },
    { key: "QF", status: "LOCKED", open_at: iso(10 * MIN) },
    { key: "SF", status: "LOCKED", open_at: iso(20 * MIN) },
    { key: "FINAL", status: "LOCKED", open_at: iso(30 * MIN) },
  ].map((row) => ({ ...row, ...(overrides[row.key] || {}) }));
}

test("히어로(instant_next_round) — 16강 승리 후 8강 대기: 10분 카운트다운 대신 '곧 바로 시작!' + 즉시 [🎮 게임 참여 →]", () => {
  const r16Done = heroMatch({ status: "finished", winner: HUMAN_A, team_score_a: 210, team_score_b: 120 });
  const qf = heroMatch({
    match_key: "QF-1",
    stage_key: "QF",
    round: 2,
    round_label: "8강",
    team_a: HUMAN_A,
    team_b: botLabel(7),
    players_a: ["한국어 1팀 선수1", "한국어 1팀 선수2"],
    players_b: ["봇7-a", "봇7-b"],
    status: "scheduled",
    room_code: "",
    scheduled_at: iso(3 * MIN), // 즉시 오픈으로 now 로 당겨진 예정 시각
  });
  const hero = buildTournamentHero({
    email: humanEmail("1", "a"),
    tournament: heroTeamTournament({ instant_next_round: true }),
    entry: heroEntry(),
    stages: heroStages({ R16: { status: "CONFIRMED" }, QF: { status: "IN_PROGRESS" } }),
    matches: [r16Done, qf],
    now: NOW,
  });
  assert.equal(hero.phase, "next-round");
  assert.equal(hero.title, "✅ 16강 승리 (210 : 120) · 8강 곧 시작!");
  assert.equal(hero.cta?.label, "🎮 게임 참여 →");
  assert.equal(hero.cta?.to, "/tournaments/$tournamentId");
  assert.equal(hero.wait?.nextLabel, "8강");
  assert.equal(hero.wait?.instant, true);
  assert.equal(hero.wait?.note, "곧 바로 시작! 잠시 후 새로고침해 주세요");
  // 예정 시각이 아직 미래(스케줄러 틱 전)여도 게임 참여 버튼이 뜬다 — 10분 카운트다운 없음
  const heroEarly = buildTournamentHero({
    email: humanEmail("1", "a"),
    tournament: heroTeamTournament({ instant_next_round: true }),
    entry: heroEntry(),
    stages: heroStages({ R16: { status: "CONFIRMED" }, QF: { status: "IN_PROGRESS" } }),
    matches: [r16Done, { ...qf, scheduled_at: iso(10 * MIN) }],
    now: NOW,
  });
  assert.equal(heroEarly.cta?.label, "🎮 게임 참여 →");
  assert.equal(heroEarly.wait?.instant, true);
});

test("히어로(instant_next_round) — 16강 승리 후 8강 대진이 아직 안 들어와도(round-won-waiting) '곧 바로 시작!' 안내 + 게임 참여", () => {
  const hero = buildTournamentHero({
    email: humanEmail("1", "a"),
    tournament: heroTeamTournament({ instant_next_round: true }),
    entry: heroEntry(),
    stages: heroStages({ R16: { status: "CONFIRMED" } }),
    matches: [heroMatch({ status: "finished", winner: HUMAN_A, team_score_a: 210, team_score_b: 120 })],
    now: NOW,
  });
  assert.equal(hero.phase, "round-won-waiting");
  assert.equal(hero.title, "✅ 16강 승리 (210 : 120) · 8강 곧 시작!");
  assert.equal(hero.sub, "곧 바로 시작! 잠시 후 새로고침해 주세요");
  assert.equal(hero.cta?.label, "🎮 게임 참여 →");
  assert.equal(hero.timing, null, "10분 카운트다운(타이밍)을 걸지 않는다");
});

test("히어로(instant_next_round) — 첫 본선 라운드(16강) 시작 전·팀 준비 완료는 기존 정시 카운트다운 유지", () => {
  const ready = buildTournamentHero({
    email: humanEmail("1", "a"),
    tournament: heroTeamTournament({ instant_next_round: true }),
    entry: heroEntry(),
    stages: heroStages({ R16: { status: "LOCKED" } }),
    matches: [],
    now: NOW,
  });
  assert.equal(ready.phase, "wait-bracket");
  assert.deepEqual(ready.wait, { nextLabel: "16강", startAt: iso(0), guide: true }, "16강 정시 시작 카운트다운은 그대로");
  assert.equal(ready.wait.instant, undefined);
});

test("히어로(instant_next_round) — 4강 패자 3·4위전 대기: '곧 바로 시작!' 안내(10분 카운트다운 없음)", () => {
  const sfLoss = heroMatch({
    match_key: "SF-1",
    stage_key: "SF",
    round: 3,
    round_label: "4강",
    status: "finished",
    winner: botLabel(9),
    team_score_a: 90,
    team_score_b: 200,
  });
  const hero = buildTournamentHero({
    email: humanEmail("1", "a"),
    tournament: heroTeamTournament({ instant_next_round: true }),
    entry: heroEntry(),
    stages: heroStages({ R16: { status: "CONFIRMED" }, QF: { status: "CONFIRMED" }, SF: { status: "IN_PROGRESS" } }),
    matches: [
      heroMatch({ status: "finished", winner: HUMAN_A, team_score_a: 210, team_score_b: 120 }),
      heroMatch({ match_key: "QF-1", stage_key: "QF", round: 2, round_label: "8강", status: "finished", winner: HUMAN_A }),
      sfLoss,
      heroMatch({ match_key: "SF3-1", stage_key: "SF", round: 3, round_label: "3·4위전", team_a: "", team_b: "", players_a: [], players_b: [], status: "pending", scheduled_at: iso(20 * MIN) }),
    ],
    now: NOW,
  });
  assert.equal(hero.phase, "third-place");
  assert.equal(hero.title, "🏅 3·4위전 진출! · 곧 바로 시작!");
  assert.equal(hero.sub, "곧 바로 시작! 잠시 후 새로고침해 주세요");
  assert.equal(hero.cta?.label, "▶ 3·4위전 화면 가기");
  assert.equal(hero.wait, null, "카운트다운 wait 를 만들지 않는다");
});

test("히어로(instant_next_round) — 3·4위전 경기방이 없을 때도 '곧 시작!' + 화면 가기 버튼", () => {
  const thirdMine = heroMatch({
    match_key: "SF3-1",
    stage_key: "SF",
    round: 3,
    round_label: "3·4위전",
    team_a: HUMAN_A,
    team_b: botLabel(9),
    players_a: ["한국어 1팀 선수1", "한국어 1팀 선수2"],
    players_b: ["봇9-a", "봇9-b"],
    status: "scheduled",
    room_code: "",
    scheduled_at: iso(20 * MIN),
  });
  const hero = buildTournamentHero({
    email: humanEmail("1", "a"),
    tournament: heroTeamTournament({ instant_next_round: true }),
    entry: heroEntry(),
    stages: heroStages({ R16: { status: "CONFIRMED" }, QF: { status: "CONFIRMED" }, SF: { status: "IN_PROGRESS" }, FINAL: { status: "IN_PROGRESS" } }),
    matches: [
      heroMatch({ status: "finished", winner: HUMAN_A, team_score_a: 210, team_score_b: 120 }),
      heroMatch({ match_key: "QF-1", stage_key: "QF", round: 2, round_label: "8강", status: "finished", winner: HUMAN_A }),
      heroMatch({
        match_key: "SF-1",
        stage_key: "SF",
        round: 3,
        round_label: "4강",
        status: "finished",
        winner: botLabel(9),
        team_score_a: 90,
        team_score_b: 200,
      }),
      thirdMine,
    ],
    now: NOW,
  });
  assert.equal(hero.phase, "third-place");
  assert.equal(hero.title, "✅ 3·4위전 곧 시작!");
  assert.equal(hero.cta?.label, "▶ 3·4위전 화면 가기");
  assert.equal(hero.wait?.instant, true);
  assert.equal(hero.wait?.note, "곧 바로 시작! 잠시 후 새로고침해 주세요");
});

test("히어로(플래그 없는 대회) — 기존 10분 카운트다운 대기 화면 그대로(wait.instant 없음)", () => {
  const hero = buildTournamentHero({
    email: humanEmail("1", "a"),
    tournament: heroTeamTournament(), // instant_next_round 없음
    entry: heroEntry(),
    stages: heroStages({ R16: { status: "CONFIRMED" }, QF: { status: "IN_PROGRESS" } }),
    matches: [
      heroMatch({ status: "finished", winner: HUMAN_A, team_score_a: 210, team_score_b: 120 }),
      heroMatch({
        match_key: "QF-1",
        stage_key: "QF",
        round: 2,
        round_label: "8강",
        team_a: HUMAN_A,
        team_b: botLabel(7),
        status: "scheduled",
        room_code: "",
        scheduled_at: iso(10 * MIN),
      }),
    ],
    now: NOW,
  });
  assert.equal(hero.phase, "next-round");
  assert.equal(hero.title, "✅ 16강 승리 (210 : 120) · 8강 23:10 시작");
  assert.equal(hero.wait?.instant, undefined);
  assert.equal(hero.wait?.startAt, iso(10 * MIN));
  assert.equal(hero.cta, null, "시작 전에는 게임 참여 버튼이 없다(기존)");
});
