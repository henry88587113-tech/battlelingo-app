// 라이브 방탈출 방 전수 점검 — 미로/문/문항 정렬이 화면과 같은지(읽기 전용).
// 실행: node scripts/escape-room-audit.mjs
//  - 각 방의 mapSeed·tierCounts로 미로를 다시 만들어 validateEscapeMap 통과 여부
//  - 방에 저장된 questionSet을 화면과 같은 규칙(hydrateDoorQuestions + index 매칭)으로 붙였을 때
//    문마다 미션이 있는지, 등급이 어긋나지 않는지 확인한다.
const KEY = "AIzaSyC8pjfIjxip0xc-PY9Dl-HSU4YHv-raXGM";
const PROJECT = "battlelingo-app-gh";
const base = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;

function val(v) {
  if (!v) return null;
  if (v.stringValue !== undefined) return v.stringValue;
  if (v.integerValue !== undefined) return Number(v.integerValue);
  if (v.doubleValue !== undefined) return Number(v.doubleValue);
  if (v.booleanValue !== undefined) return v.booleanValue;
  if (v.nullValue !== undefined) return null;
  if (v.mapValue) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, val(x)]));
  if (v.arrayValue) return (v.arrayValue.values || []).map(val);
  return v;
}

async function docs(prefix) {
  const out = [];
  let pageToken = "";
  do {
    const url = `${base}/_rt?key=${KEY}&pageSize=300${pageToken ? `&pageToken=${pageToken}` : ""}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.error) throw new Error(data.error.message);
    for (const doc of data.documents || []) {
      const fields = doc.fields || {};
      const path = val(fields.path) || "";
      if (!prefix || path.startsWith(prefix)) out.push({ path, v: val(fields.v) });
    }
    pageToken = data.nextPageToken || "";
  } while (pageToken);
  return out;
}

const { buildEscapeMap, validateEscapeMap } = await import("../src/lib/escapeRoom.js");
const { hydrateDoorQuestions } = await import("../src/lib/escapePool.js");
const { normalizeDoorMission } = await import("../src/lib/escapeMissions.js");

const rows = await docs("arenaV5/escape/rooms");
const rooms = new Map();
for (const row of rows) {
  const parts = row.path.split("/");
  if (parts.length < 4) continue;
  const code = parts[3];
  const entry = rooms.get(code) || {};
  if (parts.length === 4) Object.assign(entry, row.v || {});
  else entry[parts.slice(4).join("/")] = row.v;
  rooms.set(code, entry);
}

console.log(`rooms=${rooms.size}`);
let bad = 0;
for (const [code, room] of [...rooms.entries()].sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0))) {
  const report = { code, title: room.title, status: room.status, seed: room.mapSeed, tierCounts: room.tierCounts };
  try {
    const map = buildEscapeMap(Number(room.mapSeed) || 0, room.tierCounts || undefined);
    const check = validateEscapeMap(map);
    const questions = hydrateDoorQuestions(room.questionSet || [], { seed: room.mapSeed || 1, language: room.language });
    const missing = [];
    const tierMismatch = [];
    const noMission = [];
    map.doors.forEach((door, index) => {
      const q = questions[index];
      if (!q) {
        missing.push(door.id);
        return;
      }
      if (q.tier !== door.tier) tierMismatch.push(`${door.id}:door=${door.tier}/q=${q.tier}`);
      if (!normalizeDoorMission(q, door.tier)) noMission.push(door.id);
    });
    report.mapOk = check.ok;
    report.mapErrors = check.errors.slice(0, 3);
    report.questionSetLen = (room.questionSet || []).length;
    report.questionsLen = questions.length;
    report.tiers = Object.fromEntries(["easy", "normal", "boss"].map((t) => [t, map.doors.filter((d) => d.tier === t).length]));
    report.missing = missing;
    report.tierMismatch = tierMismatch;
    report.noMission = noMission;
    if (!check.ok || missing.length || tierMismatch.length || noMission.length) bad += 1;
  } catch (error) {
    report.error = error.message;
    bad += 1;
  }
  console.log(JSON.stringify(report));
}
console.log(`problemRooms=${bad}/${rooms.size}`);
