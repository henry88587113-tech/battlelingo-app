// 2026-12-25 — 마이페이지 맨 위 "내 경기 바로 입장" 히어로 + 단계 불빛 막대 회귀 테스트
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/mypage-hero-tests.mjs
//
//  · 지금 단계 딱 하나만 불이 켜진다(1-glow 원칙) — 완료 ✅ · 나머지 회색.
//  · open: ① 신청 → ② 예선 → ③ 16강 → ④ 8강 → ⑤ 4강 → ⑥ 결승
//  · team_bracket: ① 신청 → ② 팀 합류 → ③ 16강 → …
//  · 케이스: 경기방 열림(큰 버튼) · 예선 시작(▶ 예선 바로 시작하기) · 예선 완료·대기 · 다음 라운드 진출 ·
//    4강 패자 3·4위전 · 본선 탈락 · 예선 탈락 · 우승 · 승인 대기 · 참가 안 함(null)
import test from "node:test";
import assert from "node:assert/strict";

const localStore = new Map();
globalThis.localStorage = {
  getItem: (key) => (localStore.has(key) ? localStore.get(key) : null),
  setItem: (key, value) => localStore.set(key, String(value)),
  removeItem: (key) => localStore.delete(key),
};

const { buildTournamentHero } = await import("@/lib/tournamentHero");
const { myTournamentHeroFor } = await import("@/lib/tournament.server");

const NOW = Date.parse("2026-12-25T05:13:00Z"); // 14:13 KST

const OPEN_STAGES = [
  { key: "ENTRY", status: "CONFIRMED", open_at: "2026-12-25T04:00:00Z", close_at: "2026-12-25T05:06:52Z" },
  { key: "QUALIFIER", status: "CONFIRMED", rolling: true, open_at: "2026-12-25T04:00:00Z", close_at: "2026-12-25T05:06:52Z" },
  { key: "TOP100", status: "CONFIRMED" },
  { key: "TOP32", status: "CONFIRMED" },
  { key: "GROUP", status: "CONFIRMED" },
  { key: "R16", status: "IN_PROGRESS", open_at: "2026-12-25T05:10:52Z", close_at: "2026-12-25T05:20:52Z" },
  { key: "QF", status: "LOCKED", open_at: "2026-12-25T05:20:52Z" },
  { key: "SF", status: "LOCKED", open_at: "2026-12-25T05:30:52Z" },
  { key: "FINAL", status: "LOCKED", open_at: "2026-12-25T05:40:52Z" },
];

function openTournament(extra = {}) {
  return {
    id: "t-open",
    name: "[12/25] 1:1 · 300명 예선 → 16강",
    pipeline: "open",
    mode: "1v1",
    status: "live",
    language: "ko",
    qualify_teams: 16,
    team_rosters: [
      { label: "봇001", ko: "봇001", members: [{ name: "봇001", email: "bot001@bot.battlelingo.local", joined: true }] },
      { label: "하나", ko: "하나", members: [{ name: "하나", email: "hana@example.com", joined: true }] },
    ],
    ...extra,
  };
}

function openEntry(extra = {}) {
  return { id: "e1", tournament_id: "t-open", email: "hana@example.com", nickname: "하나", status: "APPROVED", team_label: "", ...extra };
}

function baseStages(overrides = {}) {
  return OPEN_STAGES.map((stage) => ({ ...stage, ...(overrides[stage.key] || {}) }));
}

function match(extra = {}) {
  return {
    tournament_id: "t-open",
    match_key: "R16-2",
    stage_key: "R16",
    round: 1,
    round_label: "16강",
    team_a: "봇002",
    team_b: "하나",
    players_a: ["봇002"],
    players_b: ["하나"],
    team_score_a: 0,
    team_score_b: 0,
    winner: "",
    status: "ready",
    result: "",
    room_code: "",
    scheduled_at: "2026-12-25T05:10:52Z",
    ...extra,
  };
}

const oneGlow = (hero) => {
  const current = hero.steps.filter((step) => step.state === "current");
  assert.ok(current.length <= 1, `지금 단계는 1개 이하여야 한다: ${JSON.stringify(hero.steps)}`);
  assert.equal(hero.currentStepKey, current[0]?.key || "");
};

