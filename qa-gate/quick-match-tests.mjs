// 2026-12-28 ⚡ 3초 즉시매칭(AI 라이벌 · 실제 사람 전환) 회귀 테스트
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/quick-match-tests.mjs
//
// 시나리오:
//  ① 대기열 항목 생성·TTL — searching 8초 · ai 45초 · matched 30초 · 미래 시각 1분 허용
//  ② 3초 안에 두 사람이 대기하면 (joinedAt, uid) 순 앞의 두 명이 짝 — 먼저 대기한 사람만 방을 만든다
//  ③ 3명이면 앞의 두 명만 짝, 세 번째는 대기(또는 3초 뒤 AI) · 오래된/남의 초대는 무시
//  ④ AI 라이벌 방의 "실제 도전자" 판정 — searching·ai 는 challenger, 나를 지목한 matched 는 invited, 같은 이메일 제외
//  ⑤ createBotRoomFor(quickMatch) — local 봇 방 · quick_match:true · 🤖 AI 라이벌 표기 · 외부 AI API 0건
//  ⑥ createRoomFor(quickMatch) — 1:1 사람 방 quick_match:true (대회 필드 없음 — 공식 대회와 완전 분리)
//  ⑦ 화면 마커 — 빠른 대전 배너·카운트다운 3→2→1 · AI 라이벌 배지(상대 카드·게임·결과) · 대결하기 배너
//  ⑧ 8개 언어(ko+7) 번역 키 — 새 UI 문구가 모두 7개 언어로 채워져 있다
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const localStore = new Map();
globalThis.localStorage = {
  getItem: (key) => (localStore.has(key) ? localStore.get(key) : null),
  setItem: (key, value) => localStore.set(key, String(value)),
  removeItem: (key) => localStore.delete(key),
};

const {
  QUICK_WAIT_SECONDS,
  QUICK_SEARCH_TTL_MS,
  QUICK_AI_TTL_MS,
  QUICK_MATCHED_TTL_MS,
  QUICK_PER_GAME_QUESTIONS,
  QUICK_LEVELS,
  createQuickEntry,
  liveQuickEntries,
  quickEntryFresh,
  pickQuickPair,
  findQuickInvite,
  findQuickChallenger,
  hasQuickAiChallenger,
  quickEntryPath,
  quickQueuePath,
} = await import("@/lib/quickMatch");
const { createBotRoomFor, createRoomFor } = await import("@/lib/arena.server");
const { isBotEmail, isBotPracticeRoom, isBotRoom } = await import("@/lib/bots");

const ROOT = new URL("../", import.meta.url);
const src = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");
const exists = (rel) => existsSync(new URL(`../${rel}`, import.meta.url));

const NOW = 1_800_000_000_000;
const userA = { id: "uid-a", email: "a@test.battlelingo.app", full_name: "에이" };
const userB = { id: "uid-b", email: "b@test.battlelingo.app", full_name: "비" };
const userC = { id: "uid-c", email: "c@test.battlelingo.app", full_name: "씨" };

const entryOf = (user, patch = {}) => createQuickEntry(user, { now: NOW, joinedAt: NOW, ...patch });

