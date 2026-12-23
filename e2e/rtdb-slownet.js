// RTDB 단일 통로 — 가상 한국(20ms) vs 나이지리아(3초 지연·Slow 3G·중간 오프라인→재연결) E2E 하네스.
// 실제 앱 모듈(rtdbLiveScores · scoreMath · broadcast · arena.server · pendingScores)을 브라우저에서
// 그대로 실행한다. RTDB 전송(firebase.js)은 이 배포판에서 Firestore `_rt` 문서(_rt/arenaV5/live/...)
// 이므로, CDP Network.emulateNetworkConditions 로 탭별 지연·대역폭·오프라인을 실제로 건다.
// 테스트 방 코드는 매 실행 임의(QA...), 실행 후 `_rt` 문서는 정리한다(기존 대회 데이터 무변경).
import { initStore, getFirestoreHandles } from "@/api/localClient";
import { signInWithEmailAndPassword } from "firebase/auth";
import {
  publishLiveScore,
  flattenLiveScoreTree,
  mergeScoreRows,
  liveScoresPath,
  subscribeConnectionState,
} from "@/lib/rtdbLiveScores";
import { rtdbGet } from "@/lib/firebase";
import { liveScoreBoard } from "@/lib/scoreMath";
import { buildBroadcastModel } from "@/lib/broadcast";
import { finishRoomFor } from "@/lib/arena.server";
import { roomText } from "@/lib/roomText";
import { enqueuePendingScore, flushPendingScores, pendingScoreCount } from "@/lib/pendingScores";

const params = new URLSearchParams(location.search);
const ROLE = params.get("role") || "kr";
const CODE = (params.get("code") || "E2E001").toUpperCase();
const RELAY = ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"];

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

const ROOM_ID = `e2e_${CODE}`;
const ROOM = {
  id: ROOM_ID,
  code: CODE,
  title: "가상 한국 vs 나이지리아 · RTDB 단일 통로 검증",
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
  tournament_id: `e2e_t_${CODE}`,
  bracket_match_id: `${ROOM_ID}__R16-1`,
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const state = { connected: true, phase: "idle", log: [], bannerShownCount: 0, bannerHiddenAfterShown: false };

const $ = (id) => document.getElementById(id);
const log = (line) => {
  state.log.push(`${new Date().toISOString().slice(11, 23)} ${line}`);
  $("log").textContent = state.log.join("\n");
};

function renderBanner() {
  const el = $("conn-banner");
  if (!state.connected) {
    state.bannerShownCount += 1;
    el.textContent = roomText("ko", "연결 불안정 — 자동 재연결 중...");
    el.classList.add("show");
  } else {
    if (state.bannerShownCount > 0) state.bannerHiddenAfterShown = true;
    el.classList.remove("show");
  }
}

subscribeConnectionState((ok) => {
  const next = ok !== false;
  if (next !== state.connected) log(next ? "connected ✓ (배너 숨김)" : "offline ✗ (연결 불안정 배너 표시)");
  state.connected = next;
  renderBanner();
});

/* ── 가짜 base44(경기 기록용 인메모리 — 프로덕션 MatchRoom/GameScore 는 건드리지 않는다) ── */
function makeFakeBase44(seed = {}) {
  const collections = new Map();
  let seq = 0;
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const matchQuery = (doc, q) => Object.entries(q || {}).every(([k, v]) => doc[k] === v);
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
        if (!doc) throw new Error(`${name}.update not found ${id}`);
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
      async filter(q = {}, opts = {}) {
        let rows = [...map.values()].filter((doc) => matchQuery(doc, q));
        if (opts.limit) rows = rows.slice(0, opts.limit);
        return { items: clone(rows) };
      },
      async list() {
        return { items: clone([...map.values()]) };
      },
      async count(q = {}) {
        return [...map.values()].filter((doc) => matchQuery(doc, q)).length;
      },
      _map: map,
    };
    collections.set(name, api);
    return api;
  }
  const entities = new Proxy({}, { get: (_, name) => entity(String(name)) });
  for (const [name, rows] of Object.entries(seed)) rows.forEach((row) => entity(name).create(row));
  return { asServiceRole: { entities } };
}

