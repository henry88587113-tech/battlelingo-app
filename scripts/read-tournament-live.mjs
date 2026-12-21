// 읽기 전용 — 특정 대회(Tournament/BracketMatch/TournamentStage) 상태를 Firestore REST 로 확인한다.
// 실행: node scripts/read-tournament-live.mjs 6a3f4fad5c3768e896e869c0
const KEY = "AIzaSyC8pjfIjxip0xc-PY9Dl-HSU4YHv-raXGM";
const PROJECT = "battlelingo-app-gh";
const base = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const TID = process.argv[2] || "6a3f4fad5c3768e896e869c0";
const signRes = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${KEY}`, {
  method: "POST", headers: { "Content-Type": "application/json", Referer: "https://henry88587113-tech.github.io/" }, body: JSON.stringify({ returnSecureToken: true }),
});
const sign = await signRes.json();
if (!sign.idToken) throw new Error(`anon sign-in failed: ${JSON.stringify(sign).slice(0, 200)}`);
const AUTH = `Bearer ${sign.idToken}`;

function val(v) {
  if (!v) return null;
  if (v.stringValue !== undefined) return v.stringValue;
  if (v.integerValue !== undefined) return Number(v.integerValue);
  if (v.doubleValue !== undefined) return Number(v.doubleValue);
  if (v.booleanValue !== undefined) return v.booleanValue;
  if (v.nullValue !== undefined) return null;
  if (v.timestampValue !== undefined) return v.timestampValue;
  if (v.mapValue) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, val(x)]));
  if (v.arrayValue) return (v.arrayValue.values || []).map(val);
  return null;
}
function docToObj(doc) {
  const o = Object.fromEntries(Object.entries(doc.fields || {}).map(([k, x]) => [k, val(x)]));
  o.__id = String(doc.name || "").split("/").pop();
  return o;
}
async function list(collection) {
  const out = [];
  let token = "";
  do {
    const res = await fetch(`${base}/${collection}?pageSize=300${token ? `&pageToken=${token}` : ""}`, { headers: { Authorization: AUTH, Referer: "https://henry88587113-tech.github.io/" } });
    const data = await res.json();
    if (data.error) throw new Error(`${collection}: ${data.error.message}`);
    for (const doc of data.documents || []) out.push(docToObj(doc));
    token = data.nextPageToken || "";
  } while (token);
  return out;
}

const tournaments = await list("Tournament");
const t = tournaments.find((row) => row.__id === TID);
console.log("TOURNAMENT", JSON.stringify({
  id: t?.__id, name: t?.name, status: t?.status, size: t?.size, mode: t?.mode, pipeline: t?.pipeline,
  starts_at: t?.starts_at, ends_at: t?.ends_at, bracket_ready: t?.bracket_ready, champion: t?.champion,
  teams: t?.teams, team_rosters: (t?.team_rosters || []).map((r) => r?.label), created_date: t?.created_date,
  skip_qualifier: t?.skip_qualifier,
}, null, 2));
const matches = (await list("BracketMatch")).filter((row) => row.tournament_id === TID)
  .sort((a, b) => (Number(a.round) || 0) - (Number(b.round) || 0) || String(a.match_key).localeCompare(String(b.match_key)));
console.log("MATCHES", matches.length);
for (const m of matches) {
  console.log([m.match_key, m.status, `A=${m.team_a || "-"}`, `B=${m.team_b || "-"}`, `W=${m.winner || "-"}`,
    `score=${m.team_score_a ?? 0}:${m.team_score_b ?? 0}`, `res=${m.result || "-"}`, `next=${m.next_match_key || "-"}:${m.next_slot || ""}`,
    `sched=${m.scheduled_at || "-"}`, `note=${(m.note || "").slice(0, 40)}`].join(" | "));
}
const stages = (await list("TournamentStage")).filter((row) => row.tournament_id === TID)
  .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
console.log("STAGES", stages.map((s) => `${s.key}:${s.status}(${s.open_at}~${s.close_at})`).join("  "));
