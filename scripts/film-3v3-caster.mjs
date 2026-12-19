// 영어 3:3 방탈출 생중계 촬영 — 라이브 방을 실제로 열고 6명(Blue vs Red) 경주를
// 중계 화면에서 실시간 프레임(CDP screencast)으로 담고, 캐스터가 실제로 말한
// 영어 TTS(MP3)를 타임라인에 그대로 기록한다.
//
//   node scripts/film-3v3-caster.mjs
//
// 산출물 (film3v3/)
//   frames/f00000.jpg …   중계 화면 프레임(촬영 시각 기록)
//   audio/NN.mp3          캐스터가 실제로 발화한 성우 음성
//   timeline.json         프레임 시각 · 음성 시작 시각 · 캐스터 자막 이력
//   room.json             촬영에 쓴 방 코드(끝나면 지운다)
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { buildEscapeMap } from "../src/lib/escapeRoom.js";

const BASE = process.env.BASE || "https://henry88587113-tech.github.io";
const PREFIX = process.env.PREFIX ?? "/battlelingo-app";
// GitHub 배포판은 RTDB 대신 Firestore `_rt/{경로}` 문서로 실시간 트리를 흉내 낸다.
// 참가자 상태도 같은 규격(_rt 문서)으로 써야 중계 화면이 즉시 읽는다.
const FS_KEY = "AIzaSyC8pjfIjxip0xc-PY9Dl-HSU4YHv-raXGM";
const FS_PROJECT = "battlelingo-app-gh";
const FS_BASE = `https://firestore.googleapis.com/v1/projects/${FS_PROJECT}/databases/(default)/documents`;
const OUT = process.env.OUT || "/workspace/work/bl_main/film3v3";
const DURATION_MS = Number(process.env.DURATION_MS || 46000);
const ROOM_TITLE = process.env.ROOM_TITLE || "BattleLingo 3v3 Escape · Live Finals";

const enc = (p) => encodeURIComponent(String(p).replace(/^\/+|\/+$/g, ""));

function toFs(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toFs) } };
  if (typeof value === "object") {
    return { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toFs(v)])) } };
  }
  return { stringValue: String(value) };
}

function fromFs(field) {
  if (!field) return null;
  if (field.stringValue !== undefined) return field.stringValue;
  if (field.integerValue !== undefined) return Number(field.integerValue);
  if (field.doubleValue !== undefined) return Number(field.doubleValue);
  if (field.booleanValue !== undefined) return field.booleanValue;
  if (field.nullValue !== undefined) return null;
  if (field.mapValue) return Object.fromEntries(Object.entries(field.mapValue.fields || {}).map(([k, v]) => [k, fromFs(v)]));
  if (field.arrayValue) return (field.arrayValue.values || []).map(fromFs);
  return null;
}

const docUrl = (pathname) => `${FS_BASE}/_rt/${encodeURIComponent(enc(pathname))}?key=${FS_KEY}`;

async function fsSet(pathname, value) {
  const res = await fetch(docUrl(pathname), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fields: {
        p: { stringValue: enc(pathname) },
        path: { stringValue: String(pathname).replace(/^\/+|\/+$/g, "") },
        v: toFs(value),
        updated: { stringValue: new Date().toISOString() },
      },
    }),
  });
  if (!res.ok) throw new Error(`fsSet ${pathname} ${res.status} ${await res.text()}`);
  return true;
}

async function fsPatch(pathname, patch) {
  const jobs = Object.entries(patch || {})
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => fsSet(`${pathname}/${key}`, value));
  await Promise.all(jobs);
}

async function fsDelete(pathname) {
  const res = await fetch(docUrl(pathname), { method: "DELETE" });
  return res.ok || res.status === 404;
}

async function fsGet(pathname) {
  const res = await fetch(docUrl(pathname));
  if (!res.ok) return null;
  const doc = await res.json();
  return fromFs(doc?.fields?.v);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...args) => console.log(new Date().toISOString().slice(11, 23), ...args);

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(`${OUT}/frames`, { recursive: true });
fs.mkdirSync(`${OUT}/audio`, { recursive: true });