test("① 경기방이 열렸으면: 큰 버튼 [🎮 내 경기 바로 입장 →] 하나 + 16강만 금빛", () => {
  const hero = buildTournamentHero({
    email: "hana@example.com",
    tournament: openTournament(),
    entry: openEntry({ total_score: 210, rank: 9 }),
    stages: baseStages(),
    matches: [match({ room_code: "8xb5th", status: "ready" })],
    now: NOW,
  });
  assert.equal(hero.phase, "match");
  assert.deepEqual(
    hero.steps.map((step) => step.label),
    ["신청", "예선", "16강", "8강", "4강", "결승"],
  );
  assert.deepEqual(
    hero.steps.map((step) => step.state),
    ["done", "done", "current", "upcoming", "upcoming", "upcoming"],
  );
  assert.equal(hero.currentStepKey, "R16");
  assert.equal(hero.cta.label, "🎮 내 경기 바로 입장 →");
  assert.equal(hero.cta.to, "/rooms/$code");
  assert.deepEqual(hero.cta.params, { code: "8XB5TH" });
  assert.equal(hero.title, "16강 경기방이 열렸어요!");
  assert.match(hero.sub, /vs 봇002/);
  assert.match(hero.sub, /지금 입장 · 준비 눌러 주세요!/);
  oneGlow(hero);
});

test("①-b 경기 중(live) 이면 문구가 '지금 경기 중!' 로 바뀐다", () => {
  const hero = buildTournamentHero({
    email: "hana@example.com",
    tournament: openTournament(),
    entry: openEntry({ total_score: 210, rank: 9 }),
    stages: baseStages(),
    matches: [match({ room_code: "AAAAAA", status: "live" })],
    now: NOW,
  });
  assert.equal(hero.phase, "match");
  assert.match(hero.sub, /지금 경기 중!/);
});

test("② 예선 진행 중·응시 전: [▶ 예선 바로 시작하기] → 대회 화면 ?qualifier=1, 예선만 금빛", () => {
  const hero = buildTournamentHero({
    email: "hana@example.com",
    tournament: openTournament(),
    entry: openEntry(),
    stages: baseStages({
      ENTRY: { status: "OPEN" },
      QUALIFIER: { status: "IN_PROGRESS", rolling: true },
      R16: { status: "LOCKED" },
    }),
    matches: [],
    now: NOW,
  });
  assert.equal(hero.phase, "qualifier");
  assert.equal(hero.cta.label, "▶ 예선 바로 시작하기");
  assert.equal(hero.cta.to, "/tournaments/$tournamentId");
  assert.deepEqual(hero.cta.params, { tournamentId: "t-open" });
  assert.deepEqual(hero.cta.search, { qualifier: "1" });
  assert.deepEqual(
    hero.steps.map((step) => step.state),
    ["done", "current", "upcoming", "upcoming", "upcoming", "upcoming"],
  );
  assert.equal(hero.currentStepKey, "QUALIFIER");
  oneGlow(hero);
});

test("③ 예선 완료·대진표 전: [✅ 예선 완료 (210점 · 예상 #9위)] + 다음 라운드 대기(14:10), 16강 금빛", () => {
  const hero = buildTournamentHero({
    email: "hana@example.com",
    tournament: openTournament(),
    entry: openEntry({ total_score: 210, rank: 9 }),
    stages: baseStages({ R16: { status: "LOCKED" } }),
    matches: [],
    now: NOW,
  });
  assert.equal(hero.phase, "wait-bracket");
  assert.equal(hero.title, "✅ 예선 완료 (210점 · 예상 #9위)");
  assert.equal(hero.sub, "다음 라운드 대기 중 (14:10 시작)");
  assert.equal(hero.cta, null);
  assert.equal(hero.currentStepKey, "R16");
  assert.deepEqual(
    hero.steps.map((step) => step.state),
    ["done", "done", "current", "upcoming", "upcoming", "upcoming"],
  );
  assert.equal(hero.timing?.target, "2026-12-25T05:10:52Z");
  oneGlow(hero);
});

test("④ 16강 이기고 8강 대기: [✅ 16강 승리 (210 : 120) · 8강 14:20 시작], 16강 ✅·8강 금빛", () => {
  const hero = buildTournamentHero({
    email: "hana@example.com",
    tournament: openTournament(),
    entry: openEntry({ total_score: 210, rank: 9 }),
    stages: baseStages(),
    matches: [
      match({ match_key: "R16-2", status: "finished", winner: "하나", team_score_a: 120, team_score_b: 210 }),
      match({
        match_key: "QF-2",
        stage_key: "QF",
        round: 2,
        round_label: "8강",
        team_a: "하나",
        team_b: "봇005",
        players_a: ["하나"],
        players_b: ["봇005"],
        status: "scheduled",
        room_code: "",
        scheduled_at: "2026-12-25T05:20:52Z",
      }),
    ],
    now: NOW,
  });
  assert.equal(hero.phase, "next-round");
  assert.equal(hero.title, "✅ 16강 승리 (210 : 120) · 8강 14:20 시작");
  assert.equal(hero.cta, null);
  assert.equal(hero.currentStepKey, "QF");
  assert.deepEqual(
    hero.steps.map((step) => step.state),
    ["done", "done", "done", "current", "upcoming", "upcoming"],
  );
  oneGlow(hero);
});

