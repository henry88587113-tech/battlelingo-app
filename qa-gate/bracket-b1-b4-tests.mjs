// 2026-12-26 배틀링고 1:1·2:2 대회 결함 B1~B4 회귀 테스트
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/bracket-b1-b4-tests.mjs
//
// 5대 사이트 총검수(2026-12-26)에서 4봇팀 [QA-DELETE] 대회로 드러난 결함 4건:
//  B1  결승 종료 후 champion·status=finished 미기록 (1:1·2:2) — 대진표 읽기 캐시(2.5초)에 남은
//      결승 미종료 스냅샷을 settleRound/syncTournamentProgressFor 가 보고 우승 패치를 건너뜀.
//  B2  2:2 3·4위전이 "VOID · 4강 패자 없음" — 4강 승자 확정과 패자 진출 쓰기 사이의 틈에
//      다른 틱이 끼어들어(오래된 스냅샷) 빈 3·4위전을 무효로 닫음.
//  B3  1:1 3·4위전·결승 BracketMatch·GameScore 는 finished 인데 MatchRoom 은 waiting 0:0,
//      match.confirm 감사로그 없음 — 방 동기화 실패를 조용히 삼키고, 단계 정산이 던지면
//      감사로그·우승 동기화까지 건너뛰던 경로.
//  B4  관리자 [삭제]가 MatchRoom·Tournament 만 지워 BracketMatch·Stage·Entry·GameScore·
//      AuditLog·자동 공지가 잔존.
import test from "node:test";
import assert from "node:assert/strict";

const localStore = new Map();
globalThis.localStorage = {
  getItem: (key) => (localStore.has(key) ? localStore.get(key) : null),
  setItem: (key, value) => localStore.set(key, String(value)),
  removeItem: (key) => localStore.delete(key),
};

const { runTournamentSchedulerFor } = await import("@/lib/tournamentScheduler.server");
const { reportMatchScoreFor, startBracketFor, purgeTournamentFor, openRoomAtomically } = await import("@/lib/tournament.server");
const { deleteTournamentFor } = await import("@/lib/admin.server");
const { BOT_MATCH_RESULT } = await import("@/lib/botMatch");

/* ── 시계 고정 ─────────────────────────────────────────────────────────────── */
const T0 = Date.parse("2026-12-26T14:00:00.000Z"); // 23:00 KST
let clockOffset = 0;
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
const iso = (ms) => new RealDate(T0 + ms).toISOString();
const MIN = 60000;
const SEC = 1000;

/* ── 인메모리 base44 (localClient 의 queryCache 동작까지 흉내낸다) ────────────
 * localClient(Firestore 모드)는 filter(query) 결과를 2.5초 캐시하고(force:true 만 건너뜀),
 * 어떤 쓰기든 그 컬렉션 캐시를 무효화한다. 다만 쓰기 전에 시작된 읽기가 쓰기 뒤에
 * 캐시에 들어오면 낡은 목록이 2.5초 동안 다시 팔린다 — B1·B2 의 실제 원인 경로.
 */
