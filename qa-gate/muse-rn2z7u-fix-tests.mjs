// 2026-12-24 뮤즈 교차검수 FAIL 3건 수리 회귀 테스트
//   ① /broadcast?code=RN2Z7U 딥링크 — 목록(최근 80방)·15분 창 밖이어도 코드 직행 조회로 490:240
//   ② /broadcast 목록 중복 카드 — 같은 대진 슬롯은 한 번만(실제 점수 행 우선), 지난 테스트 대회 카드 숨김
//   ③ 띄어쓰기 엄격 채점과 어긋나는 옛 문구 제거(전 언어)
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/muse-rn2z7u-fix-tests.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  bracketSlotKey,
  dedupeBracketMatches,
  linkedRoomOf,
  pickFeaturedTournament,
  scoreOfRoomAndLive,
  shouldAutoOpenMobileBoard,
} from "@/lib/broadcastList";
import { buildBroadcastModel } from "@/lib/broadcast";
import { GAMES } from "@/lib/games";
import { translateUi } from "@/lib/utils";

const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");

/* ───────────────────────── ① ?code= 딥링크 직행 조회 ───────────────────────── */

// 2026-12-23 23:00 한국어 16강 R16-1 — Firestore MatchRoom 2e118fb5a29b6157dd7574ba 실측값
const RN_ROOM = {
  id: "2e118fb5a29b6157dd7574ba",
  code: "RN2Z7U",
  title: "[12/23 실전 테스트] 한국어 16강 배틀 (사람 2팀+봇 14팀) · 16강 R16-1",
  status: "finished",
  mode: "2v2",
  format: "relay5",
  team_size: 2,
  language: "ko",
  red_label: "한국어 1팀",
  blue_label: "한국어 2팀",
  red_names: ["1팀 선수1", "1팀 선수2"],
  blue_names: ["2팀 선수1", "2팀 선수2"],
  red_emails: ["jjuni6178@gmail.com", "guddmsdk54@gmail.com"],
  blue_emails: ["opecoded2018@gmail.com", "nigerianseolli@gmail.com"],
  red_score: 490,
  blue_score: 0,
  winner: "red",
  winner_reason: "score",
  game_type: "typing",
  relay_games: ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"],
  round_index: 5,
  total_rounds: 5,
  tournament_id: "3217b52add8aceb73fef1cef",
  bracket_match_id: "3217b52add8aceb73fef1cef__R16-1",
  created_date: "2026-12-23T13:50:08.962Z",
  updated_date: "2026-12-23T13:50:08.962Z",
  finished_at: "2026-12-23T14:04:02.768Z",
};

// RTDB(arenaV5/broadcast/RN2Z7U) 라이브 피드 실측: redScore 490 · blueScore 240 · finished
const RN_LIVE = {
  roomCode: "RN2Z7U",
  status: "finished",
  redScore: 490,
  blueScore: 240,
  redTeamName: "한국어 1팀",
  blueTeamName: "한국어 2팀",
  updatedAt: 1798034643305,
};

// Firestore GameScore(room_id=2e118fb5…) 실측 15행 — 레드 490 · 블루 240
const RN_SCORES = [
  ["jjuni6178@gmail.com", "red", 50, 50, 50, 50, 50],
  ["guddmsdk54@gmail.com", "red", 50, 50, 50, 40, 50],
  ["opecoded2018@gmail.com", "blue", 40, 50, 50, 50, 50],
].flatMap(([email, team, ...scores]) =>
  scores.map((score, index) => ({
    room_id: RN_ROOM.id,
    player_email: email,
    team,
    round_index: index + 1,
    game_type: RN_ROOM.relay_games[index],
    score,
    accuracy: score >= 50 ? 100 : 80,
    elapsed_ms: 12000,
  })),
);

