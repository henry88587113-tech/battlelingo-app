// 2026-12-23 RTDB 단일 통로(경기 중) + 종료 시 Firestore 1회 일괄 확정 저장 — 통합 회귀 테스트
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/rtdb-single-source-tests.mjs
//
// 시나리오: 빠른 한국 팀(지연 20ms) vs 느린 해외 팀(나이지리아 — 지연 3초 + 중간 오프라인 → 재연결).
//  · 경기 중 점수는 RTDB arenaV5/live/{code}/scores/{safeEmail}/R{n} 단일 경로에만 쌓이고,
//    느린 팀의 Firestore 제출이 전부 타임아웃(0행)으로 유실돼도 종료 시 finalizeRoom 이
//    RTDB 트리에서 전원·전 라운드 점수를 읽어 GameScore·MatchRoom·BracketMatch 에 1회 일괄 저장한다.
//  · RTDB 점수 트리 === 참가자 폰 팀합 === 개인 카드 합 === 16:9 중계 스코어보드 === Firestore 최종
//    값이 5곳 모두 100% 일치(0행 유실 0건)함을 확인한다.
// 참고: 실제 2000~4000ms CDP 네트워크 스로틀링 E2E 는 별도 스크립트(scripts/e2e-rtdb-slownet.mjs)에서 실측한다.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// ── localStorage 대역(RTDB 에뮬레이션 저장소 + 대기 큐) ────────────────────────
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
globalThis.fetch = async () => {
  throw new Error("offline-test");
};

// 서버 시계 대역(경과 시간을 테스트에서 제어)
const BASE = Date.parse("2026-12-23T14:00:00.000Z");
let clockOffset = 0;
Date.now = () => BASE + clockOffset;

const {
  publishLiveScore,
  flattenLiveScoreTree,
  mergeScoreRows,
  liveScoresPath,
  safeEmailKey,
  roundKeyOf,
  subscribeConnectionState,
} = await import("@/lib/rtdbLiveScores");
const { rtdbGet } = await import("@/lib/firebase");
const { liveScoreBoard, savedTotalOf } = await import("@/lib/scoreMath");
const { buildBroadcastModel } = await import("@/lib/broadcast");
const { roomText } = await import("@/lib/roomText");
const { submitRoomScore, finishRoomFor, reconcileRoom, LATE_SCORE_GRACE_MS } = await import("@/lib/arena.server");

const src = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const FAST_MS = 20; // 한국 가상 팀(빠른 망)
const SLOW_MS = 3000; // 나이지리아 가상 팀(느린 망 · 실제 해외 3G 지연)

