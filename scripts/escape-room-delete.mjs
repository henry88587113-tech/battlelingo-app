// 특정 방탈출 방 코드만 골라 삭제한다(다른 방·대회 데이터는 건드리지 않는다).
// 사용법: node scripts/escape-room-delete.mjs CODE [CODE2 ...]
const KEY = "AIzaSyC8pjfIjxip0xc-PY9Dl-HSU4YHv-raXGM";
const PROJECT = "battlelingo-app-gh";
const base = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const codes = process.argv.slice(2).map((code) => String(code).toUpperCase());
if (!codes.length) {
  console.log("usage: node scripts/escape-room-delete.mjs CODE [CODE2 ...]");
  process.exit(1);
}

async function listRt(prefix) {
  const out = [];
  let pageToken = "";
  do {
    const url = `${base}/_rt?key=${KEY}&pageSize=300${pageToken ? `&pageToken=${pageToken}` : ""}`;
    const res = await fetch(url);
    const data = await res.json();
    for (const doc of data.documents || []) {
      const path = doc.fields?.path?.stringValue || "";
      if (path.startsWith(prefix)) out.push({ id: doc.name.split("/").pop(), path });
    }
    pageToken = data.nextPageToken || "";
  } while (pageToken);
  return out;
}

for (const code of codes) {
  let removed = 0;
  for (const prefix of [`arenaV5/escape/rooms/${code}`, `arenaV5/escape/lobby/${code}`, `arenaV5/escape/results/${code}`]) {
    for (const row of await listRt(prefix)) {
      const res = await fetch(`${base}/_rt/${row.id}?key=${KEY}`, { method: "DELETE" });
      if (res.ok || res.status === 404) removed += 1;
    }
  }
  const left = (await listRt(`arenaV5/escape/rooms/${code}`)).length + (await listRt(`arenaV5/escape/lobby/${code}`)).length;
  console.log(`${code}: removed=${removed} left=${left}`);
}