test("⑤ 4강에서 졌어도 3·4위전이 있으면 '탈락'이 아니라 3·4위전 버튼이 뜬다", () => {
  const sfLoss = match({
    match_key: "SF-1",
    stage_key: "SF",
    round: 3,
    round_label: "4강",
    team_a: "하나",
    team_b: "봇009",
    players_a: ["하나"],
    players_b: ["봇009"],
    status: "finished",
    winner: "봇009",
    team_score_a: 90,
    team_score_b: 200,
  });
  const r16Done = match({ status: "finished", winner: "하나" });
  const qfDone = match({ match_key: "QF-2", stage_key: "QF", round: 2, round_label: "8강", status: "finished", winner: "하나" });

  const withRoom = buildTournamentHero({
    email: "hana@example.com",
    tournament: openTournament(),
    entry: openEntry({ total_score: 210, rank: 9 }),
    stages: baseStages({ SF: { status: "IN_PROGRESS" } }),
    matches: [
      r16Done,
      qfDone,
      sfLoss,
      match({
        match_key: "SF3-1",
        stage_key: "SF",
        round: 3,
        round_label: "3·4위전",
        team_a: "하나",
        team_b: "봇005",
        players_a: ["하나"],
        players_b: ["봇005"],
        status: "ready",
        room_code: "THIRD1",
        scheduled_at: "2026-12-25T05:30:52Z",
      }),
    ],
    now: NOW,
  });
  assert.equal(withRoom.phase, "match");
  assert.equal(withRoom.cta.label, "🎮 3·4위전 바로 입장 →");
  assert.deepEqual(withRoom.cta.params, { code: "THIRD1" });
  assert.deepEqual(
    withRoom.steps.map((step) => step.label),
    ["신청", "예선", "16강", "8강", "4강", "3·4위전", "결승"],
  );
  assert.equal(withRoom.steps.find((step) => step.key === "SF").state, "lost");
  assert.equal(withRoom.steps.find((step) => step.key === "SF3").state, "current");
  oneGlow(withRoom);

  // 방이 아직 안 열렸어도 탈락이 아니라 3·4위전 버튼(대회 화면 가기)이 뜬다.
  const noRoom = buildTournamentHero({
    email: "hana@example.com",
    tournament: openTournament(),
    entry: openEntry({ total_score: 210, rank: 9 }),
    stages: baseStages({ SF: { status: "IN_PROGRESS" } }),
    matches: [
      r16Done,
      qfDone,
      sfLoss,
      match({
        match_key: "SF3-1",
        stage_key: "SF",
        round: 3,
        round_label: "3·4위전",
        team_a: "하나",
        team_b: "",
        players_a: ["하나"],
        players_b: [],
        status: "pending",
        room_code: "",
        scheduled_at: "2026-12-25T05:30:52Z",
      }),
    ],
    now: NOW,
  });
  assert.equal(noRoom.phase, "third-place");
  assert.match(noRoom.title, /3·4위전/);
  assert.equal(noRoom.cta.label, "▶ 3·4위전 화면 가기");
  assert.equal(noRoom.cta.to, "/tournaments/$tournamentId");
  oneGlow(noRoom);

  // 3·4위전 줄이 아직 내 이름으로 안 채워졌어도 탈락 대신 3·4위전 대기.
  const pending = buildTournamentHero({
    email: "hana@example.com",
    tournament: openTournament(),
    entry: openEntry({ total_score: 210, rank: 9 }),
    stages: baseStages({ SF: { status: "IN_PROGRESS" } }),
    matches: [r16Done, qfDone, sfLoss, { tournament_id: "t-open", match_key: "SF3-1", stage_key: "SF", round: 3, round_label: "3·4위전", team_a: "", team_b: "", status: "pending", result: "" }],
    now: NOW,
  });
  assert.equal(pending.phase, "third-place");
  assert.equal(pending.cta.label, "▶ 3·4위전 화면 가기");
  assert.match(pending.title, /3·4위전/);
  oneGlow(pending);
});