test("딥링크: 최근 80방 목록에 없어도 코드로 직접 조회한 방을 찾는다 (RN2Z7U)", () => {
  const recent80 = new Map([["ARVHHG", { code: "ARVHHG" }], ["AGKX6T", { code: "AGKX6T" }]]);
  assert.equal(recent80.has("RN2Z7U"), false, "전제: RN2Z7U 는 목록에 없다");
  const found = linkedRoomOf("RN2Z7U", recent80, RN_ROOM);
  assert.equal(found?.id, RN_ROOM.id);
  // 소문자로 들어와도 같은 방
  assert.equal(linkedRoomOf("rn2z7u", recent80, RN_ROOM)?.code, "RN2Z7U");
  // 목록에 있으면 구독으로 갱신되는 목록의 방을 우선한다
  const listed = { ...RN_ROOM, red_score: 490 };
  assert.equal(linkedRoomOf("RN2Z7U", new Map([["RN2Z7U", listed]]), RN_ROOM), listed);
  // 둘 다 없으면 null
  assert.equal(linkedRoomOf("RN2Z7U", recent80, null), null);
});

test("딥링크: 종료된 방(>15분) 스코어보드가 490 : 240 · 한국어 1팀 승리로 그려진다", () => {
  const model = buildBroadcastModel({
    room: RN_ROOM,
    scores: RN_SCORES,
    config: null,
    questions: [],
    tournaments: [],
    live: RN_LIVE,
    profiles: { byEmail: {}, byName: {} },
    lang: "ko",
    scoresLoading: false,
  });
  assert.equal(model.demo, false);
  assert.equal(model.finished, true);
  assert.equal(model.settling, false);
  assert.equal(model.red.score, 490);
  assert.equal(model.blue.score, 240);
  assert.equal(model.red.label, "한국어 1팀");
  assert.equal(model.winnerSide, "red");
  assert.equal(model.winnerLabel, "한국어 1팀");
  assert.equal(model.winnerName, "한국어 1팀");
  // 방 요약(blue_score=0)이 아니라 GameScore·라이브 피드의 240 이 보여야 한다.
  assert.equal(model.room.code, "RN2Z7U");
});

test("딥링크: 목록 카드 점수도 방 요약(490:0)보다 라이브 피드(490:240)를 쓴다", () => {
  assert.deepEqual(scoreOfRoomAndLive(RN_ROOM, RN_LIVE), { red: 490, blue: 240 });
  assert.deepEqual(scoreOfRoomAndLive(RN_ROOM, null), { red: 490, blue: 0 });
});

test("딥링크: broadcast.jsx 는 ?code= 방을 목록·15분 창과 무관하게 코드로 직접 조회한다", () => {
  const src = read("../src/routes/broadcast.jsx");
  assert.match(src, /MatchRoom\.filter\(\{\s*code:\s*linkedCode\s*\}/);
  assert.match(src, /linkedRoomOf\(code,\s*roomByCode,\s*linkedRoom\)/);
  // linkedRoom 이 adhocItem 의존성에 있어야 도착 즉시 종료 카드로 바뀐다
  assert.match(src, /\[selection,\s*roomByCode,\s*linkedRoom,\s*lobbyByCode,\s*liveByCode,\s*escapeRows\]/);
  // 종료된 방을 직접 열었을 때 "Waiting" 대기 판으로 떨어뜨리지 않는다 — placeholders 는 로딩 표시
  assert.match(src, /loading:\s*true/);
});

test("딥링크(모바일 3회 재현): 모바일(<1024px) ?code= 진입이면 보드를 바로 연다 — 기본 목록이 아니라 490:240", () => {
  // 뮤즈 재현 조건: 390×844 모바일 · 비로그인 · 콜드로드 — mobileOpen 이 false 라 목록만 보였다.
  assert.equal(shouldAutoOpenMobileBoard(false, "RN2Z7U"), true);
  assert.equal(shouldAutoOpenMobileBoard(false, "rn2z7u"), true);
  assert.equal(shouldAutoOpenMobileBoard(false, "  RN2Z7U "), true);
  // 데스크톱은 보드가 본문이라 열 필요 없음 / 코드가 없으면 일반 목록 그대로
  assert.equal(shouldAutoOpenMobileBoard(true, "RN2Z7U"), false);
  assert.equal(shouldAutoOpenMobileBoard(false, ""), false);
  assert.equal(shouldAutoOpenMobileBoard(false, null), false);
  const src = read("../src/routes/broadcast.jsx");
  // 딥링크면 mobileOpen 을 연다 — isDesktop·linkedCode 변화에 반응
  assert.match(src, /shouldAutoOpenMobileBoard\(isDesktop,\s*linkedCode\)\)\s*setMobileOpen\(true\)/);
  assert.match(src, /\},\s*\[isDesktop,\s*linkedCode\]\);/);
  // 모바일 전체화면 보드는 !isDesktop && mobileOpen 일 때만 그려진다 (이번 원인 경로)
  assert.match(src, /\{!isDesktop && mobileOpen && \(/);
  // 보드를 '목록'으로 닫은 뒤에도 목록에서 그 방을 다시 열 수 있는 카드
  assert.match(src, /const adhocListCard = adhocItem && !channelItems\.some/);
});

