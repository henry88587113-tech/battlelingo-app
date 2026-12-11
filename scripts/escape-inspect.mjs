// Firestore `_rt` 노드 확인 — 방탈출 방/대회 상태 점검·정리용.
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
      if (!prefix || path.startsWith(prefix)) out.push({ id: doc.name.split("/").pop(), path, v: val(fields.v), updated: val(fields.updated) });
    }
    pageToken = data.nextPageToken || "";
  } while (pageToken);
  return out;
}

const prefix = process.argv[2] || "arenaV5/escape";
const rows = await docs(prefix);
for (const row of rows.sort((a, b) => a.path.localeCompare(b.path))) {
  const text = JSON.stringify(row.v);
  console.log(`${row.path} => ${text && text.length > 400 ? `${text.slice(0, 400)}…` : text}`);
}
console.log(`total ${rows.length}`);