const browser = await chromium.launch({
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--disable-gpu", "--force-device-scale-factor=1"],
  executablePath:
    process.env.CHROME || "/workspace/tools/pwbrowsers/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell",
});

/* ─────────────── 1) 실제 3:3 영어 방 만들기(운영자 화면 그대로) ─────────────── */
const hostCtx = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const host = await hostCtx.newPage();
host.on("pageerror", (e) => log("[host pageerror]", String(e.message).slice(0, 160)));
await host.goto(`${BASE}${PREFIX}/login`, { waitUntil: "domcontentloaded" });
await host.locator("#login-email").waitFor({ state: "visible", timeout: 30000 });
await host.locator("#login-email").fill((process.env.BATTLELINGO_ADMIN_EMAIL || ""));
await host.locator("#login-password").fill((process.env.BATTLELINGO_ADMIN_PASSWORD || ""));
await host.click('button[type="submit"]');
await host.waitForTimeout(5000);
log("login done", host.url());

await host.goto(`${BASE}${PREFIX}/escape`, { waitUntil: "domcontentloaded" });
await host.waitForTimeout(4500);
await host.getByRole("button", { name: /방 만들기/ }).first().click();
await host.waitForTimeout(1600);
await host.locator('[data-testid="escape-teammode-3v3"]').click();
await host.waitForTimeout(400);
await host.getByRole("button", { name: "English", exact: true }).first().click();
await host.waitForTimeout(300);
await host.locator('input[placeholder*="방탈출"]').first().fill(ROOM_TITLE);
await host.waitForTimeout(200);
await host.getByRole("button", { name: /방 만들고 대기실 열기/ }).first().click();
await host.waitForTimeout(8000);
const code = (host.url().match(/escape\/room\/([A-Z0-9]{4,8})/) || [])[1] || "";
log("room code", code, host.url());
await host.screenshot({ path: `${OUT}/create-room.png` });
if (!code) throw new Error("방 코드를 얻지 못했습니다");

const ROOM_PATH = `arenaV5/escape/rooms/${code}`;
const LOBBY_PATH = `arenaV5/escape/lobby/${code}`;
const room = await fsGet(ROOM_PATH);
const lobby = (await fsGet(LOBBY_PATH)) || {};
log(
  "room",
  JSON.stringify({ language: room?.language, teamMode: room?.teamMode, teamSize: room?.teamSize, seed: room?.mapSeed, q: (room?.questionSet || []).length, host: room?.hostUid }),
);

// 운영자(방장)가 대기실에 자동 입장한 기록은 지운다 — 경주에는 6명만 뛴다.
if (room?.hostUid) await fsDelete(`${ROOM_PATH}/players/${room.hostUid}`);
// 방·대기실 상태를 지금 live 로 확정한다(중계 화면이 첫 스냅샷부터 LIVE 로 뜨게).
// 시작 시각은 촬영 시작(=캐스터 켠 시점)보다 60초 앞 — 완주 순간에 경과 시간이 1:48 이 된다.
const preOpenAt = Date.now();
const plannedStartedAt = preOpenAt - 60000 - 400;
await fsSet(ROOM_PATH, { ...room, status: "live", startedAt: plannedStartedAt, countdownEndsAt: plannedStartedAt, playerCount: 6, updatedAt: Date.now() });
await fsSet(LOBBY_PATH, { ...lobby, status: "live", playerCount: 6, updatedAt: Date.now() });
await fsSet(`${ROOM_PATH}/playerCount`, 6);
await hostCtx.close();

/* ─────────────── 2) 6명(Blue 3 · Red 3) — 참가자 레코드 ─────────────── */
const map = buildEscapeMap(Number(room.mapSeed) || 1, room.tierCounts || undefined);
const doorsByDist = map.doors.slice().sort((a, b) => a.dist - b.dist || a.id.localeCompare(b.id));
const bossDoors = doorsByDist.filter((door) => door.tier === "boss");
const normalDoors = doorsByDist.filter((door) => door.tier !== "boss");
const doorOrder = [...normalDoors, ...bossDoors];
const doorAt = (count) => doorOrder[Math.max(0, Math.min(doorOrder.length - 1, count - 1))];