test("⑥ 본선에서 지면: [{round}에서 아쉽게 탈락했습니다] + 점수 + 위로 문구 + 중계 보러 가기", () => {
  const hero = buildTournamentHero({
    email: "hana@example.com",
    tournament: openTournament(),
    entry: openEntry({ total_score: 210, rank: 9 }),
    stages: baseStages(),
    matches: [
      match({ status: "finished", winner: "봇002", team_score_a: 210, team_score_b: 100 }),
      { tournament_id: "t-open", match_key: "QF-2", stage_key: "QF", round: 2, round_label: "8강", team_a: "", team_b: "", status: "pending", result: "" },
    ],
    now: NOW,
  });
  assert.equal(hero.phase, "eliminated");
  assert.equal(hero.title, "16강에서 아쉽게 탈락했습니다");
  assert.match(hero.sub, /100 : 210/);
  assert.match(hero.sub, /수고하셨어요! 다음 대회에서 다시 만나요/);
  assert.equal(hero.cta, null);
  assert.equal(hero.secondary.to, "/broadcast");
  assert.deepEqual(hero.secondary.search, { channel: "tournament", tournament: "t-open" });
  assert.equal(hero.steps.find((step) => step.key === "R16").state, "lost");
  assert.equal(hero.steps.find((step) => step.key === "QF").state, "upcoming");
  assert.equal(hero.currentStepKey, "");
  oneGlow(hero);
});

test("⑥-b 예선에서 컷오프 밖이면: [아쉽게 예선에서 탈락했습니다] + 점수·순위, 신청✅ 예선✅ 나머지 회색", () => {
  const hero = buildTournamentHero({
    email: "hana@example.com",
    tournament: openTournament(),
    entry: openEntry({ total_score: 90, rank: 240 }),
    stages: baseStages(),
    matches: [],
    now: NOW,
  });
  assert.equal(hero.phase, "eliminated-qualifier");
  assert.equal(hero.title, "아쉽게 예선에서 탈락했습니다");
  assert.match(hero.sub, /예선 90점 · 240위/);
  assert.deepEqual(
    hero.steps.map((step) => step.state),
    ["done", "done", "upcoming", "upcoming", "upcoming", "upcoming"],
  );
  assert.equal(hero.currentStepKey, "");
  assert.equal(hero.secondary.to, "/broadcast");
  oneGlow(hero);

  // 순위가 없어도 본선 대진이 만들어졌는데 내 경기가 없으면 예선 탈락으로 안내한다.
  const byBracket = buildTournamentHero({
    email: "hana@example.com",
    tournament: openTournament(),
    entry: openEntry({ total_score: 90, rank: 0 }),
    stages: baseStages(),
    matches: [match({ team_a: "봇001", team_b: "봇002", players_a: ["봇001"], players_b: ["봇002"] })],
    now: NOW,
  });
  assert.equal(byBracket.phase, "eliminated-qualifier");
  oneGlow(byBracket);
});

test("⑦ 결승 승리: 우승 확정 · 모든 단계 완료 · 켜진 단계 없음", () => {
  const hero = buildTournamentHero({
    email: "hana@example.com",
    tournament: openTournament(),
    entry: openEntry({ total_score: 210, rank: 9 }),
    stages: baseStages({ FINAL: { status: "CONFIRMED" } }),
    matches: [
      match({ status: "finished", winner: "하나" }),
      match({ match_key: "QF-2", stage_key: "QF", round: 2, round_label: "8강", team_a: "하나", team_b: "봇005", players_a: ["하나"], players_b: ["봇005"], status: "finished", winner: "하나" }),
      match({ match_key: "SF-1", stage_key: "SF", round: 3, round_label: "4강", team_a: "하나", team_b: "봇009", players_a: ["하나"], players_b: ["봇009"], status: "finished", winner: "하나" }),
      match({ match_key: "FINAL-1", stage_key: "FINAL", round: 4, round_label: "결승", team_a: "하나", team_b: "봇003", players_a: ["하나"], players_b: ["봇003"], status: "finished", winner: "하나", team_score_a: 250, team_score_b: 180 }),
    ],
    now: NOW,
  });
  assert.equal(hero.phase, "champion");
  assert.equal(hero.title, "🏆 우승 확정!");
  assert.ok(hero.steps.every((step) => step.state === "done"));
  assert.equal(hero.currentStepKey, "");
  oneGlow(hero);
});

test("⑧ 승인 대기(PENDING): 신청 단계만 금빛 + [▶ 이메일 인증하기]", () => {
  const hero = buildTournamentHero({
    email: "hana@example.com",
    tournament: openTournament(),
    entry: openEntry({ status: "PENDING" }),
    stages: baseStages({ QUALIFIER: { status: "IN_PROGRESS" } }),
    matches: [],
    now: NOW,
  });
  assert.equal(hero.phase, "approval");
  assert.equal(hero.currentStepKey, "ENTRY");
  assert.equal(hero.cta.label, "▶ 이메일 인증하기");
  assert.equal(hero.cta.to, "/tournaments/$tournamentId");
  oneGlow(hero);
});

