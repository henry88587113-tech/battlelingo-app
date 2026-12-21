// 2026-12-21 SF-1 양쪽 무효 부전승 전파 시뮬레이션.
// 실제 tournamentScheduler.server.js · tournament.server.js 코드를 인메모리 가짜
// base44(Firestore 대역)로 실행한다. 외부 DB·네트워크는 전혀 건드리지 않는다.
//
// 시나리오 A(오늘 밤 23:00 KST 6a3f4fad... 와 같은 16팀 대진):
//   R16-1 한국어 1팀 vs 한국어 2팀 → 한국어 1팀 승
//   R16-2..R16-8 봇끼리 0:0 무효(DOUBLE_FORFEIT)
//   → QF-1 부전승 → SF-1 부전승 → FINAL 부전승 → champion 한국어 1팀
// 시나리오 B(정상 16팀 실제 팀끼리): 라운드마다 정상 승부 → 우승자·3·4위전·방 개설 확인
// 시나리오 C(시작 전): 22:00 KST 스케줄러 틱이 아무것도 건드리지 않는지
// 시나리오 D(유예 5분): 23:01·23:02 KST 틱(유예 전)에는 무효·부전승이 나오지 않는지
import { bracketRowId, buildBracketRows, reportMatchScoreFor } from "@/lib/tournament.server";
import { runTournamentSchedulerFor } from "@/lib/tournamentScheduler.server";
import { setTestNow } from "@/lib/serverClock";

const TID_TONIGHT = "sim-tonight-sf1-16";
const TID_NORMAL = "sim-normal-16";

// 오늘 밤 실제 대회(6a3f4fad5c3768e896e869c0)와 같은 16팀 순서·시드
const TONIGHT_TEAMS = ["한국어 1팀", ...Array.from({ length: 14 }, (_, i) => `🤖 봇 ${i + 1}팀`), "한국어 2팀"];
const NORMAL_TEAMS = Array.from({ length: 16 }, (_, i) => `사람 ${i + 1}팀`);

const T = (hhmm) => Date.parse(`2026-12-21T${hhmm}:00.000Z`); // UTC — 14:00Z = 23:00 KST
const ROUND_TIMES = [T("14:00"), T("14:30"), T("15:00"), T("15:30")].map((v) => new Date(v).toISOString());
const STAGE_DEFS = [
  { key: "ENTRY", order: 1, status: "CONFIRMED", open_at: ROUND_TIMES[0], close_at: ROUND_TIMES[0] },
  { key: "QUALIFIER", order: 2, status: "CONFIRMED", open_at: ROUND_TIMES[0], close_at: ROUND_TIMES[0] },
  { key: "R16", order: 7, status: "IN_PROGRESS", open_at: ROUND_TIMES[0], close_at: ROUND_TIMES[1] },
  { key: "QF", order: 8, status: "LOCKED", open_at: ROUND_TIMES[1], close_at: ROUND_TIMES[2] },
  { key: "SF", order: 9, status: "LOCKED", open_at: ROUND_TIMES[2], close_at: ROUND_TIMES[3] },
  { key: "FINAL", order: 10, status: "LOCKED", open_at: ROUND_TIMES[3], close_at: "2026-12-21T16:00:00.000Z" },
];

