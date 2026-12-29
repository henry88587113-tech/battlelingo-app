// 2026-12-29 기존 FAIL 1건 — skip_qualifier(예선 건너뛰기) 대회에서 buildTeamGuide() 가
// '4 팀 예선' 단계·잠금 카드를 숨기는지 검사한다.
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/skip-qualifier-guide-tests.mjs
import test from "node:test";
import assert from "node:assert/strict";

const { buildTeamGuide } = await import("@/lib/tournament.server");

const stages = [
  { key: "ENTRY", status: "CONFIRMED", open_at: "2026-12-29T13:00:00.000Z", close_at: "2026-12-29T13:00:00.000Z" },
  { key: "QUALIFIER", status: "CONFIRMED", open_at: "2026-12-29T14:00:00.000Z", close_at: "2026-12-29T14:00:00.000Z" },
  { key: "R16", status: "IN_PROGRESS", open_at: "2026-12-29T14:00:00.000Z", close_at: "2026-12-29T14:30:00.000Z" },
  { key: "QF", status: "LOCKED", open_at: "2026-12-29T14:30:00.000Z", close_at: "2026-12-29T15:00:00.000Z" },
  { key: "SF", status: "LOCKED", open_at: "2026-12-29T15:00:00.000Z", close_at: "2026-12-29T15:30:00.000Z" },
  { key: "FINAL", status: "LOCKED", open_at: "2026-12-29T15:30:00.000Z", close_at: "2026-12-29T16:00:00.000Z" },
];

function tournamentOf(overrides = {}) {
  return {
    id: "640814394a96e72af5564cce",
    name: "[12/29 23:00 2:2 테스트] 한국어 16강",
    pipeline: "team_bracket",
    mode: "2v2",
    skip_qualifier: true,
    qualify_teams: 8,
    team_rosters: [
      { label: "한국어 2팀", members: [{ name: "Minaah", email: "minaah@test.battlelingo.app", joined: true }] },
      { label: "🤖 봇 13팀", members: [{ name: "봇13-a", email: "bot13-a@bot.battlelingo.local", joined: true }] },
    ],
    champion: "",
    ...overrides,
  };
}

const entry = { team_label: "한국어 2팀", status: "APPROVED" };
const matches = [{ match_key: "R16-2", team_a: "한국어 2팀", team_b: "🤖 봇 13팀", status: "live" }];

test("① skip_qualifier 대회 — '4 팀 예선'·'본선 진출' 단계 카드를 숨기고 바로 본선 단계로 안내한다", () => {
  const guide = buildTeamGuide({ stages, entry, matches, tournament: tournamentOf({ skip_qualifier: true }) });
  const keys = guide.steps.map((step) => step.key);
  const labels = guide.steps.map((step) => step.label);
  assert.ok(!keys.includes("qualifier"), "qualifier 단계 없음");
  assert.ok(!keys.includes("qualifier_result"), "qualifier_result 단계 없음");
  assert.ok(!labels.some((label) => label.includes("팀 예선")), "'팀 예선' 라벨 없음");
  assert.equal(guide.steps.length, 5, "팀 신청 · 팀원 합류 · 참가 확정 · 1라운드~4강 · 결승 (5단계)");
  assert.deepEqual(keys, ["team_apply", "team_join", "team_confirm", "knockout", "final"]);
  // 번호(1-based 카드 순서)가 당겨져 4번째 카드가 '1라운드~4강'
  assert.equal(guide.steps[3].label, "1라운드~4강");
  assert.equal(guide.steps[3].done, true, "본선 경기가 이미 진행 중");
  assert.equal(guide.currentKey, "final", "남은 단계는 결승");
  assert.equal(guide.mode, "team");
});

test("② skip_qualifier 대회 — 시작 전이면 현재 단계가 'knockout'(본선 1라운드)이고 예선 잠금으로 안내하지 않는다", () => {
  const guide = buildTeamGuide({
    stages,
    entry,
    matches: [{ match_key: "R16-2", team_a: "한국어 2팀", team_b: "🤖 봇 13팀", status: "ready" }],
    tournament: tournamentOf({ skip_qualifier: true }),
  });
  assert.equal(guide.currentKey, "knockout");
  assert.equal(guide.stageKey, "R16");
  assert.equal(guide.deadline, "2026-12-29T14:30:00.000Z", "본선 1라운드 마감 시각");
});

test("③ skip_qualifier 아닌 대회는 기존처럼 '팀 예선' 카드를 그대로 보여 준다", () => {
  const guide = buildTeamGuide({
    stages,
    entry,
    matches,
    tournament: tournamentOf({ skip_qualifier: false }),
  });
  const keys = guide.steps.map((step) => step.key);
  assert.ok(keys.includes("qualifier"), "일반 대회는 팀 예선 단계 유지");
  assert.ok(keys.includes("qualifier_result"));
  assert.ok(guide.steps.some((step) => step.label === "팀 예선"));
  assert.equal(guide.steps.length, 7);
  assert.equal(guide.currentKey, "final");
  assert.equal(guide.mode, "team");
});

test("④ skip_qualifier 대회에서 아직 팀 신청 전이어도 예선 카드 없이 팀 신청 → 합류 → 확정 → 본선 순서", () => {
  const guide = buildTeamGuide({
    stages,
    entry: null,
    matches: [],
    tournament: tournamentOf({ skip_qualifier: true, champion: "한국어 2팀" }),
  });
  assert.deepEqual(
    guide.steps.map((step) => step.key),
    ["team_apply", "team_join", "team_confirm", "knockout", "final"],
  );
  assert.equal(guide.currentKey, "team_apply");
  assert.ok(!guide.steps.some((step) => /예선/.test(step.label)), "예선 문구가 남지 않는다");
  assert.equal(guide.steps.at(-1).done, true, "우승 확정");
});
