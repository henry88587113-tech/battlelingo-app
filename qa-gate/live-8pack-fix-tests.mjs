// 2026-12-24 실전 8건 일괄 수리 회귀 테스트
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/live-8pack-fix-tests.mjs
//
// ① 봇 vs 사람 조기 완주 정산        → qa-gate/bot-auto-match-tests.mjs (테스트 8·9)
// ② 인앱 브라우저(WhatsApp) 부팅 실패 → 이 파일 ⑦
// ③ submitScore 타임아웃(적응형+재시도) → 이 파일 ⑥
// ④ 중계 문제·보기 라운드 섞임 + 티커 잔존 → 이 파일 ②
// ⑤ 컨트롤 타워 봇 방 오탐 경고        → 이 파일 ③
// ⑥ 음성 받아쓰기 차단(한글 IME 유지) → 이 파일 ④
// ⑦ 늦은 입장·탭 복귀 재동기화         → 이 파일 ⑤
// ⑧ 방탈출 4지선다 정답 ① 쏠림 셔플   → 이 파일 ①
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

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

const src = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

const {
  escapePoolFor,
  autoEscapeSelection,
  resolveEscapeQuestionSet,
  hydrateDoorQuestions,
  spreadEscapeQuestionSet,
  isPositionalChoice,
  balancedChoicePositions,
} = await import("@/lib/escapePool");
const { DEFAULT_TIER_COUNTS, ESCAPE_DOORS } = await import("@/lib/escapeRoom");
const { buildBroadcastModel } = await import("@/lib/broadcast");
const { matchFeedRoomKey } = await import("@/hooks/useBroadcastFeed");
const { isBotMatchOf } = await import("@/lib/controlBotFilter");
const { createTypingGuard, DICTATION_ACCUM_CHARS } = await import("@/lib/typingGuard");
const { adaptiveTimeoutMs, withRetry } = await import("@/lib/asyncGuard");
const { isInAppBrowser, inAppBrowserName, chromeOpenUrl } = await import("@/lib/inAppBrowser");

/* ── ① 방탈출 4지선다 — 시드 고정 Fisher–Yates + 정답 위치 균형 ─────────── */
function choiceStats(questionSet) {
  const counts = [0, 0, 0, 0];
  let total = 0;
  let maxRun = 0;
  let run = 0;
  let prev = -1;
  for (const q of questionSet) {
    for (const step of q.steps || [q]) {
      if (step.kind !== "choice") continue;
      const pos = (step.choices || []).indexOf(step.answer);
      if (pos < 0) throw new Error(`정답이 보기에 없음: ${step.prompt}`);
      counts[pos] += 1;
      total += 1;
      if (pos === prev) run += 1;
      else {
        run = 1;
        prev = pos;
      }
      maxRun = Math.max(maxRun, run);
    }
  }
  return { counts, total, maxShare: total ? Math.max(...counts) / total : 0, maxRun };
}

test("⑧-1 방탈출 ko/en — 모든 seed 에서 정답 위치가 ①~④ 균등(>45% 없음 · 5연속 없음) · 정답 문자열 유지", () => {
  for (const lang of ["ko", "en"]) {
    const pool = escapePoolFor(lang);
    const agg = [0, 0, 0, 0];
    let total = 0;
    for (let seed = 1; seed <= 40; seed += 1) {
      const selection = autoEscapeSelection(pool, DEFAULT_TIER_COUNTS, seed);
      const set = resolveEscapeQuestionSet(pool, selection, DEFAULT_TIER_COUNTS, seed);
      assert.equal(set.length, ESCAPE_DOORS, `${lang} seed ${seed}: 25문`);
      const st = choiceStats(set);
      assert.ok(st.maxShare <= 0.45, `${lang} seed ${seed}: 최대 위치 ${(st.maxShare * 100).toFixed(1)}% > 45%`);
      assert.ok(st.maxRun <= 4, `${lang} seed ${seed}: 같은 번호 ${st.maxRun}연속 (>4)`);
      for (let i = 0; i < 4; i += 1) agg[i] += st.counts[i];
      total += st.total;
    }
    const share = agg.map((c) => c / total);
    assert.ok(Math.max(...share) <= 0.45, `${lang} 전체 최대 위치 ${(Math.max(...share) * 100).toFixed(1)}%`);
    assert.ok(share.every((v) => v > 0.15), `${lang} 네 위치 모두 15% 이상: ${share.map((v) => (v * 100).toFixed(1)).join("/")}`);
    // 같은 seed 는 같은 순서(선수 화면 === 중계 화면)
    const s1 = resolveEscapeQuestionSet(pool, autoEscapeSelection(pool, DEFAULT_TIER_COUNTS, 9), DEFAULT_TIER_COUNTS, 9);
    const s2 = resolveEscapeQuestionSet(pool, autoEscapeSelection(pool, DEFAULT_TIER_COUNTS, 9), DEFAULT_TIER_COUNTS, 9);
    assert.deepEqual(JSON.stringify(s1), JSON.stringify(s2), `${lang}: 같은 seed → 같은 보기 순서`);
  }
});