/* ───────────────────────── ② 중복 카드 — 슬롯당 1장 ───────────────────────── */

// 2026-12-23 실측 BracketMatch: 같은 "16강 R16-2 봇 1팀 vs 봇 14팀" 이 서로 다른 세 대회에 있다
//  (3217…=12/23 실전 360:350 · a946…=12/22 0:0 void · 6a3f…=12/21 0:0 void)
const R16_2_CARDS = [
  {
    id: "3217b52add8aceb73fef1cef__R16-2",
    tournament_id: "3217b52add8aceb73fef1cef",
    match_key: "R16-2",
    round_label: "16강",
    team_a: "🤖 봇 1팀",
    team_b: "🤖 봇 14팀",
    status: "finished",
    winner: "🤖 봇 1팀",
    team_score_a: 360,
    team_score_b: 350,
    room_code: "DJ8FRC",
    room_id: "80bb57de7b95841876c9def8",
    created_date: "2026-12-23T03:25:23.116Z",
    updated_date: "2026-12-23T03:25:23.116Z",
  },
  {
    id: "a946e4c4b73391eced6bd9d3__R16-2",
    tournament_id: "a946e4c4b73391eced6bd9d3",
    match_key: "R16-2",
    round_label: "16강",
    team_a: "🤖 봇 1팀",
    team_b: "🤖 봇 14팀",
    status: "void",
    winner: "",
    team_score_a: 0,
    team_score_b: 0,
    room_code: "P3GA9J",
    room_id: "e31b3252dc065cf8db0d549b",
    created_date: "2026-12-22T08:19:41.734Z",
    updated_date: "2026-12-22T08:19:41.734Z",
  },
  {
    id: "6a3f4fad5c3768e896e869c0__R16-2",
    tournament_id: "6a3f4fad5c3768e896e869c0",
    match_key: "R16-2",
    round_label: "16강",
    team_a: "🤖 봇 1팀",
    team_b: "🤖 봇 14팀",
    status: "void",
    winner: "",
    team_score_a: 0,
    team_score_b: 0,
    room_code: "CPVVP6",
    room_id: "00d9b0957662f8e2b5bc2aa1",
    created_date: "2026-12-21T01:43:05.664Z",
    updated_date: "2026-12-21T01:43:05.664Z",
  },
];

const TOURNAMENTS = [
  { id: "264b1f4c2ea9fb4f0821f7eb", name: "sim", status: "finished", pipeline: "sim", created_date: "2026-12-17T06:40:03.330Z" },
  { id: "6b1656b5a577e5fc7dee2f4e", name: "3:3 리허설", status: "finished", pipeline: "team_bracket", created_date: "2026-12-07T06:48:21.703Z" },
  { id: "6a3f4fad5c3768e896e869c0", name: "12/21", status: "finished", pipeline: "team_bracket", created_date: "2026-12-21T01:42:29.377Z" },
  { id: "a946e4c4b73391eced6bd9d3", name: "12/22", status: "finished", pipeline: "team_bracket", created_date: "2026-12-22T08:19:08.716Z" },
  { id: "3217b52add8aceb73fef1cef", name: "12/23", status: "live", pipeline: "team_bracket", created_date: "2026-12-23T03:24:44.292Z" },
];