test("⑨ team_bracket: ① 신청 → ② 팀 합류 → ③ 16강 → …, 팀명·팀원 이름으로 내 경기를 찾는다", () => {
  const teamTournament = {
    id: "t-team",
    name: "3:3 팀 브래킷",
    pipeline: "team_bracket",
    mode: "3v3",
    size: 16,
    qualify_teams: 16,
    language: "ko",
    team_rosters: [
      {
        label: "드래곤",
        ko: "드래곤",
        members: [
          { name: "민수", email: "minsu@example.com", joined: true },
          { name: "지수", email: "jisu@example.com", joined: true },
          { name: "하나", email: "hana@example.com", joined: false },
        ],
      },
    ],
  };
  const teamStages = [
    { key: "ENTRY", status: "CONFIRMED" },
    { key: "QUALIFIER", status: "CONFIRMED" },
    { key: "R16", status: "LOCKED", open_at: "2026-12-25T05:10:52Z" },
    { key: "QF", status: "LOCKED" },
    { key: "SF", status: "LOCKED" },
    { key: "FINAL", status: "LOCKED" },
  ];
  const teamEntry = { email: "minsu@example.com", nickname: "민수", status: "APPROVED", team_label: "드래곤" };

  const joining = buildTournamentHero({
    email: "minsu@example.com",
    tournament: teamTournament,
    entry: teamEntry,
    stages: teamStages,
    matches: [],
    now: NOW,
  });
  assert.deepEqual(
    joining.steps.map((step) => step.label),
    ["신청", "팀 합류", "16강", "8강", "4강", "결승"],
  );
  assert.equal(joining.phase, "team-join");
  assert.equal(joining.currentStepKey, "TEAM");
  assert.equal(joining.cta.to, "/team-register");
  assert.equal(joining.cta.search.tournament, "t-team");
  oneGlow(joining);

  const teamRoom = buildTournamentHero({
    email: "minsu@example.com",
    tournament: {
      ...teamTournament,
      team_rosters: [
        {
          ...teamTournament.team_rosters[0],
          members: teamTournament.team_rosters[0].members.map((member) => ({ ...member, joined: true })),
        },
      ],
    },
    entry: teamEntry,
    stages: teamStages.map((stage) => (stage.key === "R16" ? { ...stage, status: "IN_PROGRESS" } : stage)),
    matches: [
      {
        tournament_id: "t-team",
        match_key: "R16-1",
        stage_key: "R16",
        round: 1,
        round_label: "16강",
        team_a: "드래곤",
        team_b: "불꽃",
        players_a: ["민수", "지수", "하나"],
        players_b: ["가", "나", "다"],
        status: "ready",
        room_code: "TEAM01",
        scheduled_at: "2026-12-25T05:10:52Z",
      },
    ],
    now: NOW,
  });
  assert.equal(teamRoom.phase, "match");
  assert.equal(teamRoom.cta.label, "🎮 내 경기 바로 입장 →");
  assert.deepEqual(teamRoom.cta.params, { code: "TEAM01" });
  assert.equal(teamRoom.currentStepKey, "R16");
  assert.equal(teamRoom.steps.find((step) => step.key === "TEAM").state, "done");
  oneGlow(teamRoom);
});

