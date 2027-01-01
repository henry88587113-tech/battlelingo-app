// 2026-12-31 🔧 뮤즈 재검수 FAIL 4건 수리 회귀 테스트 (SW 2026-12-30-r16fix.2)
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/r16fix2-muse4-1231-tests.mjs
//
//  #1 중계 보드 좌우 잘림 0px — computeBoardFit (1024·1280·1366·1920 전부)
//  #2 window.__blPendingScoreFlush — index.html 조기 스텁 + installPendingScoreAutoFlush 대체/이어 실행
//  #3 연습 모드 한글 타자 받아쓰기 — 차단 시 통째 롤백(찌꺼기 0) · 차단 뒤 4초 스트림
//  #4 중계 스폰서 탭 — 말줄임(flex-1 truncate) 칩 제거 → 점(dot) + 지금 스폰서 이름
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");
const root = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

/* ─────────────────────────────────────────────────────────────────────────
 * #1 computeBoardFit — 보드가 컨테이너를 절대 넘지 않고 좌표가 음수가 되지 않는다
 * ───────────────────────────────────────────────────────────────────────── */
const { computeBoardFit, BOARD_W, BOARD_H } = await import("@/lib/boardFit");

const VIEWPORTS = [
  { w: 1920, h: 1080 },
  { w: 1366, h: 768 },
  { w: 1280, h: 937 },
  { w: 1280, h: 720 },
  { w: 1024, h: 768 },
  { w: 1024, h: 600 },
  { w: 1440, h: 900 },
  { w: 2560, h: 1440 },
];

test("#1-1 computeBoardFit — 모든 해상도에서 좌우 잘림 0px (scale 내림 · 실제 폭 ≤ 컨테이너 · left ≥ 0)", () => {
  for (const { w, h } of VIEWPORTS) {
    // 라이브에서 실제로 잡히는 컨테이너 폭(좌우 레일·패딩 제외 후 — 1280×937 실측 1222×787)
    for (const [cw, ch] of [
      [w, h],
      [w - 58, h - 150],
      [Math.max(200, w - 280), h - 150],
    ]) {
      const info = computeBoardFit({ width: cw, height: ch, fit: "contain" });
      assert.ok(info, `${cw}×${ch} 계산`);
      assert.ok(info.scale > 0, `${cw}×${ch} scale`);
      assert.ok(info.width <= cw, `${cw}×${ch}: 보드 폭 ${info.width} ≤ 컨테이너 ${cw}`);
      assert.ok(info.height <= ch, `${cw}×${ch}: 보드 높이 ${info.height} ≤ 컨테이너 ${ch}`);
      assert.ok(info.left >= 0, `${cw}×${ch}: left ${info.left} ≥ 0 (음수 좌표 = 좌측 잘림)`);
      assert.ok(info.top >= 0, `${cw}×${ch}: top ≥ 0`);
      assert.ok(info.left + info.width <= cw + 0.01, `${cw}×${ch}: 우측 여유`);
      assert.equal(info.clipLeft, 0);
      assert.equal(info.clipRight, 0);
      // 가운데 정렬(좌우 여백 차이 ≤ 1px)
      const rightGap = cw - info.left - info.width;
      assert.ok(Math.abs(info.left - rightGap) <= 1.01, `${cw}×${ch}: 좌우 여백 대칭(${info.left} vs ${rightGap})`);
    }
  }
});

test("#1-2 computeBoardFit — 1280×937 실제 컨테이너(1222×787)에서 보드가 컨테이너와 정확히 같은 폭으로 맞는다", () => {
  const info = computeBoardFit({ width: 1222, height: 787, fit: "contain" });
  // 아래로 내림(1e-6)으로 폭은 1222 에서 최대 0.01px 작게 맞춘다 — 넘치지 않는다(잘림 0px).
  assert.ok(info.width <= 1222 && info.width >= 1221.9, `보드 폭 ${info.width} ≤ 1222`);
  assert.ok(info.scale <= 1222 / BOARD_W);
  assert.equal(info.left, 0);
  assert.equal(info.clipLeft, 0);
  assert.equal(info.clipRight, 0);
  // 보드 내부 여백(px-3=12px)이 1px 도 깎이지 않는다 — 로고·팀명이 보드 왼쪽 경계 안에 들어온다.
  assert.ok(info.width >= BOARD_W * info.scale - 0.01);
});

