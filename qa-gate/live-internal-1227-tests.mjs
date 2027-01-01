// 2026-12-27 📊 배틀링고 live_activity — 운영진·봇 제외(is_internal) + 익명 재방문 ID(vid·returning) 회귀 테스트
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/live-internal-1227-tests.mjs
//
//  ① isInternalEmail — 운영진 소유자·@test.battlelingo.app·@bot.battlelingo.local·admin@·qa@·qa-bl-·+blfx
//  ② isInternalVisitor — 평범한 방문자는 false · webdriver/Headless UA/?e2e=1/?qa=1/?internal=1 은 true
//  ③ ?internal=1 → localStorage bl_internal='1' 로 기억(다음 방문도 true) · ?internal=0 → 이 탭에서 해제 + 저장 지움
//  ④ 운영진 로그인 세션(bl.session.v1 role:'admin' / 테스트 이메일) → is_internal:true + bl_internal 기억
//     noteAuthUser(운영진) → bl_internal='1' 기억
//  ⑤ vid — localStorage bl_vid 에 한 번만 만들고 새로고침(모듈 재로드)에도 같은 값
//  ⑥ returning — visit 문서에만 · 어제 방문 날짜가 있으면 true(D1+) · 보낸 뒤 오늘 날짜를 기억
//  ⑦ trackLiveActivity 실제 전송 문서 — 기존 8개 필드(site·event·route·device·sid·day·siteDay·bucket) 그대로
//     + vid(string) · is_internal(bool) · visit 만 returning(bool) · 타입은 Firestore REST stringValue/booleanValue
//  ⑧ ?me=1 같은 하드 제외는 예전처럼 아무것도 보내지 않는다(요청 0)
//  ⑨ SW_VERSION = 2026-12-27-internal.1 · AuthContext 가 noteAuthUser 를 부른다 · main.jsx 설치 유지
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

let fresh = 0;
const loadFresh = () => import(new URL(`../src/lib/liveActivityTracker.js?t=${(fresh += 1)}`, import.meta.url).href);
const rootFile = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

function memStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    clear: () => map.clear(),
    dump: () => Object.fromEntries(map.entries()),
  };
}