let fakeBase44 = null;
let krRows = [];

async function seedRoom() {
  fakeBase44 = makeFakeBase44({
    Tournament: [{ id: ROOM.tournament_id, name: "가상 한국 vs 나이지리아 E2E", status: "live" }],
    MatchRoom: [{ ...ROOM }],
    BracketMatch: [
      {
        id: `${ROOM_ID}__R16-1`,
        tournament_id: ROOM.tournament_id,
        match_key: "R16-1",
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
      },
    ],
  });
}

function livePlayersOf(roomDoc) {
  const list = [];
  ["red", "blue"].forEach((side) => {
    (roomDoc[`${side}_emails`] || []).forEach((email, index) => {
      list.push({
        uid: `u-${side}-${index}`,
        email,
        name: (roomDoc[`${side}_names`] || [])[index] || email.split("@")[0],
        team: side,
        status: "submitted",
        score: 0,
        roundIndex: 5,
        roundScore: 0,
        accuracy: 100,
        elapsedMs: 20000,
      });
    });
  });
  return list;
}

const sum = (rows, side) => rows.filter((r) => r.team === side).reduce((a, r) => a + (Number(r.score) || 0), 0);

async function readTreeRows() {
  const tree = await rtdbGet(liveScoresPath(CODE));
  return flattenLiveScoreTree(tree, ROOM);
}

function renderBoard(board) {
  ["red", "blue"].forEach((side) => {
    $(`${side}-total`).textContent = String(board[side].total);
    const cards = $(`${side}-cards`);
    cards.innerHTML = "";
    board[side].emails.forEach((email) => {
      const row = document.createElement("div");
      row.className = "card";
      const name = [...TEAMS.red, ...TEAMS.blue].find((p) => p.email === email)?.name || email;
      row.innerHTML = `<span>${name}</span><b data-email="${email}">${board[side].byEmail[email] ?? 0}</b>`;
      cards.appendChild(row);
    });
  });
}