function makeBase44() {
  const collections = new Map();
  const caches = new Map();
  const failOnce = new Set();
  const seqFail = new Map();
  const afterOnce = new Map();
  let seq = 0;
  const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
  const cmp = (a, b) => {
    if (typeof a === "number" && typeof b === "number") return a - b;
    return String(a ?? "").localeCompare(String(b ?? ""));
  };
  const matchQuery = (doc, query) => {
    for (const [k, v] of Object.entries(query || {})) {
      const actual = doc?.[k];
      if (v && typeof v === "object" && !Array.isArray(v)) {
        if ("$in" in v) {
          if (!v.$in.includes(actual)) return false;
          continue;
        }
      }
      if (actual !== v) return false;
    }
    return true;
  };
  const invalidate = (name) => {
    const cache = caches.get(name);
    if (cache) cache.clear();
  };
  const maybeFail = (label) => {
    if (failOnce.delete(label)) throw new Error(`injected failure: ${label}`);
    const plan = seqFail.get(label);
    if (plan) {
      plan.seen += 1;
      if (plan.at.has(plan.seen)) {
        plan.at.delete(plan.seen);
        if (!plan.at.size) seqFail.delete(label);
        throw new Error(`injected failure #${plan.seen}: ${label}`);
      }
    }
  };
  const afterHook = (label) => {
    const fn = afterOnce.get(label);
    if (fn) {
      afterOnce.delete(label);
      fn();
    }
  };

  function entity(name) {
    if (collections.has(name)) return collections.get(name);
    const map = new Map();
    const api = {
      async get(id) {
        maybeFail(`${name}.get`);
        const doc = map.get(String(id));
        if (!doc) throw Object.assign(new Error(`${name} not found`), { status: 404 });
        return clone(doc);
      },
      async create(data) {
        maybeFail(`${name}.create`);
        const id = data?.id ? String(data.id) : `${name}_${++seq}`;
        const doc = { created_date: new Date().toISOString(), ...clone(data), id };
        map.set(id, doc);
        invalidate(name);
        return clone(doc);
      },
      async bulkCreate(list) {
        const out = [];
        for (const row of list || []) out.push(await api.create(row));
        return out;
      },
      async update(id, patch) {
        maybeFail(`${name}.update`);
        const doc = map.get(String(id));
        if (!doc) throw new Error(`${name}.update: not found ${id}`);
        Object.assign(doc, clone(patch));
        invalidate(name);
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
        invalidate(name);
        return true;
      },
      async updateIf(id, guard, patch) {
        maybeFail(`${name}.updateIf`);
        const doc = map.get(String(id));
        if (!doc || !guard(clone(doc))) return { applied: false, current: doc ? clone(doc) : null };
        const next = typeof patch === "function" ? patch(clone(doc)) : patch || {};
        Object.assign(doc, clone(next));
        invalidate(name);
        afterHook(`${name}.updateIf`);
        return { applied: true, current: clone(doc) };
      },
      async setMerge(id, data) {
        const key = String(id);
        const prev = map.get(key) || { id: key };
        const doc = { ...prev, ...clone(data), id: key };
        map.set(key, doc);
        invalidate(name);
        return clone(doc);
      },
      async delete(id) {
        map.delete(String(id));
        invalidate(name);
        return true;
      },
      async deleteMany(query) {
        maybeFail(`${name}.deleteMany`);
        let deleted = 0;
        for (const [id, doc] of [...map.entries()]) {
          if (matchQuery(doc, query)) {
            map.delete(id);
            deleted += 1;
          }
        }
        invalidate(name);
        afterHook(`${name}.deleteMany`);
        return { deleted };
      },
      // filter(query, options) — non-force 는 캐시를 먼저 본다(localClient 와 같은 규칙).
      async filter(query = {}, opts = {}) {
        maybeFail(`${name}.filter`);
        const key = JSON.stringify(query);
        let cache = caches.get(name);
        if (!cache) {
          cache = new Map();
          caches.set(name, cache);
        }
        if (!opts.force) {
          const hit = cache.get(key);
          if (hit) return { items: clone(hit) };
        }
        let rows = [...map.values()].filter((doc) => matchQuery(doc, query));
        if (opts.sort) {
          const desc = String(opts.sort).startsWith("-");
          const sortKey = String(opts.sort).replace(/^[-+]/, "");
          rows.sort((a, b) => (desc ? -1 : 1) * cmp(a[sortKey], b[sortKey]));
        }
        if (opts.limit) rows = rows.slice(0, opts.limit);
        cache.set(key, clone(rows));
        return { items: clone(rows) };
      },
      async list(opts = {}) {
        let rows = [...map.values()];
        if (opts.sort) {
          const desc = String(opts.sort).startsWith("-");
          const sortKey = String(opts.sort).replace(/^[-+]/, "");
          rows.sort((a, b) => (desc ? -1 : 1) * cmp(a[sortKey], b[sortKey]));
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
  const base44 = {
    asServiceRole: { entities },
    _collections: collections,
    _caches: caches,
    // 테스트용: 다음 한 번의 <Entity>.<method> 호출을 실패시킨다(일시적 네트워크 오류 흉내).
    _failOnce(label) {
      failOnce.add(label);
    },
    // 테스트용: 등록 뒤 n번째(1부터) <Entity>.<method> 호출들에서 실패시킨다.
    _failNth(label, ns) {
      seqFail.set(label, { at: new Set(ns), seen: 0 });
    },
    // 테스트용: 다음 한 번의 <Entity>.<method> 호출 뒤에 callback 을 실행한다.
    //   (쓰기 무효화 직후, 쓰기 전에 시작된 읽기가 낡은 목록을 캐시에 넣는 경합을 흔내낸다)
    _afterOnce(label, fn) {
      afterOnce.set(label, fn);
    },
    // 테스트용: localClient 의 필터 캐시에 "쓰기 전에 시작된 읽기" 결과를 심는다.
    _cacheInject(name, query, items) {
      let cache = caches.get(name);
      if (!cache) {
        cache = new Map();
        caches.set(name, cache);
      }
      cache.set(JSON.stringify(query), clone(items));
    },
  };
  return base44;
}

/* ── 시드: 4봇팀 대회 (1v1·2v2·3v3) ──────────────────────────────────────── */
const TID = "qa-b1b4-tour";
const TEAMS = ["QA봇A", "QA봇B", "QA봇C", "QA봇D"];
const MODE_SIZE = { "1v1": 1, "2v2": 2, "3v3": 3 };

function buildRosters(mode) {
  const per = MODE_SIZE[mode];
  return TEAMS.map((label, teamIndex) => ({
    label,
    members: Array.from({ length: per }, (_, index) => ({
      name: `봇${label.slice(-1)}${index + 1}`,
      email: `qa-bot-${mode}-${teamIndex + 1}-${index + 1}@bot.battlelingo.local`,
      joined: true,
    })),
  }));
}

async function seedTournament(base44, mode = "1v1", { instant = true } = {}) {
  const admin = base44.asServiceRole;
  const tournament = await admin.entities.Tournament.create({
    id: TID,
    name: `[QA-DELETE] ${mode} B1~B4 회귀 테스트`,
    status: "live",
    size: TEAMS.length,
    mode,
    pipeline: "team_bracket",
    language: "ko",
    format: "relay5",
    difficulty: "beginner",
    questions_per_game: 5,
    relay_games: ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"],
    starts_at: iso(-60 * MIN),
    ends_at: iso(120 * MIN),
    registration_close_at: iso(-30 * MIN),
    wave_size: 8,
    third_place: true,
    walkover_grace_minutes: 1,
    qualify_teams: TEAMS.length,
    teams: [...TEAMS],
    team_rosters: buildRosters(mode),
    bracket_ready: false,
    bracket_lock_at: "",
    champion: "",
    current_round: 0,
    ...(instant ? { instant_next_round: true } : {}),
  });
  const stages = [
    { key: "ENTRY", order: 1, status: "CONFIRMED", open_at: iso(-150 * MIN), close_at: iso(-60 * MIN) },
    { key: "QUALIFIER", order: 2, status: "CONFIRMED", open_at: iso(-60 * MIN), close_at: iso(-30 * MIN) },
    { key: "SF", order: 10, status: "OPEN", open_at: iso(0), close_at: iso(60 * MIN) },
    { key: "FINAL", order: 11, status: "LOCKED", open_at: iso(30 * MIN), close_at: iso(90 * MIN) },
  ];
  await admin.entities.TournamentStage.bulkCreate(stages.map((row) => ({ tournament_id: TID, note: "", ...row })));
  return tournament;
}

async function setupBracket(base44, mode = "1v1", opts = {}) {
  await seedTournament(base44, mode, opts);
  await startBracketFor(base44, { email: "admin@battlelingo.app" }, TID);
  return snap(base44);
}

async function snap(base44) {
  const admin = base44.asServiceRole;
  const matches = (
    await admin.entities.BracketMatch.filter({ tournament_id: TID }, { limit: 100, force: true })
  ).items.sort((a, b) => String(a.match_key).localeCompare(String(b.match_key)));
  const stages = (
    await admin.entities.TournamentStage.filter({ tournament_id: TID }, { limit: 100, force: true })
  ).items.sort((a, b) => Number(a.order) - Number(b.order));
  const rooms = (await admin.entities.MatchRoom.filter({ tournament_id: TID }, { limit: 100, force: true })).items;
  const audits = (await admin.entities.AuditLog.filter({ tournament_id: TID }, { limit: 500, force: true })).items || [];
  const tournament = await admin.entities.Tournament.get(TID);
  return { matches, stages, rooms, audits, tournament };
}
const byKey = (matches, key) => matches.find((row) => row.match_key === key);
const stageOf = (stages, key) => stages.find((row) => row.key === key);
const roomOfMatch = (rooms, match) => rooms.find((room) => room.id === match.room_id || room.bracket_match_id === match.id);

async function tick(base44, offsetMs) {
  clockOffset = offsetMs;
  return runTournamentSchedulerFor(base44, { email: "system" }, TID);
}

/* ══════════════════════════════════════════════════════════════════════════
 * 0. 4봇팀 대회 전체 흐름 (1:1 · 2:2 · 3:3)
 *    4강 → 3·4위전(VOID 없음) → 결승 → champion · status=finished,
 *    MatchRoom finished·점수 일치, match.confirm 감사로그, 방·감사로그 일치.
 * ════════════════════════════════════════════════════════════════════════ */
for (const mode of ["1v1", "2v2", "3v3"]) {
  test(`[B1·B2·B3] ${mode} 4봇팀 대회 자동 진행 — 4강→3·4위전→결승→우승·종료·방 기록·감사로그가 모두 맞는다`, async () => {
    const base44 = makeBase44();
    await setupBracket(base44, mode, { instant: true });
    let s = await snap(base44);
    assert.equal(s.matches.length, 4, "4팀 브래킷 = SF-1 · SF-2 · SF3-1 · FINAL-1");

    // 틱을 돌려 자동 진행 (최대 12틱, 15초 간격)
    let offset = 0;
    for (let i = 0; i < 12; i += 1) {
      await tick(base44, offset);
      s = await snap(base44);
      if (s.tournament.status === "finished" && s.matches.every((m) => ["finished", "void"].includes(m.status))) break;
      offset += 15 * SEC;
    }

    for (const key of ["SF-1", "SF-2", "SF3-1", "FINAL-1"]) {
      const m = byKey(s.matches, key);
      assert.equal(m.status, "finished", `${key} finished (VOID 아님)`);
      assert.equal(m.result, BOT_MATCH_RESULT, `${key} result NORMAL`);
      assert.ok(m.winner === m.team_a || m.winner === m.team_b, `${key} winner 는 출전 팀 중 하나`);
      // B3: MatchRoom 도 같은 최종 상태·점수
      const room = roomOfMatch(s.rooms, m);
      assert.ok(room, `${key} 경기방이 있다`);
      assert.equal(room.status, "finished", `${key} MatchRoom finished`);
      assert.equal(Number(room.red_score) + Number(room.blue_score), Number(m.team_score_a) + Number(m.team_score_b), `${key} 방 점수 합 = 대진표 점수 합`);
      // match.confirm 감사로그
      const confirms = s.audits.filter((a) => a.action === "match.confirm" && String(a.target || "").includes(key));
      assert.equal(confirms.length, 1, `${key} match.confirm 감사로그 1건`);
    }
    // B2: 3·4위전에 4강 패자가 들어갔다
    const third = byKey(s.matches, "SF3-1");
    const sf1 = byKey(s.matches, "SF-1");
    const sf2 = byKey(s.matches, "SF-2");
    const loser1 = sf1.winner === sf1.team_a ? sf1.team_b : sf1.team_a;
    const loser2 = sf2.winner === sf2.team_a ? sf2.team_b : sf2.team_a;
    assert.equal(third.team_a, loser1, "3·4위전 A = SF-1 패자");
    assert.equal(third.team_b, loser2, "3·4위전 B = SF-2 패자");
    assert.notEqual(third.note, "VOID · 4강 패자 없음(3·4위전 성립 안 함)");
    // B1: 우승·종료
    const fin = byKey(s.matches, "FINAL-1");
    assert.equal(s.tournament.champion, fin.winner, "champion = 결승 승자");
    assert.equal(s.tournament.status, "finished", "status = finished");
    assert.equal(stageOf(s.stages, "FINAL").status, "CONFIRMED", "결승 단계 CONFIRMED");
    assert.equal(stageOf(s.stages, "SF").status, "CONFIRMED", "4강 단계 CONFIRMED");
  });
}

/* ══════════════════════════════════════════════════════════════════════════
 * 1. B1 — 대진표 필터 캐시에 결승 미종료 스냅샷이 남아 있어도
 *    결승 확정 시 champion·status=finished 가 반드시 기록된다.
 * ════════════════════════════════════════════════════════════════════════ */
test("[B1] 결승 확정 직후 대진표 읽기 캐시에 낡은(결승 미종료) 스냅샷이 있어도 champion·finished 가 기록된다", async () => {
  const base44 = makeBase44();
  const admin = base44.asServiceRole;
  await setupBracket(base44, "2v2", { instant: true });

  // 4강 2경기를 확정 → 3·4위전·결승 방까지 열림
  await tick(base44, 0); // 4강 방 개설
  await tick(base44, 15 * SEC); // 4강 봇 2경기 정산 + 결승·3·4위전 즉시 오픈
  let s = await snap(base44);
  const fin = byKey(s.matches, "FINAL-1");
  assert.equal(fin.team_a && fin.team_b ? "ok" : "no", "ok", "결승 대진 확정");
  assert.ok(byKey(s.matches, "SF-1").status === "finished" && byKey(s.matches, "SF-2").status === "finished");
  assert.notEqual(s.tournament.status, "finished", "아직 결승 전");

  // B1 재현: 결승이 끝나기 "전" 대진표 목록(= 결승 미종료)을 필터 캐시에 심는다
  //   결승 CAS 쓰기(updateIf)가 캐시를 무효화한 "직후", 쓰기 전에 시작한 다른 틱의 읽기가
  //   낡은 목록을 캐시에 넣는 경합을 그대로 재현한다.
  const staleList = await admin.entities.BracketMatch.filter({ tournament_id: TID }, { limit: 300, force: true });
  base44._afterOnce("BracketMatch.updateIf", () => {
    base44._cacheInject("BracketMatch", { tournament_id: TID }, staleList.items);
    base44._cacheInject(
      "BracketMatch",
      { tournament_id: TID, stage_key: "FINAL" },
      staleList.items.filter((m) => m.stage_key === "FINAL"),
    );
  });

  const res = await reportMatchScoreFor(base44, { email: "system" }, {
    matchId: fin.id,
    scoresA: [60, 60],
    scoresB: [40, 40],
    winner: "a",
    reason: "봇 자동 경기",
    result: "NORMAL",
    decided_by: "auto",
  });
  assert.equal(res.skipped, undefined, "결승 CAS 적용");
  s = await snap(base44);
  assert.equal(s.tournament.champion, fin.team_a, "캐시가 낡아도 champion 이 기록된다");
  assert.equal(s.tournament.status, "finished", "status=finished");
  assert.equal(stageOf(s.stages, "FINAL").status, "CONFIRMED", "결승 단계 CONFIRMED");
});

/* ══════════════════════════════════════════════════════════════════════════
 * 2. B2 — 4강 2경기가 끝났는데 패자 진출 쓰기가 아직 안 들어온 상태에서
 *    스케줄러 틱이 돌아도 3·4위전을 VOID 로 닫지 않고 패자를 채워 정산한다.
 * ════════════════════════════════════════════════════════════════════════ */
test("[B2] 4강은 끝났고 3·4위전 슬롯이 비어 있는 경합 순간의 틱 — VOID 대신 4강 패자를 채워 3·4위전을 정상 정산한다", async () => {
  const base44 = makeBase44();
  const admin = base44.asServiceRole;
  await setupBracket(base44, "2v2", { instant: true });
  await tick(base44, 0); // 4강 방 개설
  await tick(base44, 15 * SEC); // 4강 정산 (3·4위전·결승 대진·방까지 정상 생성)
  let s = await snap(base44);

  const sf1 = byKey(s.matches, "SF-1");
  const sf2 = byKey(s.matches, "SF-2");
  const loser1 = sf1.winner === sf1.team_a ? sf1.team_b : sf1.team_a;
  const loser2 = sf2.winner === sf2.team_a ? sf2.team_b : sf2.team_a;

  // 경합 순간 재현: 4강 두 경기는 finished·winner 기록, 그러나 3·4위전 패자 진출 쓰기는 아직 반영 전
  const thirdId = byKey(s.matches, "SF3-1").id;
  await admin.entities.BracketMatch.update(thirdId, {
    team_a: "",
    team_b: "",
    players_a: [],
    players_b: [],
    status: "pending",
    room_id: "",
    room_code: "",
    winner: "",
    team_score_a: 0,
    team_score_b: 0,
    status: "pending",
  });

  // 이 틱이 예전에는 3·4위전을 "VOID · 4강 패자 없음"으로 닫았다.
  await tick(base44, 30 * SEC);
  // 정산에 한 틱 더 필요할 수 있다(방 개설 → 다음 틱 봇 정산).
  s = await snap(base44);
  if (byKey(s.matches, "SF3-1").status !== "finished") {
    await tick(base44, 45 * SEC);
    s = await snap(base44);
  }
  const third = byKey(s.matches, "SF3-1");
  assert.notEqual(third.status, "void", "경합 속에서도 3·4위전을 VOID 로 닫지 않는다");
  assert.equal(third.team_a, loser1, "SF-1 패자가 3·4위전 A 슬롯에 들어간다");
  assert.equal(third.team_b, loser2, "SF-2 패자가 3·4위전 B 슬롯에 들어간다");
  assert.equal(third.status, "finished", "봇끼리 3·4위전은 정상 정산");
  assert.equal(third.result, BOT_MATCH_RESULT);
  assert.ok(third.winner === loser1 || third.winner === loser2);
  const thirdRoom = roomOfMatch(s.rooms, third);
  assert.ok(thirdRoom && thirdRoom.status === "finished", "3·4위전 경기방도 finished");
});

test("[B2] 4강 두 경기가 모두 무효(진출자 없음)면 3·4위전은 기존대로 VOID 로 정리한다", async () => {
  const base44 = makeBase44();
  const admin = base44.asServiceRole;
  await setupBracket(base44, "1v1", { instant: true });
  let s = await snap(base44);
  await admin.entities.BracketMatch.update(byKey(s.matches, "SF-1").id, { status: "void", result: "VOID", winner: "" });
  await admin.entities.BracketMatch.update(byKey(s.matches, "SF-2").id, { status: "void", result: "VOID", winner: "" });
  await tick(base44, 15 * SEC);
  s = await snap(base44);
  assert.equal(byKey(s.matches, "SF3-1").status, "void", "두 4강 모두 무효 → 3·4위전 성립 안 함(VOID 유지)");
  assert.equal(byKey(s.matches, "SF3-1").result, "VOID");
});

/* ══════════════════════════════════════════════════════════════════════════
 * 3. B3 — 경기 확정 시 MatchRoom 동기화·match.confirm 감사로그·우승 기록이
 *    일시적 오류와 방 연결 누락(room_id 빈값)에도 반드시 남는다.
 * ════════════════════════════════════════════════════════════════════════ */
test("[B3] 단계 정산 중 일시 오류가 나도 MatchRoom finished·점수·match.confirm 감사로그·우승 기록이 남는다", async () => {
  const base44 = makeBase44();
  await setupBracket(base44, "2v2", { instant: true });
  await tick(base44, 0); // 4강 방 개설
  await tick(base44, 15 * SEC); // 4강 정산 → 3·4위전 · 결승 방 개설
  let s = await snap(base44);
  const fin = byKey(s.matches, "FINAL-1");
  assert.ok(fin.team_a && fin.team_b, "결승 대진 확정");

  // settleRound 안 ensureStages 의 단계 목록 읽기가 한 번 실패(느린 망 타임아웃 흉내)
  base44._failOnce("TournamentStage.filter");
  const res = await reportMatchScoreFor(base44, { email: "system" }, {
    matchId: fin.id,
    scoresA: [60, 60],
    scoresB: [40, 40],
    winner: "a",
    reason: "봇 자동 경기",
    result: "NORMAL",
    decided_by: "auto",
  });
  assert.equal(res.skipped, undefined, "경기 확정은 성공해야 한다(정산 오류가 확정을 되돌리지 않는다)");

  s = await snap(base44);
  const m = byKey(s.matches, "FINAL-1");
  assert.equal(m.status, "finished");
  const room = roomOfMatch(s.rooms, m);
  assert.equal(room.status, "finished", "MatchRoom 상태 finished");
  assert.equal(room.red_score + room.blue_score, 200, "MatchRoom 점수 = 대진표 점수(120:80)");
  assert.ok(["red", "blue"].includes(room.winner), "MatchRoom winner 기록");
  const confirms = s.audits.filter((a) => a.action === "match.confirm" && String(a.target || "").includes("FINAL-1"));
  assert.equal(confirms.length, 1, "정산이 실패해도 match.confirm 감사로그가 남는다");
  assert.equal(s.tournament.champion, m.team_a, "정산이 실패해도 우승·종료는 기록된다");
  assert.equal(s.tournament.status, "finished");
});

test("[B3] 대진표에 방 연결(room_id·room_code)이 비어 있던 경기도 방을 찾아 MatchRoom 을 finished·점수로 맞추고 연결을 복구한다", async () => {
  const base44 = makeBase44();
  const admin = base44.asServiceRole;
  await setupBracket(base44, "1v1", { instant: true });
  await tick(base44, 0); // 4강 방 개설
  await tick(base44, 15 * SEC); // 4강 정산 → 3·4위전 · 결승 방 개설
  let s = await snap(base44);
  const fin = byKey(s.matches, "FINAL-1");
  const finRoom = roomOfMatch(s.rooms, fin);
  assert.ok(fin?.room_id && finRoom, "결승 방이 미리 열려 있다");

  // B3 재현: 결승 경기 행에서 방 연결만 사라진 상태(방 문서는 waiting 0:0 으로 존재)
  await admin.entities.BracketMatch.update(fin.id, { room_id: "", room_code: "" });

  const res = await reportMatchScoreFor(base44, { email: "system" }, {
    matchId: fin.id,
    scoresA: [55],
    scoresB: [70],
    winner: "b",
    reason: "봇 자동 경기",
    result: "NORMAL",
    decided_by: "auto",
  });
  assert.equal(res.skipped, undefined);
  s = await snap(base44);
  const roomAfter = s.rooms.find((r) => r.id === finRoom.id);
  assert.equal(roomAfter.status, "finished", "room_id 가 비어 있어도 bracket_match_id 로 찾아 MatchRoom finished");
  assert.equal(roomAfter.red_score + roomAfter.blue_score, 125, "MatchRoom 점수 = 55:70");
  assert.equal(roomAfter.winner, "blue", "MatchRoom 승자 = blue(70점)");
  const finAfter = byKey(s.matches, "FINAL-1");
  assert.equal(finAfter.room_id, finRoom.id, "대진표에 방 연결 복구");
  assert.equal(s.tournament.champion, fin.team_b, "우승 기록");
  assert.equal(s.tournament.status, "finished");
  assert.equal(s.audits.filter((a) => a.action === "match.confirm" && String(a.target || "").includes("FINAL-1")).length, 1);
});

test("[B3] MatchRoom 갱신이 한 번 실패해도 재시도로 finished·점수를 맞춘다", async () => {
  const base44 = makeBase44();
  await setupBracket(base44, "1v1", { instant: true });
  await tick(base44, 0);
  let s = await snap(base44);
  const sf2 = byKey(s.matches, "SF-2");
  base44._failOnce("MatchRoom.update");
  await reportMatchScoreFor(base44, { email: "system" }, {
    matchId: sf2.id,
    scoresA: [30],
    scoresB: [90],
    winner: "b",
    reason: "봇 자동 경기",
    result: "NORMAL",
    decided_by: "auto",
  });
  s = await snap(base44);
  const room = roomOfMatch(s.rooms, byKey(s.matches, "SF-2"));
  assert.equal(room.status, "finished", "1회 실패 후 재시도로 MatchRoom finished");
  assert.equal(room.red_score + room.blue_score, 120, "점수 30:90 반영");
});

/* ══════════════════════════════════════════════════════════════════════════
 * 4. B4 — 관리자 [삭제](deleteTournamentFor) 가 하위 데이터를 하나도 남기지 않는다
 * ════════════════════════════════════════════════════════════════════════ */
test("[B4] 관리자 [삭제] — 대회·대진표·단계·참가·팀등록·예약·경기방·점수·감사로그·자동공지를 모두 지우고 잔존 0건", async () => {
  const base44 = makeBase44();
  const admin = base44.asServiceRole;
  await setupBracket(base44, "1v1", { instant: true });
  await tick(base44, 0);
  await tick(base44, 15 * SEC);
  let s = await snap(base44);
  // 대회가 자동 생성한 공지 2건 + 다른 대회 공지 1건(남아야 함)
  await admin.entities.Announcement.create({
    title: "[대회 공지] [QA-DELETE] 1v1 B1~B4 회귀 테스트 참가 신청 시작",
    body: "…",
    category: "tournament",
  });
  await admin.entities.Announcement.create({
    title: "[대회 확정] [QA-DELETE] 1v1 B1~B4 회귀 테스트 본선 4팀 발표",
    body: "…",
    category: "tournament",
  });
  const otherAnn = await admin.entities.Announcement.create({
    title: "[대회 공지] 12/19 본 대회 참가 신청 시작",
    body: "…",
    category: "tournament",
  });
  const myAnns = (await admin.entities.Announcement.list({ limit: 50 })).items.filter((a) =>
    String(a.title || "").includes("[QA-DELETE] 1v1 B1~B4 회귀 테스트"),
  );
  await admin.entities.AnnouncementRead.create({ email: "x@test.app", announcement_id: myAnns[0].id });
  // 참가·팀등록·예약
  await admin.entities.TournamentEntry.create({ tournament_id: TID, email: "a@test.app", team_label: "QA봇A", status: "APPROVED" });
  await admin.entities.TeamRegistration.create({ tournament_id: TID, team_name: "QA봇A", code: "123456" });
  await admin.entities.TournamentReservation.create({ tournament_id: TID, email: "a@test.app", stage_key: "QUALIFIER" });
  // 점수(방 id 기준 1건 + tournament_id 만 있는 1건)
  const room = s.rooms[0];
  await admin.entities.GameScore.setMerge("gs_test_room_only", { room_id: room.id, tournament_id: TID, score: 10 });
  await admin.entities.GameScore.setMerge("gs_test_tid_only", { room_id: "ghost", tournament_id: TID, score: 20 });

  const before = {
    BracketMatch: (await admin.entities.BracketMatch.count({ tournament_id: TID })),
    MatchRoom: (await admin.entities.MatchRoom.count({ tournament_id: TID })),
    TournamentStage: (await admin.entities.TournamentStage.count({ tournament_id: TID })),
    TournamentEntry: (await admin.entities.TournamentEntry.count({ tournament_id: TID })),
    TeamRegistration: (await admin.entities.TeamRegistration.count({ tournament_id: TID })),
    TournamentReservation: (await admin.entities.TournamentReservation.count({ tournament_id: TID })),
    GameScore: (await admin.entities.GameScore.count({ tournament_id: TID })),
    AuditLog: (await admin.entities.AuditLog.count({ tournament_id: TID })),
  };
  for (const [name, n] of Object.entries(before)) {
    if (name === "TeamRegistration" || name === "TournamentEntry" || name === "TournamentReservation" || name === "GameScore") {
      assert.ok(n >= 1, `${name} 시드`);
    } else {
      assert.ok(n >= 1, `${name} 있어야 삭제 검증 의미`);
    }
  }

  const result = await deleteTournamentFor(base44, TID, { email: "admin@battlelingo.app" });
  assert.equal(result.deleted, TID);

  // 잔존 0 검증
  for (const col of [
    "BracketMatch",
    "MatchRoom",
    "TournamentStage",
    "TournamentEntry",
    "TeamRegistration",
    "TournamentReservation",
    "GameScore",
    "AuditLog",
  ]) {
    const left = await admin.entities[col].filter({ tournament_id: TID }, { force: true });
    assert.equal(left.items.length, 0, `${col} 잔존 0건`);
  }
  const tLeft = (await admin.entities.Tournament.list({ limit: 50 })).items.filter((t) => t.id === TID);
  assert.equal(tLeft.length, 0, "Tournament 문서 삭제");

  const annsLeft = (await admin.entities.Announcement.list({ limit: 50 })).items;
  assert.equal(
    annsLeft.filter((a) => String(a.title || "").includes("[QA-DELETE] 1v1 B1~B4 회귀 테스트")).length,
    0,
    "이 대회가 자동 생성한 공지 잔존 0건",
  );
  assert.ok(annsLeft.some((a) => a.id === otherAnn.id), "다른 대회 공지는 남는다");
  const readLeft = (await admin.entities.AnnouncementRead.list({ limit: 50 })).items;
  assert.equal(readLeft.filter((r) => r.announcement_id === myAnns[0].id).length, 0, "공지 읽음 기록 정리");

  // 삭제 사실은 대회에 매이지 않는 감사로그로 남는다
  const purgeLogs = (await admin.entities.AuditLog.list({ limit: 50 })).items.filter((a) => a.action === "tournament.purge");
  assert.equal(purgeLogs.length, 1, "tournament.purge 감사로그 1건");
});

test("[B4] purgeTournamentFor 직접 호출도 같은 완전 삭제를 한다(잔존 0건)", async () => {
  const base44 = makeBase44();
  const admin = base44.asServiceRole;
  await setupBracket(base44, "2v2", { instant: true });
  await tick(base44, 0);
  await tick(base44, 15 * SEC);
  await purgeTournamentFor(base44, { email: "admin@battlelingo.app" }, TID);
  for (const col of ["BracketMatch", "MatchRoom", "TournamentStage", "GameScore", "AuditLog"]) {
    const left = await admin.entities[col].filter({ tournament_id: TID }, { force: true });
    assert.equal(left.items.length, 0, `${col} 잔존 0건`);
  }
});

test("[B4] 삭제 도중 다른 틱이 단계 행을 다시 만들어도 — 잔존 스위프로 0건까지 정리한다", async () => {
  const base44 = makeBase44();
  const admin = base44.asServiceRole;
  await setupBracket(base44, "1v1", { instant: true });
  await tick(base44, 0);
  // 삭제 도중(스테이지 deleteMany 직후) 다른 탭의 스케줄러 틱이 ensureStages 로 4행을 다시 만드는 상황
  base44._afterOnce("TournamentStage.deleteMany", () => {
    for (const [key, order, status] of [
      ["ENTRY", 1, "OPEN"],
      ["QUALIFIER", 2, "LOCKED"],
      ["SF", 10, "LOCKED"],
      ["FINAL", 11, "LOCKED"],
    ]) {
      admin.entities.TournamentStage.create({ tournament_id: TID, key, order, status });
    }
  });
  const res = await purgeTournamentFor(base44, { email: "admin@battlelingo.app" }, TID);
  assert.ok(res.sweep >= 2, "스위프 2회 이상(다시 생긴 단계를 한 번 더 지움)");
  const left = await admin.entities.TournamentStage.filter({ tournament_id: TID }, { force: true });
  assert.equal(left.items.length, 0, "다시 생긴 단계 행도 잔존 0건");
  const tLeft = (await admin.entities.Tournament.list({ limit: 50 })).items.filter((t) => t.id === TID);
  assert.equal(tLeft.length, 0, "대회 문서도 있다가 삭제됨");
});

test("[B3·방] 방 연결(room_id) 쓰기가 일시 실패해도 재시도로 연결하고, 끝내 실패하면 만든 경기방을 지워 고아 방을 남기지 않는다", async () => {
  const base44 = makeBase44();
  const admin = base44.asServiceRole;
  await setupBracket(base44, "1v1", { instant: true });
  let s = await snap(base44);
  const sf1 = byKey(s.matches, "SF-1");
  const tournament = await admin.entities.Tournament.get(TID);

  // 1) 연결 쓰기(두 번째 BracketMatch.updateIf)가 한 번 실패 → 재시도로 연결 성공
  base44._failNth("BracketMatch.updateIf", [2]);
  const opened = await openRoomAtomically(base44, tournament, sf1);
  assert.ok(opened?.room_id, "재시도로 방 연결 성공");
  s = await snap(base44);
  const linked = byKey(s.matches, "SF-1");
  assert.equal(linked.room_id, opened.room_id, "대진표에 room_id 연결");
  const sf1Rooms = s.rooms.filter((r) => r.bracket_match_id === sf1.id);
  assert.equal(sf1Rooms.length, 1, "SF-1 방은 정확히 1개");

  // 2) 연결 쓰기가 두 번 모두 실패 → 만든 고아 방을 지우고 오류
  const sf2 = byKey(s.matches, "SF-2");
  base44._failNth("BracketMatch.updateIf", [2, 3]);
  await assert.rejects(() => openRoomAtomically(base44, tournament, sf2), /방 연결을 저장하지 못했습니다/);
  s = await snap(base44);
  const sf2Rooms = s.rooms.filter((r) => r.bracket_match_id === sf2.id);
  assert.equal(sf2Rooms.length, 0, "연결 실패 시 만든 방을 지워 고아 방 0개");
  const sf2After = byKey(s.matches, "SF-2");
  assert.equal(sf2After.room_id, "", "대진표 room_id 는 빈값 유지");
  assert.ok(!sf2After.room_opening_at, "room_opening_at 잠금 해제(재시도 가능)");
});

test("[B3·방] 같은 경기에 이전에 남은 고아 경기방(대기 0:0)은 다음 방 연결 때 정리된다", async () => {
  const base44 = makeBase44();
  const admin = base44.asServiceRole;
  await setupBracket(base44, "2v2", { instant: true });
  let s = await snap(base44);
  const sf1 = byKey(s.matches, "SF-1");
  const tournament = await admin.entities.Tournament.get(TID);

  // 1차: 방 A 연결 (정상)
  const roomA = await openRoomAtomically(base44, tournament, sf1);
  assert.ok(roomA?.room_id);
  // 탭이 끊겨 연결 전에 멈춘 이전 시도의 고아 방 B (대기 0:0) 가 같은 경기에 남아 있다
  const orphan = await admin.entities.MatchRoom.create({
    code: "ORPH01",
    status: "waiting",
    red_label: sf1.team_a,
    blue_label: sf1.team_b,
    red_score: 0,
    blue_score: 0,
    tournament_id: TID,
    bracket_match_id: sf1.id,
  });
  // 대진표의 방 연결이 사라진 상태에서 다시 열림 → 새 방 C 연결 + 고아 A·B 정리
  await admin.entities.BracketMatch.update(sf1.id, { room_id: "", room_code: "" });
  const roomC = await openRoomAtomically(base44, tournament, sf1);
  assert.ok(roomC?.room_id && roomC.room_id !== roomA.room_id, "새 방 연결");
  s = await snap(base44);
  const sf1Rooms = s.rooms.filter((r) => r.bracket_match_id === sf1.id);
  assert.equal(sf1Rooms.length, 1, "SF-1 방은 정확히 1개(고아 정리)");
  assert.equal(sf1Rooms[0].id, roomC.room_id, "연결된 방만 남는다");
  assert.ok(!s.rooms.some((r) => r.id === orphan.id), "고아 방 삭제됨");
});
