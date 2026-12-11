// Firestore 엔티티(EscapeEvent·Tournament) 목록 확인·정리.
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

async function listCollection(name) {
  const out = [];
  let pageToken = "";
  do {
    const url = `${base}/${name}?key=${KEY}&pageSize=200${pageToken ? `&pageToken=${pageToken}` : ""}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.error) {
      console.log(`ERR ${name}: ${data.error.message}`);
      break;
    }
    for (const doc of data.documents || []) {
      out.push({ id: doc.name.split("/").pop(), fields: Object.fromEntries(Object.entries(doc.fields || {}).map(([k, v]) => [k, val(v)])) });
    }
    pageToken = data.nextPageToken || "";
  } while (pageToken);
  return out;
}

const events = await listCollection("EscapeEvent");
for (const event of events) {
  console.log(
    `EscapeEvent ${event.id} · ${event.fields.code} · ${event.fields.name} · ${event.fields.mode} · ${event.fields.status} · qualified ${event.fields.qualified_count || 0} · main ${event.fields.main_tournament_id || "-"}`,
  );
}

const tournaments = await listCollection("Tournament");
const escapeOnes = tournaments.filter((row) => String(row.fields.name || "").includes("방탈출"));
for (const row of escapeOnes) console.log(`Tournament ${row.id} · ${row.fields.name} · size ${row.fields.size} · teams ${(row.fields.teams || []).length} · status ${row.fields.status}`);