test("⑧-2 보기 셔플은 순서만 바꾼다 — 보기 집합 동일 · 정답 문자열 그대로 · 선수/중계 hydrate 결과 일치", () => {
  const pool = escapePoolFor("ko");
  const selection = autoEscapeSelection(pool, DEFAULT_TIER_COUNTS, 3);
  const resolved = resolveEscapeQuestionSet(pool, selection, DEFAULT_TIER_COUNTS, 3);
  const byKey = new Map(pool.map((item) => [item.key, item]));
  // 원본 보기 집합과 같은지(누락·추가 0)
  for (const q of resolved) {
    if (!q.key) continue;
    const original = byKey.get(q.key);
    if (!original || original.kind !== "choice") continue;
    assert.deepEqual([...q.steps[0].choices].sort(), [...original.choices].sort(), "보기 집합은 원본과 동일");
    assert.equal(q.steps[0].answer, original.answer, "정답 문자열은 그대로");
    assert.ok(q.steps[0].choices.includes(q.steps[0].answer));
  }
  // 선수 화면(escape.room.$code)과 중계(broadcast)가 같은 hydrateDoorQuestions 를 같은 seed 로 부른다
  const player = hydrateDoorQuestions(resolved, { seed: 3, language: "ko" });
  const broadcast = hydrateDoorQuestions(resolved, { seed: 3, language: "ko" });
  assert.deepEqual(JSON.stringify(player), JSON.stringify(broadcast), "선수 화면 === 중계 화면 보기 순서");
  for (const q of player) {
    if (q.tier === "boss") assert.ok(Array.isArray(q.steps) && q.steps.length >= 3, "보스 문 steps 유지");
  }
  const playerRoute = src("routes/_authed/escape.room.$code.jsx");
  const broadcastRoute = src("routes/broadcast.jsx");
  assert.match(playerRoute, /hydrateDoorQuestions\(room\?\.questionSet \|\| \[\], \{/);
  assert.match(broadcastRoute, /hydrateDoorQuestions\(escapeRoom\?\.questionSet \|\| \[\], \{/);
  assert.match(src("components/escape/EscapeQuiz.jsx"), /step\.choices\.map/);
  assert.match(src("components/broadcast/EscapeQuestionStage.jsx"), /questions\.length \? questions : room\?\.questionSet/);
  assert.match(src("components/broadcast/EscapeLiveQuestionCard.jsx"), /hydrateDoorQuestions\(room\?\.questionSet \|\| \[\]/);
});

test("⑧-3 옛 저장본(평면·steps 없음)도 hydrate 때 섞이고, 위치 참조형 보기('위 모두')는 고정된다", () => {
  const pool = escapePoolFor("ko");
  const selection = autoEscapeSelection(pool, DEFAULT_TIER_COUNTS, 5);
  const resolved = resolveEscapeQuestionSet(pool, selection, DEFAULT_TIER_COUNTS, 5);
  // 예전 방 저장본처럼 steps 를 벗겨 평면으로 만든다
  const flat = resolved.map((q) => ({ doorId: q.key, tier: q.tier, prompt: q.prompt, prompt_en: q.prompt_en || "", choices: q.choices, answer: q.answer, game_type: q.game_type || "", explanation: q.explanation || "" }));
  const hydrated = hydrateDoorQuestions(flat, { seed: 5, language: "ko" });
  const st = choiceStats(hydrated);
  assert.ok(st.total > 0);
  assert.ok(st.maxShare <= 0.45, `옛 방 hydrate 후 최대 위치 ${(st.maxShare * 100).toFixed(1)}%`);
  assert.ok(st.maxRun <= 4);
  // 위치 참조형 보기는 순서 고정
  assert.equal(isPositionalChoice("위 모두"), true);
  assert.equal(isPositionalChoice("①과 ② 모두 맞다"), true);
  assert.equal(isPositionalChoice("all of the above"), true);
  assert.equal(isPositionalChoice("날씨가"), false);
  const positional = [{ tier: "easy", kind: "choice", prompt: "고르세요", answer: "위 모두", choices: ["위 모두", "ㄱ", "ㄴ"], steps: [{ kind: "choice", prompt: "고르세요", answer: "위 모두", choices: ["위 모두", "ㄱ", "ㄴ"] }] }];
  const out = spreadEscapeQuestionSet(positional, 77);
  assert.deepEqual(out[0].steps[0].choices, ["위 모두", "ㄱ", "ㄴ"], "위치 참조형은 순서 고정");
  // 균등 배치 함수 자체
  const pos = balancedChoicePositions(12, 4, () => 0.42, 4);
  const cnt = [0, 0, 0, 0];
  pos.forEach((p) => { cnt[p] += 1; });
  assert.deepEqual(cnt, [3, 3, 3, 3], "12문항이면 ①~④ 각 3회");
});

/* ── ② 중계 라운드 섞임 방지 + 티커 리셋 ─────────────────────────────── */
const liveRoom = {
  id: "room-pm5lep",
  code: "PM5LEP",
  status: "live",
  format: "relay5",
  mode: "2v2",
  team_size: 2,
  language: "ko",
  relay_games: ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"],
  total_rounds: 5,
  round_index: 1,
  red_label: "한국어 1팀",
  blue_label: "🤖 봇 7팀",
  red_names: ["guddmsdk54", "jjuni6178"],
  blue_names: ["봇7-a", "봇7-b"],
  red_emails: ["guddmsdk54@gmail.com", "jjuni6178@gmail.com"],
  blue_emails: ["bot-a@bot.battlelingo.local", "bot-b@bot.battlelingo.local"],
  winner: "",
  winner_reason: "",
};

test("④-1 중계 무대 — R1 타이핑 선수 + R2 문장나열 선수가 섞여도 한 스냅샷(문제·보기·라벨)만 쓴다", () => {
  const live = {
    status: "live",
    players: [
      {
        name: "guddmsdk54", email: "guddmsdk54@gmail.com", team: "red", status: "typing", ready: true, roundIndex: 1,
        liveView: { gameId: "typing", questionIndex: 0, totalQuestions: 5, prompt: "저는 매일 아침 일곱 시에 일어나요.", options: [] },
      },
      {
        name: "jjuni6178", email: "jjuni6178@gmail.com", team: "red", status: "typing", ready: true, roundIndex: 2,
        liveView: { gameId: "sentence-order", questionIndex: 1, totalQuestions: 5, prompt: "날씨가 좋아서 산책을 했어요.", options: ["날씨가", "좋아서", "산책을", "했어요"] },
      },
    ],
    // 호스트 방 스냅샷(다른 라운드) — 절대 선수 스냅샷과 섞이면 안 된다
    currentQuestion: { prompt: "", options: ["섞이면안되는보기A", "섞이면안되는보기B"], gameId: "fill-blank", index: 3, total: 5 },
  };
  const model = buildBroadcastModel({ room: liveRoom, scores: [], config: null, questions: [], tournaments: [], live, profiles: {}, lang: "ko" });
  assert.equal(model.gameId, "sentence-order", "가장 최근 라운드 스냅샷의 게임 라벨");
  assert.equal(model.family, "order");
  assert.equal(model.question.prompt, "날씨가 좋아서 산책을 했어요.", "문제 본문도 같은 스냅샷");
  assert.deepEqual(model.question.options, ["날씨가", "좋아서", "산책을", "했어요"], "보기도 같은 스냅샷");
  assert.deepEqual(model.question.tokens, ["날씨가", "좋아서", "산책을", "했어요"]);
  assert.ok(!model.question.options.includes("섞이면안되는보기A"), "다른 출처 보기가 섞이지 않는다");
  assert.equal(model.questionNo, 2);
  assert.equal(model.round, 2);
});

test("④-2 중계 무대 — 선수 스냅샷이 R1 타이핑뿐이면 방 스냅샷의 보기를 끌어오지 않는다", () => {
  const live = {
    status: "live",
    players: [
      {
        name: "guddmsdk54", email: "guddmsdk54@gmail.com", team: "red", status: "typing", ready: true, roundIndex: 1,
        liveView: { gameId: "typing", questionIndex: 0, totalQuestions: 5, prompt: "저는 매일 아침 일곱 시에 일어나요.", options: [] },
      },
    ],
    currentQuestion: { prompt: "", options: ["A 날씨가", "B 좋아서", "C 산책을", "D 했어요"], gameId: "sentence-order", index: 1, total: 5 },
  };
  const model = buildBroadcastModel({ room: liveRoom, scores: [], config: null, questions: [], tournaments: [], live, profiles: {}, lang: "ko" });
  assert.equal(model.gameId, "typing");
  assert.equal(model.family, "type");
  assert.equal(model.question.prompt, "저는 매일 아침 일곱 시에 일어나요.");
  assert.equal((model.question.options || []).length, 0, "R2 문장나열 보기가 R1 타이핑 무대에 붙지 않는다");
  assert.equal((model.question.tokens || []).length, 0);
  assert.equal(model.questionNo, 1);
  // 선수 카드 라벨은 각자 자신의 스냅샷을 쓴다(전역 model.gameName 하나로 덮지 않음)
  const cards = src("components/broadcast/BroadcastPhoneCards.jsx");
  assert.match(cards, /view\?\.gameId/);
  assert.match(cards, /gameTitleOf\(ownGameId/);
});

test("④-3 중계 무대 — 선수 스냅샷이 없으면 방 스냅샷 필드만 통째로 쓴다", () => {
  const live = {
    status: "live",
    players: [],
    currentQuestion: { prompt: "주말에 친구를 ___ 만났어요.", options: ["만나서", "만나고", "만나면", "만났지만"], gameId: "fill-blank", index: 2, total: 5 },
  };
  const model = buildBroadcastModel({ room: liveRoom, scores: [], config: null, questions: [], tournaments: [], live, profiles: {}, lang: "ko" });
  assert.equal(model.gameId, "fill-blank");
  assert.equal(model.question.prompt, "주말에 친구를 ___ 만났어요.");
  assert.deepEqual(model.question.options, ["만나서", "만나고", "만나면", "만났지만"]);
  assert.equal(model.questionNo, 3);
});

test("④-4 방·경기가 바뀌면 해설 티커 이벤트를 비운다(이전 경기 'Sulli 2연속 정답' 잔존 방지)", () => {
  const a = matchFeedRoomKey({ room: { code: "A2UQW6", id: "r1", bracket_match_id: "m1" } });
  const b = matchFeedRoomKey({ room: { code: "PM5LEP", id: "r2", bracket_match_id: "m2" } });
  assert.notEqual(a, b, "방·경기 키가 다르다");
  assert.equal(matchFeedRoomKey({ room: { code: "X", id: "1", bracket_match_id: "m1" } }), matchFeedRoomKey({ room: { code: "X", id: "1", bracket_match_id: "m1" } }));
  const feedHook = src("hooks/useBroadcastFeed.js");
  assert.match(feedHook, /export function matchFeedRoomKey/);
  assert.match(feedHook, /if \(roomKeyRef\.current === roomKey\) return;/);
  assert.match(feedHook, /previous\.current = new Map\(\);\s*\n\s*setEvents\(\[\]\);/);
  assert.match(feedHook, /_roomKey: roomKey/);
  assert.match(feedHook, /events\.filter\(\(event\) => !event\._roomKey \|\| event\._roomKey === roomKey\)/);
  // 중계 무대는 티커 resetKey 로 방이 바뀌면 처음부터 다시 흘린다
  assert.match(src("components/broadcast/BroadcastStage.jsx"), /const feedKey = useMemo\(\(\) => matchFeedRoomKey\(model\), \[model\]\)/);
  assert.match(src("components/broadcast/BroadcastStage.jsx"), /resetKey=\{feedKey\}/);
  // useRoom 은 방 코드가 바뀌면 이전 방 라이브(티커·점수)를 즉시 버린다
  const hook = src("hooks/useArenaData.js");
  assert.match(hook, /setLiveRoom\(null\);\s*\n\s*if \(!code\) return undefined;/);
  assert.match(hook, /setLiveScoreTree\(null\);/);
});

/* ── ③ 컨트롤 타워 봇 경기 경고 제외 ─────────────────────────────────── */
test("⑤ 컨트롤 타워 — 봇 경기는 '0명 입장·복구 필요' 경고에서 빠지고 사람 경기는 그대로 경고", () => {
  const botSide = { a: [{ email: "bot7-a@bot.battlelingo.local" }], b: [{ email: "h1@test.kr" }] };
  const humanSide = { a: [{ email: "h1@test.kr" }], b: [{ email: "h2@test.kr" }] };
  const sideMatch = { team_a: "한국어 1팀", team_b: "🤖 봇 7팀" };
  const teams = new Map([["🤖 봇 7팀", { members: [{ email: "bot7-a@bot.battlelingo.local" }] }], ["한국어 1팀", { members: [{ email: "h1@test.kr" }] }]]);
  assert.equal(isBotMatchOf(botSide, sideMatch, teams), true, "봇 이메일 좌석");
  assert.equal(isBotMatchOf({ a: [], b: [] }, sideMatch, teams), true, "팀 로스터에 봇 이메일");
  assert.equal(isBotMatchOf(humanSide, { team_a: "한국어 1팀", team_b: "한국어 2팀" }, new Map([["한국어 2팀", { members: [{ email: "h2@test.kr" }] }]])), false, "사람 경기는 false");
  assert.equal(isBotMatchOf({ a: [{ email: "x@test.kr" }], b: [] }, { team_a: "A", team_b: "B" }, new Map([["B", { members: [{ email: "b@test.kr", isBot: true }] }]])), true, "isBot 플래그");
  const tower = src("components/admin/ControlTower.jsx");
  assert.match(tower, /if \(botMatch\) return alerts;/);
  assert.match(tower, /if \(card\.botMatch\) return false;/);
  assert.match(tower, /const botMatch = isBotMatchOf\(sides, match, teamByLabel\);/);
  assert.match(tower, /🤖 봇/);
  // 카드 자체는 남아 관리자가 눌러 살펴볼 수 있다(filter "all" 은 botMatch 를 지우지 않는다)
  assert.doesNotMatch(tower, /cards\.filter\(\(card\) => !card\.botMatch\)/);
});

/* ── ④ 음성 받아쓰기 차단 (정상 한글 IME 는 통과) ─────────────────────── */
function makeGuard(start = 1000) {
  let t = start;
  const guard = createTypingGuard({ now: () => t });
  return { guard, advance: (ms) => (t += ms), now: () => t };
}

test("⑥-1 정상 한글 IME(자모 하나씩 keydown → 조합 update) 와 정상 영어 타자는 절대 막지 않는다", () => {
  const { guard, advance } = makeGuard();
  // 한글 IME: ㅇ→아→안→안ㄴ→안녀→안녕 ... 자모마다 keydown
  guard.keyDown();
  advance(10);
  guard.compositionStart();
  let text = "";
  for (const next of ["ㅇ", "아", "안", "안ㄴ", "안녀", "안녕", "안녕하", "안녕하세", "안녕하세요"]) {
    guard.keyDown();
    advance(70);
    const v = guard.checkInput(text, next, { inputType: "insertCompositionText", isComposing: true });
    assert.equal(v.ok, true, `정상 조합 update "${next}" 통과`);
    text = next;
  }
  guard.keyDown();
  advance(40);
  const end = guard.compositionEnd("안녕하세", "안녕하세요");
  assert.equal(end.ok, true, "사람 손 조합 확정 통과");
  // 정상 영어 타자: keydown 직후 1글자
  let en = "";
  for (const ch of "I go to school.") {
    guard.keyDown();
    advance(25);
    const v = guard.checkInput(en, en + ch, { inputType: "insertText" });
    assert.equal(v.ok, true, `정상 타자 "${ch}"`);
    en += ch;
  }
  // 키 입력 없는 1글자(느린 키보드 이벤트 누락 등)도 막지 않는다
  advance(500);
  assert.equal(guard.checkInput("", "가", { inputType: "insertText" }).ok, true);
});

test("⑥-2 받아쓰기 — 2026-12-25 IME 핫픽스: 한 이벤트 8글자+ 만 차단하고, 2~7글자 정상 모바일 단어 확정은 통과시킨다", () => {
  const { guard } = makeGuard();
  // 한 이벤트에 8글자+ (공백 제외) = 받아쓰기 버스트 → 차단
  const r1 = guard.checkInput("", "저는 매일 산책을 해요", { inputType: "insertText" });
  assert.equal(r1.ok, false);
  assert.equal(r1.reason, "dictation");
  assert.equal(r1.added, 9);
  // 2026-12-25 IME 핫픽스: 2~7글자 비조합 insertText 는 모바일 한글 자판의 정상 단어 확정(예: '갔어요'·'저는'·'매일'·'좋네요.')이다 — 막지 않는다
  // (예전 규칙 noRecentKey && added >= 2 가 GTPXPC 참가자 "좋네" 뒤 "요." 확정을 막아 rollback 시켰다)
  // 2026-12-29: 청크 하나하나는 각각 새 가드에서 단독 이벤트로 시험한다 — 실제 타자와 같은 조건.
  //   (한 가드에 이어 붙여 시험하면 단어 덩어리 4개 합 12글자로 받아쓰기 스트림이 된다 — 그게 바로 12/29 우회 문이었다)
  for (const chunk of ["갔어요", "저는", "매일", "좋네요."]) {
    assert.equal(makeGuard().guard.checkInput("", chunk, { inputType: "insertText" }).ok, true, `정상 단어 확정 "${chunk}" 통과`);
  }
  // inputType 자체가 dictation 이면 즉시 차단
  assert.equal(guard.checkInput("", "a", { inputType: "insertFromDictation" }).reason, "dictation");
  // 차단 시 되돌릴 안전값(rollbackTo)을 돌려준다
  const g3 = makeGuard();
  g3.guard.keyDown();
  g3.advance(10);
  assert.equal(g3.guard.checkInput("", "저", { inputType: "insertText" }).ok, true);
  g3.advance(400);
  const bad = g3.guard.checkInput("저", "저는 매일 산책을 해요", { inputType: "insertText" });
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, "dictation");
  assert.equal(bad.rollbackTo, "저");
});

test("⑥-3 받아쓰기 조합(composition) — 2026-12-25 IME 핫픽스: 한 이벤트 8글자+ 버스트만 차단, 키 입력 없는 정상 조합 누적은 통과", () => {
  // 키 입력 없이 한 글자씩 조합 update 가 쌓여 5글자를 넘어도 모바일 한글 자판의 정상 입력 — 차단하지 않는다
  // (2026-12-29: 한 글자씩 진행하는 정상 조합은 그대로 통과 — 자모·음절 하나씩 쌓는 실제 자판 순서)
  const { guard, advance } = makeGuard();
  guard.compositionStart(); // keydown 없이 시작(모바일 한글 자판 — keydown 이벤트가 오지 않는다)
  advance(300);
  let text = "";
  const keyByKey = [
    "ㅇ", "오", "오ㄴ", "온", "오늘", "오늘 ",
    "오늘 ㄴ", "오늘 나", "오늘 날", "오늘 날ㅆ", "오늘 날씨", "오늘 날씨ㄱ", "오늘 날씨가", "오늘 날씨가 ",
    "오늘 날씨가 ㅈ", "오늘 날씨가 저", "오늘 날씨가 정", "오늘 날씨가 정ㅁ", "오늘 날씨가 정말", "오늘 날씨가 정말 ",
    "오늘 날씨가 정말 ㅈ", "오늘 날씨가 정말 조", "오늘 날씨가 정말 좋", "오늘 날씨가 정말 좋ㄴ", "오늘 날씨가 정말 좋네",
    "오늘 날씨가 정말 좋네요",
  ];
  for (const next of keyByKey) {
    advance(70);
    const v = guard.checkInput(text, next, { inputType: "insertCompositionText", isComposing: true });
    assert.equal(v.ok, true, `정상 조합 update "${next}" 통과`);
    text = next;
  }
  assert.ok(DICTATION_ACCUM_CHARS >= 8, "누적 차단 기준(5글자)은 폐기");
  // 2026-12-29 🚨 단어 덩어리만(한 글자 진행 없이) 2초 안에 10글자+ — 마이크 받아쓰기 스트림은 차단
  const words = makeGuard(9000);
  words.guard.compositionStart();
  words.advance(300);
  let wtext = "";
  let streamBlock = null;
  for (const next of ["오늘", "오늘 날씨가", "오늘 날씨가 정말", "오늘 날씨가 정말 좋네요"]) {
    words.advance(250);
    const v = words.guard.checkInput(wtext, next, { inputType: "insertCompositionText", isComposing: true });
    if (!v.ok) {
      streamBlock = v;
      break;
    }
    wtext = next;
  }
  assert.ok(streamBlock && streamBlock.reason === "dictation", "단어 덩어리만 쌓는 받아쓰기 스트림 차단");
  // 조합 update 한 번에 8글자+ → 받아쓰기 버스트 차단
  const burst = makeGuard(3000);
  burst.guard.compositionStart();
  burst.advance(100);
  const burstVerdict = burst.guard.checkInput("", "오늘 날씨가 정말 좋네요", { inputType: "insertCompositionText", isComposing: true });
  assert.equal(burstVerdict.ok, false);
  assert.equal(burstVerdict.reason, "dictation");
  // 사람이 조합을 아주 빨리(0.06초) 통째로 커밋한 경우
  const fast = makeGuard(5000);
  fast.guard.compositionStart();
  fast.advance(60);
  const verdict = fast.guard.compositionEnd("", "오늘 날씨가 정말 좋네요");
  assert.equal(verdict.ok, false);
  assert.equal(verdict.reason, "dictation");
});

test("⑥-4 paste/drop 차단 + 타이핑 화면이 rollbackTo 로 되돌린다", () => {
  const { guard } = makeGuard();
  assert.equal(guard.checkInput("", "abc", { inputType: "insertFromPaste" }).reason, "paste");
  assert.equal(guard.checkInput("", "abc", { inputType: "insertFromDrop" }).reason, "drop");
  assert.equal(guard.blockedEvent("paste").ok, false);
  const typing = src("components/games/TypingBattle.jsx");
  assert.match(typing, /setValue\(verdict\.rollbackTo\)/);
  assert.match(typing, /guardRef\.current\.reset\?\.\(""\)/);
  const verb = src("components/games/VerbTyping.jsx");
  assert.match(verb, /setValue\(verdict\.rollbackTo\)/);
  assert.match(verb, /guardRef\.current\?\.reset\?\.\(""\)/);
});

/* ── ⑤ 늦은 입장·탭 복귀 재동기화 ─────────────────────────────────────── */
test("⑦ 늦은 입장·배경 탭 복귀 — useRoom 이 Firestore(강제)+RTDB 를 즉시 재동기화한다", () => {
  const hook = src("hooks/useArenaData.js");
  assert.match(hook, /MatchRoom\.filter\(\{ code \}, \{ sort: "-created_date", limit: 1, force: true \}\)/);
  assert.match(hook, /const resync = useCallback\(async \(\) => \{/);
  assert.match(hook, /rtdbGet\(roomPath\(key\)\)/);
  assert.match(hook, /rtdbGet\(liveScoresPath\(key\)\)/);
  assert.match(hook, /document\.addEventListener\("visibilitychange", onWake\)/);
  assert.match(hook, /window\.addEventListener\("pageshow", onPageShow\)/);
  assert.match(hook, /window\.addEventListener\("focus", onWake\)/);
  assert.match(hook, /window\.addEventListener\("online", onWake\)/);
  assert.match(hook, /reload: resync,/);
  // 2026-12-30 (R16-1 P0①): 재전송 루프(온라인·탭 복귀·8초 주기)는 앱 루트 전역 엔진(pendingScoreFlush.js)으로 이동 —
  // 방 화면이 언마운트(결과 화면 이동)돼도 큐를 계속 다시 보낸다.
  const flushEngine = src("lib/pendingScoreFlush.js");
  assert.match(flushEngine, /window\.addEventListener\("pageshow", flush\)/);
  assert.match(flushEngine, /window\.addEventListener\("online", flush\)/);
  assert.match(flushEngine, /document\.addEventListener\("visibilitychange", onVisible\)/);
  assert.match(flushEngine, /const stopInterval = engine\.start\(\{ intervalMs/);
  assert.match(src("main.jsx"), /installPendingScoreAutoFlush\(\)/);
  const arena = src("components/rooms/RoomArena.jsx");
  assert.match(arena, /flushPendingScoresGlobalNow\(\)/);
  assert.match(arena, /subscribePendingScoreFlush\(\(\) => onChanged\?\.\(\)\)/);
  const tour = src("routes/_authed/tournaments.$tournamentId.jsx");
  assert.match(tour, /window\.addEventListener\("pageshow", onFocus\)/);
  assert.match(tour, /document\.visibilityState !== "visible"/);
});

/* ── ⑥ submitScore 타임아웃 — 적응형 타임아웃 + 멱등 재시도 ─────────────── */
test("③-1 적응형 타임아웃 — 느린 회선일수록 길게(최대 상한)", () => {
  const nav = {};
  Object.defineProperty(globalThis, "navigator", { value: nav, configurable: true, writable: true });
  nav.connection = { effectiveType: "4g", rtt: 50 };
  assert.equal(adaptiveTimeoutMs(12000, { maxMs: 24000 }), 12000);
  nav.connection = { effectiveType: "3g", rtt: 300 };
  assert.equal(adaptiveTimeoutMs(12000, { maxMs: 24000 }), Math.round(12000 * 1.8));
  nav.connection = { effectiveType: "slow-2g", rtt: 900 };
  assert.equal(adaptiveTimeoutMs(12000, { maxMs: 24000 }), 24000, "상한 24초");
  nav.connection = { effectiveType: "4g", rtt: 600 };
  assert.equal(adaptiveTimeoutMs(12000, { maxMs: 24000 }), 24000);
  delete nav.connection;
  assert.equal(adaptiveTimeoutMs(12000, { maxMs: 24000 }), 12000, "연결 정보 없으면 기본값");
});

test("③-2 withRetry — 타임아웃 뒤 같은 요청을 재시도하고, 영구 실패는 재시도하지 않는다", async () => {
  let calls = 0;
  const ok = await withRetry(
    () => {
      calls += 1;
      if (calls === 1) return new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error("timeout"), { code: "timeout" })), 5));
      return Promise.resolve({ saved: true });
    },
    { attempts: 2, baseDelayMs: 10, timeoutMs: 50, label: "submitScore", shouldRetry: () => true },
  );
  assert.equal(calls, 2, "첫 시도 실패 → 두 번째 성공");
  assert.deepEqual(ok, { saved: true });
  let permCalls = 0;
  await assert.rejects(
    withRetry(
      () => {
        permCalls += 1;
        throw Object.assign(new Error("bad"), { status: 403 });
      },
      { attempts: 3, baseDelayMs: 5, shouldRetry: (e) => e.status !== 403 },
    ),
  );
  assert.equal(permCalls, 1, "영구 실패(403)는 한 번만");
  // 실제 배선 확인
  const arena = src("components/rooms/RoomArena.jsx");
  assert.match(arena, /const SAVE_TIMEOUT_MS = 12000;/);
  // 2026-12-25(⚡ fastscore): 안쪽 상한 14초 < 바깥 start-shim 20초 — 역전(15초가 먼저 끊김) 제거.
  assert.match(arena, /adaptiveTimeoutMs\(SAVE_TIMEOUT_MS, \{ maxMs: SAVE_TIMEOUT_MAX_MS \}\)/);
  assert.match(arena, /const SAVE_TIMEOUT_MAX_MS = 14000;/);
  const shim = src("local/start-shim.jsx");
  assert.match(shim, /const SERVER_FN_TIMEOUT_MS = 20000;/);
  assert.ok(Number(/SAVE_TIMEOUT_MAX_MS = (\d+)/.exec(arena)?.[1]) < Number(/SERVER_FN_TIMEOUT_MS = (\d+)/.exec(shim)?.[1]), "안쪽 상한 < 바깥 상한");
  assert.match(arena, /withRetry\(\(\) => submitScore\(\{ data: payload \}\)/);
  assert.match(arena, /attempts: 2/);
  assert.match(arena, /shouldRetry: \(e\) => !isPermanentError\(e\)/);
  // 서버 보조 쓰기는 응답을 붙잡지 않는다(비핵심 secondary write)
  const server = src("lib/arena.server.js");
  assert.doesNotMatch(server, /await publishLiveScore\(\{/);
});

/* ── ⑦ 인앱 브라우저(WhatsApp·카톡) 부팅 실패 — 감지 + 크롬으로 열기 + 자동 재시도 ── */
test("②-1 인앱 브라우저 감지·크롬 열기 주소(Android intent:// · iOS googlechromes://)", () => {
  const wa = "Mozilla/5.0 (Linux; Android 13; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 WhatsApp/2.23";
  const kakao = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 10.2.0";
  const chrome = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36";
  assert.equal(isInAppBrowser(wa), true);
  assert.equal(isInAppBrowser(kakao), true);
  assert.equal(isInAppBrowser(chrome), false);
  assert.equal(inAppBrowserName(wa), "WhatsApp");
  assert.equal(inAppBrowserName(kakao), "카카오톡");
  const androidUrl = chromeOpenUrl("https://battlelingo.com/mypage?x=1", wa);
  assert.match(androidUrl, /^intent:\/\/battlelingo\.com\/mypage\?x=1#Intent;scheme=https;package=com\.android\.chrome;S\.browser_fallback_url=/);
  assert.match(androidUrl, /;end$/);
  const iosUrl = chromeOpenUrl("https://battlelingo.com/mypage?x=1", kakao);
  assert.equal(iosUrl, "googlechromes://battlelingo.com/mypage?x=1");
  assert.equal(chromeOpenUrl("https://battlelingo.com/", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0"), "https://battlelingo.com/", "데스크톱은 원래 주소");
});

test("②-2 index.html 부팅 화면 — 인앱 안내 + 크롬 열기/링크 복사 + 12초 자동 재시도(쿨다운) + 스크립트 로드 실패 감지", () => {
  assert.match(html, /WhatsApp\|KAKAOTALK\|Instagram/);
  assert.match(html, /boot-inapp/);
  assert.match(html, /boot-open-chrome/);
  assert.match(html, /boot-copy-link/);
  assert.match(html, /intent:\/\//);
  assert.match(html, /googlechromes:\/\//);
  assert.match(html, /bl_boot_autoretry_at/);
  assert.match(html, /20000/);
  assert.match(html, /12초 동안 화면이 준비되지 않았습니다/);
  assert.match(html, /target\.tagName === "SCRIPT"/);
  assert.match(html, /addEventListener\("online"/);
  // React 오류 화면(조각 로딩 실패)에도 같은 버튼 + 자동 새로고침 1회
  const boundary = src("components/DefaultCatchBoundary.jsx");
  assert.match(boundary, /from "@\/lib\/inAppBrowser"/);
  assert.match(boundary, /OpenInChromeButtons/);
  assert.match(boundary, /bl_chunk_autoretry_at/);
  // 같은 정규식이 lib 에도 있고 WhatsApp/카톡을 포함한다
  assert.match(src("lib/inAppBrowser.js"), /WhatsApp\|KAKAOTALK/);
});

/* ── ⑨ 중계 상단 단계 배지(16강/8강/4강/3·4위전/결승) + 결승 최종 우승 헤드라인·캐스터 ── */
const { stageKoOf, isFinalStageOf } = await import("@/lib/broadcast");
const { buildCasterLine } = await import("@/lib/casterLines");
const { nextMatchDetection } = await import("@/lib/casterEvents");
const { buildCasterSituation } = await import("@/lib/casterLlm");

const stageTournament = { id: "t-37cf", name: "[12/24 실전] 한국어 16강", status: "finished", champion: "한국어 1팀", current_round: 1, bracket: [{ round: 1, round_label: "16강" }] };

test("⑨-1 단계 배지 — 실제 대진(round_label/stage_key/match_key/방 제목)에서 16강·8강·4강·3·4위전·결승을 읽는다", () => {
  assert.equal(stageKoOf({ match: { round_label: "16강", stage_key: "R16", match_key: "R16-1" } }), "16강");
  assert.equal(stageKoOf({ match: { stage_key: "QF", match_key: "QF-1" } }), "8강");
  assert.equal(stageKoOf({ match: { stage_key: "SF", match_key: "SF-1" } }), "4강");
  assert.equal(stageKoOf({ match: { stage_key: "SF3", match_key: "SF3-1", round_label: "3·4위전" } }), "3·4위전");
  assert.equal(stageKoOf({ match: { stage_key: "SF3", match_key: "SF3-1" } }), "3·4위전");
  assert.equal(stageKoOf({ match: { stage_key: "FINAL", match_key: "FINAL-1", round_label: "결승" } }), "결승");
  assert.equal(stageKoOf({ match: { match_key: "FINAL-1" } }), "결승");
  // 대진 행이 없이 방만 있어도 round_label·방 제목으로 읽는다
  assert.equal(stageKoOf({ room: { round_label: "4강", title: "… · 4강 SF-1" } }), "4강");
  assert.equal(stageKoOf({ room: { title: "[12/24 실전] 한국어 16강 · 8강 QF-2" } }), "8강");
  assert.equal(stageKoOf({ room: { title: "… · 3·4위전 SF3-1" } }), "3·4위전");
});

test("⑨-2 상단 헤더 배지 — '본선 예선' 고정이 아니라 경기 단계(본선 8강/4강/3·4위전/결승) · EN 도 번역", () => {
  const qfRoom = { ...liveRoom, code: "QFROOM", tournament_id: "t-37cf", round_label: "8강", title: "[12/24 실전] · 8강 QF-1" };
  const qfMatch = { id: "m-qf", match_key: "QF-1", stage_key: "QF", round_label: "8강", tournament_id: "t-37cf" };
  const qf = buildBroadcastModel({
    room: qfRoom, match: qfMatch, scores: [], config: null, questions: [], tournaments: [stageTournament], live: null, profiles: {}, lang: "ko",
  });
  assert.equal(qf.stageKo, "8강");
  assert.equal(qf.stage, "본선 8강");
  assert.notEqual(qf.stage, "본선 예선");
  assert.equal(qf.isFinal, false);
  const qfEn = buildBroadcastModel({
    room: { ...qfRoom, language: "en" }, match: qfMatch, scores: [], config: null, questions: [], tournaments: [stageTournament], live: null, profiles: {}, lang: "en",
  });
  assert.equal(qfEn.stage, "Main Bracket · Quarterfinals");

  const sfRoom = { ...liveRoom, code: "SFROOM", tournament_id: "t-37cf", round_label: "4강", title: "… · 4강 SF-1" };
  const sf = buildBroadcastModel({ room: sfRoom, match: { match_key: "SF-1", stage_key: "SF", round_label: "4강", tournament_id: "t-37cf" }, scores: [], config: null, questions: [], tournaments: [stageTournament], live: null, profiles: {}, lang: "ko" });
  assert.equal(sf.stage, "본선 4강");
  assert.equal(sf.isFinal, false);

  const thirdRoom = { ...liveRoom, code: "THIRD", tournament_id: "t-37cf", round_label: "3·4위전", title: "… · 3·4위전 SF3-1" };
  const third = buildBroadcastModel({ room: thirdRoom, match: { match_key: "SF3-1", stage_key: "SF3", round_label: "3·4위전", tournament_id: "t-37cf" }, scores: [], config: null, questions: [], tournaments: [stageTournament], live: null, profiles: {}, lang: "ko" });
  assert.equal(third.stage, "본선 3·4위전");
  assert.equal(third.isFinal, false);
  const thirdEn = buildBroadcastModel({ room: { ...thirdRoom, language: "en" }, match: { match_key: "SF3-1", stage_key: "SF3", round_label: "3·4위전", tournament_id: "t-37cf" }, scores: [], config: null, questions: [], tournaments: [stageTournament], live: null, profiles: {}, lang: "en" });
  assert.equal(thirdEn.stage, "Main Bracket · Third Place");

  const finalRoom = { ...liveRoom, code: "FINROOM", tournament_id: "t-37cf", round_label: "결승", title: "… · 결승 FINAL-1", status: "finished", winner: "red", winner_reason: "score", red_score: 430, blue_score: 0, red_label: "한국어 1팀" };
  const finalMatch = { id: "m-final", match_key: "FINAL-1", stage_key: "FINAL", round_label: "결승", tournament_id: "t-37cf" };
  const fin = buildBroadcastModel({ room: finalRoom, match: finalMatch, scores: [], config: null, questions: [], tournaments: [stageTournament], live: null, profiles: {}, lang: "ko", scoresLoading: false });
  assert.equal(fin.stage, "본선 결승");
  assert.equal(fin.isFinal, true);
  const finEn = buildBroadcastModel({ room: { ...finalRoom, language: "en" }, match: finalMatch, scores: [], config: null, questions: [], tournaments: [stageTournament], live: null, profiles: {}, lang: "en", scoresLoading: false });
  assert.equal(finEn.stage, "Main Bracket · Final");
  // match_key 만 FINAL-1 이어도 결승
  assert.equal(isFinalStageOf({ match: { match_key: "FINAL-1" } }), true);
  assert.equal(isFinalStageOf({ match: { stage_key: "SF", match_key: "SF-1", round_label: "4강" } }), false);
  // 배선: 헤더 배지 data-testid · BroadcastStage 가 match 를 model 로 넘김 · 라우트가 activeMatch 를 넘김
  assert.match(src("components/broadcast/BroadcastHeader.jsx"), /data-testid="broadcast-stage-badge"/);
  assert.match(src("components/broadcast/BroadcastStage.jsx"), /\{ room, scores, config, questions, tournaments, live, soundOn = true, hideCeremony = false, scoresLoading = false, match = null, questionPending = false \}/);
  assert.match(src("components/broadcast/BroadcastStage.jsx"), /buildBroadcastModel\(\{ room, scores, config, questions, tournaments, live, profiles, lang, scoresLoading, match \}\)/);
  const route = src("routes/broadcast.jsx");
  assert.match(route, /const activeMatch = useMemo\(\(\) => \{/);
  assert.match(route, /match=\{activeMatch\}/);
});

test("⑨-3 결승 우승 헤드라인 — 일반 '{winner} 승리!' 대신 '🏆 최종 우승! {winner}' (EN 🏆 CHAMPIONS!)", () => {
  const overlay = src("components/broadcast/BroadcastVictoryOverlay.jsx");
  assert.match(overlay, /model\.isFinal/);
  assert.match(overlay, /🏆 최종 우승! \$\{model\.winnerName\}/);
  assert.match(overlay, /🏆 CHAMPIONS! \$\{model\.winnerName\}/);
  const result = src("components/broadcast/BroadcastResult.jsx");
  assert.match(result, /model\.isFinal/);
  assert.match(result, /🏆 최종 우승/);
});

test("⑨-4 캐스터 오프닝·클로징 — 결승이면 '결승 중계'로 열고 '최종 우승'으로 마무리한다(템플릿 + 이벤트 + LLM 지시)", () => {
  const openKo = buildCasterLine("matchStart", { final: true, stage: "결승" }, "ko", 1);
  assert.match(openKo, /결승/);
  assert.match(openKo, /결승전|결승 중계/);
  const closeKo = buildCasterLine("victory", { team: "한국어 1팀", red: 430, blue: 0, final: true, stage: "결승" }, "ko", 1);
  assert.match(closeKo, /최종 우승/);
  assert.match(closeKo, /430 대 0/);
  assert.match(closeKo, /결승/);
  const openEn = buildCasterLine("matchStart", { final: true }, "en", 2);
  assert.match(openEn, /GRAND FINAL/i);
  const closeEn = buildCasterLine("victory", { team: "한국어 1팀", red: 430, blue: 0, final: true }, "en", 2);
  assert.match(closeEn, /CHAMPIONS/);
  assert.match(closeEn, /430 to 0/);
  // 일반 경기는 기존 문장 유지(결승 문구가 새지 않는다)
  const normalClose = buildCasterLine("victory", { team: "한국어 1팀", red: 500, blue: 300 }, "ko", 0);
  assert.doesNotMatch(normalClose, /최종 우승/);

  // 이벤트 감지: 결승(FINAL-1)은 matchStart·victory data 에 final:true 를 싣는다
  const finalMatch = { status: "countdown", red: 0, blue: 0, redTeam: "한국어 1팀", blueTeam: "🤖 봇 7팀", stageKey: "FINAL", matchKey: "FINAL-1", roundLabel: "결승", isFinal: true };
  const first = nextMatchDetection({}, finalMatch, true);
  assert.equal(first.events[0].kind, "matchStart");
  assert.equal(first.events[0].data.final, true);
  assert.equal(first.events[0].data.stage, "결승");
  const liveDet = nextMatchDetection(first.detection, { ...finalMatch, status: "live", red: 100, blue: 20 }, true);
  const doneDet = nextMatchDetection(liveDet.detection, { ...finalMatch, status: "finished", red: 430, blue: 0, winner: "한국어 1팀" }, true);
  const vict = doneDet.events.find((e) => e.kind === "victory");
  assert.ok(vict, "종료 이벤트 victory");
  assert.equal(vict.data.final, true);
  assert.equal(vict.data.team, "한국어 1팀");
  // 4강 등 일반 경기는 final:false
  const sfDet = nextMatchDetection({}, { status: "countdown", red: 0, blue: 0, redTeam: "A", blueTeam: "B", stageKey: "SF", matchKey: "SF-1", roundLabel: "4강" }, true);
  assert.equal(sfDet.events[0].data.final, false);
  assert.equal(sfDet.events[0].data.stage, "4강");

  // LLM 해설 지시문에도 결승 맥락
  const sit = buildCasterSituation({ kind: "victory", data: { team: "한국어 1팀", red: 430, blue: 0, final: true, stage: "결승" }, match: { ...finalMatch, red: 430, blue: 0 }, language: "ko" });
  assert.equal(sit.is_final, true);
  assert.match(sit.focus, /최종 우승/);
  const sitStart = buildCasterSituation({ kind: "matchStart", data: { final: true, stage: "결승" }, match: { ...finalMatch, red: 0, blue: 0 }, language: "ko" });
  assert.match(sitStart.focus, /결승 중계/);
});

test("⑦-2 경기 중 문제가 비어 보이면 자동 재동기화 — 방(문제 재조회+방 재동기화) · 중계(문제 빈칸 시 RTDB 재조회) 짧은 재시도 루프", () => {
  const arena = src("components/rooms/RoomArena.jsx");
  // 방: phase 가 playing/live 인데 게임 ID 가 없거나 문제 목록이 비면 자동 재시도
  assert.match(arena, /const playingPhase = status === "live" \|\| String\(room\.live_phase \|\| ""\) === "playing";/);
  assert.match(arena, /const missingLiveGame = playingPhase && Boolean\(mySide \|\| me\) && !playGameId && !raceDone;/);
  assert.match(arena, /const missingLiveQuestion =/);
  assert.match(arena, /!\(activeQuestions && activeQuestions\.length > 0\)/);
  assert.match(arena, /if \(questionRetryRef\.current\.tries >= 8\) return undefined;/);
  assert.match(arena, /const delay = 900 \+ questionRetryRef\.current\.tries \* 500;/);
  assert.match(arena, /onReloadQuestions\?\.\(\);\s*\n\s*onChanged\?\.\(\);\s*\n\s*setQuestionRetryTick\(\(n\) => n \+ 1\);/);
  // 빈 문제로 GamePlayer 를 그리지 않고 "문제를 불러오는 중…" 패널 + 자동 재시도
  assert.match(arena, /data-testid="room-question-resync"/);
  assert.match(arena, /문제를 불러오는 중…/);
  assert.match(arena, /hiddenGame !== playGameId && !missingLiveQuestion && \(/);
  assert.match(arena, /data-testid="room-game-resync"/);
  // 라우트: 서버 함수로 문제 목록을 다시 읽어 상태에 반영(타임아웃 보호)
  const route = src("routes/_authed/rooms.$code.jsx");
  assert.match(route, /const reloadQuestions = useCallback\(async \(\) => \{/);
  assert.match(route, /withTimeout\(getQuestions\(\), 12000, "getQuestions"\)/);
  assert.match(route, /setQuestionBank\(\(prev\) => \(\{/);
  assert.match(route, /onReloadQuestions=\{reloadQuestions\}/);

  // 중계: live 인데 무대 문제·보기가 비어 있으면 단계 배지·티커 그대로, RTDB+방 재조회 루프
  const bc = src("routes/broadcast.jsx");
  assert.match(bc, /const stageQuestionBlank = useMemo\(\(\) => \{/);
  assert.match(bc, /const hasPlayerQuestion = players\.some\(/);
  assert.match(bc, /return !hasPlayerQuestion && !hasRoomQuestion;/);
  assert.match(bc, /const delay = 1000 \+ stageSyncRef\.current\.tries \* 500;/);
  assert.match(bc, /if \(stageSyncRef\.current\.tries >= 8\) return undefined;/);
  assert.match(bc, /const value = await rtdbGet\(broadcastPath\(key\)\);/);
  assert.match(bc, /setLiveByCode\(\(prev\) => \(\{ \.\.\.\(prev \|\| \{\}\), \[key\]: value \}\)\);/);
  assert.match(bc, /reloadRoom\?\.\(\);/);
  assert.match(bc, /questionPending=\{stageQuestionBlank\}/);
  // 무대: 대기 문구가 "불러오는 중… 자동 재시도" 로 바뀐다
  assert.match(src("components/broadcast/BroadcastStage.jsx"), /questionPending = false/);
  assert.match(src("components/broadcast/BroadcastStage.jsx"), /\{ \.\.\.baseModel, tickerLang, questionPending \}/);
  const q = src("components/broadcast/BroadcastQuestion.jsx");
  assert.match(q, /model\.questionPending/);
  assert.match(q, /문제를 불러오는 중… 자동으로 다시 시도하고 있습니다\./);
});