test("⑨-b team_bracket 본선 탈락: [{round}에서 아쉽게 탈락했습니다] — 팀명으로 찾아 같은 안내", () => {
  const teamTournament = {
    id: "t-team",
    name: "3:3 팀 브래킷",
    pipeline: "team_bracket",
    mode: "3v3",
    size: 16,
    qualify_teams: 16,
    language: "ko",
    team_rosters: [
      {
        label: "드래곤",
        ko: "드래곤",
        members: [
          { name: "민수", email: "minsu@example.com", joined: true },
          { name: "지수", email: "jisu@example.com", joined: true },
          { name: "하나", email: "hana@example.com", joined: true },
        ],
      },
    ],
  };
  const hero = buildTournamentHero({
    email: "minsu@example.com",
    tournament: teamTournament,
    entry: { email: "minsu@example.com", nickname: "민수", status: "APPROVED", team_label: "드래곤" },
    stages: [
      { key: "ENTRY", status: "CONFIRMED" },
      { key: "QUALIFIER", status: "CONFIRMED" },
      { key: "R16", status: "IN_PROGRESS" },
      { key: "QF", status: "LOCKED" },
      { key: "SF", status: "LOCKED" },
      { key: "FINAL", status: "LOCKED" },
    ],
    matches: [
      {
        tournament_id: "t-team",
        match_key: "R16-1",
        stage_key: "R16",
        round: 1,
        round_label: "16강",
        team_a: "드래곤",
        team_b: "불꽃",
        players_a: ["민수", "지수", "하나"],
        players_b: ["가", "나", "다"],
        status: "finished",
        winner: "불꽃",
        team_score_a: 120,
        team_score_b: 180,
      },
    ],
    now: NOW,
  });
  assert.equal(hero.phase, "eliminated");
  assert.equal(hero.title, "16강에서 아쉽게 탈락했습니다");
  assert.match(hero.sub, /120 : 180/);
  assert.equal(hero.secondary.to, "/broadcast");
  assert.equal(hero.currentStepKey, "");
  assert.equal(hero.steps.find((step) => step.key === "TEAM").state, "done");
  assert.equal(hero.steps.find((step) => step.key === "R16").state, "lost");
  oneGlow(hero);
});

 test("⑩ 부전승(BYE)은 완료(✅)로 처리하고 다음 라운드를 금빛으로 켠다", () => {
  const hero = buildTournamentHero({
    email: "hana@example.com",
    tournament: openTournament(),
    entry: openEntry({ total_score: 210, rank: 9 }),
    stages: baseStages(),
    matches: [
      match({ match_key: "R16-B1", result: "BYE", status: "finished", winner: "하나", team_a: "하나", team_b: "", players_a: ["하나"], players_b: [] }),
      match({ match_key: "QF-2", stage_key: "QF", round: 2, round_label: "8강", team_a: "하나", team_b: "", players_a: ["하나"], players_b: [], status: "pending", scheduled_at: "2026-12-25T05:20:52Z" }),
    ],
    now: NOW,
  });
  assert.equal(hero.steps.find((step) => step.key === "R16").state, "done");
  assert.equal(hero.currentStepKey, "QF");
  assert.equal(hero.phase, "next-round");
  oneGlow(hero);
});

test("⑪ 참가하지 않았으면 null (기존 마이페이지 그대로) — 서버 함수", async () => {
  const calls = [];
  const base44 = {
    asServiceRole: {
      entities: {
        TournamentEntry: {
          filter: async (query, options) => {
            calls.push({ query, options });
            return { items: [] };
          },
        },
        Tournament: { get: async () => null },
        TournamentStage: { filter: async () => ({ items: [] }) },
        BracketMatch: { filter: async () => ({ items: [] }) },
      },
    },
  };
  const hero = await myTournamentHeroFor(base44, { email: "nobody@example.com" });
  assert.equal(hero, null);
  assert.equal(calls[0].options.maxAge, 60000, "TournamentEntry 조회는 60초 캐시를 지켜야 한다");
});

test("⑫ 서버 함수: 내 참가 행만 이메일 조건으로 읽고, 진행 중 대회의 경기방을 찾아 준다", async () => {
  const calls = [];
  const tournament = openTournament();
  const stages = baseStages();
  const matches = [match({ room_code: "8XB5TH", status: "ready" })];
  const base44 = {
    asServiceRole: {
      entities: {
        TournamentEntry: {
          filter: async (query, options) => {
            calls.push({ coll: "TournamentEntry", query, options });
            return { items: [openEntry({ total_score: 210, rank: 9 })] };
          },
        },
        Tournament: {
          get: async (id) => {
            calls.push({ coll: "Tournament", id });
            return id === tournament.id ? tournament : null;
          },
        },
        TournamentStage: {
          filter: async (query, options) => {
            calls.push({ coll: "TournamentStage", query, options });
            return { items: stages };
          },
        },
        BracketMatch: {
          filter: async (query, options) => {
            calls.push({ coll: "BracketMatch", query, options });
            return { items: matches };
          },
        },
      },
    },
  };
  const hero = await myTournamentHeroFor(base44, { email: "Hana@example.com" });
  assert.ok(hero);
  assert.equal(hero.phase, "match");
  assert.deepEqual(hero.cta.params, { code: "8XB5TH" });
  const entryCall = calls.find((call) => call.coll === "TournamentEntry");
  assert.deepEqual(entryCall.query, { email: "hana@example.com" });
  assert.equal(entryCall.options.maxAge, 60000);
  const matchCall = calls.find((call) => call.coll === "BracketMatch");
  assert.deepEqual(matchCall.query, { tournament_id: "t-open" });
  assert.ok(matchCall.options.maxAge > 0, "BracketMatch 도 캐시(maxAge)로 읽는다");
});