test("중복: 같은 대회·같은 슬롯의 BracketMatch 복제 행은 실제 점수 행 하나만 남는다", () => {
  const canonical = {
    id: "6b1656b5a577e5fc7dee2f4e__R16-2",
    tournament_id: "6b1656b5a577e5fc7dee2f4e",
    match_key: "R16-2",
    status: "finished",
    winner: "Hahwaeun",
    team_score_a: 2760,
    team_score_b: 6050,
    room_code: "RAFAYB",
    room_id: "x",
    updated_date: "2026-12-19T11:04:38.000Z",
  };
  const duplicateShell = {
    id: "6b2664944758f6a5d3f16258",
    tournament_id: "6b1656b5a577e5fc7dee2f4e",
    match_key: "R16-2",
    status: "void",
    winner: "",
    team_score_a: 0,
    team_score_b: 0,
    room_code: "RAFAYB",
    room_id: "y",
    updated_date: "2026-12-19T11:12:03.000Z",
  };
  assert.equal(bracketSlotKey(canonical), bracketSlotKey(duplicateShell));
  // 순서를 뒤집어도 권위 행(점수 있는 행)이 남는다
  for (const rows of [[duplicateShell, canonical], [canonical, duplicateShell]]) {
    const out = dedupeBracketMatches(rows);
    assert.equal(out.length, 1);
    assert.equal(out[0].team_score_a, 2760);
    assert.equal(out[0].winner, "Hahwaeun");
  }
});

test("중복: 리허설 대회 32행(16슬롯×2)은 16슬롯으로 접힌다 — 0:0 복제 껍데기가 이기지 않는다", () => {
  const keys = ["R16-1", "R16-2", "R16-3", "R16-4", "R16-5", "R16-6", "R16-7", "R16-8", "QF-1", "QF-2", "QF-3", "QF-4", "SF-1", "SF-2", "SF3-1", "FINAL-1"];
  const rows = keys.flatMap((key, i) => [
    {
      id: `6b1656b5a577e5fc7dee2f4e__${key}`,
      tournament_id: "6b1656b5a577e5fc7dee2f4e",
      match_key: key,
      status: "finished",
      winner: `win-${key}`,
      team_score_a: 100 + i,
      team_score_b: 50 + i,
      room_code: `R${i}`,
      room_id: `m${i}`,
      updated_date: "2026-12-19T11:00:00.000Z",
    },
    {
      id: `dup-${i}`,
      tournament_id: "6b1656b5a577e5fc7dee2f4e",
      match_key: key,
      status: "void",
      winner: "",
      team_score_a: 0,
      team_score_b: 0,
      room_code: "",
      room_id: "",
      updated_date: "2026-12-19T12:00:00.000Z",
    },
  ]);
  const out = dedupeBracketMatches(rows);
  assert.equal(out.length, 16);
  out.forEach((row, i) => {
    assert.equal(row.team_score_a, 100 + i);
    assert.equal(row.winner, `win-${keys[i]}`);
  });
});

test("중복: 기본 중계 목록은 지금 대회(live)만 보여 줘 R16-2 카드가 1장 — 봇 대진이 같은 옛 대회 2장은 빠진다", () => {
  const featured = pickFeaturedTournament(TOURNAMENTS);
  assert.equal(featured.id, "3217b52add8aceb73fef1cef");
  const scoped = dedupeBracketMatches(R16_2_CARDS).filter((m) => m.tournament_id === featured.id);
  assert.equal(scoped.length, 1);
  assert.equal(scoped[0].team_score_a, 360);
  assert.equal(scoped[0].team_score_b, 350);
  assert.equal(scoped[0].winner, "🤖 봇 1팀");
  // 옛 대회에는 0:0 껍데기밖에 없다 — 이것들이 기본 목록에 섞이지 않는다
  const old = dedupeBracketMatches(R16_2_CARDS).filter((m) => m.tournament_id !== featured.id);
  assert.equal(old.length, 2);
  assert.ok(old.every((m) => m.team_score_a + m.team_score_b === 0));
});

test("중복: 진행 중 대회가 없으면 가장 최근 대회를 보여 준다 (sim 제외)", () => {
  const onlyFinished = TOURNAMENTS.filter((t) => t.status !== "live");
  assert.equal(pickFeaturedTournament(onlyFinished).id, "a946e4c4b73391eced6bd9d3");
  assert.equal(pickFeaturedTournament([]), null);
  assert.equal(pickFeaturedTournament([{ id: "x", pipeline: "sim", status: "live" }]), null);
});

/* ───────────────────────── ③ 띄어쓰기 문구 ───────────────────────── */

