// 검증용 대여 데이터 정리 — 대여 대회/팀/대진/신청/개최자/테스트 계정/채팅/경기방만 지운다.
// 공식 대회·12/19 리허설·운영 데이터는 건드리지 않는다(scope: rental 과 테스트 식별자만).
const KEY = "AIzaSyC8pjfIjxip0xc-PY9Dl-HSU4YHv-raXGM";
const PROJECT = "battlelingo-app-gh";
const base = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const TEST_EMAILS = new Set(["hanbit-test@battlelingo.app", "live-school@battlelingo.app", "trial-test@battlelingo.app"]);
const TEST_NAMES = ["한빛초 한국어 배틀", "라이브 검증 배틀", "라이브 검증 배틀 2"];
const KNOWN_ROOMS = ["7H8L7M", "SK9KW3", "G9K94N"];
// 대회 문서를 이미 지운 뒤에도 남은 팀·대진을 찾기 위한 검증 대회 ID.
const KNOWN_TOURNAMENT_IDS = ["ffe5ec27db49fe34471505b6", "ad021b311c12c62f61dff61e", "ceb4afa6c3146495a54b5b91"];

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function listAll(collection, attempt = 0) {
  const out = [];
  let pageToken = "";
  do {
    const url = `${base}/${collection}?key=${KEY}&pageSize=300${pageToken ? `&pageToken=${pageToken}` : ""}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.error) {
      // 무료 한도(429)면 잠시 기다렸다 다시 시도한다.
      if (res.status === 429 && attempt < 3) {
        console.log(`quota wait ${collection} (${attempt + 1})`);
        await wait(30000);
        return listAll(collection, attempt + 1);
      }
      console.log("list error", collection, data.error.message);
      break;
    }
    for (const doc of data.documents || []) out.push(doc);
    pageToken = data.nextPageToken || "";
  } while (pageToken);
  return out;
}

const field = (doc, name) => {
  const f = doc.fields?.[name];
  if (!f) return undefined;
  if (f.stringValue !== undefined) return f.stringValue;
  if (f.integerValue !== undefined) return Number(f.integerValue);
  if (f.booleanValue !== undefined) return f.booleanValue;
  if (f.arrayValue) return (f.arrayValue.values || []).map((v) => v.stringValue ?? v.integerValue ?? "");
  return undefined;
};
const idOf = (doc) => doc.name.split("/").pop();
const nameOf = (doc) => doc.name;

async function remove(doc) {
  const res = await fetch(`https://firestore.googleapis.com/v1/${nameOf(doc)}?key=${KEY}`, { method: "DELETE" });
  return res.ok;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const toDelete = new Map(); // name -> doc
const add = (doc) => toDelete.set(nameOf(doc), doc);

// 1) 테스트 대여 대회
const tournaments = await listAll("Tournament");
const testTournaments = tournaments.filter((doc) => {
  const scope = field(doc, "scope");
  const organizer = String(field(doc, "organizer_email") || "").toLowerCase();
  const name = field(doc, "name") || "";
  return scope === "rental" || TEST_EMAILS.has(organizer) || TEST_NAMES.includes(name);
});
const testIds = new Set([...testTournaments.map(idOf), ...KNOWN_TOURNAMENT_IDS]);
testTournaments.forEach(add);
console.log("rental tournaments:", testTournaments.map((d) => field(d, "name")));

// 2) 팀·대진
for (const collection of ["RentalTeam", "RentalMatch"]) {
  await sleep(400);
  const docs = await listAll(collection);
  const hit = docs.filter(
    (doc) =>
      testIds.has(field(doc, "tournament_id")) ||
      TEST_EMAILS.has(String(field(doc, "captain_email") || "").toLowerCase()) ||
      TEST_NAMES.some((name) => String(field(doc, "name") || "").includes(name)),
  );
  hit.forEach(add);
  console.log(collection, hit.length);
}

// 3) 신청·개최자
await sleep(400);
const applications = await listAll("RentalApplication");
const apps = applications.filter((doc) => TEST_EMAILS.has(String(field(doc, "email") || "").toLowerCase()) || TEST_EMAILS.has(String(field(doc, "user_email") || "").toLowerCase()) || ["라이브검증학교", "한빛초등학교"].includes(field(doc, "org_name")));
apps.forEach(add);
console.log("applications", apps.length);

await sleep(400);
const profiles = await listAll("OrganizerProfile");
const profs = profiles.filter((doc) => TEST_EMAILS.has(String(field(doc, "user_email") || "").toLowerCase()));
profs.forEach(add);
console.log("organizer profiles", profs.length);

// 4) 경기방·점수
await sleep(400);
const rooms = await listAll("MatchRoom");
const testRooms = rooms.filter((doc) => {
  const code = String(field(doc, "code") || "").toUpperCase();
  const title = String(field(doc, "title") || "");
  const host = String(field(doc, "host_email") || "").toLowerCase();
  return testIds.has(field(doc, "tournament_id")) || testIds.has(field(doc, "rental_id")) || KNOWN_ROOMS.includes(code) || TEST_EMAILS.has(host) || TEST_NAMES.some((name) => title.includes(name));
});
const roomIds = new Set(testRooms.map(idOf));
testRooms.forEach(add);
const roomCodes = testRooms.map((doc) => String(field(doc, "code") || "").toUpperCase()).filter(Boolean);
console.log("match rooms", testRooms.length, roomCodes);

await sleep(400);
const scores = await listAll("GameScore");
const testScores = scores.filter((doc) => roomIds.has(field(doc, "room_id")) || TEST_EMAILS.has(String(field(doc, "player_email") || "").toLowerCase()));
testScores.forEach(add);
console.log("game scores", testScores.length);

// 5) 채팅(DM·매치) + ChatThread
await sleep(400);
const messages = await listAll("ChatMessage");
const testMessages = messages.filter((doc) => {
  const thread = String(field(doc, "thread_id") || "").toLowerCase();
  const body = String(field(doc, "body") || "");
  return [...TEST_EMAILS].some((email) => thread.includes(email)) || body.includes("채팅 검증") || body.includes("DM 실시간 테스트");
});
testMessages.forEach(add);
console.log("chat messages", testMessages.length);

for (const collection of ["ChatThread", "ChatThreads"]) {
  await sleep(400);
  const docs = await listAll(collection).catch(() => []);
  const hit = docs.filter((doc) => {
    const raw = JSON.stringify(doc.fields || {}).toLowerCase();
    return [...TEST_EMAILS].some((email) => raw.includes(email));
  });
  hit.forEach(add);
  if (hit.length) console.log(collection, hit.length);
}

// 6) 테스트 계정
await sleep(400);
const users = await listAll("User");
const testUsers = users.filter((doc) => TEST_EMAILS.has(String(field(doc, "email") || "").toLowerCase()));
testUsers.forEach(add);
console.log("users", testUsers.map((d) => field(d, "email")));
await sleep(400);
const auths = await listAll("_Auth");
const testAuths = auths.filter((doc) => TEST_EMAILS.has(String(field(doc, "email") || idOf(doc)).toLowerCase()));
testAuths.forEach(add);

const ONLY = process.env.ONLY || "all";
if (ONLY === "core") {
  let n = 0;
  for (const doc of toDelete.values()) {
    if (await remove(doc)) n += 1;
    await sleep(100);
  }
  console.log(`deleted ${n}/${toDelete.size} (core)`);
  process.exit(0);
}

// 7) 실시간(_rt) — 테스트 방·채팅 경로만
await sleep(400);
const rts = await listAll("_rt");
const testRt = rts.filter((doc) => {
  const path = String(field(doc, "path") || "");
  if (roomCodes.some((code) => path.includes(`roomChat/${code}`) || path.includes(`rooms/${code}`) || path.includes(`lobby/${code}`))) return true;
  const lowerPath = path.toLowerCase();
  const emailKeys = [...TEST_EMAILS].flatMap((email) => [email, email.replace(/\./g, "_")]);
  if (lowerPath.startsWith("arenaV5/chat/") && emailKeys.some((key) => lowerPath.includes(key))) return true;
  if (lowerPath.startsWith("arenaV5/chatindex/") && emailKeys.some((key) => lowerPath.includes(key))) return true;
  return false;
});
testRt.forEach(add);
console.log("_rt docs", testRt.length);

let deleted = 0;
for (const doc of toDelete.values()) {
  if (await remove(doc)) deleted += 1;
  await sleep(120);
}
console.log(`deleted ${deleted}/${toDelete.size}`);