/* ── 인메모리 base44 (Firestore 엔티티 대역) ─────────────────────────── */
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
        return doc ? clone(doc) : null;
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
      async updateIf(id, predicate, patch) {
        const doc = map.get(String(id));
        if (!doc || !predicate(clone(doc))) return { applied: false };
        Object.assign(doc, clone(patch));
        return { applied: true, ...clone(doc) };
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

function teamRosters(labels) {
  return labels.map((label, index) => ({
    label,
    members: [1, 2].map((n) => ({
      name: `${label} 선수${n}`,
      email: `team${index + 1}-p${n}@sim.local`,
    })),
  }));
}

async function seedTournament(base44, { id, labels }) {
  const admin = base44.asServiceRole;
  const rosters = teamRosters(labels);
  const tournament = await admin.entities.Tournament.create({
    id,
    name: "시뮬레이션 16팀 대회",
    status: "live",
    size: 16,
    mode: "2v2",
    pipeline: "team_bracket",
    language: "ko",
    format: "relay5",
    difficulty: "all",
    starts_at: ROUND_TIMES[0],
    ends_at: "2026-12-21T17:00:00.000Z",
    registration_close_at: ROUND_TIMES[0],
    skip_qualifier: true,
    teams: [...labels],
    team_rosters: rosters,
    bracket_ready: true,
    bracket_lock_at: "",
    champion: "",
    current_round: 1,
    walkover_grace_minutes: 5,
    created_date: "2026-12-21T01:42:29.377Z",
  });
  await admin.entities.TournamentStage.bulkCreate(
    STAGE_DEFS.map((stage) => ({ ...stage, tournament_id: id, note: "" })),
  );
  const teams = rosters.map((row) => ({ label: row.label, players: row.members.map((m) => m.name) }));
  const rows = buildBracketRows(tournament, teams, ROUND_TIMES).map((row) => ({
    ...row,
    id: bracketRowId(id, row.match_key),
  }));
  await admin.entities.BracketMatch.bulkCreate(rows);
  return tournament;
}

const snap = async (base44, tid) => {
  const admin = base44.asServiceRole;
  const matches = (
    await admin.entities.BracketMatch.filter({ tournament_id: tid }, { limit: 500 })
  ).items.sort((a, b) => String(a.match_key).localeCompare(String(b.match_key)));
  const stages = (
    await admin.entities.TournamentStage.filter({ tournament_id: tid }, { limit: 100 })
  ).items.sort((a, b) => Number(a.order) - Number(b.order));
  const tournament = await admin.entities.Tournament.get(tid);
  return { matches, stages, tournament };
};

const byKey = (matches, key) => matches.find((row) => row.match_key === key);
const isSettled = (row) => ["finished", "void", "bye"].includes(String(row.status || ""));

/* ── 테스트 프레임워크 ─────────────────────────────────────────────────── */
function createChecker(name) {
  const failures = [];
  const checks = [];
  const ok = (label, condition, detail = "") => {
    checks.push({ label, pass: Boolean(condition), detail });
    if (!condition) failures.push(`${label}${detail ? ` — ${detail}` : ""}`);
  };
  const eq = (label, actual, expected) =>
    ok(label, JSON.stringify(actual) === JSON.stringify(expected), `actual=${JSON.stringify(actual)} expected=${JSON.stringify(expected)}`);
  return { name, ok, eq, checks, failures };
}

/* ── 시나리오 A: 오늘 밤과 똑같은 2사람 + 14봇, 4틱에 걸친 실제 스케줄러 흐름 ── */
async function scenarioTonight() {
  const c = createChecker("A. 오늘 밤 시나리오(한국어 1·2팀 + 봇 14팀) — 실제 스케줄러 4틱");
  const base44 = makeBase44();
  const admin = base44.asServiceRole;
  await seedTournament(base44, { id: TID_TONIGHT, labels: TONIGHT_TEAMS });

  let snapNow = await snap(base44, TID_TONIGHT);
  // 방금 시드한 대진이 오늘 밤 실제 대진과 같은지 먼저 확인
  c.eq("시드 R16-1 = 한국어 1팀 vs 한국어 2팀", [byKey(snapNow.matches, "R16-1").team_a, byKey(snapNow.matches, "R16-1").team_b], ["한국어 1팀", "한국어 2팀"]);
  c.eq("R16-2 = 🤖 봇 1팀 vs 🤖 봇 14팀", [byKey(snapNow.matches, "R16-2").team_a, byKey(snapNow.matches, "R16-2").team_b], ["🤖 봇 1팀", "🤖 봇 14팀"]);
  c.eq("R16-8 → QF-1:b", [byKey(snapNow.matches, "R16-8").next_match_key, byKey(snapNow.matches, "R16-8").next_slot], ["QF-1", "b"]);
  c.eq("총 경기 수 16 · 고유 키 16", [snapNow.matches.length, new Set(snapNow.matches.map((r) => r.match_key)).size], [16, 16]);

  // ── 틱 1 (23:06 KST): 예정 10분 전 창이 지나 R16 8경기 방이 열린다.
  setTestNow(T("14:06"));
  const tick1 = await runTournamentSchedulerFor(base44, { email: "system" }, TID_TONIGHT);
  snapNow = await snap(base44, TID_TONIGHT);
  c.eq("틱1 · R16 방 8개 개설", [tick1.opened, tick1.noShow, tick1.bye, tick1.void], [8, 0, 0, 0]);
  c.ok("틱1 · R16 8경기 모두 room_code 있음", snapNow.matches.filter((r) => r.stage_key === "R16").every((r) => r.room_code && r.room_id));
  c.ok("틱1 · 아직 아무 경기도 안 끝남", snapNow.matches.every((r) => !isSettled(r)));
  c.eq("틱1 · 대회 진행 중(champion 없음)", [snapNow.tournament.status, snapNow.tournament.champion], ["live", ""]);

  // ── 틱 1 도중: R16-1 사람끼리 경기 종료 (한국어 1팀 승)
  await reportMatchScoreFor(base44, { email: "player" }, {
    matchId: byKey(snapNow.matches, "R16-1").id,
    scoresA: [50, 40, 30, 20, 10],
    scoresB: [20, 10, 5, 0, 0],
    winner: "a",
    reason: "경기 자동 확정",
    result: "WIN",
    decided_by: "auto",
  });
  snapNow = await snap(base44, TID_TONIGHT);
  c.eq("R16-1 종료 · 한국어 1팀 → QF-1:a 진출", [byKey(snapNow.matches, "R16-1").status, byKey(snapNow.matches, "R16-1").winner, byKey(snapNow.matches, "QF-1").team_a], ["finished", "한국어 1팀", "한국어 1팀"]);

  // ── 틱 2 (23:07 KST): 봇끼리 7경기 0:0 판정 1회차(연속 2틱 규칙) — 아직 void 아님
  setTestNow(T("14:07"));
  const tick2 = await runTournamentSchedulerFor(base44, { email: "system" }, TID_TONIGHT);
  snapNow = await snap(base44, TID_TONIGHT);
  c.eq("틱2 · 첫 판정 저장만(noShow 0, bye 0, void 0)", [tick2.noShow, tick2.bye, tick2.void], [0, 0, 0]);
  c.ok("틱2 · 봇 R16 7경기 모두 walkover_verdict=BOTH_OUT · 아직 scheduled", snapNow.matches.filter((r) => /^R16-([2-8])$/.test(r.match_key)).every((r) => r.walkover_verdict === "BOTH_OUT" && r.status === "ready"));

  // ── 틱 3 (23:08 KST): 봇끼리 7경기 0:0 무효 확정
  setTestNow(T("14:08"));
  const tick3 = await runTournamentSchedulerFor(base44, { email: "system" }, TID_TONIGHT);
  snapNow = await snap(base44, TID_TONIGHT);
  c.eq("틱3 · 봇 R16 7경기 무효 확정", tick3.noShow, 7);
  c.ok("틱3 · R16-2..8 모두 void · result DOUBLE_FORFEIT · winner 빈값", snapNow.matches.filter((r) => /^R16-([2-8])$/.test(r.match_key)).every((r) => r.status === "void" && r.result === "DOUBLE_FORFEIT" && !r.winner));
  c.eq("틱3 · R16 단계 CONFIRMED · QF IN_PROGRESS", [snapNow.stages.find((s) => s.key === "R16").status, snapNow.stages.find((s) => s.key === "QF").status], ["CONFIRMED", "IN_PROGRESS"]);

  // ── 틱 4 (23:09 KST): 양쪽 무효·부전승 전파 — 이 틱 한 번에 결승·우승까지
  setTestNow(T("14:09"));
  const tick4 = await runTournamentSchedulerFor(base44, { email: "system" }, TID_TONIGHT);
  snapNow = await snap(base44, TID_TONIGHT);
  const m = (key) => byKey(snapNow.matches, key);

  c.eq("틱4 · 전파 부전승 3 (QF-1·SF-1·FINAL-1)", tick4.bye, 3);
  c.eq("틱4 · 전파 무효 5 (QF-2·QF-3·QF-4·SF-2·SF3-1)", tick4.void, 5);

  c.eq("QF-1 부전승 → 한국어 1팀", [m("QF-1").status, m("QF-1").result, m("QF-1").winner, m("QF-1").team_a, m("QF-1").team_b], ["finished", "BYE", "한국어 1팀", "한국어 1팀", ""]);
  c.ok("QF-2·QF-3·QF-4 양쪽 피더 무효 → 무효 전파", ["QF-2", "QF-3", "QF-4"].every((k) => m(k).status === "void" && m(k).result === "VOID" && m(k).winner === "" && m(k).team_a === "" && m(k).team_b === ""));
  c.eq("SF-1 부전승 → 한국어 1팀", [m("SF-1").status, m("SF-1").result, m("SF-1").winner, m("SF-1").team_a, m("SF-1").team_b], ["finished", "BYE", "한국어 1팀", "한국어 1팀", ""]);
  c.ok("SF-2 양쪽 피더 무효 → 무효 전파", m("SF-2").status === "void" && m("SF-2").result === "VOID" && m("SF-2").winner === "");
  c.ok("SF3-1(3·4위전) 패자 없음 → 무효 정리(영원한 pending 없음)", m("SF3-1").status === "void" && m("SF3-1").result === "VOID");
  c.eq("FINAL-1 부전승 → 한국어 1팀 우승", [m("FINAL-1").status, m("FINAL-1").result, m("FINAL-1").winner, m("FINAL-1").team_a, m("FINAL-1").team_b], ["finished", "BYE", "한국어 1팀", "한국어 1팀", ""]);

  c.eq("champion === 한국어 1팀", snapNow.tournament.champion, "한국어 1팀");
  c.eq("대회 status === finished (finalize)", snapNow.tournament.status, "finished");
  c.eq("pending 등 미종결 경기 0", snapNow.matches.filter((row) => !isSettled(row)).map((row) => row.match_key), []);
  c.eq("중복 브래킷 0 (16경기 · 고유 키 16 · 고유 id 16)", [snapNow.matches.length, new Set(snapNow.matches.map((r) => r.match_key)).size, new Set(snapNow.matches.map((r) => r.id)).size], [16, 16, 16]);
  c.eq("모든 단계 CONFIRMED", snapNow.stages.map((s) => `${s.key}:${s.status}`), ["ENTRY:CONFIRMED", "QUALIFIER:CONFIRMED", "R16:CONFIRMED", "QF:CONFIRMED", "SF:CONFIRMED", "FINAL:CONFIRMED"]);
  c.ok("부전승·무효 경기에는 새 방이 열리지 않았다", ["QF-1", "QF-2", "QF-3", "QF-4", "SF-1", "SF-2", "SF3-1", "FINAL-1"].every((k) => !m(k).room_id && !m(k).room_code));

  // ── 틱 5: 더 돌려도 아무 변화 없음(멱등)
  setTestNow(T("14:10"));
  const tick5 = await runTournamentSchedulerFor(base44, { email: "system" }, TID_TONIGHT);
  c.eq("틱5(추가 틱) · 멱등 — bye 0 · void 0 · opened 0", [tick5.bye, tick5.void, tick5.opened], [0, 0, 0]);

  return { checker: c, finalMatches: snapNow.matches.map((r) => ({ key: r.match_key, status: r.status, result: r.result, winner: r.winner, a: r.team_a, b: r.team_b })), champion: snapNow.tournament.champion };
}

/* ── 시나리오 B: 정상 16팀 실제 팀끼리 전 라운드 — 회귀 0 확인 ─────────── */
async function scenarioNormal() {
  const c = createChecker("B. 정상 16팀 사람끼리 전 라운드(회귀 0)");
  const base44 = makeBase44();
  await seedTournament(base44, { id: TID_NORMAL, labels: NORMAL_TEAMS });
  let s = await snap(base44, TID_NORMAL);
  const idOf = (key) => byKey(s.matches, key).id;
  const play = async (key) => {
    s = await snap(base44, TID_NORMAL);
    const row = byKey(s.matches, key);
    c.ok(`${key} 경기 전 양 팀 채워짐`, Boolean(row.team_a && row.team_b), `a=${row.team_a} b=${row.team_b}`);
    await reportMatchScoreFor(base44, { email: "player" }, {
      matchId: row.id, scoresA: [10], scoresB: [5], winner: "a", result: "WIN", decided_by: "auto", reason: "경기 종료",
    });
  };
  setTestNow(T("14:06"));
  const openTick = await runTournamentSchedulerFor(base44, { email: "system" }, TID_NORMAL);
  c.eq("R16 방 8개 자동 개설(정상 흐름)", [openTick.opened, openTick.noShow, openTick.bye, openTick.void], [8, 0, 0, 0]);
  setTestNow(T("14:12"));
  for (let i = 1; i <= 8; i += 1) await play(`R16-${i}`);
  s = await snap(base44, TID_NORMAL);
  c.eq("R16 종료 → 8경기 finished · room_code 8개", [s.matches.filter((r) => r.stage_key === "R16" && r.status === "finished").length, s.matches.filter((r) => r.stage_key === "R16" && r.room_code).length], [8, 8]);
  c.eq("R16 종료 뒤 R16 CONFIRMED · QF IN_PROGRESS · QF 4방 자동 개설", [s.stages.find((x) => x.key === "R16").status, s.stages.find((x) => x.key === "QF").status, s.matches.filter((r) => r.stage_key === "QF" && r.room_code).length], ["CONFIRMED", "IN_PROGRESS", 4]);
  for (let i = 1; i <= 4; i += 1) await play(`QF-${i}`);
  s = await snap(base44, TID_NORMAL);
  c.eq("QF 종료 → QF CONFIRMED · SF 방 2개", [s.stages.find((x) => x.key === "QF").status, s.matches.filter((r) => r.stage_key === "SF" && r.match_key !== "SF3-1" && r.room_code).length], ["CONFIRMED", 2]);
  await play("SF-1");
  await play("SF-2");
  s = await snap(base44, TID_NORMAL);
  c.eq("4강 종료 → SF CONFIRMED · 결승 진출 2팀", [s.stages.find((x) => x.key === "SF").status, byKey(s.matches, "FINAL-1").team_a, byKey(s.matches, "FINAL-1").team_b], ["CONFIRMED", byKey(s.matches, "QF-1").winner, byKey(s.matches, "QF-2").winner]);
  c.ok("3·4위전 양 팀 = 4강 패자", Boolean(byKey(s.matches, "SF3-1").team_a && byKey(s.matches, "SF3-1").team_b));
  await play("SF3-1");
  await play("FINAL-1");
  s = await snap(base44, TID_NORMAL);
  const finalWinner = byKey(s.matches, "FINAL-1").winner;
  c.eq("FINAL 종료 → champion=결승 승자 · status finished", [s.tournament.champion, s.tournament.status], [finalWinner, "finished"]);
  c.eq("정상 대회 · void 0 · 미종결 0 · 중복 0", [s.matches.filter((r) => r.status === "void").length, s.matches.filter((r) => !isSettled(r)).length, new Set(s.matches.map((r) => r.match_key)).size], [0, 0, 16]);
  c.eq("3·4위전도 정상 finished", [byKey(s.matches, "SF3-1").status, byKey(s.matches, "SF3-1").result], ["finished", "WIN"]);
  c.ok("정상 경기 byes/void 전파 없음 · 모든 result WIN", s.matches.every((r) => r.result === "WIN" && r.decided_by === "auto"));

  // 스케줄러를 한 번 더 돌려도 아무것도 안 바뀐다
  const tick = await runTournamentSchedulerFor(base44, { email: "system" }, TID_NORMAL);
  c.eq("완료 뒤 스케줄러 틱 · bye 0 · void 0 · opened 0", [tick.bye, tick.void, tick.opened], [0, 0, 0]);
  return { checker: c, champion: finalWinner };
}

/* ── 시나리오 C: 시작 1시간 전(22:00 KST)에는 아무것도 건드리지 않는다 ── */
async function scenarioEarly() {
  const c = createChecker("C. 시작 전(22:00 KST) — 미리 건드리지 않음");
  const base44 = makeBase44();
  await seedTournament(base44, { id: TID_TONIGHT, labels: TONIGHT_TEAMS });
  const before = await snap(base44, TID_TONIGHT);
  setTestNow(T("13:00")); // 22:00 KST
  const tick = await runTournamentSchedulerFor(base44, { email: "system" }, TID_TONIGHT);
  const after = await snap(base44, TID_TONIGHT);
  c.eq("틱 · opened 0 · noShow 0 · bye 0 · void 0", [tick.opened, tick.noShow, tick.bye, tick.void], [0, 0, 0, 0]);
  c.eq("R16-1 슬롯 그대로(한국어 1팀 vs 한국어 2팀)", [byKey(after.matches, "R16-1").team_a, byKey(after.matches, "R16-1").team_b], ["한국어 1팀", "한국어 2팀"]);
  c.ok("모든 경기 상태·방 그대로 (아무 변화 없음)", JSON.stringify(after.matches) === JSON.stringify(before.matches));
  c.eq("champion 없음 · status live", [after.tournament.champion, after.tournament.status], ["", "live"]);
  return { checker: c };
}

/* ── 시나리오 D: 유예 5분(23:05 KST) 전에는 무효·부전승이 나오지 않는다 ── */
async function scenarioGrace() {
  const c = createChecker("D. 유예 5분 — 23:01·23:04 틱은 판정하지 않음");
  const base44 = makeBase44();
  await seedTournament(base44, { id: TID_TONIGHT, labels: TONIGHT_TEAMS });
  setTestNow(T("14:01")); // 23:01 KST — 예정 23:00 + 1분
  const tick1 = await runTournamentSchedulerFor(base44, { email: "system" }, TID_TONIGHT);
  let s = await snap(base44, TID_TONIGHT);
  c.eq("23:01 틱 · R16 8방 개설 · 판정 0", [tick1.opened, tick1.noShow, tick1.bye, tick1.void], [8, 0, 0, 0]);
  c.ok("23:01 · 모든 경기 미종결", s.matches.every((r) => !isSettled(r)));
  setTestNow(T("14:04")); // 23:04 KST — 유예(23:05) 1분 전
  const tick2 = await runTournamentSchedulerFor(base44, { email: "system" }, TID_TONIGHT);
  s = await snap(base44, TID_TONIGHT);
  c.eq("23:04 틱(유예 전) · opened 0 · noShow 0 · bye 0 · void 0", [tick2.opened, tick2.noShow, tick2.bye, tick2.void], [0, 0, 0, 0]);
  c.ok("23:04 · 모든 경기 미종결 · walkover_verdict 비어 있음", s.matches.every((r) => !isSettled(r) && !r.walkover_verdict));
  c.eq("champion 없음 · status live", [s.tournament.champion, s.tournament.status], ["", "live"]);
  return { checker: c };
}

export async function runAll() {
  const results = [];
  for (const fn of [scenarioTonight, scenarioNormal, scenarioEarly, scenarioGrace]) {
    try {
      results.push(await fn());
    } catch (error) {
      const c = createChecker(`${fn.name} (예외)`);
      c.ok("예외 없이 실행", false, error?.stack || String(error));
      results.push({ checker: c });
    }
  }
  const all = results.map((r) => r.checker);
  return {
    pass: all.every((c) => c.failures.length === 0),
    totalChecks: all.reduce((sum, c) => sum + c.checks.length, 0),
    failedChecks: all.reduce((sum, c) => sum + c.failures.length, 0),
    scenarios: results.map((r) => ({
      name: r.checker.name,
      pass: r.checker.failures.length === 0,
      checks: r.checker.checks.length,
      failures: r.checker.failures,
      ...(r.champion !== undefined ? { champion: r.champion } : {}),
      ...(r.finalMatches ? { finalMatches: r.finalMatches } : {}),
    })),
    details: all,
  };
}