/* ── 인메모리 base44 (arena.server 대역) ─────────────────────────────────── */
function makeBase44() {
  const collections = new Map();
  let seq = 0;
  const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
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
      async update(id, patch) {
        const doc = map.get(String(id));
        Object.assign(doc, clone(patch));
        return clone(doc);
      },
      async delete(id) {
        map.delete(String(id));
        return true;
      },
      async filter(query = {}, opts = {}) {
        let rows = [...map.values()].filter((doc) => matchQuery(doc, query));
        if (opts.limit) rows = rows.slice(0, opts.limit);
        return { items: clone(rows) };
      },
      async list(opts = {}) {
        let rows = [...map.values()];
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

/* ── ① 대기열 항목 · TTL ─────────────────────────────────────────────────── */
test("① 대기열 항목 — 경로·정규화·TTL(searching 8초 · ai 45초 · matched 30초)", () => {
  assert.equal(QUICK_WAIT_SECONDS, 3);
  assert.equal(quickQueuePath("ko"), "arenaV5/quickmatch/ko");
  assert.equal(quickQueuePath("en"), "arenaV5/quickmatch/en");
  assert.equal(quickQueuePath("ja"), "arenaV5/quickmatch/ko");
  assert.equal(quickEntryPath("ko", "uid-a"), "arenaV5/quickmatch/ko/uid-a");

  const entry = createQuickEntry(
    { id: "uid-a", email: "A@Test.BattleLingo.App" },
    { name: " 에이 ", language: "en", gameId: "fill-blank", difficulty: "advanced", status: "searching", roomCode: "ab12cd", now: NOW, joinedAt: NOW },
  );
  assert.equal(entry.uid, "uid-a");
  assert.equal(entry.email, "a@test.battlelingo.app");
  assert.equal(entry.name, "에이");
  assert.equal(entry.language, "en");
  assert.equal(entry.roomCode, "AB12CD");
  assert.equal(entry.status, "searching");
  assert.equal(entry.updatedAt, NOW);

  // 잘못된 status·difficulty 는 안전한 기본값으로
  const odd = createQuickEntry({ id: "x", email: "x@y.z" }, { status: "hacked", difficulty: "nope", now: NOW });
  assert.equal(odd.status, "searching");
  assert.equal(odd.difficulty, "intermediate");

  // TTL
  assert.equal(quickEntryFresh(entry, NOW + QUICK_SEARCH_TTL_MS), true);
  assert.equal(quickEntryFresh(entry, NOW + QUICK_SEARCH_TTL_MS + 1), false);
  const ai = entryOf(userA, { status: "ai", roomCode: "ABC123" });
  assert.equal(quickEntryFresh(ai, NOW + QUICK_AI_TTL_MS), true);
  assert.equal(quickEntryFresh(ai, NOW + QUICK_AI_TTL_MS + 1), false);
  const matched = entryOf(userA, { status: "matched", roomCode: "ABC123", partnerUid: "uid-b" });
  assert.equal(quickEntryFresh(matched, NOW + QUICK_MATCHED_TTL_MS), true);
  assert.equal(quickEntryFresh(matched, NOW + QUICK_MATCHED_TTL_MS + 1), false);
  // 기기 시계가 1분 빠른 항목은 허용, 그 이상 미래는 버림
  assert.equal(quickEntryFresh({ ...entry, updatedAt: NOW + 30000 }, NOW), true);
  assert.equal(quickEntryFresh({ ...entry, updatedAt: NOW + 120000 }, NOW), false);

  // 구독 트리 → 배열
  const tree = { "uid-b": entryOf(userB), "uid-a": entry };
  const list = liveQuickEntries(tree);
  assert.deepEqual(list.map((e) => e.uid).sort(), ["uid-a", "uid-b"]);
  assert.deepEqual(liveQuickEntries(null), []);
  assert.deepEqual(liveQuickEntries({ bad: true, nope: { uid: "", email: "" } }), []);
});

/* ── ②③ 3초 안의 사람 매칭 — 앞의 두 명만 짝 ──────────────────────────────── */
test("② 대기 2명 — (joinedAt, uid) 순 먼저 대기한 사람만 방을 만든다", () => {
  const a = entryOf(userA, { joinedAt: NOW });
  const b = entryOf(userB, { joinedAt: NOW + 200 });
  const entries = [a, b];

  const pa = pickQuickPair(entries, "uid-a", NOW + 500);
  const pb = pickQuickPair(entries, "uid-b", NOW + 500);
  assert.ok(pa && pb);
  assert.equal(pa.iAmCreator, true, "먼저 기다린 A 가 방 생성");
  assert.equal(pa.partner.uid, "uid-b");
  assert.equal(pb.iAmCreator, false, "나중에 온 B 는 초대를 기다린다");
  assert.equal(pb.partner.uid, "uid-a");
  assert.equal(pa.creatorUid, pb.creatorUid);

  // 같은 시각이면 uid 사전순으로 결정적
  const same1 = entryOf(userA, { joinedAt: NOW });
  const same2 = entryOf(userB, { joinedAt: NOW });
  assert.equal(pickQuickPair([same1, same2], "uid-a", NOW + 10).iAmCreator, true);
  assert.equal(pickQuickPair([same2, same1], "uid-b", NOW + 10).iAmCreator, false);

  // 혼자면 짝 없음
  assert.equal(pickQuickPair([a], "uid-a", NOW + 10), null);
  // 내 항목이 없으면(이미 matched·ai) 짝 없음
  assert.equal(pickQuickPair([a, { ...b, status: "ai" }], "uid-a", NOW + 10), null);
  // 상대가 오래 전 항목이면(8초 초과) 무시
  assert.equal(pickQuickPair([a, entryOf(userB, { joinedAt: NOW - 9000, now: NOW - 9000 })], "uid-a", NOW + 10), null);
});

test("③ 대기 3명 — 앞의 두 명만 짝, 세 번째는 이번 차례가 아니다", () => {
  const a = entryOf(userA, { joinedAt: NOW });
  const b = entryOf(userB, { joinedAt: NOW + 100 });
  const c = entryOf(userC, { joinedAt: NOW + 200 });
  const entries = [a, b, c];
  const pc = pickQuickPair(entries, "uid-c", NOW + 300);
  assert.equal(pc, null, "세 번째 C 는 앞의 두 명 짝에 끼지 않는다");
  assert.equal(pickQuickPair(entries, "uid-a", NOW + 300).partner.uid, "uid-b");
  assert.equal(pickQuickPair(entries, "uid-b", NOW + 300).iAmCreator, false);
});

test("③-2 초대(matched) — 나를 지목한 방만 유효, 오래된 초대·남의 초대는 무시", () => {
  const invite = entryOf(userA, { status: "matched", roomCode: "ABC123", partnerUid: "uid-b" });
  assert.equal(findQuickInvite([invite], "uid-b", NOW + 1000).roomCode, "ABC123");
  assert.equal(findQuickInvite([invite], "uid-c", NOW + 1000), null, "남의 초대 무시");
  assert.equal(findQuickInvite([invite], "uid-a", NOW + 1000), null, "내 초대를 내가 받지 않는다");
  assert.equal(findQuickInvite([invite], "uid-b", NOW + QUICK_MATCHED_TTL_MS + 1), null, "오래된 초대 무시");
  assert.equal(findQuickInvite([{ ...invite, roomCode: "" }], "uid-b", NOW + 1000), null);
});

/* ── ④ AI 라이벌 방의 실제 도전자·전환 판정 ───────────────────────────────── */
test("④ AI 라이벌 방 — searching·ai 는 도전자, 나를 지목한 matched 는 invited, 자기·같은 이메일 제외", () => {
  const me = { id: "uid-a", email: "a@test.battlelingo.app" };
  // 대기 중 사람
  const searching = entryOf(userB, { status: "searching", joinedAt: NOW });
  let ch = findQuickChallenger([searching], me.id, NOW + 1000, me.email);
  assert.equal(ch.kind, "challenger");
  assert.equal(ch.entry.uid, "uid-b");
  // 다른 AI 방에 있는 사람도 실제 사람 — 전환 대상
  const aiOther = entryOf(userB, { status: "ai", roomCode: "ZZZ999" });
  ch = findQuickChallenger([aiOther], me.id, NOW + 1000, me.email);
  assert.equal(ch.kind, "challenger");
  // 나를 지목한 초대가 우선
  const invited = entryOf(userB, { status: "matched", roomCode: "HUMAN1", partnerUid: "uid-a" });
  ch = findQuickChallenger([searching, invited], me.id, NOW + 1000, me.email);
  assert.equal(ch.kind, "invited");
  assert.equal(ch.entry.roomCode, "HUMAN1");
  // 내 항목·같은 이메일(다른 탭)은 도전자가 아니다
  assert.equal(findQuickChallenger([entryOf(me, { status: "ai", roomCode: "AAA" })], me.id, NOW + 1000, me.email), null);
  assert.equal(
    findQuickChallenger([createQuickEntry({ id: "uid-x", email: "A@test.battlelingo.app" }, { now: NOW, joinedAt: NOW })], me.id, NOW + 1000, me.email),
    null,
  );
  // 남을 지목한 초대·오래된 대기 항목은 무시
  assert.equal(findQuickChallenger([entryOf(userB, { status: "matched", roomCode: "X1", partnerUid: "uid-z" })], me.id, NOW + 1000, me.email), null);
  assert.equal(findQuickChallenger([entryOf(userB, { status: "searching", joinedAt: NOW - 9000, now: NOW - 9000 })], me.id, NOW + 1000, me.email), null);
  // 한글 3단계 이름
  assert.deepEqual(QUICK_LEVELS.map((l) => l.ko), ["초급", "중급", "고수"]);
  assert.deepEqual(QUICK_LEVELS.map((l) => l.id), ["beginner", "intermediate", "advanced"]);
  // 3초 뒤 대기열에 다른 AI 라이벌 방 사람이 있으면 잠깐 더 기다린다(사람 없으면 정확히 3초)
  assert.equal(hasQuickAiChallenger([aiOther], me.id, NOW + 1000, me.email), true);
  assert.equal(hasQuickAiChallenger([searching], me.id, NOW + 1000, me.email), false, "searching 항목은 짝 판정이 따로 한다");
  assert.equal(hasQuickAiChallenger([entryOf(me, { status: "ai", roomCode: "AAA" })], me.id, NOW + 1000, me.email), false);
  assert.equal(hasQuickAiChallenger([entryOf(userB, { status: "ai", roomCode: "ZZZ" })], me.id, NOW + QUICK_AI_TTL_MS + 1, me.email), false, "만료된 항목은 무시");
});

/* ── ⑤⑥ 서버 생성 — 로컬 봇(₩0) · 공식 대회와 분리 ───────────────────────── */
test("⑤ createBotRoomFor(quickMatch) — 로컬 봇 방 · quick_match · 🤖 AI 라이벌 · 외부 AI API 0건", async () => {
  const base44 = makeBase44();
  const user = { email: "qa-bl-solo-1@test.battlelingo.app", full_name: "검수1" };
  const room = await createBotRoomFor(base44, user, {
    language: "ko",
    difficulty: "advanced",
    format: "single",
    gameId: "typing",
    questionsPerGame: QUICK_PER_GAME_QUESTIONS,
    quickMatch: true,
  });
  assert.equal(room.quick_match, true);
  assert.equal(room.format, "single");
  assert.equal(room.mode, "1v1");
  assert.equal(room.team_size, 1);
  assert.equal(room.questions_per_game, QUICK_PER_GAME_QUESTIONS);
  assert.match(room.title, /빠른 대전 · 🤖 AI 라이벌 \(고수\)/);
  assert.match(room.blue_label, /AI 라이벌/);
  assert.equal(room.tournament_id, undefined, "공식 대회 방이 아니다");
  assert.equal(isBotRoom(room), true);
  assert.equal(isBotPracticeRoom(room), true);
  assert.equal(isBotEmail(room.blue_emails[0]), true, "상대는 로컬 봇 이메일(@bot.battlelingo.local)");
  assert.equal(room.red_emails[0], user.email);

  // 일반(빠른 대전 아님) 봇 방은 기존 그대로
  const plain = await createBotRoomFor(base44, user, { language: "ko", difficulty: "beginner", format: "single", gameId: "typing" });
  assert.equal(plain.quick_match, undefined);
  assert.match(plain.title, /AI 봇과 1:1 대결/);
  assert.equal(plain.blue_label, "AI BOT");

  // 영어 빠른 대전
  const en = await createBotRoomFor(base44, user, { language: "en", difficulty: "beginner", quickMatch: true, gameId: "typing" });
  assert.match(en.title, /Quick Match · 🤖 AI Rival \(Beginner\)/);
  assert.equal(en.quick_match, true);
});

test("⑥ createRoomFor(quickMatch) — 1:1 사람 방 quick_match:true · 대회 필드 없음", async () => {
  const base44 = makeBase44();
  const user = userA;
  const room = await createRoomFor(base44, user, {
    title: "⚡ 빠른 대전",
    mode: "1v1",
    format: "single",
    difficulty: "intermediate",
    questionsPerGame: QUICK_PER_GAME_QUESTIONS,
    language: "ko",
    gameId: "typing",
    quickMatch: true,
  });
  assert.equal(room.quick_match, true);
  assert.equal(room.mode, "1v1");
  assert.equal(room.team_size, 1);
  assert.equal(room.tournament_id, undefined);
  assert.equal(isBotRoom(room), false, "사람 방은 AI 라이벌 배지가 붙지 않는다");
  assert.equal(room.red_emails[0], user.email);

  const normal = await createRoomFor(base44, user, { mode: "3v3", format: "single", questionsPerGame: 8 });
  assert.equal(normal.quick_match, undefined, "일반 방은 기존 그대로");
});

/* ── ⑦ 화면 마커 ─────────────────────────────────────────────────────────── */
test("⑦ 화면 마커 — 빠른 대전 배너·3초 카운트다운·AI 라이벌 배지(카드·게임·결과)·대결하기 배너", () => {
  const launcher = src("components/rooms/QuickMatchLauncher.jsx");
  assert.match(launcher, /data-testid="quick-match-banner"/);
  assert.match(launcher, /data-testid="quick-match-btn"/);
  assert.match(launcher, /data-testid="quick-match-count"/);
  assert.match(launcher, /data-testid="quick-match-start"/);
  assert.match(launcher, /data-testid="quick-match-instant-ai"/);
  assert.match(launcher, /data-testid="quick-match-found-ai"/);
  assert.match(launcher, /quick-difficulty-\$\{item\.id\}/);
  assert.match(launcher, /QUICK_WAIT_SECONDS/);
  assert.match(launcher, /quickMatch: true/);
  assert.match(launcher, /createBotRoom\(/);

  const arena = src("components/rooms/RoomArena.jsx");
  assert.match(arena, /data-testid="quickmatch-human-banner"/);
  assert.match(arena, /data-testid="quickmatch-switch-btn"/);
  assert.match(arena, /data-testid="ai-rival-game-badge"/);
  assert.match(arena, /data-testid="ai-rival-badge"/);
  assert.match(arena, /data-testid="quick-match-room-badge"/);
  assert.match(arena, /const quickAiRoom = Boolean\(room\.quick_match\) && botRoom && !room\.tournament_id;/);
  assert.match(arena, /useQuickQueue\(/);
  assert.match(arena, /🔥 실제 도전자 입장! 다음 판 바로 붙을까요\?/);
  assert.match(arena, /대결하기/);
  assert.match(arena, /createQuickEntry\(user/);
  assert.match(arena, /status: "matched"/);
  assert.match(arena, /quickSwitchToHuman/);

  const team = src("components/rooms/RoomTeamPanel.jsx");
  assert.match(team, /data-testid="ai-rival-opponent-badge"/);
  assert.match(team, /isBotEmail/);

  const result = src("components/rooms/RoomResultPanel.jsx");
  assert.match(result, /data-testid="ai-rival-result-badge"/);
  assert.match(result, /isBotRoom\(room\)/);

  const home = src("routes/_authed/index.jsx");
  assert.match(home, /QuickMatchLauncher/);
  const rooms = src("components/rooms/RoomsBoard.jsx");
  assert.match(rooms, /QuickMatchLauncher/);
  const ko = src("routes/_authed/korean-battle.index.jsx");
  assert.match(ko, /QuickMatchLauncher language="ko"/);
  const en = src("routes/_authed/english-battle.index.jsx");
  assert.match(en, /QuickMatchLauncher language="en"/);

  // 공식 대회 방은 quickMatchLauncher 가 만들지 않는다 — 대회 생성 경로에 quick_match 가 없다
  const tournament = src("lib/tournament.server.js");
  assert.equal(/quick_match/.test(tournament), false, "공식 대회 경로에 quick_match 없음");
});

/* ── ⑧ 외부 유료 AI API 0건 · SW 버전 · i18n ─────────────────────────────── */
test("⑧-1 외부 유료 AI API 0건 — 빠른 대전 코드는 로컬 봇 방만 쓴다", () => {
  for (const rel of ["lib/quickMatch.js", "hooks/useQuickQueue.js", "components/rooms/QuickMatchLauncher.jsx"]) {
    const text = src(rel);
    assert.equal(/openai|anthropic|gemini|generativelanguage|claude|gpt-|chatgpt/i.test(text), false, `${rel}: 유료 AI 호출 없음`);
    assert.equal(/fetch\(/.test(text), false, `${rel}: 직접 네트워크 호출 없음`);
  }
  const server = src("lib/arena.server.js");
  const block = server.slice(server.indexOf("export async function createBotRoomFor"), server.indexOf("export async function joinRoomFor"));
  assert.match(block, /botIdentity\("blue", 0\)/);
  assert.match(block, /quick_match: true/);
  assert.equal(/fetch\(|openai|gemini/i.test(block), false, "AI 라이벌도 로컬 봇");
});

test("⑧-2 SW 버전이 새 배포(2026-12-28-quickmatch)를 가리킨다 · robots/sitemap 유지", () => {
  const sw = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
  assert.match(sw, /const SW_VERSION = "(?:2026-12-28-(?:quickmatch|course|escapefocus|bgm)\.\d+|2026-12-29-(?:visitorui|spellingbee|matchfix)\.\d+|2026-12-30-(?:botlive|geo|r16fix)\.\d+|2026-12-31-muse\d+\.\d+|2027-01-01-(?:audit|dwell)\d*\.\d+)";/);
  assert.match(sw, /self\.SW_VERSION = SW_VERSION;/);
  assert.equal(exists("public/robots.txt"), true);
  assert.equal(exists("public/sitemap.xml"), true);
});

test("⑧-3 새 UI 문구 — 8개 언어(ko 포함) 번역 키가 모두 채워져 있다", () => {
  const ui = src("lib/i18n-ui.js");
  const keys = [
    "⚡ 빠른 대전",
    "빠른 대전",
    "3초 시작",
    "3초",
    "3초 안에 도전자를 찾고, 없으면 AI 라이벌과 바로 1판! · 초급·중급·고수",
    "3초 안에 도전자를 찾고, 없으면 AI 라이벌과 바로 1판!",
    "3초 안에 사람이 없으면 AI 라이벌과 바로 1판!",
    "도전자 찾는 중…",
    "실제 도전자 발견! 잠깐 기다리는 중…",
    "지금 바로 AI 라이벌과 1판!",
    "바로 AI와 연습",
    "빠른 대전 시작",
    "실제 사람이 없으면 이 난이도의 AI 라이벌이 출전해요.",
    "빠른 대전은 로그인 후 바로 시작할 수 있어요.",
    "로그인하고 빠른 대전 시작",
    "AI 라이벌은 연습 경기예요. 공식 대회·랭킹에는 반영되지 않아요.",
    "실제 도전자와 매칭됐어요! 방으로 이동합니다…",
    "🔥 실제 도전자 입장! 다음 판 바로 붙을까요?",
    "🔥 실제 도전자 입장! 지금 바로 붙을까요?",
    "대결하기",
    "🤖 AI 라이벌",
    "AI 라이벌",
    "고수",
    "연습 경기 · 공식 랭킹·대회 기록 제외",
    "AI 라이벌 방을 만들지 못했습니다.",
    "AI 라이벌 연습은 로그인 후 바로 시작할 수 있어요. 아래 [로그인하고 빠른 대전 시작]을 눌러 주세요.",
    "🔥 실제 도전자와 대결! 방으로 이동합니다",
    "대결 방을 만들지 못했습니다.",
  ];
  for (const key of keys) {
    const marker = `${JSON.stringify(key)}: [`;
    const at = ui.indexOf(marker);
    assert.ok(at >= 0, `i18n 키 누락: ${key}`);
    const start = at + marker.length - 1;
    const end = ui.indexOf("],", start);
    assert.ok(end > start, `${key}: 배열 끝을 찾지 못함`);
    const arr = JSON.parse(ui.slice(start, end + 1).replace(/,\s*\]$/, "]"));
    assert.equal(arr.length, 7, `${key}: 7개 언어`);
    for (const value of arr) assert.ok(typeof value === "string" && value.trim().length > 0, `${key}: 빈 번역`);
  }
  assert.equal(exists("src/lib/quickMatch.js"), true);
  assert.equal(exists("src/hooks/useQuickQueue.js"), true);
  assert.equal(exists("src/components/rooms/QuickMatchLauncher.jsx"), true);
});