/* ── 인메모리 base44 ─────────────────────────────────────────────────── */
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
        const doc = { created_date: new Date().toISOString(), updated_date: new Date().toISOString(), ...clone(data), id };
        map.set(id, doc);
        return clone(doc);
      },
      async update(id, patch) {
        const doc = map.get(String(id));
        if (!doc) throw new Error(`${name}.update: not found ${id}`);
        Object.assign(doc, clone(patch), { updated_date: new Date().toISOString() });
        return clone(doc);
      },
      async updateIf(id, guard, patch) {
        const doc = map.get(String(id));
        if (!doc || !guard(clone(doc))) return { applied: false, current: doc ? clone(doc) : null };
        const next = typeof patch === "function" ? patch(clone(doc)) : patch || {};
        Object.assign(doc, clone(next), { updated_date: new Date().toISOString() });
        return { applied: true, current: clone(doc) };
      },
      async setMerge(id, data) {
        const key = String(id);
        const doc = { ...(map.get(key) || { id: key, created_date: new Date().toISOString() }), ...clone(data), id: key };
        map.set(key, doc);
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
      async list() {
        return { items: clone([...map.values()]) };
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

const TEAMS = {
  red: [
    { email: "jjuni6178@gmail.com", name: "jjuni6178", rounds: [50, 50, 50, 50, 50] }, // 250
    { email: "guddmsdk54@gmail.com", name: "guddmsdk54", rounds: [50, 50, 50, 40, 50] }, // 240 → red 490
  ],
  blue: [
    { email: "opecoded2018@gmail.com", name: "Minaah", rounds: [50, 50, 50, 40, 40] }, // 230
    { email: "nigerianseolli@gmail.com", name: "Sulli", rounds: [50, 50, 50, 50, 40] }, // 240 → blue 470
  ],
};
const RED_TOTAL = 490;
const BLUE_TOTAL = 470;

const RELAY = ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"];

async function seedLiveRoom(base44, id = "room-ss", code = "SS24X1", matchKey = "R16-1") {
  const admin = base44.asServiceRole;
  await admin.entities.Tournament.create({ id: "t-ss", name: "느린 망 실전 테스트 대회", status: "live" });
  const room = await admin.entities.MatchRoom.create({
    id,
    code,
    title: "한국 vs 나이지리아 · 느린 망 검증",
    status: "live",
    format: "relay5",
    mode: "2v2",
    team_size: 2,
    language: "ko",
    difficulty: "intermediate",
    questions_per_game: 5,
    relay_games: RELAY,
    total_rounds: 5,
    round_index: 1,
    host_email: "jjuni6178@gmail.com",
    red_label: "한국어 1팀",
    blue_label: "한국어 2팀",
    red_names: ["jjuni6178", "guddmsdk54"],
    blue_names: ["Minaah", "Sulli"],
    red_emails: ["jjuni6178@gmail.com", "guddmsdk54@gmail.com"],
    blue_emails: ["opecoded2018@gmail.com", "nigerianseolli@gmail.com"],
    red_score: 0,
    blue_score: 0,
    tournament_id: "t-ss",
    bracket_match_id: `${id}__${matchKey}`,
  });
  const match = await admin.entities.BracketMatch.create({
    id: `${id}__${matchKey}`,
    tournament_id: "t-ss",
    match_key: matchKey,
    stage_key: "R16",
    round: 1,
    team_a: "한국어 1팀",
    team_b: "한국어 2팀",
    players_a: ["jjuni6178", "guddmsdk54"],
    players_b: ["Minaah", "Sulli"],
    scores_a: [0, 0],
    scores_b: [0, 0],
    team_score_a: 0,
    team_score_b: 0,
    winner: "",
    status: "live",
    result: "",
  });
  return { room, match };
}

// RTDB 방 선수 노드(참가자 폰·중계가 구독하는 live players) 대역
function livePlayersOf(room, progress = {}) {
  const list = [];
  ["red", "blue"].forEach((side) => {
    (room[`${side}_emails`] || []).forEach((email, index) => {
      const name = (room[`${side}_names`] || [])[index] || email.split("@")[0];
      list.push({
        uid: `u-${side}-${index}`,
        email,
        name,
        team: side,
        status: "submitted",
        score: progress[email] ?? 0,
        roundIndex: 5,
        roundScore: 0,
        accuracy: 100,
        elapsedMs: 20000,
      });
    });
  });
  return list;
}

async function liveRowsFromRtdb(code, room) {
  const tree = await rtdbGet(liveScoresPath(code));
  return { tree, rows: flattenLiveScoreTree(tree, room) };
}

async function gameScoreRows(base44, roomId) {
  return (await base44.asServiceRole.entities.GameScore.filter({ room_id: roomId }, { limit: 500 })).items || [];
}

const teamSum = (rows, side) =>
  (rows || []).filter((row) => row.team === side).reduce((sum, row) => sum + (Number(row.score) || 0), 0);

/* ── ① 한국(20ms) vs 나이지리아(3초 지연 + 오프라인 재연결) 전체 경기 ───────── */
test("① RTDB 단일 통로: 빠른 한국 팀 vs 느린 나이지리아 팀 — 5곳(트리·폰·카드·중계·Firestore) 490:470 100% 일치 · 0행 유실 0건", async () => {
  localStore.clear();
  clockOffset = 0;
  const base44 = makeBase44();
  const { room, match } = await seedLiveRoom(base44);
  const admin = base44.asServiceRole;

  // 대기 큐(오프라인 중 라운드 완료 → 재연결 시 재전송) — 실제 pendingScores 사용
  const { enqueuePendingScore, flushPendingScores, pendingScoreCount } = await import("@/lib/pendingScores");

  const sendToServer = async (email, name, roundIndex, score, submittedAt) => {
    // 서버 제출(호환성 백업). Sulli 는 Firestore 제출이 전부 타임아웃으로 유실되는 상황을 흉내낸다.
    if (email === "nigerianseolli@gmail.com") return { timedOut: true };
    return submitRoomScore(base44, { email, full_name: name }, {
      roomId: room.id,
      gameType: RELAY[roundIndex - 1],
      score,
      accuracy: 100,
      combo: 0,
      roundIndex,
      elapsedMs: 20000,
      submittedAt,
      total: 5,
    });
  };

  const playRound = async (player, side, roundIndex, { delayMs, offline = false } = {}) => {
    const score = player.rounds[roundIndex - 1];
    const submittedAt = Date.now();
    if (offline) {
      // 오프라인: RTDB 쓰기도 실패 → localStorage 백업 큐에만 남는다.
      enqueuePendingScore({
        roomId: room.id,
        roomCode: room.code,
        email: player.email,
        gameType: RELAY[roundIndex - 1],
        score,
        accuracy: 100,
        combo: 0,
        roundIndex,
        elapsedMs: 20000,
        submittedAt,
        total: 5,
        at: submittedAt,
      });
      return;
    }
    await sleep(delayMs);
    // ① RTDB 단일 통로(경량·즉시·멱등 max) — Firestore 를 기다리지 않는다.
    const saved = await publishLiveScore({
      code: room.code,
      email: player.email,
      roundIndex,
      score,
      accuracy: 100,
      combo: 0,
      elapsedMs: 20000,
      total: 5,
      correct: 5,
      submittedAt,
      gameType: RELAY[roundIndex - 1],
      team: side,
      name: player.name,
    });
    assert.ok(saved, `${player.name} R${roundIndex} RTDB 기록 성공`);
    // ② 서버 제출은 백그라운드(호환성) — 실패해도 RTDB 점수는 이미 있다.
    try {
      await sendToServer(player.email, player.name, roundIndex, score, submittedAt);
    } catch {
      /* 타임아웃 — RTDB 점수가 진실이므로 무시 */
    }
  };

  // 한국 팀: 매 라운드 20ms 지연으로 순조롭게 완주
  const korea = (async () => {
    for (let round = 1; round <= 5; round += 1) {
      for (const player of TEAMS.red) await playRound(player, "red", round, { delayMs: FAST_MS });
    }
  })();

  // 나이지리아 팀: R1~R2 는 오프라인(큐 적재) → 재연결 → 3초 지연으로 R3~R5 완주
  const nigeria = (async () => {
    for (const side of ["blue"]) {
      for (let round = 1; round <= 2; round += 1) {
        for (const player of TEAMS[side]) await playRound(player, side, round, { offline: true });
      }
    }
    assert.equal(pendingScoreCount(room.id, "nigerianseolli@gmail.com"), 2, "오프라인 동안 Sulli 점수 2건이 큐에 남는다");
    // 재연결: 두 선수의 큐를 동시에 비운다(3초 망 지연).
    await Promise.all(
      TEAMS.blue.map(async (player) => {
        await sleep(SLOW_MS);
        await flushPendingScores(room.id, player.email, async (item) => {
          const saved = await publishLiveScore({
            code: item.roomCode || room.code,
            email: item.email,
            roundIndex: item.roundIndex,
            score: item.score,
            accuracy: item.accuracy,
            combo: item.combo,
            elapsedMs: item.elapsedMs,
            total: item.total,
            correct: 5,
            submittedAt: item.submittedAt,
            gameType: item.gameType,
            team: "blue",
            name: player.name,
          });
          if (!saved) throw new Error("rtdb-retry");
          try {
            await sendToServer(player.email, player.name, item.roundIndex, item.score, item.submittedAt);
          } catch {
            /* Firestore 타임아웃 — RTDB 가 진실 */
          }
        });
      }),
    );
    for (let round = 3; round <= 5; round += 1) {
      await Promise.all(
        TEAMS.blue.map((player) => playRound(player, "blue", round, { delayMs: SLOW_MS })),
      );
    }
  })();

  await Promise.all([korea, nigeria]);

  // ── 경기 종료(호스트/운영진 확정) — RTDB 트리에서 전원·전 라운드 점수를 읽어 1회 일괄 저장 ──
  const fsBefore = await gameScoreRows(base44, room.id);
  const { tree, rows: liveRows } = await liveRowsFromRtdb(room.code, room);
  assert.equal(liveRows.length, 20, "RTDB 점수 트리에 4명×5라운드 = 20행 전부(느린 팀 포함)");
  assert.equal(teamSum(liveRows, "red"), RED_TOTAL, "RTDB 트리 red 합계 490");
  assert.equal(teamSum(liveRows, "blue"), BLUE_TOTAL, "RTDB 트리 blue 합계 470");
  // Sulli 는 Firestore 제출이 전부 유실 → 확정 전 GameScore 에 행이 하나도 없다(0행 상태 재현)
  assert.equal(fsBefore.filter((row) => row.player_email === "nigerianseolli@gmail.com").length, 0, "확정 전 Sulli GameScore 0행");

  const finished = await finishRoomFor(base44, { email: "jjuni6178@gmail.com", role: "admin" }, { roomId: room.id });
  assert.equal(finished.room.status, "finished");
  assert.equal(finished.room.red_score, RED_TOTAL);
  assert.equal(finished.room.blue_score, BLUE_TOTAL);
  assert.equal(finished.room.winner, "red");

  // ── ① RTDB 점수 트리 === 최종 확정값 ──
  const { rows: liveRowsAfter } = await liveRowsFromRtdb(room.code, room);
  assert.equal(teamSum(liveRowsAfter, "red"), RED_TOTAL, "RTDB 점수 트리 === 방 red_score");
  assert.equal(teamSum(liveRowsAfter, "blue"), BLUE_TOTAL, "RTDB 점수 트리 === 방 blue_score");

  // ── ② 참가자 폰(useRoom: Firestore 행 + RTDB 트리 행 합친 rows) === ③ 개인 카드 합 ──
  const fsAfter = await gameScoreRows(base44, room.id);
  assert.equal(fsAfter.length, 20, "종료 시 Sulli 5행 포함 20행 전부 GameScore 에 1회 일괄 저장");
  for (const player of [...TEAMS.red, ...TEAMS.blue]) {
    const own = fsAfter.filter((row) => row.player_email === player.email);
    assert.equal(own.length, 5, `${player.name}: 5라운드 전부 저장(0행 유실 0건)`);
    assert.equal(
      savedTotalOf(fsAfter, player.email),
      player.rounds.reduce((a, b) => a + b, 0),
      `${player.name} 개인 합계 일치`,
    );
  }
  const roomDoc = await admin.entities.MatchRoom.get(room.id);
  const phoneRows = mergeScoreRows(fsAfter, liveRowsAfter);
  assert.equal(phoneRows.length, 20, "폰 rows: (선수,라운드) 중복 없이 20행");
  const players = livePlayersOf(roomDoc, {
    "jjuni6178@gmail.com": 250,
    "guddmsdk54@gmail.com": 240,
    "opecoded2018@gmail.com": 230,
    "nigerianseolli@gmail.com": 240,
  });
  const phoneBoard = liveScoreBoard({ rows: phoneRows, players, room: roomDoc, finished: true });
  assert.equal(phoneBoard.red.total, RED_TOTAL, "참가자 폰 팀 합계 red 490");
  assert.equal(phoneBoard.blue.total, BLUE_TOTAL, "참가자 폰 팀 합계 blue 470");
  for (const side of ["red", "blue"]) {
    const cardSum = Object.values(phoneBoard[side].byEmail).reduce((a, b) => a + b, 0);
    assert.equal(phoneBoard[side].total, cardSum, `${side}: 팀 합계 === 개인 카드 합`);
  }

  // ── ④ 16:9 중계 스코어보드(buildBroadcastModel — 같은 rows·같은 liveScoreBoard) ──
  const live = { status: "finished", players };
  const model = buildBroadcastModel({
    room: { ...roomDoc, status: "finished" },
    scores: phoneRows,
    questions: [],
    tournaments: [],
    live,
  });
  assert.equal(model.red.score, RED_TOTAL, "중계 red 490");
  assert.equal(model.blue.score, BLUE_TOTAL, "중계 blue 470");
  const broadcastRedCards = model.red.players.reduce((sum, player) => sum + (Number(player.score) || 0), 0);
  const broadcastBlueCards = model.blue.players.reduce((sum, player) => sum + (Number(player.score) || 0), 0);
  assert.equal(broadcastRedCards, RED_TOTAL, "중계 카드 합 === 중계 팀 합계(red)");
  assert.equal(broadcastBlueCards, BLUE_TOTAL, "중계 카드 합 === 중계 팀 합계(blue)");
  assert.equal(model.sheet.totals.red.score, RED_TOTAL, "중계 결과지 red 490");
  assert.equal(model.sheet.totals.blue.score, BLUE_TOTAL, "중계 결과지 blue 470");
  assert.equal(model.winnerSide, "red");

  // ── ⑤ Firestore 최종 MatchRoom / BracketMatch ──
  assert.equal(roomDoc.red_score, RED_TOTAL);
  assert.equal(roomDoc.blue_score, BLUE_TOTAL);
  assert.equal(roomDoc.status, "finished");
  const matchDoc = await admin.entities.BracketMatch.get(match.id);
  assert.equal(matchDoc.team_score_a, RED_TOTAL, "BracketMatch team_score_a 490");
  assert.equal(matchDoc.team_score_b, BLUE_TOTAL, "BracketMatch team_score_b 470");
  assert.deepEqual(matchDoc.scores_a, [250, 240]);
  assert.deepEqual(matchDoc.scores_b, [230, 240]);
  assert.equal(matchDoc.winner, "한국어 1팀");
  assert.equal(matchDoc.result, "NORMAL");
  assert.equal(matchDoc.status, "finished");

  // 5곳 전부 동일
  const values = {
    rtdbTree: [teamSum(liveRowsAfter, "red"), teamSum(liveRowsAfter, "blue")],
    phone: [phoneBoard.red.total, phoneBoard.blue.total],
    cardSum: [
      Object.values(phoneBoard.red.byEmail).reduce((a, b) => a + b, 0),
      Object.values(phoneBoard.blue.byEmail).reduce((a, b) => a + b, 0),
    ],
    broadcast: [model.red.score, model.blue.score],
    firestore: [roomDoc.red_score, roomDoc.blue_score],
    bracket: [matchDoc.team_score_a, matchDoc.team_score_b],
  };
  for (const [label, pair] of Object.entries(values)) {
    assert.deepEqual(pair, [RED_TOTAL, BLUE_TOTAL], `${label} === 490:470`);
  }

  // ── 멱등: 같은 방을 다시 확정해도 중복 저장·점수 변화 없음 ──
  const again = await finishRoomFor(base44, { email: "jjuni6178@gmail.com", role: "admin" }, { roomId: room.id });
  assert.equal(again.room.status, "finished");
  const fsAgain = await gameScoreRows(base44, room.id);
  assert.equal(fsAgain.length, 20, "재확정에도 GameScore 20행 그대로(중복 0)");
  const rec = await reconcileRoom(base44, room.id, { email: "system" }, "멱등 재집계");
  assert.equal(rec.red, RED_TOTAL);
  assert.equal(rec.blue, BLUE_TOTAL);
  assert.equal(rec.changed, false, "이미 일치 — 재집계로 바뀌는 값 없음");

  // ── 단조 max: 같은 라운드에 더 낮은 점수가 다시 와도 깎이지 않는다 ──
  const lower = await publishLiveScore({
    code: room.code,
    email: "nigerianseolli@gmail.com",
    roundIndex: 3,
    score: 10,
    accuracy: 20,
    total: 5,
    submittedAt: Date.now(),
    team: "blue",
    name: "Sulli",
  });
  assert.equal(Number(lower.score), 50, "재전송된 낮은 점수(10)는 무시 — max(50) 유지");

  // ── 큐 비움 확인 ──
  assert.equal(pendingScoreCount(room.id, "nigerianseolli@gmail.com"), 0, "재연결 후 Sulli 큐 비움");
  assert.equal(pendingScoreCount(room.id, "opecoded2018@gmail.com"), 0, "재연결 후 Minaah 큐 비움");
});

/* ── ② 확정 후 5분 구제창: RTDB 에 늦게 도착한 점수 자가 치유 ─────────────── */
test("② 확정 후 5분 구제창 — RTDB 단일 경로에 늦게 도착한 Sulli 점수 반영 + Firestore 재집계(자가 치유)", async () => {
  localStore.clear();
  clockOffset = 0;
  const base44 = makeBase44();
  const { room, match } = await seedLiveRoom(base44, "room-late", "LATE01", "R16-2");
  const admin = base44.asServiceRole;

  // Sulli 의 마지막 라운드(R5 40점)를 제외하고 모두 RTDB에 기록 → 확정
  for (const side of ["red", "blue"]) {
    for (const player of TEAMS[side]) {
      for (let round = 1; round <= 5; round += 1) {
        if (player.email === "nigerianseolli@gmail.com" && round === 5) continue;
        await publishLiveScore({
          code: room.code,
          email: player.email,
          roundIndex: round,
          score: player.rounds[round - 1],
          accuracy: 100,
          total: 5,
          submittedAt: Date.now(),
          gameType: RELAY[round - 1],
          team: side,
          name: player.name,
        });
      }
    }
  }
  const first = await finishRoomFor(base44, { email: "jjuni6178@gmail.com", role: "admin" }, { roomId: room.id });
  assert.equal(first.room.blue_score, BLUE_TOTAL - 40, "확정 시점 blue = 470-40 = 430 (Sulli R5 미도착)");
  assert.equal(first.room.red_score, RED_TOTAL);
  const finishedAt = Date.parse(first.room.finished_at);

  // 2분 뒤(RTDB 도착 지연 2분 · 구제창 5분 안) — 폰은 RTDB에 먼저 쓰고, 서버 제출이 늦게 도착
  clockOffset = finishedAt + 120_000 - BASE;
  const clientAt = finishedAt - 1000; // 라운드를 실제로 마친 시각(확정 1초 전)
  await publishLiveScore({
    code: room.code,
    email: "nigerianseolli@gmail.com",
    roundIndex: 5,
    score: 40,
    accuracy: 100,
    total: 5,
    submittedAt: clientAt,
    gameType: RELAY[4],
    team: "blue",
    name: "Sulli",
  });
  const late = await submitRoomScore(
    base44,
    { email: "nigerianseolli@gmail.com", full_name: "Sulli" },
    {
      roomId: room.id,
      gameType: RELAY[4],
      score: 40,
      accuracy: 100,
      combo: 0,
      roundIndex: 5,
      elapsedMs: 20000,
      submittedAt: clientAt,
      total: 5,
    },
  );
  assert.equal(late.lateReconciled, true, "구제창 안 지연 점수 반영");
  assert.equal(late.red, RED_TOTAL);
  assert.equal(late.blue, BLUE_TOTAL, "재집계 후 blue 470");

  const fsRows = await gameScoreRows(base44, room.id);
  assert.equal(fsRows.length, 20, "GameScore 20행(지연 도착 1행 포함)");
  const sulli = fsRows.filter((row) => row.player_email === "nigerianseolli@gmail.com");
  assert.equal(sulli.length, 5, "Sulli 5행 전부 — 0행 유실 0건");
  const roomDoc = await admin.entities.MatchRoom.get(room.id);
  assert.equal(roomDoc.blue_score, BLUE_TOTAL);
  const matchDoc = await admin.entities.BracketMatch.get(match.id);
  assert.equal(matchDoc.team_score_b, BLUE_TOTAL);
  assert.deepEqual(matchDoc.scores_b, [230, 240]);
  assert.equal(matchDoc.result, "NORMAL");
  // RTDB 트리도 같은 값
  const { rows: liveRows } = await liveRowsFromRtdb(room.code, room);
  assert.equal(teamSum(liveRows, "blue"), BLUE_TOTAL, "RTDB 트리 blue 470");

  // 구제창(5분) 밖 도착 — 점수는 바꾸지 않고 late_expired 로 기록만 남긴다
  clockOffset = finishedAt + LATE_SCORE_GRACE_MS + 600_000 - BASE;
  const expired = await submitRoomScore(
    base44,
    { email: "opecoded2018@gmail.com", full_name: "Minaah" },
    {
      roomId: room.id,
      gameType: RELAY[0],
      score: 50,
      accuracy: 100,
      combo: 0,
      roundIndex: 6, // 저장된 행이 없는 라운드 — 구제창 밖이면 기록만 남기고 버린다
      elapsedMs: 20000,
      submittedAt: Date.now(),
      total: 5,
    },
  );
  assert.equal(expired.lateExpired, true, "5분 구제창 밖 — 점수 변경 없이 기록");
  assert.equal(expired.blue, BLUE_TOTAL);
  const audits = (await admin.entities.AuditLog.list()).items;
  assert.ok(audits.some((row) => row.action === "score.late_expired"));
});

/* ── ③ 연결 불안정 배너: 실제 오프라인일 때만(false) · 온라인 복구 시 true ──── */
test("③ 연결 상태 구독: .info/connected + online/offline — 오프라인일 때만 배너(7개 언어 문구 존재)", () => {
  const lib = src("lib/rtdbLiveScores.js");
  assert.match(lib, /\.info\/connected/);
  assert.match(lib, /addEventListener\("online"/);
  assert.match(lib, /addEventListener\("offline"/);

  // 최소 window/navigator 대역으로 실제 동작 확인
  const listeners = {};
  globalThis.window = {
    addEventListener: (type, fn) => {
      (listeners[type] = listeners[type] || []).push(fn);
    },
    removeEventListener: (type, fn) => {
      listeners[type] = (listeners[type] || []).filter((item) => item !== fn);
    },
  };
  const prevNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true });
  const seen = [];
  let stop;
  try {
    stop = subscribeConnectionState((ok) => seen.push(ok));
    Object.defineProperty(globalThis, "navigator", { value: { onLine: false }, configurable: true });
    (listeners.offline || []).forEach((fn) => fn());
    Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true });
    (listeners.online || []).forEach((fn) => fn());
  } finally {
    stop?.();
    globalThis.window = undefined;
    if (prevNavigator === undefined) delete globalThis.navigator;
    else Object.defineProperty(globalThis, "navigator", { value: prevNavigator, configurable: true });
  }
  assert.equal(seen[0], true, "정상 온라인 — 배너 없음");
  assert.ok(seen.includes(false), "오프라인 이벤트 — 배너 표시");
  assert.equal(seen[seen.length - 1], true, "online 복귀 — 배너 숨김");

  // 문구: 한국어 + 7개 언어 전부(ko,en,id,ar,ja,zh,my,vi)
  const key = "연결 불안정 — 자동 재연결 중...";
  const langs = ["ko", "en", "id", "ar", "ja", "zh", "my", "vi"];
  const texts = langs.map((code) => roomText(code, key));
  assert.equal(texts[0], key);
  texts.slice(1).forEach((text, index) => {
    assert.ok(text && text !== key, `${langs[index + 1]} 번역 존재: ${text}`);
  });
  assert.equal(new Set(texts).size, 8, "8개 언어 모두 서로 다른 문구");
  // RoomArena 가 배너를 연결 상태에만 렌더한다
  const arena = src("components/rooms/RoomArena.jsx");
  assert.match(arena, /!connected && \(/);
  assert.match(arena, /tUi\("연결 불안정 — 자동 재연결 중\.\.\."\)/);
  assert.match(arena, /data-testid="rtdb-reconnect-banner"/);
});

/* ── ④ 구조: 단일 통로 배선(클라이언트 쓰기·읽기·확정) ──────────────────── */
test("④ 단일 통로 배선: 폰은 RTDB에 먼저 쓰고 · useRoom/중계는 같은 RTDB 점수 트리를 읽고 · finalizeRoom 은 RTDB에서 읽어 1회 일괄 저장", () => {
  const arena = src("components/rooms/RoomArena.jsx");
  // 제출 시 RTDB 단일 경로에 즉시 기록 + 실패 시 localStorage 큐
  assert.match(arena, /publishLiveScoreNow\(\{ \.\.\.payload, total: questionCount \}\)/);
  assert.match(arena, /if \(!liveSaved\) enqueuePendingScore\(queuedItem\)/);
  // 큐 재전송도 RTDB 먼저 → 실패하면 큐에 남긴다 (2026-12-30 R16-1 P0①: 앱 루트 전역 엔진 pendingScoreFlush.js 로 이동)
  const flushEngine = src("lib/pendingScoreFlush.js");
  assert.match(flushEngine, /const liveSaved = await publishLiveScore\(\{/);
  assert.match(flushEngine, /if \(!liveSaved\) throw new Error\("rtdb-live-score-retry"\);/);
  assert.match(arena, /flushPendingScoresGlobalNow\(\)/);

  const hook = src("hooks/useArenaData.js");
  assert.match(hook, /rtdbSubscribe\(\s*liveScoresPath\(code\)/);
  assert.match(hook, /mergeScoreRows\(scores, flattenLiveScoreTree\(liveScoreTree, mergedRoom \|\| room\)\)/);

  const broadcast = src("lib/broadcast.js");
  assert.match(broadcast, /liveScoreBoard\(\{ rows: rowList, players: livePlayersAll, room: source, finished \}\)/);
  assert.match(broadcast, /liveBoard\?\.\[side\]\?\.byEmail\?\.\[key\]/);

  const server = src("lib/arena.server.js");
  assert.match(server, /const liveRows = await rtdbLiveScoreRowsOf\(room\);/);
  // 2026-12-25 (N1): 공식 집계 원본은 GameScore 하나 — RTDB 미러는 승격만 하고 합계는 GameScore 로.
  assert.match(server, /promoteLiveScoresAndReadGameScore\(admin, room, dbRows, liveRows\)/);
  assert.match(server, /persistMergedScoreRows\(admin, room, mergeScoreRows\(base, liveRows\), base\)/);
  assert.match(server, /let scoreRows = gameScoreRows;/);
  assert.match(server, /async function finalizeRoomWithRetry/);
  assert.match(server, /finalize_idem/);
  assert.match(server, /finalizeRoomWithRetry\(base44, room, \{/);

  const scores = src("lib/rtdbLiveScores.js");
  assert.match(scores, /export const LIVE_ROOT = "arenaV5\/live";/);
  assert.match(scores, /liveRoundPath = \(code, email, roundIndex\)/);
  assert.match(scores, /idemKey|idempotency/);
  assert.equal(safeEmailKey("nigerianseolli@gmail.com"), "nigerianseolli_gmail_com");
  assert.equal(roundKeyOf(3), "R3");
});