/** 브라우저 전역(location·navigator·localStorage·sessionStorage·window·document·fetch)을 흉내 낸다 */
function browserEnv(opts = {}) {
  const saved = {};
  const keys = ["window", "document", "location", "navigator", "localStorage", "sessionStorage", "MutationObserver", "fetch", "history"];
  for (const k of keys) saved[k] = Object.getOwnPropertyDescriptor(globalThis, k);

  const store = memStorage(opts.local || {});
  const sess = memStorage(opts.session || {});
  const commits = [];
  const fetchCalls = [];
  const loc = { hostname: "battlelingo.com", search: opts.search || "", hash: opts.hash || "", pathname: opts.pathname || "/" };
  const nav = {
    webdriver: opts.webdriver === true,
    userAgent: opts.userAgent || "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    platform: "Linux",
    maxTouchPoints: 0,
    language: "ko-KR",
  };
  const listeners = {};
  const win = {
    crypto: globalThis.crypto,
    setTimeout: () => 1,
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    addEventListener: (name, fn) => {
      (listeners[name] = listeners[name] || []).push(fn);
    },
    msCrypto: undefined,
  };
  const doc = {
    readyState: "loading",
    visibilityState: "visible",
    documentElement: {},
    body: null,
    addEventListener: () => {},
    querySelector: () => null,
  };
  class MO {
    observe() {}
    disconnect() {}
  }

  const define = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  define("localStorage", store);
  define("sessionStorage", sess);
  define("location", loc);
  define("navigator", nav);
  define("window", win);
  define("document", doc);
  define("MutationObserver", MO);
  define("history", { pushState() {}, replaceState() {} });
  define("fetch", async (url, init = {}) => {
    fetchCalls.push({ url: String(url), init });
    if (String(url).includes("identitytoolkit.googleapis.com")) {
      return { ok: true, status: 200, json: async () => ({ idToken: "tok-test-123", expiresIn: "3600" }) };
    }
    if (String(url).includes(":commit")) {
      commits.push(JSON.parse(init.body));
      return { ok: true, status: 200, json: async () => ({}) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  });

  return {
    store,
    sess,
    commits,
    fetchCalls,
    loc,
    nav,
    listeners,
    restore() {
      for (const k of keys) {
        if (saved[k]) Object.defineProperty(globalThis, k, saved[k]);
        else delete globalThis[k];
      }
    },
  };
}

const fsField = (commit) => commit.writes[0].update.fields;
const fsPlain = (f) => {
  if (f.stringValue !== undefined) return f.stringValue;
  if (f.booleanValue !== undefined) return f.booleanValue;
  return undefined;
};

/* ── ① isInternalEmail ───────────────────────────────────────── */
test("① isInternalEmail — 운영진·테스트·QA·봇 계정만 true (일반 이메일 false)", async () => {
  const m = await loadFresh();
  for (const e of [
    "henry88587113@gmail.com",
    "henry7113@gmail.com",
    "admin@battlelingo.com",
    "ADMIN@battlelingo.com",
    "qa@battlelingo.com",
    "QA@example.com",
    "qa-bl-01@test.battlelingo.app",
    "qa-bl-7@gmail.com",
    "someone@test.battlelingo.app",
    "bot-1@bot.battlelingo.local",
    "seongheon+blfx@gmail.com",
  ]) {
    assert.equal(m.isInternalEmail(e), true, `internal 이어야 함: ${e}`);
  }
  for (const e of ["", null, undefined, "student@gmail.com", "teacher@school.kr", "a@battlelingo.com", "not-admin@x.com", "teacher@test.school.kr"]) {
    assert.equal(m.isInternalEmail(e), false, `일반이어야 함: ${e}`);
  }
});

/* ── ② isInternalVisitor ─────────────────────────────────────── */
test("② isInternalVisitor — 평범한 방문자는 false", async () => {
  const m = await loadFresh();
  const env = browserEnv();
  try {
    assert.equal(m.isInternalVisitor(), false);
    assert.equal(m.isHardExcluded(), false);
    assert.equal(m.isAutomated(), false);
  } finally {
    env.restore();
  }
});

test("② isInternalVisitor — webdriver(Playwright)·Headless UA → true, 그래도 하드 제외는 아니다", async () => {
  const m = await loadFresh();
  let env = browserEnv({ webdriver: true });
  try {
    assert.equal(m.isInternalVisitor(), true);
    assert.equal(m.isHardExcluded(), false, "로봇은 버리지 않고 is_internal:true 로 남긴다");
    assert.equal(m.isAutomated(), true);
  } finally {
    env.restore();
  }
  env = browserEnv({ userAgent: "Mozilla/5.0 HeadlessChrome/131.0.0.0 Safari/537.36" });
  try {
    assert.equal(m.isInternalVisitor(), true);
  } finally {
    env.restore();
  }
});

test("② 주소 플래그 — ?e2e=1 · ?qa=1 · ?robot=1 · ?internal=1 → internal, ?me=1 · ?exclude=1 → 하드 제외", async () => {
  const m = await loadFresh();
  for (const search of ["?e2e=1", "?qa=1", "?robot=1", "?foo=bar&e2e=1", "?x=1&internal=1"]) {
    const env = browserEnv({ search });
    try {
      assert.equal(m.isInternalVisitor(), true, `${search} → internal`);
      assert.equal(m.isHardExcluded(), false, `${search} → 버리지 않고 남긴다`);
    } finally {
      env.restore();
    }
  }
  for (const search of ["?me=1", "?exclude=1"]) {
    const env = browserEnv({ search });
    try {
      assert.equal(m.isHardExcluded(), true, `${search} → 하드 제외`);
      assert.equal(env.store.getItem("bmn_exclude_visit"), "1", `${search} 는 이 기기를 계속 제외`);
    } finally {
      env.restore();
    }
  }
});

/* ── ③ ?internal=1 기억 · ?internal=0 해제 ───────────────────── */
test("③ ?internal=1 → bl_internal='1' 로 기억되어 다음 방문(파라미터 없이)도 internal", async () => {
  const m = await loadFresh();
  const env = browserEnv({ search: "?internal=1" });
  try {
    assert.equal(m.isInternalVisitor(), true);
    assert.equal(env.store.getItem("bl_internal"), "1");
    // 주소에서 플래그가 사라진 뒤(새로고침·다른 화면 이동)에도 기억된 브라우저는 internal
    env.loc.search = "";
    assert.equal(m.isInternalVisitor(), true);
  } finally {
    env.restore();
  }
});

test("③ ?internal=0 → 저장된 bl_internal 을 지우고 이 탭에서는 internal=false (관리자 로그인 세션보다 우선)", async () => {
  const m = await loadFresh();
  const env = browserEnv({
    search: "?internal=0",
    local: {
      bl_internal: "1",
      "bl.session.v1": JSON.stringify({ token: "t", userId: "u1", email: "henry88587113@gmail.com", role: "admin" }),
    },
  });
  try {
    assert.equal(m.isInternalVisitor(), false);
    assert.equal(env.store.getItem("bl_internal"), null, "저장된 운영진 플래그를 지운다");
    assert.equal(env.sess.getItem("bl_internal_off"), "1");
    // 같은 탭에서 noteAuthUser 가 불려도 꺼 둔 상태 유지
    assert.equal(m.noteAuthUser({ role: "admin", email: "henry88587113@gmail.com" }), false);
    assert.equal(env.store.getItem("bl_internal"), null);
  } finally {
    env.restore();
  }
});

/* ── ④ 운영진 로그인 세션 · noteAuthUser ─────────────────────── */
test("④ 로그인 세션(bl.session.v1)이 admin 이거나 테스트 이메일이면 internal + bl_internal 기억", async () => {
  for (const session of [
    { token: "t", userId: "u", email: "someone@gmail.com", role: "admin" },
    { token: "t", userId: "u", email: "student@test.battlelingo.app", role: "user" },
  ]) {
    const m = await loadFresh(); // 새로고침 = 새 모듈 인스턴스
    const env = browserEnv({ local: { "bl.session.v1": JSON.stringify(session) } });
    try {
      assert.equal(m.isInternalVisitor(), true, `${session.email} → internal`);
      assert.equal(env.store.getItem("bl_internal"), "1", "이 브라우저에 기억한다");
    } finally {
      env.restore();
    }
  }
  const m2 = await loadFresh(); // 일반 회원 세션은 새 모듈에서
  const env = browserEnv({ local: { "bl.session.v1": JSON.stringify({ token: "t", userId: "u", email: "student@gmail.com", role: "user" }) } });
  try {
    assert.equal(m2.isInternalVisitor(), false, "일반 회원은 internal 아니다");
    assert.equal(env.store.getItem("bl_internal"), null);
  } finally {
    env.restore();
  }
});

test("④ noteAuthUser — 운영진·테스트 계정이면 bl_internal='1' 기억, 일반 회원·로그아웃이면 아무것도 안 바꾼다", async () => {
  const m = await loadFresh();
  const env = browserEnv();
  try {
    assert.equal(m.noteAuthUser(null), false);
    assert.equal(m.noteAuthUser({ role: "user", email: "student@gmail.com" }), false);
    assert.equal(env.store.getItem("bl_internal"), null);
    assert.equal(m.noteAuthUser({ role: "admin", email: "henry88587113@gmail.com" }), true);
    assert.equal(env.store.getItem("bl_internal"), "1");
    env.store.removeItem("bl_internal");
    assert.equal(m.noteAuthUser({ role: "user", email: "qa-bl-3@test.battlelingo.app" }), true);
    assert.equal(env.store.getItem("bl_internal"), "1");
  } finally {
    env.restore();
  }
});

/* ── ⑤ vid ───────────────────────────────────────────────────── */
test("⑤ getVid — localStorage bl_vid 에 한 번만 만들고, 모듈이 새로 떠도(새로고침) 같은 값", async () => {
  const m1 = await loadFresh();
  const env = browserEnv();
  try {
    const a = m1.getVid();
    assert.match(a, /^v[a-z0-9]{8,32}$/);
    assert.equal(env.store.getItem("bl_vid"), a);
    assert.equal(m1.getVid(), a);
    const m2 = await loadFresh(); // 새로고침 = 새 모듈 인스턴스
    assert.equal(m2.getVid(), a, "새로고침 뒤에도 같은 방문자 ID");
    const other = browserEnv({ local: { bl_vid: "v0123456789abcdef0123" } });
    try {
      const m3 = await loadFresh();
      assert.equal(m3.getVid(), "v0123456789abcdef0123", "이미 저장된 값은 그대로 쓴다");
    } finally {
      other.restore();
    }
  } finally {
    env.restore();
  }
});

test("⑤ localStorage 가 막혀도 getVid 는 예외 없이 이 페이지 동안 같은 임시 ID 를 돌려준다", async () => {
  const m = await loadFresh();
  const env = browserEnv();
  try {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new Error("blocked");
      },
    });
    const a = m.getVid();
    assert.match(a, /^v[a-z0-9]{8,32}$/);
    assert.equal(m.getVid(), a);
  } finally {
    env.restore();
  }
});