const ROSTER = [
  { uid: "film-blue-1", name: "Mia", team: "blue" },
  { uid: "film-blue-2", name: "Leo", team: "blue" },
  { uid: "film-blue-3", name: "Ava", team: "blue" },
  { uid: "film-red-1", name: "Jun", team: "red" },
  { uid: "film-red-2", name: "Sora", team: "red" },
  { uid: "film-red-3", name: "Noah", team: "red" },
];

const players = {};
ROSTER.forEach((row, index) => {
  players[row.uid] = {
    name: row.name,
    email: `${row.uid}@film.battlelingo.local`,
    guest: true,
    team: row.team,
    doors: 0,
    penalties: 0,
    opened: [],
    escapedMs: null,
    pos: { ...map.start },
    activeDoor: "",
    activeKind: "",
    activeStepIndex: 0,
    missionNeed: 0,
    lockedUntil: 0,
    lastDoorId: "",
    lastDoorKind: "",
    lastDoorAt: 0,
    finishedAt: 0,
    joinedAt: Date.now() - 400000 + index * 1000,
    seenAt: Date.now(),
    updatedAt: Date.now(),
  };
});

const setPlayer = async (uid, patch) => {
  players[uid] = { ...players[uid], ...patch, seenAt: Date.now(), updatedAt: Date.now() };
  await fsSet(`${ROOM_PATH}/players/${uid}`, players[uid]);
};
const progress = async (name, count, extra = {}) => {
  const row = ROSTER.find((item) => item.name === name);
  const door = doorAt(count);
  await setPlayer(row.uid, { doors: count, pos: { x: door.x, y: door.y }, ...extra });
};