async function publishFor(player, side, roundIndex, { timeoutMs = 0 } = {}) {
  const score = player.rounds[roundIndex - 1];
  const submittedAt = Date.now();
  const call = publishLiveScore({
    code: CODE,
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
  const saved = timeoutMs ? await Promise.race([call, sleep(timeoutMs).then(() => null)]) : await call;
  return { saved, score, submittedAt };
}

/* ── 한국 팀(빠른 망): RTDB 즉시 기록 + Firestore 백업 성공 ── */
async function krPlay() {
  state.phase = "kr-playing";
  await seedRoom();
  for (let round = 1; round <= 5; round += 1) {
    for (const player of TEAMS.red) {
      const { saved } = await publishFor(player, "red", round);
      if (!saved) log(`KR ${player.name} R${round} RTDB 실패 — 큐 적재`);
    }
    krRows.push(...TEAMS.red.map((player) => ({ player_email: player.email, player_name: player.name, team: "red", round_index: round, score: player.rounds[round - 1], accuracy: 100, elapsed_ms: 20000, game_type: RELAY[round - 1] })));
    log(`KR R${round} 완료`);
  }
  // Minaah(나이지리아 1번)는 서버(Firestore) 백업도 성공, Sulli 는 전부 타임아웃으로 유실된 상황 재현
  for (let round = 1; round <= 5; round += 1) {
    const minaah = TEAMS.blue[0];
    krRows.push({ player_email: minaah.email, player_name: minaah.name, team: "blue", round_index: round, score: minaah.rounds[round - 1], accuracy: 100, elapsed_ms: 20000, game_type: RELAY[round - 1] });
  }
  for (const row of krRows) {
    await fakeBase44.asServiceRole.entities.GameScore.setMerge(`gs_${ROOM_ID}_${row.player_email.replace(/[^a-z0-9]/g, "_")}_${row.round_index}`, { ...row, room_id: ROOM_ID, room_code: CODE });
  }
  state.phase = "kr-done";
}

/* ── 나이지리아 팀(느린 망): R1~2 오프라인(큐 적재) → 재연결 → 3초 지연 ── */
async function ngOffline() {
  state.phase = "ng-offline";
  for (let round = 1; round <= 2; round += 1) {
    for (const player of TEAMS.blue) {
      const { saved, score, submittedAt } = await publishFor(player, "blue", round, { timeoutMs: 1200 });
      if (!saved) {
        enqueuePendingScore({
          roomId: ROOM_ID,
          roomCode: CODE,
          email: player.email,
          gameType: RELAY[round - 1],
          score,
          accuracy: 100,
          combo: 0,
          roundIndex: round,
          elapsedMs: 20000,
          submittedAt,
          total: 5,
          at: submittedAt,
        });
        log(`NG ${player.name} R${round} 오프라인 → 큐 적재`);
      } else {
        log(`NG ${player.name} R${round} (오프라인 중이지만 전송됨)`);
      }
    }
  }
  state.phase = "offline-queued";
}

async function ngOnline() {
  state.phase = "ng-flushing";
  await Promise.all(
    TEAMS.blue.map((player) =>
      flushPendingScores(ROOM_ID, player.email, async (item) => {
        const saved = await publishLiveScore({
          code: item.roomCode || CODE,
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
        if (!saved) throw new Error("rtdb-live-score-retry");
      }),
    ),
  );
  log("NG 재연결 — 큐 비움 완료");
  state.phase = "ng-playing";
  for (let round = 3; round <= 5; round += 1) {
    await Promise.all(
      TEAMS.blue.map((player) => publishFor(player, "blue", round)),
    );
    log(`NG R${round} 완료`);
  }
  state.phase = "ng-done";
}

/* ── KR 탭: 종료 확정(1회 일괄 저장) + 최종 상태 산출 ── */
async function finalize() {
  const treeRows = await readTreeRows();
  const finished = await finishRoomFor(fakeBase44, { email: "jjuni6178@gmail.com", role: "admin" }, { roomId: ROOM_ID });
  const admin = fakeBase44.asServiceRole;
  const roomDoc = await admin.entities.MatchRoom.get(ROOM_ID);
  const matchDoc = await admin.entities.BracketMatch.get(`${ROOM_ID}__R16-1`);
  const gameScores = (await admin.entities.GameScore.filter({ room_id: ROOM_ID }, { limit: 500 })).items;
  const treeAfter = await readTreeRows();
  return {
    code: CODE,
    roomId: ROOM_ID,
    room: roomDoc,
    match: matchDoc,
    gameScores,
    treeBefore: { red: sum(treeRows, "red"), blue: sum(treeRows, "blue"), rows: treeRows.length },
    treeAfter: { red: sum(treeAfter, "red"), blue: sum(treeAfter, "blue"), rows: treeAfter.length },
    sullyRowsBeforeFinalize: krRows.filter((r) => r.player_email === "nigerianseolli@gmail.com").length,
    finishedStatus: finished.room?.status,
  };
}

/* ── 참가자 폰 스코어보드(KR·NG 모두 같은 RTDB 트리 + GameScore 행) ── */
async function phoneState(snapshot) {
  const treeRows = await readTreeRows();
  const fsRows = snapshot?.gameScores || [];
  const rows = mergeScoreRows(fsRows, treeRows);
  const finished = snapshot?.room?.status === "finished";
  const board = liveScoreBoard({ rows, players: livePlayersOf(snapshot?.room || ROOM), room: snapshot?.room || ROOM, finished });
  renderBoard(board);
  return {
    tree: { red: sum(treeRows, "red"), blue: sum(treeRows, "blue"), rows: treeRows.length },
    board,
    rowsCount: rows.length,
    queueLeft: {
      minaah: pendingScoreCount(ROOM_ID, "opecoded2018@gmail.com"),
      sulli: pendingScoreCount(ROOM_ID, "nigerianseolli@gmail.com"),
    },
  };
}

/* ── 16:9 중계 화면 ── */
async function renderBroadcast(snapshot) {
  document.body.classList.add("cast");
  $("title").textContent = `16:9 중계 스코어보드 — ${ROOM.red_label} vs ${ROOM.blue_label} (${CODE})`;
  const treeRows = await readTreeRows();
  const rows = mergeScoreRows(snapshot.gameScores, treeRows);
  const livePlayers = livePlayersOf(snapshot.room);
  const model = buildBroadcastModel({
    room: { ...snapshot.room, status: "finished" },
    scores: rows,
    questions: [],
    tournaments: [],
    live: { status: "finished", players: livePlayers },
  });
  renderBoard({
    red: { total: model.red.score, emails: model.red.players.map((p) => p.email), byEmail: Object.fromEntries(model.red.players.map((p) => [p.email, p.score])) },
    blue: { total: model.blue.score, emails: model.blue.players.map((p) => p.email), byEmail: Object.fromEntries(model.blue.players.map((p) => [p.email, p.score])) },
  });
  const redCards = model.red.players.reduce((a, p) => a + (Number(p.score) || 0), 0);
  const blueCards = model.blue.players.reduce((a, p) => a + (Number(p.score) || 0), 0);
  return {
    red: model.red.score,
    blue: model.blue.score,
    redCards,
    blueCards,
    sheet: model.sheet.totals,
    winnerSide: model.winnerSide,
  };
}

window.__e2e = {
  ready: false,
  role: ROLE,
  state,
  startKR: () => {
    krPlay().catch((e) => {
      state.phase = "error";
      log(`KR ERROR ${e?.message || e}`);
    });
    return true;
  },
  startNGAway: () => {
    ngOffline().catch((e) => {
      state.phase = "error";
      log(`NG ERROR ${e?.message || e}`);
    });
    return true;
  },
  startNGOnline: () => {
    ngOnline().catch((e) => {
      state.phase = "error";
      log(`NG ERROR ${e?.message || e}`);
    });
    return true;
  },
  finalize,
  phoneState,
  renderBroadcast,
  pendingState: () => ({ minaah: pendingScoreCount(ROOM_ID, "opecoded2018@gmail.com"), sulli: pendingScoreCount(ROOM_ID, "nigerianseolli@gmail.com") }),
};

(async () => {
  document.body.classList.toggle("cast", ROLE === "cast");
  $("title").textContent = `RTDB 단일 통로 E2E — ${ROLE === "kr" ? "한국 팀(20ms)" : ROLE === "ng" ? "나이지리아 팀(3초·Slow 3G)" : "16:9 중계"} · ${CODE}`;
  await initStore();
  // 이 프로젝트는 익명 로그인이 꺼져 있어, E2E 전용 임시 계정으로 로그인해 _rt 문서에 접근한다.
  // (계정은 드라이버가 만든다 · 실행 후 accounts:delete 로 삭제)
  const email = params.get("email") || "";
  const password = params.get("password") || "";
  if (email && password) {
    try {
      const h = getFirestoreHandles();
      if (h.ready && h.auth) await signInWithEmailAndPassword(h.auth, email, password);
      log(`signed in (${email})`);
    } catch (e) {
      log(`sign-in failed: ${e?.code || e?.message}`);
    }
  }
  renderBanner();
  window.__e2e.ready = true;
  log(`ready (${ROLE}) store=${typeof localStorage !== "undefined" ? "localStorage" : "none"}`);
})();