test("#1-3 computeBoardFit — fit=width(모바일 16:9)에서도 폭이 컨테이너를 넘지 않는다", () => {
  for (const [cw, ch] of [
    [390, 219],
    [360, 202],
    [768, 432],
  ]) {
    const info = computeBoardFit({ width: cw, height: ch, fit: "width" });
    assert.ok(info.width <= cw);
    assert.equal(info.left, 0);
    assert.ok(info.scale > 0);
  }
});

test("#1-4 computeBoardFit — 폭/높이 0(측정 전)은 null, 아무리 좁아도 넘치지 않는다", () => {
  assert.equal(computeBoardFit({ width: 0, height: 0 }), null);
  assert.equal(computeBoardFit({ width: 0, height: 500 }), null);
  const tiny = computeBoardFit({ width: 320, height: 200 });
  assert.ok(tiny && tiny.width <= 320 && tiny.height <= 200 && tiny.left >= 0);
});

test("#1-5 BoardFit 소스 — translate(-50%,-50%) 로 가운데 정렬하던 예전 배치가 사라지고 left/top(≥0) + top-left scale 이다", () => {
  const s = src("routes/broadcast.jsx");
  assert.match(s, /computeBoardFit/);
  assert.match(s, /transformOrigin: "top left"/);
  assert.match(s, /data-testid="board-fit"/);
  assert.doesNotMatch(s, /transform: `translate\(-50%, -50%\) scale\(/, "예전 translate(-50%,-50%) scale 제거");
  assert.doesNotMatch(s, /transform: "translate\(-50%, -50%\) scale\(/, "시뮬 보드 translate 제거");
});

/* ─────────────────────────────────────────────────────────────────────────
 * #2 window.__blPendingScoreFlush — HTML 파싱 시점부터 존재 + 진짜 핸들로 교체
 * ───────────────────────────────────────────────────────────────────────── */
test("#2-1 index.html 에 조기 스텁 — window.__blPendingScoreFlush 를 HTML 파싱 중에 동기로 만든다", () => {
  const html = root("index.html");
  assert.match(html, /window\.__blPendingScoreFlush = stub;/);
  assert.match(html, /__stub: true/);
  assert.match(html, /__resolveQueued/);
  // 번들 스크립트(main.jsx)보다 먼저 나와야 한다 — index.html 안에서 스텁이 모듈 스크립트보다 앞선 위치.
  const stubAt = html.indexOf("window.__blPendingScoreFlush = stub;");
  const modAt = html.indexOf('type="module"');
  assert.ok(stubAt > 0 && modAt > stubAt, "조기 스텁이 번들 모듈보다 앞에 있다");
});

test("#2-2 스텁에서 flushNow() 를 불러도 약속이 영원히 안 매달리지 않는다(스텁 자체 동작)", async () => {
  const html = root("index.html");
  const code = html.slice(html.lastIndexOf("<script>", html.indexOf("window.__blPendingScoreFlush = stub;")) + 8, html.indexOf("</script>", html.indexOf("window.__blPendingScoreFlush = stub;")));
  const win = {};
  const fn = new Function("window", "Promise", "setTimeout", code);
  fn(win, Promise, (cb) => { /* 타이머는 무시 — resolveQueued 경로를 본다 */ return 0; });
  assert.equal(typeof win.__blPendingScoreFlush, "object");
  assert.equal(win.__blPendingScoreFlush.__stub, true);
  assert.equal(typeof win.__blPendingScoreFlush.flushNow, "function");
  const pending = win.__blPendingScoreFlush.flushNow();
  const handle = { flushNow: async () => ({ sent: 3, left: 0 }) };
  win.__blPendingScoreFlush.__resolveQueued(handle);
  const res = await pending;
  assert.deepEqual(res, { sent: 3, left: 0 }, "스텁에 걸린 flushNow 가 진짜 핸들 결과로 이어진다");
});

test("#2-3 installPendingScoreAutoFlush — 스텁(__stub)은 건너뛰고 진짜 핸들로 교체한다", async () => {
  const localStore = new Map();
  const prevLocal = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (k) => (localStore.has(k) ? localStore.get(k) : null),
    setItem: (k, v) => localStore.set(k, String(v)),
    removeItem: (k) => localStore.delete(k),
  };
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("offline-test");
  };
  const { installPendingScoreAutoFlush } = await import("@/lib/pendingScoreFlush");
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const win = new EventTarget();
  const doc = new EventTarget();
  doc.visibilityState = "visible";
  globalThis.window = win;
  globalThis.document = doc;
  try {
    // index.html 스텁처럼 __stub 핸들이 먼저 있는 상태
    const resolved = [];
    win.__blPendingScoreFlush = {
      __stub: true,
      flushNow: () => new Promise((r) => resolved.push(r)),
      stop: () => {},
      __resolveQueued: (h) => resolved.push(h),
    };
    const handle = installPendingScoreAutoFlush({ send: async () => ({ ok: true }), intervalMs: 60_000 });
    assert.ok(handle && !handle.__stub, "진짜 핸들로 교체");
    assert.equal(window.__blPendingScoreFlush, handle);
    assert.equal(typeof handle.engine, "object");
    assert.equal(resolved.length, 1, "스텁 시절 요청에 진짜 핸들을 넘겨 이어 실행");
    // 두 번째 호출은 이미 설치된 진짜 핸들을 그대로 돌려준다(중복 설치 0)
    const again = installPendingScoreAutoFlush({ send: async () => ({ ok: true }), intervalMs: 60_000 });
    assert.equal(again, handle);
    handle.stop();
  } finally {
    delete globalThis.window.__blPendingScoreFlush;
    globalThis.window = prevWindow;
    globalThis.document = prevDocument;
    globalThis.fetch = prevFetch;
    globalThis.localStorage = prevLocal;
  }
});

test("#2-4 main.jsx — 전역 재전송 설치가 다른 초기화보다 맨 먼저다", () => {
  const s = src("main.jsx");
  const installAt = s.indexOf("installPendingScoreAutoFlush();");
  assert.ok(installAt > 0, "설치 호출 존재");
  assert.ok(installAt < s.indexOf("initBgm("), "initBgm 보다 먼저");
  assert.ok(installAt < s.indexOf("ensureServerClock("), "ensureServerClock 보다 먼저");
  assert.ok(installAt < s.indexOf("installErrorCollector("), "오류 수집기 보다 먼저");
  // try/catch 로 감싸 초기화 실패가 설치를 막지 않는다
  assert.match(s, /try \{\s*installPendingScoreAutoFlush\(\);\s*\} catch/);
});

/* ─────────────────────────────────────────────────────────────────────────
 * #3 받아쓰기 차단 — 통째 롤백(찌꺼기 0)
 * ───────────────────────────────────────────────────────────────────────── */
const { createTypingGuard, DICTATION_STREAK_MS } = await import("@/lib/typingGuard");

/** 실제 화면처럼: 차단되면 rollbackTo 로 입력값이 되돌아가고 다음 덩어리는 그 값 뒤에 붙는다. */
function typeStream(parts, { gapMs = 90, inputType = "insertText", isComposing = false } = {}) {
  let t = 1000;
  const guard = createTypingGuard({ now: () => t });
  let value = "";
  const blocks = [];
  for (const part of parts) {
    t += gapMs;
    const next = value + part;
    const verdict = guard.checkInput(value, next, { inputType, isComposing });
    if (!verdict.ok) {
      blocks.push({ part, rule: verdict.rule || verdict.reason, rollbackTo: verdict.rollbackTo });
      value = verdict.rollbackTo ?? value;
    } else {
      value = next;
    }
  }
  return { value, blocks };
}

test("#3-1 덩어리 받아쓰기(220ms 단어 단위) — 차단 후에도 찌꺼기 없이 '' 로 끝난다", () => {
  const r = styleChunk(["방이 ", "조금 ", "추워서 ", "문을 ", "닫아요."]);
  assert.equal(r.value, "", "찌꺼기 0 — \"방이 조 추워서 문을 닫어요.\" 같은 반쪽 문장이 남지 않는다");
  assert.ok(r.blocks.length >= 1);
  assert.equal(r.blocks[0].rollbackTo, "", "첫 차단부터 스트림 시작 전 값으로 통째 롤백");
});
function styleChunk(parts) {
  return typeStream(parts);
}

test("#3-2 Gboard 1글자 90ms 스트림 — 차단 뒤 남은 글자 없음", () => {
  const r = typeStream([..."오늘 날씨가 정말 좋네요"]);
  assert.equal(r.value, "");
  assert.ok(r.blocks.length >= 1);
  assert.equal(r.blocks[0].rule, "jamo-free-syllable-stream");
});

test("#3-3 한 이벤트 두 단어 받아쓰기(multiword) — 차단 뒤 이어지는 덩어리도 같은 앵커로 롤백", () => {
  const r = typeStream(["방이", " 조금 추워서", " 문을 닫아요"]);
  assert.equal(r.value, "");
  assert.ok(r.blocks.every((b) => b.rollbackTo === ""));
});

test("#3-4 문장 끝 마침표 — 받아쓰기 마지막 덩어리(\"닫아요.\")가 문장부호 때문에 빠져나가지 않는다", () => {
  const r = typeStream(["방이 ", "조금 ", "추워서 ", "문을 ", "닫아요."]);
  assert.equal(r.value, "");
  const withDot = typeStream(["오늘", "날씨가", "정말", "좋네요."]);
  assert.equal(withDot.value, "");
});

test("#3-4b 1글자 스트림 끝의 마침표(\".\")도 찌꺼기로 남지 않는다 — 문장부호만 추가돼도 스트림이면 차단", () => {
  const r = typeStream([..."도서관에서 책을 빌려서 집에 왔어요."]);
  assert.equal(r.value, "", "마침표 1자가 남지 않는다");
  const r2 = typeStream([..."오늘 날씨가 정말 좋네요"]);
  assert.equal(r2.value, "");
});

test("#3-5 차단 뒤 같은 스트림은 4초 동안 이어진다(dictation-streak) — 자모 없는 음절 한 글자도 차단", () => {
  let t = 1000;
  const g = createTypingGuard({ now: () => t });
  assert.equal(g.checkInput("", "방이 조금", { inputType: "insertText" }).ok, false);
  t += 500;
  const v = g.checkInput("", "추", { inputType: "insertText" });
  assert.equal(v.ok, false);
  assert.equal(v.rule, "dictation-streak");
  assert.equal(v.rollbackTo, "");
  assert.ok(DICTATION_STREAK_MS >= 3000);
  // 4초가 지나면 스트림 표시 해제 — 새 입력은 다시 정상 규칙으로 판정
  t += DICTATION_STREAK_MS + 1;
  assert.equal(g.checkInput("", "추", { inputType: "insertText" }).ok, true);
});

test("#3-6 사람 손(자모 조합)은 차단 뒤에도 그대로 통과하고 스트림 표시도 해제된다", () => {
  let t = 1000;
  const g = createTypingGuard({ now: () => t });
  assert.equal(g.checkInput("", "오늘 날씨가 정말", { inputType: "insertText" }).ok, false, "받아쓰기 차단");
  // 두벌식: 자모 중간 단계가 있는 정상 조합
  t += 100;
  let value = "";
  const steps = ["ㅂ", "바", "방", "방ㅇ", "방이"];
  for (const next of steps) {
    t += 60;
    const v = g.checkInput(value, next, { inputType: "insertCompositionText", isComposing: true });
    assert.equal(v.ok, true, `정상 조합 "${next}" 통과`);
    value = next;
  }
  assert.equal(value, "방이");
});

test("#3-7 정상 두벌식 키 입력(자모 진행) 문장은 차단 0 — 오탐 회귀 없음", () => {
  // 두벌식 오토마타 없이도: 자모 낱자가 섞인 조합 update 는 스트림을 끊는다
  const steps = ["ㅇ", "오", "온", "오느", "오늘", "오늘 ", "오늘 ㄴ", "오늘 나", "오늘 날", "오늘 날씨", "오늘 날씨가"];
  let t = 1000;
  const g = createTypingGuard({ now: () => t });
  g.compositionStart("");
  let value = "";
  for (const next of steps) {
    t += 120;
    const v = g.checkInput(value, next, { inputType: "insertCompositionText", isComposing: true });
    assert.equal(v.ok, true, `정상 조합 "${next}"`);
    value = next;
  }
  assert.equal(g.compositionEnd(value, "오늘 날씨가 정말 좋네요.").ok, true, "정상 조합 확정");
});

/* ─────────────────────────────────────────────────────────────────────────
 * #4 스폰서 탭 — 말줄임 없음
 * ───────────────────────────────────────────────────────────────────────── */
test("#4-1 BroadcastSidebar — 스폰서 탭은 flex-1 truncate 칩이 아니라 점(dot) + 지금 스폰서 이름이다", () => {
  const s = src("components/broadcast/BroadcastSidebar.jsx");
  // 예전: min-w-0 flex-1 truncate 칩(63px 고정폭 → 83px·112px 이름이 잘림)
  assert.doesNotMatch(s, /min-w-0 flex-1 truncate rounded-md border/);
  // 새: 점 버튼 + data-testid sponsor-active-name (말줄임 클래스 없음)
  assert.match(s, /data-testid=\{`sponsor-dot-\$\{dot\}`\}/);
  assert.match(s, /data-testid="sponsor-active-name"/);
  const nameLine = s.slice(s.indexOf('data-testid="sponsor-active-name"'), s.indexOf('data-testid="sponsor-active-name"') + 260);
  assert.doesNotMatch(nameLine, /\btruncate\b/, "지금 스폰서 이름에는 말줄임(truncate) 없음");
  assert.match(s, /overflowWrap: "anywhere"/);
  // 점 버튼은 접근성 라벨로 스폰서 이름을 그대로 갖는다(잘리지 않는 이름)
  assert.match(s, /aria-label=\{`\$\{brand\} 보기`\}/);
});

test("#4-2 스폰서 탭 점 5개 + 지금 이름 — 기본 스폰서 5개(BATTLE LINGO·코리언클릭 국제교육원 포함)가 그대로 노출된다", async () => {
  const { DEFAULT_SPONSORS } = await import("@/lib/broadcast");
  assert.equal(DEFAULT_SPONSORS.length, 5);
  assert.ok(DEFAULT_SPONSORS.some((s) => s.brand === "BATTLE LINGO"));
  assert.ok(DEFAULT_SPONSORS.some((s) => s.brand === "코리언클릭 국제교육원"));
});

/* ─────────────────────────────────────────────────────────────────────────
 * SW 버전
 * ───────────────────────────────────────────────────────────────────────── */
test("⑤ SW_VERSION = 2026-12-30-r16fix.2 로 범프됐다", () => {
  const sw = root("public/sw.js");
  assert.match(sw, /const SW_VERSION = "(?:2026-12-30-r16fix\.2|2026-12-31-muse\d+\.\d+|2027-01-01-(?:audit|dwell)\d*\.\d+)";/);
  assert.match(sw, /self\.SW_VERSION = SW_VERSION;/);
});