// 6명 상태를 한 번에 커밋한다 — 중간 상태(한 명만 먼저 반영)가 캐스터 해설에 끼어들지 않게.
async function race(list) {
  const writes = list.map(([name, count, extra = {}]) => {
    const uid = ROSTER.find((item) => item.name === name).uid;
    const door = doorAt(count);
    players[uid] = { ...players[uid], doors: count, pos: { x: door.x, y: door.y }, ...extra, seenAt: Date.now(), updatedAt: Date.now() };
    return { path: `${ROOM_PATH}/players/${uid}`, value: players[uid] };
  });
  let res;
  try {
    res = await fetch(`${FS_BASE}:commit?key=${FS_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        writes: writes.map(({ path: docPath, value }) => ({
          update: {
            name: `projects/${FS_PROJECT}/databases/(default)/documents/_rt/${enc(docPath)}`,
            fields: {
              p: { stringValue: enc(docPath) },
              path: { stringValue: String(docPath).replace(/^\/+|\/+$/g, "") },
              v: toFs(value),
              updated: { stringValue: new Date().toISOString() },
            },
          },
        })),
      }),
    });
  } catch (err) {
    log("commit 실패", String(err).slice(0, 120));
    return;
  }
  if (!res.ok) log("commit", res.status, (await res.text()).slice(0, 160));
}

/* ─────────────── 3) 중계 화면(촬영 대상) ─────────────── */
const castCtx = await browser.newContext({ viewport: { width: 1600, height: 900 }, locale: "en-US", timezoneId: "Asia/Seoul", deviceScaleFactor: 1 });
const cast = await castCtx.newPage();
const errors = [];
cast.on("pageerror", (e) => errors.push(`[pageerror] ${String(e.message).slice(0, 200)}`));
cast.on("console", (m) => {
  if (m.type() === "error") errors.push(`[console] ${m.text().slice(0, 200)}`);
});

const audioFiles = [];
cast.on("request", (req) => {
  const url = req.url();
  if (!url.includes("/api/tts")) return;
  const params = new URL(url).searchParams;
  audioFiles.push({ text: params.get("text") || "", voice: params.get("voice") || "", reqAt: Date.now(), startAt: 0, file: "", status: 0 });
});
cast.on("response", async (res) => {
  const url = res.url();
  if (!url.includes("/api/tts")) return;
  const item = audioFiles[audioFiles.length - 1];
  if (!item || item.status) return;
  item.status = res.status();
  try {
    const body = await res.body();
    const file = `${OUT}/audio/${String(audioFiles.indexOf(item)).padStart(2, "0")}.mp3`;
    fs.writeFileSync(file, body);
    item.file = file;
    item.startAt = Date.now();
    log("tts", String(item.text).slice(0, 64), body.length, "bytes");
  } catch (err) {
    log("tts body 실패", String(err).slice(0, 120));
  }
});

await cast.goto(`${BASE}${PREFIX}/broadcast?channel=escape&code=${code}&castertest=1`, { waitUntil: "domcontentloaded" });
await cast.waitForTimeout(10000);
await cast.screenshot({ path: `${OUT}/pre-caster.png` });

/* ─────────────── 4) 실시간 프레임 녹화(CDP screencast) ─────────────── */
const cdp = await castCtx.newCDPSession(cast);
const frames = [];
let frameIndex = 0;
let clockOffset = 0; // CDP 타임스탬프(초) → Date.now(ms) 변환 오프셋

cdp.on("Page.screencastFrame", (event) => {
  const wall = event.metadata.timestamp * 1000 + clockOffset;
  if (!clockOffset) clockOffset = Date.now() - event.metadata.timestamp * 1000;
  const file = `${OUT}/frames/f${String(frameIndex).padStart(5, "0")}.jpg`;
  frameIndex += 1;
  frames.push({ file: path.basename(file), ts: Math.round(wall) });
  fs.writeFileSync(file, Buffer.from(event.data, "base64"));
  cdp.send("Page.screencastFrameAck", { sessionId: event.sessionId }).catch(() => {});
});

// 영어 캐스터 켜기 — 이 순간을 영상 0초로 잡는다(인사가 영상 앞부분에 들어온다)
const clickedAt = Date.now();
await cast.evaluate(() => {
  const buttons = [...document.querySelectorAll("[data-no-i18n] button")];
  (buttons.find((btn) => (btn.textContent || "").trim() === "EN") || buttons[1])?.click();
});
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: 1600, maxHeight: 900, everyNthFrame: 1 });
await cast.waitForTimeout(300);

const captions = [];
let capturing = true;
const captionWatch = (async () => {
  while (capturing) {
    try {
      const state = await cast.evaluate(() => (window.__casterTest ? window.__casterTest.state() : null));
      if (state?.lastLine) {
        const last = captions[captions.length - 1];
        if (!last || last.line !== state.lastLine) {
          captions.push({ ts: Date.now(), line: state.lastLine, kind: state.lastKind, origin: state.lastOrigin });
        }
      }
    } catch {
      /* 페이지 갱신 중 실패는 무시 */
    }
    await sleep(200);
  }
})();

/* ─────────────── 5) 경주 진행 ─────────────── */
const WIN_MS = 108400; // 1분 48초 4 — 캐스터가 읽을 완주 기록
const WIN_AT = 36000;
const startedAt = clickedAt + WIN_AT - WIN_MS; // 실제 방에 쓴 시작 시각(plannedStartedAt)과 1~3초 차이
const at = (ms) => sleep(Math.max(0, clickedAt + ms - Date.now()));

// 캐스터를 켠 직후 6명이 대기석에 뜬다 — 영상 앞부분부터 3:3 라인업이 보이게
// (Mia 는 첫 문을 이미 연 상태로 들어온다 — 첫 해설이 실제 선두를 말하게)
players["film-blue-1"].doors = 1;
players["film-blue-1"].pos = { x: doorAt(1).x, y: doorAt(1).y };
await at(400);
await Promise.all(ROSTER.map((row) => fsSet(`${ROOM_PATH}/players/${row.uid}`, players[row.uid])));
log("6 players in", code);

// 초반 — 블루가 먼저 치고 나간다
await at(7000);
await race([
  ["Mia", 4], ["Jun", 3], ["Leo", 3], ["Ava", 2], ["Sora", 2], ["Noah", 1],
]);
await at(11500);
await race([
  ["Mia", 7], ["Jun", 6], ["Sora", 5], ["Leo", 5], ["Ava", 4], ["Noah", 3],
]);
// 16초 — 레드 Jun 이 역전(해설 ①)
await at(16000);
await race([
  ["Jun", 8, { activeDoor: doorAt(9).id, activeKind: "choice" }],
  ["Mia", 7], ["Sora", 7], ["Leo", 6], ["Ava", 5], ["Noah", 4],
]);
await at(20000);
await race([["Jun", 12], ["Sora", 11], ["Mia", 11], ["Leo", 9], ["Ava", 7], ["Noah", 6]]);
await at(24000);
await race([
  ["Jun", 19, { activeDoor: doorAt(20).id, activeKind: "order" }],
  ["Sora", 18], ["Mia", 16], ["Leo", 14], ["Ava", 12], ["Noah", 10],
]);
// 28초 — 레드 Sora 보스 문 앞(해설 ②)
await at(28000);
const bossDoor = doorAt(23);
await race([
  ["Sora", 22, { activeDoor: bossDoor.id, activeKind: "boss", activeStepIndex: 1, missionNeed: 4 }],
  ["Jun", 22], ["Mia", 18], ["Leo", 16], ["Ava", 14], ["Noah", 12],
]);
// 32초 — 보스 문 돌파(화면만) · Jun 은 그대로 앞선다
await at(32000);
await race([
  ["Sora", 23, { activeDoor: doorAt(24).id, activeKind: "typing", lastDoorId: "", lastDoorKind: "" }],
  ["Jun", 24], ["Mia", 20],
]);
// 36초 — Sora 완주(1분 48초) · 레드 승(해설 ③)
await at(WIN_AT);
await setPlayer("film-red-2", {
  doors: 25,
  escapedMs: WIN_MS,
  score: 480,
  pos: { ...map.exit },
  activeDoor: "",
  activeKind: "",
  lastDoorId: "",
  lastDoorKind: "",
  finishedAt: Date.now(),
  opened: doorOrder.map((door) => door.id),
});

await sleep(Math.max(0, clickedAt + DURATION_MS - Date.now()));
capturing = false;
await cdp.send("Page.stopScreencast").catch(() => {});
await Promise.allSettled([captionWatch]);

const state = await cast.evaluate(() => (window.__casterTest ? window.__casterTest.state() : null));
await cast.screenshot({ path: `${OUT}/final-frame.png` });

const timeline = {
  code,
  roomTitle: room?.title,
  language: room?.language,
  teamMode: room?.teamMode,
  mapSeed: room?.mapSeed,
  clickedAt,
  startedAt,
  winMs: WIN_MS,
  durationMs: DURATION_MS,
  camera: { width: 1600, height: 900 },
  frames,
  audio: audioFiles
    .filter((row) => row.status === 200 && row.file && row.startAt)
    .map((row) => ({ file: path.basename(row.file), text: row.text, voice: row.voice, startAt: row.startAt, reqAt: row.reqAt })),
  captions,
  caster: state,
  errors: errors.slice(0, 10),
};
fs.writeFileSync(`${OUT}/timeline.json`, JSON.stringify(timeline, null, 1));
fs.writeFileSync(`${OUT}/room.json`, JSON.stringify({ code, at: new Date().toISOString(), title: room?.title }, null, 1));
log("frames", frames.length, "audio", timeline.audio.length, "captions", captions.length);
console.log(
  "CAPTIONS:",
  JSON.stringify(
    captions.map((row) => ({ at: ((row.ts - clickedAt) / 1000).toFixed(1), origin: row.origin, kind: row.kind, line: row.line })),
    null,
    1,
  ).slice(0, 3000),
);
console.log("CODE_FOR_CLEANUP", code);
await castCtx.close();
await browser.close();