test("⑬ 끝난 대회·우승 확정 대회는 null (히어로를 띄우지 않는다)", async () => {
  const base44 = {
    asServiceRole: {
      entities: {
        TournamentEntry: { filter: async () => ({ items: [openEntry({ total_score: 210, rank: 9 })] }) },
        Tournament: { get: async () => openTournament({ status: "finished", champion: "하나" }) },
        TournamentStage: { filter: async () => ({ items: [] }) },
        BracketMatch: { filter: async () => ({ items: [] }) },
      },
    },
  };
  const hero = await myTournamentHeroFor(base44, { email: "hana@example.com" });
  assert.equal(hero, null);
});

/* ── 2026-12-25 (추가 지시): 다음 게임 대기 — 시작 시각 + 카운트다운 + 새로고침 안내 ── */
const { clockCountdownLabel } = await import("@/lib/matchSchedule");

test("⑭ 예선 완료·대진표 전(wait-bracket): wait 안내(16강·시작 시각·안내 켜짐), 시작 전에는 게임 참여 버튼 없음", () => {
  const hero = buildTournamentHero({
    email: "hana@example.com",
    tournament: openTournament(),
    entry: openEntry({ total_score: 210, rank: 9 }),
    stages: baseStages({ R16: { status: "LOCKED" } }),
    matches: [],
    now: NOW,
  });
  assert.equal(hero.phase, "wait-bracket");
  assert.equal(hero.cta, null);
  assert.deepEqual(hero.wait, { nextLabel: "16강", startAt: "2026-12-25T05:10:52Z", guide: true });
});

test("⑮ 16강 승리 후 8강 대기(next-round): wait.nextLabel='8강' + 시작 시각이 지나면 [🎮 게임 참여 →] 버튼", () => {
  const build = (now) =>
    buildTournamentHero({
      email: "hana@example.com",
      tournament: openTournament(),
      entry: openEntry({ total_score: 210, rank: 9 }),
      stages: baseStages(),
      matches: [
        match({ match_key: "R16-2", status: "finished", winner: "하나", team_score_a: 120, team_score_b: 210 }),
        match({
          match_key: "QF-2",
          stage_key: "QF",
          round: 2,
          round_label: "8강",
          team_a: "하나",
          team_b: "봇005",
          players_a: ["하나"],
          players_b: ["봇005"],
          status: "scheduled",
          room_code: "",
          scheduled_at: "2026-12-25T05:20:52Z",
        }),
      ],
      now,
    });
  const before = build(NOW);
  assert.equal(before.phase, "next-round");
  assert.equal(before.cta, null);
  assert.deepEqual(before.wait, { nextLabel: "8강", startAt: "2026-12-25T05:20:52Z", guide: true });
  const after = build(Date.parse("2026-12-25T05:21:00Z"));
  assert.equal(after.phase, "next-round");
  assert.equal(after.cta?.label, "🎮 게임 참여 →");
  assert.equal(after.cta?.to, "/tournaments/$tournamentId");
  assert.deepEqual(after.cta?.params, { tournamentId: "t-open" });
  assert.equal(after.wait?.nextLabel, "8강");
});

test("⑯ 16강 승리 후 8강 대진이 내 이름을 아직 안 들고 있어도(round-won-waiting) wait.nextLabel='8강'", () => {
  const hero = buildTournamentHero({
    email: "hana@example.com",
    tournament: openTournament(),
    entry: openEntry({ total_score: 210, rank: 9 }),
    stages: baseStages(),
    matches: [match({ match_key: "R16-2", status: "finished", winner: "하나", team_score_a: 210, team_score_b: 120 })],
    now: NOW,
  });
  assert.equal(hero.phase, "round-won-waiting");
  assert.equal(hero.wait?.nextLabel, "8강");
  assert.equal(hero.wait?.startAt, "2026-12-25T05:20:52Z");
  assert.equal(hero.wait?.guide, true);
});

