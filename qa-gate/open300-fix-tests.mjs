// 2026-12-25 — 1:1·300명 오픈 예선 → 16강 테스트를 위한 3가지 수리 회귀 테스트
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/open300-fix-tests.mjs
//
//  ① 오픈 챔피언십(pipeline "open")도 본선 라운드를 BracketMatch 결과에서 파생한다
//     (예전에는 open 을 제외해 16강이 끝나도 확정·다음 라운드 개설이 멈췄다).
//  ② auto_approve: true 대회는 이메일 인증 즉시 승인 + 예선 예약 1건 + 로스터 1줄이 붙는다.
//     플래그가 없는 일반 대회는 예전처럼 VERIFIED(관리자 승인 대기)로 남는다.
//  ③ localClient filter(query, { maxAge }) — 큰 명단을 짧은 시간 안에 다시 읽지 않는다.
import test from "node:test";
import assert from "node:assert/strict";

const localStore = new Map();
globalThis.localStorage = {
  getItem: (key) => (localStore.has(key) ? localStore.get(key) : null),
  setItem: (key, value) => localStore.set(key, String(value)),
  removeItem: (key) => localStore.delete(key),
};

const { stageStatusFromMatches, verifyEntryFor, stageGate } = await import("@/lib/tournament.server");

const OPEN_PLAN = ["ENTRY", "QUALIFIER", "TOP100", "TOP32", "GROUP", "R16", "QF", "SF", "FINAL"];
const stages = OPEN_PLAN.map((key) => ({
  key,
  status: ["QF", "SF", "FINAL"].includes(key) ? "LOCKED" : key === "R16" ? "IN_PROGRESS" : "CONFIRMED",
}));

test("① open 파이프라인: 16강 진행 중 → QF 는 잠김, 16강 확정 시 QF 가 열린다", () => {
  const r16 = [
    { match_key: "R16-1", stage_key: "R16", status: "finished", result: "NORMAL" },
    { match_key: "R16-2", stage_key: "R16", status: "scheduled" },
  ];
  const qf = [{ match_key: "QF-1", stage_key: "QF", status: "pending" }];
  const before = stageStatusFromMatches(OPEN_PLAN, stages, [...r16, ...qf]);
  assert.equal(before.get("R16"), "IN_PROGRESS");
  assert.equal(before.get("QF"), "LOCKED");
  assert.equal(before.get("ENTRY"), "CONFIRMED");
  assert.equal(before.get("QUALIFIER"), "CONFIRMED");

  const done = [
    { match_key: "R16-1", stage_key: "R16", status: "finished", result: "NORMAL" },
    { match_key: "R16-2", stage_key: "R16", status: "finished", result: "NORMAL" },
    ...qf,
  ];
  const after = stageStatusFromMatches(OPEN_PLAN, stages, done);
  assert.equal(after.get("R16"), "CONFIRMED");
  assert.equal(after.get("QF"), "IN_PROGRESS");
  assert.equal(after.get("SF"), "LOCKED");
});

test("①-b rolling: true 인 예선은 참가 신청(ENTRY)이 열려 있어도 잠기지 않는다", () => {
  const rows = [
    { key: "ENTRY", status: "OPEN" },
    { key: "QUALIFIER", status: "IN_PROGRESS", rolling: true },
    { key: "R16", status: "LOCKED" },
  ];
  const g = stageGate(rows, "QUALIFIER");
  assert.equal(g.locked, false);
  assert.equal(g.open, true);
  // rolling 표시가 없으면 기존처럼 잠금
  assert.equal(stageGate([{ key: "ENTRY", status: "OPEN" }, { key: "QUALIFIER", status: "IN_PROGRESS" }], "QUALIFIER").locked, true);
  // 앞 단계가 없는 R16 은 그대로 잠금
  assert.equal(stageGate(rows, "R16").locked, true);
});

test("② auto_approve 대회: 인증 즉시 APPROVED + 예선 예약 + 로스터 등록", async () => {
  const created = { reservations: [], audits: [] };
  const tournament = {
    id: "t-open",
    pipeline: "open",
    auto_approve: true,
    team_rosters: [{ label: "봇001", ko: "봇001", members: [{ name: "봇001", email: "bot1@bot.battlelingo.local", joined: true }] }],
  };
  const entry = { id: "e1", tournament_id: "t-open", email: "hana@example.com", nickname: "하나", status: "PENDING", verify_code: "123456" };
  let updatedTournament = null;
  const base44 = {
    asServiceRole: {
      entities: {
        TournamentEntry: {
          get: async () => entry,
          update: async (id, patch) => ({ ...entry, ...patch }),
        },
        Tournament: {
          get: async () => tournament,
          update: async (id, patch) => {
            updatedTournament = { id, ...patch };
            return updatedTournament;
          },
        },
        TournamentReservation: {
          filter: async () => ({ items: [] }),
          create: async (data) => {
            created.reservations.push(data);
            return data;
          },
        },
        AuditLog: { create: async (data) => created.audits.push(data) },
      },
    },
  };
  const updated = await verifyEntryFor(base44, { email: "hana@example.com", role: "user" }, { entryId: "e1", code: "123456" });
  assert.equal(updated.status, "APPROVED");
  assert.equal(updated.verified, true);
  assert.equal(created.reservations.length, 1);
  assert.equal(created.reservations[0].stage_key, "QUALIFIER");
  assert.equal(created.reservations[0].status, "RESERVED");
  assert.equal(updatedTournament.team_rosters.length, 2);
  assert.equal(updatedTournament.team_rosters[1].label, "하나");
  assert.equal(updatedTournament.team_rosters[1].members[0].email, "hana@example.com");
});

test("② 일반 대회(auto_approve 없음): 인증 후 VERIFIED 그대로 — 예약·로스터 변경 없음", async () => {
  const created = { reservations: [], audits: [] };
  const entry = { id: "e2", tournament_id: "t-normal", email: "minsu@example.com", nickname: "민수", status: "PENDING", verify_code: "654321" };
  let tournamentUpdated = 0;
  const base44 = {
    asServiceRole: {
      entities: {
        TournamentEntry: {
          get: async () => entry,
          update: async (id, patch) => ({ ...entry, ...patch }),
        },
        Tournament: {
          get: async () => ({ id: "t-normal", pipeline: "open", team_rosters: [] }),
          update: async () => {
            tournamentUpdated += 1;
            return null;
          },
        },
        TournamentReservation: {
          filter: async () => ({ items: [] }),
          create: async (data) => created.reservations.push(data),
        },
        AuditLog: { create: async (data) => created.audits.push(data) },
      },
    },
  };
  const updated = await verifyEntryFor(base44, { email: "minsu@example.com", role: "user" }, { entryId: "e2", code: "654321" });
  assert.equal(updated.status, "VERIFIED");
  assert.equal(created.reservations.length, 0);
  assert.equal(tournamentUpdated, 0);
});
