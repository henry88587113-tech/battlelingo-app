// 검수로 만든 방탈출 데이터 정리 — 방/대기실/예선 결과/검수 대회/본선 토너먼트만 지운다.
// 사용법: node scripts/escape-cleanup.mjs [--apply]
const KEY = "AIzaSyC8pjfIjxip0xc-PY9Dl-HSU4YHv-raXGM";
const PROJECT = "battlelingo-app-gh";
const base = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const APPLY = process.argv.includes("--apply");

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

async function list(collection) {
  const out = [];
  let pageToken = "";
  do {
    const url = `${base}/${collection}?key=${KEY}&pageSize=300${pageToken ? `&pageToken=${pageToken}` : ""}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.error) {
      console.log(`list ${collection} error: ${data.error.message}`);
      break;
    }
    for (const doc of data.documents || []) out.push({ id: doc.name.split("/").pop(), fields: Object.fromEntries(Object.entries(doc.fields || {}).map(([k, v]) => [k, val(v)])) });
    pageToken = data.nextPageToken || "";
  } while (pageToken);
  return out;
}

async function remove(collection, id) {
  if (!APPLY) {
    console.log(`[dry] delete ${collection}/${id}`);
    return true;
  }
  const res = await fetch(`${base}/${collection}/${id}?key=${KEY}`, { method: "DELETE" });
  if (!res.ok && res.status !== 404) {
    console.log(`delete ${collection}/${id} failed: ${res.status}`);
    return false;
  }
  return true;
}

// 1) 방탈출 실시간 노드(방·대기실·예선 결과) — 이 기능으로 만든 것만 존재한다.
const rt = await list("_rt");
const escapeRt = rt.filter((doc) => String(doc.fields.path || "").startsWith("arenaV5/escape"));
for (const doc of escapeRt) await remove("_rt", doc.id);
console.log(`escape rtdb docs: ${escapeRt.length}`);

// 2) 검수용 EscapeEvent
const events = await list("EscapeEvent");
const testEvents = events.filter((row) => String(row.fields.name || "").includes("검수"));
for (const row of testEvents) await remove("EscapeEvent", row.id);
console.log(`test EscapeEvent: ${testEvents.map((row) => `${row.fields.code}`).join(", ") || "none"}`);

// 3) 검수용 본선 Tournament(방탈출 예선으로 만든 것)
const tournaments = await list("Tournament");
const testTournaments = tournaments.filter((row) => String(row.fields.name || "").includes("방탈출 예선"));
for (const row of testTournaments) await remove("Tournament", row.id);
console.log(`test Tournament: ${testTournaments.map((row) => `${row.id}(${row.fields.name})`).join(", ") || "none"}`);

console.log(APPLY ? "cleanup applied" : "dry run — use --apply to delete");