/* ── ⑥ returning (D1+ 재방문) ───────────────────────────────── */
test("⑥ isReturningToday·markVisitedDay — 어제 방문 기록이 있으면 재방문, 오늘만 있으면 재방문 아님", async () => {
  const m = await loadFresh();
  const env = browserEnv({ local: { bl_vdays: JSON.stringify(["2026-12-26"]) } });
  try {
    assert.equal(m.isReturningToday("2026-12-27"), true, "어제 방문 → 오늘 재방문(D1+)");
    assert.equal(m.isReturningToday("2026-12-26"), false, "같은 날 두 번째 탭은 재방문 아님");
    m.markVisitedDay("2026-12-27");
    const days = JSON.parse(env.store.getItem("bl_vdays"));
    assert.deepEqual(days, ["2026-12-26", "2026-12-27"]);
    m.markVisitedDay("2026-12-27"); // 같은 날 다시 → 중복 0
    assert.deepEqual(JSON.parse(env.store.getItem("bl_vdays")), ["2026-12-26", "2026-12-27"]);
  } finally {
    env.restore();
  }
});

/* ── ⑦ 실제 전송 문서 모양 ───────────────────────────────────── */
async function sendOne(opts = {}) {
  const m = await loadFresh();
  const env = browserEnv(opts);
  try {
    m.installLiveActivity({ site: "battlelingo", playRoutes: [/^\/korean-battle\/[^/]+$/], completeRoutes: [/\/result(\/|$)/i], delayMs: 0 });
    const res = await m.trackLiveActivity(opts.event || "visit", opts.route || "/");
    const out = { res, commit: env.commits[0], env, m };
    return out;
  } finally {
    // caller 가 env.store 를 읽으므로 여기서 복원하지 않는다 — 각 테스트가 끝날 때 env.restore()
  }
}