test("⑰ 4강 패자 3·4위전 대기: wait.nextLabel='3·4위전' + 3·4위전 시작 시각", () => {
  const sfLoss = match({
    match_key: "SF-1",
    stage_key: "SF",
    round: 3,
    round_label: "4강",
    team_a: "하나",
    team_b: "봇009",
    players_a: ["하나"],
    players_b: ["봇009"],
    status: "finished",
    winner: "봇009",
    team_score_a: 90,
    team_score_b: 200,
  });
  const hero = buildTournamentHero({
    email: "hana@example.com",
    tournament: openTournament(),
    entry: openEntry({ total_score: 210, rank: 9 }),
    stages: baseStages(),
    matches: [
      match({ status: "finished", winner: "하나" }),
      match({ match_key: "QF-2", stage_key: "QF", round: 2, round_label: "8강", status: "finished", winner: "하나" }),
      sfLoss,
      match({ match_key: "SF3-1", stage_key: "SF", round: 3, round_label: "3·4위전", team_a: "", team_b: "", status: "pending", room_code: "", scheduled_at: "2026-12-25T05:30:52Z" }),
    ],
    now: NOW,
  });
  assert.equal(hero.phase, "third-place");
  assert.equal(hero.cta?.label, "▶ 3·4위전 화면 가기");
  assert.deepEqual(hero.wait, { nextLabel: "3·4위전", startAt: "2026-12-25T05:30:52Z", guide: true });
});

for (const [mode, size] of [["2v2", 2], ["3v3", 3]]) {
  test(`⑱ ${mode} team_bracket — 팀 준비 완료·16강 승리 후 모두 같은 wait 안내(다음 게임·시작 시각)`, () => {
    const members = Array.from({ length: size }, (_, i) => ({ name: `선수${i + 1}`, email: `p${i + 1}@t.local`, joined: true }));
    const tournament = {
      id: `t-${mode}`,
      name: `[QA] ${mode} 팀 대회`,
      pipeline: "team_bracket",
      mode,
      size: 16,
      status: "live",
      language: "ko",
      qualify_teams: 16,
      third_place: true,
      team_rosters: [{ label: "드래곤", ko: "드래곤", members }],
    };
    const entry = { email: "p1@t.local", nickname: "선수1", status: "APPROVED", team_label: "드래곤" };
    const stages = [
      { key: "ENTRY", status: "CONFIRMED" },
      { key: "QUALIFIER", status: "CONFIRMED" },
      { key: "R16", status: "LOCKED", open_at: "2026-12-25T05:40:00Z" },
      { key: "QF", status: "LOCKED", open_at: "2026-12-25T05:50:00Z" },
      { key: "SF", status: "LOCKED", open_at: "2026-12-25T06:00:00Z" },
      { key: "FINAL", status: "LOCKED", open_at: "2026-12-25T06:10:00Z" },
    ];
    const ready = buildTournamentHero({ email: "p1@t.local", tournament, entry, stages, matches: [], now: NOW });
    assert.equal(ready.phase, "wait-bracket");
    assert.equal(ready.steps.map((s) => s.label).slice(0, 3).join(","), "신청,팀 합류,16강");
    assert.deepEqual(ready.wait, { nextLabel: "16강", startAt: "2026-12-25T05:40:00Z", guide: true });

    const players = members.map((m) => m.name);
    const r16 = {
      tournament_id: `t-${mode}`,
      match_key: "R16-1",
      stage_key: "R16",
      round: 1,
      round_label: "16강",
      team_a: "드래곤",
      team_b: "불꽃",
      players_a: players,
      players_b: Array.from({ length: size }, (_, i) => `적${i + 1}`),
      team_score_a: 180,
      team_score_b: 150,
      winner: "드래곤",
      status: "finished",
      room_code: "",
      scheduled_at: "2026-12-25T05:40:00Z",
    };
    const after = buildTournamentHero({
      email: "p1@t.local",
      tournament,
      entry,
      stages: stages.map((s) => (s.key === "R16" ? { ...s, status: "CONFIRMED" } : s)),
      matches: [
        r16,
        { tournament_id: `t-${mode}`, match_key: "QF-1", stage_key: "QF", round: 2, round_label: "8강", team_a: "드래곤", team_b: "번개", players_a: players, players_b: [], status: "scheduled", room_code: "", scheduled_at: "2026-12-25T05:50:00Z" },
      ],
      now: NOW,
    });
    assert.equal(after.phase, "next-round");
    assert.equal(after.title, "✅ 16강 승리 (180 : 150) · 8강 14:50 시작");
    assert.deepEqual(after.wait, { nextLabel: "8강", startAt: "2026-12-25T05:50:00Z", guide: true });
  });
}

test("⑲ clockCountdownLabel — '남은 시간 00:08:45' 형식(하루 이상이면 D-1)", () => {
  const now = Date.parse("2026-12-25T05:00:00Z");
  assert.equal(clockCountdownLabel(now + (8 * 60 + 45) * 1000, now), "00:08:45");
  assert.equal(clockCountdownLabel(now, now), "00:00:00");
  assert.equal(clockCountdownLabel(now - 5000, now), "00:00:00");
  assert.equal(clockCountdownLabel(now + 86400 * 1000 + 61000, now), "D-1 00:01:01");
});
