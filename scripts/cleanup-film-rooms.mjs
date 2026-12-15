// 촬영·검증에 쓴 방탈출 테스트 방을 0건으로 정리한다.
//   node scripts/cleanup-film-rooms.mjs [--apply]
// 지우는 대상: title 이 우리 촬영 제목과 같거나, 코드가 인자로 준 목록에 있는 방 + 그 대기실/참가자 문서
const KEY = "AIzaSyC8pjfIjxip0xc-PY9Dl-HSU4YHv-raXGM";
const PROJECT = "battlelingo-app-gh";
const base = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const APPLY = process.argv.includes("--apply");
const TITLE = "BattleLingo 3v3 Escape · Live Finals";
const EXTRA_CODES = process.env.CODES ? process.env.CODES.split(",").map((row) => row.trim()).filter(Boolean) : [];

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

async function listAll() {
  const out = [];
  let pageToken = "";
  do {
    const url = `${base}/_rt?key=${KEY}&pageSize=300${pageToken ? `&pageToken=${pageToken}` : ""}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.error) throw new Error(data.error.message);
    for (const doc of data.documents || []) {
      out.push({ id: doc.name.split("/").pop(), fields: Object.fromEntries(Object.entries(doc.fields || {}).map(([k, v]) => [k, val(v)])) });
    }
    pageToken = data.nextPageToken || "";
  } while (pageToken);
  return out;
}

const docs = await listAll();
const escapeDocs = docs.filter((doc) => String(doc.fields.path || "").startsWith("arenaV5/escape"));
const roomDocs = escapeDocs.filter((doc) => /^arenaV5\/escape\/rooms\/[A-Z0-9]{4,8}$/.test(String(doc.fields.path || "")));
const targets = new Set();
for (const doc of roomDocs) {
  const code = String(doc.fields.path).split("/").pop();
  if (doc.fields.v?.title === TITLE || EXTRA_CODES.includes(code)) targets.add(code);
}
for (const code of EXTRA_CODES) targets.add(code);

console.log("codes to delete:", [...targets].join(", ") || "none");
const doomed = escapeDocs.filter((doc) => {
  const p = String(doc.fields.path || "");
  const match = p.match(/^arenaV5\/escape\/(rooms|lobby|results)\/([A-Z0-9]{4,8})/);
  return match && targets.has(match[2]);
});
console.log("docs to delete:", doomed.length);

if (APPLY) {
  for (const doc of doomed) {
    const res = await fetch(`${base}/_rt/${encodeURIComponent(doc.id)}?key=${KEY}`, { method: "DELETE" });
    if (!res.ok && res.status !== 404) console.log("delete failed", doc.id, res.status);
  }
  const after = await listAll();
  const left = after.filter((doc) => {
    const p = String(doc.fields.path || "");
    const match = p.match(/^arenaV5\/escape\/(rooms|lobby|results)\/([A-Z0-9]{4,8})/);
    return match && targets.has(match[2]);
  });
  console.log("남은 문서:", left.length);
} else {
  console.log("dry run — --apply 로 실제 삭제");
}
