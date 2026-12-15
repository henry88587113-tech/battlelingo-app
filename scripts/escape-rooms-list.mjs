// 방탈출 방 목록(코드·제목·상태·인원) 읽기 전용 — 검수 방 정리를 고를 때 쓴다.
// 실행: node scripts/escape-rooms-list.mjs [필터문자열]
const KEY = "AIzaSyC8pjfIjxip0xc-PY9Dl-HSU4YHv-raXGM";
const PROJECT = "battlelingo-app-gh";
const base = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const FILTER = (process.argv[2] || "").toLowerCase();

function val(v) {
  if (!v) return null;
  if (v.stringValue !== undefined) return v.stringValue;
  if (v.integerValue !== undefined) return Number(v.integerValue);
  if (v.doubleValue !== undefined) return Number(v.doubleValue);
  if (v.booleanValue !== undefined) return v.booleanValue;
  if (v.nullValue !== undefined) return null;
  if (v.mapValue) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, val(x)]));
  if (v.arrayValue) return (v.arrayValue.values || []).map(val);
  return null;
}

const rooms = new Map();
let pageToken = "";
do {
  const url = `${base}/_rt?key=${KEY}&pageSize=300${pageToken ? `&pageToken=${pageToken}` : ""}`;
  const res = await fetch(url);
  const data = await res.json();
  if (data.error) {
    console.log(`error: ${data.error.message}`);
    break;
  }
  for (const doc of data.documents || []) {
    const path = doc.fields?.path?.stringValue || "";
    const m = path.match(/^arenaV5\/escape\/rooms\/([A-Z0-9]+)\/(.+)$/);
    if (!m) continue;
    const [, code, field] = m;
    const row = rooms.get(code) || { code };
    row[field] = val(doc.fields?.value ?? doc.fields?.data ?? null);
    // 단순 필드(문자열)는 value 필드에 들어 있다
    if (row[field] === null || row[field] === undefined) row[field] = val(doc.fields) ?? null;
    rooms.set(code, row);
  }
  pageToken = data.nextPageToken || "";
} while (pageToken);

const list = [...rooms.values()].filter((row) => !FILTER || JSON.stringify(row).toLowerCase().includes(FILTER));
for (const row of list) {
  console.log(`${row.code} | ${row.status ?? "?"} | ${row.title ?? ""} | players=${row.playerCount ?? Object.keys(row.players || {}).length}`);
}
console.log(`rooms listed: ${list.length} (전체 ${rooms.size})`);