test("⑦ 평범한 방문 visit 문서 — 기존 8개 필드 그대로 + vid + is_internal:false + returning:false", async () => {
  const { res, commit, env, m } = await sendOne({ event: "visit", route: "/" });
  try {
    assert.equal(res.ok, true);
    const f = fsField(commit);
    for (const k of ["site", "event", "route", "device", "sid", "day", "siteDay", "bucket"]) {
      assert.ok(f[k] && f[k].stringValue !== undefined, `${k} 는 stringValue 로 그대로 있어야 한다`);
    }
    assert.equal(f.site.stringValue, "battlelingo");
    assert.equal(f.event.stringValue, "visit");
    assert.equal(f.route.stringValue, "/");
    assert.equal(f.day.stringValue, m.kstDay());
    assert.equal(f.siteDay.stringValue, `battlelingo|${m.kstDay()}`);
    assert.equal(f.bucket.stringValue, `battlelingo|${m.kstDay()}|visit`);
    assert.match(f.sid.stringValue, /^s[a-z0-9]{8,32}$/);
    assert.match(f.vid.stringValue, /^v[a-z0-9]{8,32}$/);
    assert.equal(f.is_internal.booleanValue, false);
    assert.equal(f.returning.booleanValue, false, "첫 방문은 재방문 아님");
    // 문서 ID·updateMask·ts 서버 시각은 예전과 같다
    assert.equal(commit.writes[0].updateTransforms[0].fieldPath, "ts");
    assert.equal(commit.writes[0].update.name.split("/").pop(), `${m.kstDay()}_${f.sid.stringValue}_battlelingo_visit_${commit.writes[0].update.name.split("_").pop()}`);
    // 보낸 뒤 오늘 날짜를 기억 → 내일 returning:true
    assert.deepEqual(JSON.parse(env.store.getItem("bl_vdays")), [m.kstDay()]);
  } finally {
    env.restore();
  }
});

test("⑦ visit 이 아닌 문서(game_start·leave)에는 returning 필드가 없다", async () => {
  const g = await sendOne({ event: "game_start", route: "/korean-battle/typing" });
  try {
    assert.equal(g.res.ok, true);
    const f = fsField(g.commit);
    assert.equal(f.returning, undefined, "game_start 문서에는 returning 없음");
    assert.equal(f.is_internal.booleanValue, false);
    assert.match(f.vid.stringValue, /^v/);
  } finally {
    g.env.restore();
  }
  const l = await sendOne({ event: "leave", route: "/" });
  try {
    assert.equal(l.res.ok, true);
    assert.equal(fsField(l.commit).returning, undefined);
  } finally {
    l.env.restore();
  }
});