// 듣기 받아쓰기(L)는 실제로 공백·문장부호를 무시하므로 그 문구는 남는다 — 타자/동사활용 규칙만 옛 문구 금지.
const STALE_COPY = [
  "Spacing does not affect",
  "does not affect scoring",
  "does not affect grading",
  "does not affect the result",
  "띄어쓰기는 채점에 영향을 주지 않",
  "띄어쓰기는 채점에 영향이 없습니다",
];

test("문구: src 어디에도 '띄어쓰기는 채점에 영향 없음' 옛 문구가 없다", () => {
  const files = [
    "../src/lib/games.js",
    "../src/lib/utils.js",
    "../src/lib/i18n-extra.js",
    "../src/lib/i18n-ui.js",
    "../src/lib/roomText.js",
    "../src/lib/community.server.js",
    "../src/routes/broadcast.jsx",
    "../src/components/games/TypingBattle.jsx",
    "../src/components/games/VerbTyping.jsx",
  ];
  for (const rel of files) {
    const text = read(rel);
    for (const stale of STALE_COPY) {
      assert.equal(text.includes(stale), false, `${rel} 에 옛 문구가 남아 있다: ${stale}`);
    }
  }
});

test("문구: 타자 배틀 게임 목록 설명은 띄어쓰기 엄격 · 문장부호 무시 규칙을 정확히 안내한다 (8개 언어)", () => {
  const typing = GAMES.find((g) => g.id === "typing");
  assert.ok(typing?.desc);
  // 2026-12-25 23:18 성헌님 결정("마침표없이 가자"): 띄어쓰기만 원문과 같으면 정답, 마침표·문장부호는 없어도 된다
  assert.match(typing.desc, /띄어쓰기만 원문과 정확히 같으면 정답입니다\. 마침표·문장부호는 없어도 됩니다\./);
  assert.doesNotMatch(typing.desc, /영향을 주지 않/);
  const en = translateUi(typing.desc, "en");
  assert.equal(en, "Type the sentence and press Enter (or Submit) to score. Spaces must match the original exactly — periods and punctuation are optional.");
  assert.doesNotMatch(en, /does not affect/i);
  const expected = {
    en: /Spaces must match the original exactly — periods and punctuation are optional/,
    id: /Spasi harus sama persis dengan aslinya — titik dan tanda baca boleh dihilangkan/,
    ar: /يجب أن تتطابق المسافات مع النص الأصلي تمامًا — النقاط وعلامات الترقيم اختيارية/,
    ja: /分かち書き（スペース）だけ原文と完全に一致すれば正解です。ピリオドなどの句読点は省略できます/,
    zh: /只要空格与原文完全一致就算答对，句号等标点可以省略/,
    my: /စာလုံးကြား နေရာလွတ်သာ မူရင်းနှင့် တိကျစွာ တူညီလျှင် အဖြေမှန်ဖြစ်သည်။ အစက်နှင့် သတ်ပုံသင်္ကေတများ မထည့်လည်း ရသည်။/,
    vi: /Chỉ cần dấu cách khớp chính xác với câu gốc là được tính đúng — dấu chấm và dấu câu có thể bỏ qua/,
  };
  for (const [lang, re] of Object.entries(expected)) {
    const text = translateUi(typing.desc, lang);
    assert.notEqual(text, typing.desc, `${lang} 번역이 빠졌다`);
    assert.match(text, re, `${lang} 번역이 엄격 채점 규칙과 다르다: ${text}`);
  }
});

test("문구: 커뮤니티 '타자 배틀 5가지 팁' 2번도 엄격 채점 규칙으로 바뀌었다", () => {
  const tips = read("../src/lib/i18n-extra.js");
  assert.equal(tips.includes("2. 띄어쓰기는 채점에 영향을 주지 않으니"), false);
  assert.ok(tips.includes("2. 띄어쓰기도 원문과 정확히 같아야 정답이니"));
  const community = read("../src/lib/community.server.js");
  assert.equal(community.includes("2. 띄어쓰기는 채점에 영향을 주지 않으니"), false);
  assert.ok(community.includes("2. 띄어쓰기도 원문과 정확히 같아야 정답이니"));
});