test("⑦ webdriver·?e2e=1·?internal=1 방문 — 문서는 그대로 남되 is_internal:true", async () => {
  for (const opts of [{ webdriver: true }, { search: "?e2e=1" }, { search: "?internal=1" }]) {
    const r = await sendOne({ event: "visit", route: "/", ...opts });
    try {
      assert.equal(r.res.ok, true, `${JSON.stringify(opts)} → 문서를 보낸다(버리지 않음)`);
      const f = fsField(r.commit);
      assert.equal(f.is_internal.booleanValue, true, `${JSON.stringify(opts)} → is_internal:true`);
      assert.match(f.vid.stringValue, /^v/);
    } finally {
      r.env.restore();
    }
  }
});

test("⑦ 운영진 계정으로 로그인한 브라우저 — is_internal:true + bl_internal 기억", async () => {
  const r = await sendOne({
    event: "visit",
    route: "/",
    local: { "bl.session.v1": JSON.stringify({ token: "t", userId: "u", email: "henry7113@gmail.com", role: "admin" }) },
  });
  try {
    assert.equal(r.res.ok, true);
    assert.equal(fsField(r.commit).is_internal.booleanValue, true);
    assert.equal(r.env.store.getItem("bl_internal"), "1");
  } finally {
    r.env.restore();
  }
});

test("⑦ 어제 방문했던 브라우저의 visit — returning:true (재방문 D1+)", async () => {
  const m = await loadFresh();
  const y = m.kstDay(Date.now() - 24 * 3600 * 1000);
  const r = await sendOne({ event: "visit", route: "/", local: { bl_vdays: JSON.stringify([y]) } });
  try {
    assert.equal(r.res.ok, true);
    assert.equal(fsField(r.commit).returning.booleanValue, true);
  } finally {
    r.env.restore();
  }
});

/* ── ⑧ 하드 제외는 예전처럼 요청 0 ───────────────────────────── */
test("⑧ ?me=1·bmn_exclude_visit=1 기기는 아무것도 보내지 않는다(요청 0)", async () => {
  for (const opts of [{ search: "?me=1" }, { local: { bmn_exclude_visit: "1" } }]) {
    const r = await sendOne({ event: "visit", route: "/", ...opts });
    try {
      assert.equal(r.res.skipped, "excluded");
      assert.equal(r.env.commits.length, 0);
      assert.equal(r.env.fetchCalls.length, 0, "토큰 요청도 보내지 않는다");
    } finally {
      r.env.restore();
    }
  }
});

/* ── ⑨ 배포 표시·연결 ─────────────────────────────────────────── */
test("⑨ SW_VERSION = 2026-12-27-internal.1 (live_activity 실사용·재방문 집계 배포)", () => {
  const sw = rootFile("public/sw.js");
  assert.match(sw, /const SW_VERSION = "(?:2026-12-27-internal\.1|2026-12-28-(?:quickmatch|course|escapefocus|bgm)\.\d+|2026-12-29-(?:visitorui|spellingbee|matchfix)\.\d+|2026-12-30-(?:botlive|geo|r16fix)\.\d+|2026-12-31-muse\d+\.\d+|2027-01-01-(?:audit|dwell)\d*\.\d+)";/);
  assert.match(sw, /self\.SW_VERSION = SW_VERSION;/);
  assert.match(sw, /vid\(익명 방문자 ID, localStorage bl_vid\).*is_internal/s);
});

test("⑨ AuthContext 가 로그인 결과마다 noteAuthUser 를 부른다 · main.jsx 설치 유지", () => {
  const auth = rootFile("src/lib/AuthContext.jsx");
  assert.match(auth, /import \{ noteAuthUser \} from "@\/lib\/liveActivityTracker";/);
  assert.match(auth, /noteAuthUser\(data\?\.user \?\? null\)/);
  const main = rootFile("src/main.jsx");
  assert.match(main, /installLiveActivity\(\{/);
  assert.match(main, /site: "battlelingo"/);
});

test("⑨ tracker — 개인정보(이메일·이름)를 live_activity 문서에 쓰지 않는다", () => {
  const t = rootFile("src/lib/liveActivityTracker.js");
  const start = t.indexOf("export function activityFields");
  const end = t.indexOf("function toFsValue");
  const body = t.slice(start, end);
  assert.match(body, /vid,/);
  assert.match(body, /is_internal: internal === true/);
  assert.doesNotMatch(body, /email|full_name|phone/i, "문서 필드에 이메일·이름·전화 없음");
});
