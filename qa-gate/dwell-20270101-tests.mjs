// 2027-01-01 ⚡ 오늘의 10초 문제 + 🔁 다음 1판 바로 하기 회귀 테스트 (SW 2027-01-01-dwell.1)
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/dwell-20270101-tests.mjs
//
//  #1 한국어 문제 풀 — 전부 기존 문제은행 그대로(보기 4개·정답 1개·중복 0)
//  #2 영어 문제 풀 — 전부 영어 초보자 문제은행 그대로(한글 누출 0)
//  #3 하루 고정 순서 — 같은 날 같은 문제 · 그날 첫 문제는 언제나 초급 · 날마다 돌아간다
//  #4 채점·연속·오늘 점수 — 정답/오답/시간 초과 · 날짜 바뀌면 새로 시작 · 저장소 장애에도 안전
//  #5 홈 · 로그인 화면 배선 — 맨 위 오늘의 10초 문제 + 기존 버튼·섹션 하나도 삭제 0 + 로그인 폼 그대로
//  #6 다음 1판 바로 하기 — 8종 순환 · TOPIK 뒤 타자 · 매치룸·대회 주소에서는 버튼 0
//  #7 결과 화면 4곳 배선 — GameResult(8종·TOPIK) · 방탈출 연습 · 스펠링 비 · 예선 5종 연습
//  #8 문구 규칙 — 에듀스포츠(구 e스포츠 0) · 과금 0원 0 · 서버/AI 호출 0
//  #9 SW_VERSION = 2027-01-01-dwell.1
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");
const root = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

const { QUESTION_BANK, TOPIK_BANK } = await import("@/lib/questionBank");
const { ENGLISH_BEGINNER_BANK } = await import("@/lib/englishBeginnerBank");
const { GAMES } = await import("@/lib/games");
const quiz = await import("@/lib/instantQuiz");
const next = await import("@/lib/nextGame");

const KO_MIN = 30;
const EN_MIN = 40;

test("#1 한국어 문제 풀 — 전부 기존 문제은행 그대로(보기 4개·정답 1개·중복 0)", () => {
  const pool = quiz.KO_INSTANT_QUIZ;
  assert.ok(pool.length >= KO_MIN, `한국어 문제 ${pool.length}개 (>= ${KO_MIN})`);
  const prompts = new Set();
  for (const item of pool) {
    assert.equal(item.choices.length, 4, `${item.id} 보기 4개`);
    assert.equal(new Set(item.choices).size, 4, `${item.id} 보기 중복 0`);
    assert.ok(item.choices.includes(item.answer), `${item.id} 정답이 보기 안에`);
    assert.ok(!prompts.has(item.prompt), `${item.id} 문제문 중복 없음`);
    prompts.add(item.prompt);
    assert.ok(item.explanation && item.explanation.length > 0, `${item.id} 해설 있음`);
    assert.ok(["beginner", "intermediate", "advanced"].includes(item.level), `${item.id} 난이도 표시`);
    if (item.source === "ko-fill-blank") {
      const bank = QUESTION_BANK.find((q) => q.game_type === "fill-blank" && q.prompt === item.prompt);
      assert.ok(bank, `${item.id} 문제은행에 존재`);
      assert.deepEqual(item.choices, bank.choices, `${item.id} 보기 그대로`);
      assert.equal(item.answer, bank.answer, `${item.id} 정답 그대로`);
      assert.equal(item.explanation, bank.explanation, `${item.id} 해설 그대로`);
      assert.equal(item.level, bank.difficulty, `${item.id} 난이도 그대로`);
    } else if (item.source === "ko-topik") {
      const bank = TOPIK_BANK.find((q) => q.id === item.bankId);
      assert.ok(bank, `${item.id} TOPIK 은행에 존재`);
      assert.equal(item.prompt, bank.prompt, `${item.id} 발문 그대로`);
      assert.deepEqual(item.choices, bank.choices, `${item.id} 보기 그대로`);
      assert.equal(item.answer, bank.answer, `${item.id} 정답 그대로`);
      assert.equal(bank.section, "읽기", `${item.id} 듣기 아님(글만)`);
    } else {
      assert.fail(`알 수 없는 출처: ${item.source}`);
    }
  }
  assert.equal(pool.filter((q) => q.source === "ko-topik").length, 4, "TOPIK 읽기 4문항");
});

test("#2 영어 문제 풀 — 전부 영어 초보자 문제은행 그대로(한글 누출 0)", () => {
  const pool = quiz.EN_INSTANT_QUIZ;
  assert.ok(pool.length >= EN_MIN, `영어 문제 ${pool.length}개 (>= ${EN_MIN})`);
  const prompts = new Set();
  for (const item of pool) {
    assert.equal(item.choices.length, 4, `${item.id} 보기 4개`);
    assert.equal(new Set(item.choices).size, 4, `${item.id} 보기 중복 0`);
    assert.ok(item.choices.includes(item.answer), `${item.id} 정답이 보기 안에`);
    assert.ok(!prompts.has(item.prompt), `${item.id} 문제문 중복 없음`);
    prompts.add(item.prompt);
    assert.ok(!/[\uAC00-\uD7A3]/.test(item.prompt), `${item.id} 문제문 한글 누출 0`);
    assert.ok(item.choices.every((c) => !/[\uAC00-\uD7A3]/.test(c)), `${item.id} 보기 한글 누출 0`);
    assert.ok(item.hint && /[\uAC00-\uD7A3]/.test(item.hint), `${item.id} 한국어 뜻 단서 있음`);
    const bank = ENGLISH_BEGINNER_BANK.find((q) => q.id === item.bankId);
    assert.ok(bank, `${item.id} 영어 초보자 은행에 존재`);
    assert.equal(item.prompt, bank.prompt, `${item.id} 문제문 그대로`);
    assert.deepEqual(item.choices, bank.choices, `${item.id} 보기 그대로`);
    assert.equal(item.answer, bank.answer, `${item.id} 정답 그대로`);
    assert.equal(item.hint, bank.hint, `${item.id} 뜻 그대로`);
    assert.equal(bank.game_type, "fill-blank", `${item.id} 빈칸 게임 문항`);
  }
});

test("#3 하루 고정 순서 — 같은 날 같은 문제 · 첫 문제는 언제나 초급 · 날마다 돌아간다", () => {
  for (const lang of ["ko", "en"]) {
    const bank = quiz.INSTANT_QUIZ_BANK[lang];
    const a = quiz.dailyQuizOrder(lang, "2027-01-01").map((q) => q.id);
    const b = quiz.dailyQuizOrder(lang, "2027-01-01").map((q) => q.id);
    assert.deepEqual(a, b, `${lang} 같은 날 같은 순서`);
    assert.equal(a.length, bank.length, `${lang} 전체 문항이 한 번씩`);
    assert.equal(new Set(a).size, bank.length, `${lang} 중복 없음`);
    for (let d = 1; d <= 10; d += 1) {
      const date = `2027-01-${String(d).padStart(2, "0")}`;
      const first = quiz.instantQuizQuestion(lang, 0, date);
      assert.equal(first.level, "beginner", `${lang} ${date} 첫 문제는 초급`);
    }
    const firsts = new Set();
    for (let d = 1; d <= 10; d += 1) firsts.add(quiz.instantQuizQuestion(lang, 0, `2027-01-${String(d).padStart(2, "0")}`).id);
    assert.ok(firsts.size >= 3, `${lang} 날마다 첫 문제가 돌아간다 (${firsts.size}종)`);
    // 마지막 다음 문제는 처음으로 돌아온다
    const n = bank.length;
    assert.equal(quiz.instantQuizQuestion(lang, n, "2027-01-01").id, quiz.instantQuizQuestion(lang, 0, "2027-01-01").id);
    // 알 수 없는 언어는 한국어
    assert.equal(quiz.instantQuizQuestion("fr", 0, "2027-01-01").id, quiz.instantQuizQuestion("ko", 0, "2027-01-01").id);
  }
  // KST 날짜 경계: UTC 2026-12-31 15:00 = KST 2027-01-01 00:00
  assert.equal(quiz.kstDateString(new Date("2026-12-31T15:00:00Z")), "2027-01-01");
  assert.equal(quiz.kstDateString(new Date("2026-12-31T14:59:59Z")), "2026-12-31");
});

test("#4 채점·연속·오늘 점수 — 정답/오답/시간 초과 · 날짜 바뀌면 새로 시작 · 저장소 장애에도 안전", () => {
  const q = quiz.instantQuizQuestion("ko", 0, "2027-01-01");
  assert.equal(quiz.isInstantCorrect(q, q.answer), true);
  const wrong = q.choices.find((c) => c !== q.answer);
  assert.equal(quiz.isInstantCorrect(q, wrong), false);
  assert.equal(quiz.isInstantCorrect(q, null), false);
  assert.equal(quiz.isInstantCorrect(null, q.answer), false);

  let s = quiz.emptyInstantStats("2027-01-01");
  s = quiz.recordInstantAnswer(s, "ko", true, "2027-01-01");
  s = quiz.recordInstantAnswer(s, "ko", true, "2027-01-01");
  assert.equal(s.ko.streak, 2, "연속 2");
  assert.equal(quiz.instantScoreOf(s.ko), 20, "정답 2 × 10점");
  s = quiz.recordInstantAnswer(s, "ko", false, "2027-01-01");
  assert.equal(s.ko.streak, 0, "오답 → 연속 0");
  assert.equal(s.ko.best, 2, "오늘 최고 연속 유지");
  assert.equal(s.ko.answered, 3);
  assert.equal(s.en.answered, 0, "영어 탭은 따로 셈");
  s = quiz.recordInstantAnswer(s, "en", true, "2027-01-01");
  assert.equal(s.en.correct, 1);
  assert.equal(s.ko.correct, 2, "영어 정답이 한국어 점수에 안 섞임");
  // 날짜가 바뀌면 새로 시작
  const nextDay = quiz.recordInstantAnswer(s, "ko", true, "2027-01-02");
  assert.equal(nextDay.date, "2027-01-02");
  assert.equal(nextDay.ko.correct, 1);
  assert.equal(nextDay.ko.streak, 1);
  // 저장소 왕복 + 깨진 저장소에도 안전
  const mem = { data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = String(v); } };
  quiz.writeInstantStats(s, mem);
  const back = quiz.readInstantStats(new Date("2027-01-01T03:00:00Z"), mem);
  assert.equal(back.ko.correct, 2);
  assert.equal(back.en.correct, 1);
  const broken = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("denied"); } };
  assert.equal(quiz.readInstantStats(new Date("2027-01-01T03:00:00Z"), broken).ko.correct, 0);
  assert.doesNotThrow(() => quiz.writeInstantStats(s, broken));
  const otherDay = quiz.readInstantStats(new Date("2027-01-05T03:00:00Z"), mem);
  assert.equal(otherDay.date, "2027-01-05");
  assert.equal(otherDay.ko.correct, 0, "다른 날에는 어제 점수를 이어 쓰지 않는다");
  // 망가진 값 정규화
  const junk = quiz.normalizeInstantStats({ date: "2027-01-01", ko: { streak: -3, correct: "7", answered: null } }, "2027-01-01");
  assert.deepEqual(junk.ko, { streak: 0, best: 0, correct: 7, answered: 0 });
});

test("#5 홈 · 로그인 화면 배선 — 맨 위 오늘의 10초 문제 + 기존 버튼·섹션 하나도 삭제 0 + 로그인 폼 그대로", () => {
  const home = src("routes/_authed/index.jsx");
  assert.match(home, /import InstantQuiz from "@\/components\/quiz\/InstantQuiz";/);
  assert.match(home, /<InstantQuiz variant="home" \/>/);
  assert.ok(home.indexOf("<InstantQuiz") < home.indexOf("<VisitorCatchHero"), "10초 문제가 첫 화면 맨 위");
  // 기존 홈 섹션·컴포넌트 하나도 빠지지 않았다
  for (const keep of [
    "VisitorCatchHero", "TodayCourseCard", "TestNightBanner", "HeroBanner", "QuickMatchLauncher",
    "ThreeDSpotlightSection", "InstallBanner", "AdBannerSlot", "QuickActions", "LiveNow",
    "StageStrip", "GameShowcase", "ArenaPulse",
  ]) {
    assert.ok(home.includes(keep), `기존 홈 요소 유지: ${keep}`);
  }
  assert.match(home, /<VisitorCatchHero[^>]*status=\{/, "기존 상태 카드 유지");
  assert.match(home, /more=\{/, "기존 더보기 메뉴 유지");

  // 기존 방문자 잡기 홈(1버튼+4큰카드+더보기)은 그대로
  const hero = src("components/home/VisitorCatchHero.jsx");
  for (const keep of ["catch-play-btn", "catch-card-quick", "catch-card-spelling", "catch-card-tournament", "catch-card-learn", "home-more-toggle", "▶ 지금 바로 1판 하기"]) {
    assert.ok(hero.includes(keep), `방문자 홈 유지: ${keep}`);
  }

  // 로그인 화면: 맨 위 topSlot + 기존 로그인 폼 그대로
  const login = src("components/auth/LoginPage.jsx");
  assert.match(login, /import InstantQuiz from "@\/components\/quiz\/InstantQuiz";/);
  assert.match(login, /topSlot=\{<InstantQuiz variant="login" \/>\}/);
  for (const keep of ["GoogleButton", "id=\"login-email\"", "id=\"login-password\"", "loginWithMfa", "forgot-password", "/register", "SubmitButton", "MfaFlow"]) {
    assert.ok(login.includes(keep), `기존 로그인 기능 유지: ${keep}`);
  }
  const layout = src("components/auth/AuthLayout.jsx");
  assert.match(layout, /export function AuthLayout\(\{ icon: Icon, title, subtitle, footer, topSlot, children \}\)/);
  assert.match(layout, /\{topSlot \? <div className="mb-6" data-testid="auth-top-slot">\{topSlot\}<\/div> : null\}/);
  assert.match(layout, /to="\/"/, "홈으로 가는 길 유지");
  assert.match(layout, /<LanguageSwitcher theme="light" \/>/, "언어 선택 유지");

  // 퀴즈 컴포넌트: 큰 버튼 2개 + 즉시 피드백 + 연속/점수 + 서버 호출 0
  const comp = src("components/quiz/InstantQuiz.jsx");
  for (const tid of [
    "instant-quiz", "instant-quiz-tab-ko", "instant-quiz-tab-en", "instant-quiz-prompt", "instant-quiz-timer",
    "instant-quiz-choices", "instant-quiz-choice", "instant-quiz-feedback", "instant-quiz-streak",
    "instant-quiz-score", "instant-quiz-next", "instant-quiz-play", "instant-quiz-login",
  ]) {
    assert.ok(comp.includes(`data-testid="${tid}"`), `data-testid: ${tid}`);
  }
  assert.match(comp, /play: "▶ 1판 더 \(타이핑 배틀\)"/, "한국어 1판 더 버튼 문구");
  assert.match(comp, /login: "점수 저장·로그인"/, "한국어 점수 저장·로그인 문구");
  assert.match(comp, /params=\{\{ gameId: "typing" \}\}/, "타이핑 배틀 직행");
  assert.match(comp, /lang === "en" \? "\/english-battle\/\$gameId" : "\/korean-battle\/\$gameId"/, "한국어/영어 탭에 맞는 라우트");
  assert.match(comp, /to="\/login"/, "기존 로그인으로 이동");
  assert.match(comp, /getElementById\("login-email"\)/, "로그인 화면에서는 기존 이메일 칸으로 포커스");
  assert.doesNotMatch(comp, /fetch\(|createServerFn|firestore|addDoc|setDoc\(/, "서버 호출 0 (브라우저 안에서만)");
  assert.doesNotMatch(src("lib/instantQuiz.js"), /fetch\(|createServerFn|firestore|addDoc|setDoc\(/, "문제 풀도 서버 호출 0");
});

test("#6 다음 1판 바로 하기 — 8종 순환 · TOPIK 뒤 타자 · 매치룸·대회 주소에서는 버튼 0", () => {
  const ids = GAMES.map((g) => g.id);
  assert.deepEqual(next.SOLO_GAME_ORDER, ids, "종목 순서 = GAMES 순서");
  assert.equal(ids.length, 8);
  for (let i = 0; i < ids.length; i += 1) {
    assert.equal(next.nextGameIdAfter(ids[i]), ids[(i + 1) % ids.length], `${ids[i]} 다음 종목`);
  }
  assert.equal(next.nextGameIdAfter("topik"), "typing", "TOPIK 뒤에는 타자 배틀");
  assert.equal(next.nextGameIdAfter("없는종목"), "typing", "모르는 종목은 처음으로");

  assert.deepEqual(next.soloRouteInfo("/korean-battle/typing"), { lang: "ko", gameId: "typing" });
  assert.deepEqual(next.soloRouteInfo("/english-battle/fill-blank"), { lang: "en", gameId: "fill-blank" });
  assert.deepEqual(next.soloRouteInfo("/korean-battle/topik/"), { lang: "ko", gameId: "topik" });
  assert.equal(next.soloRouteInfo("/korean-battle/rooms/ABC123"), null, "매치룸에서는 안 그림");
  assert.equal(next.soloRouteInfo("/korean-battle/preliminary"), null, "예선에서는 안 그림");
  assert.equal(next.soloRouteInfo("/korean-battle/tournament"), null, "대회에서는 안 그림");
  assert.equal(next.soloRouteInfo("/korean-battle"), null, "종목 선택 화면에서는 안 그림");
  assert.equal(next.soloRouteInfo("/"), null);

  const koNext = next.nextSoloGame("ko", "typing");
  assert.equal(koNext.gameId, "sentence-order");
  assert.equal(koNext.to, "/korean-battle/$gameId");
  assert.equal(koNext.title, "문장 배열");
  const enNext = next.nextSoloGame("en", "typing");
  assert.equal(enNext.to, "/english-battle/$gameId");
  assert.equal(enNext.title, "Sentence Order");
  assert.equal(next.nextSoloGame("ko", "tikkitaka").gameId, "typing", "마지막 종목 뒤 처음으로");
  assert.equal(next.nextSoloGame("ko", "topik").gameId, "typing");

  assert.equal(next.soloLevelOf({ difficulty: "intermediate" }), "intermediate");
  assert.equal(next.soloLevelOf({ difficulty: "topik2" }), "beginner");
  assert.equal(next.soloLevelOf(null), "beginner");

  // 배포 스크립트가 [▶ 1판 더]·[▶ 다음 1판] 목적지(/korean-battle/typing 등)를 HTTP 200으로 연다
  const dep = root("scripts/deploy-gh-pages.sh");
  const m = /for _game in ([a-z -]+); do/.exec(dep);
  assert.ok(m, "배포 스크립트 종목 복사 목록");
  assert.deepEqual(m[1].trim().split(/\s+/), [...next.SOLO_GAME_ORDER, "preliminary"], "종목 목록 = GAMES 순서 + preliminary");
  assert.match(dep, /cp dist\/index\.html "dist\/\$\{_lang\}\/\$\{_game\}\.html"/);
  assert.match(dep, /dist\/korean-battle\/topik\.html/);
  assert.match(dep, /dist\/escape\/practice\.html/);
  assert.match(dep, /dist\/games\.html/);
  assert.match(dep, /dist\/register\.html/);
});

test("#7 결과 화면 4곳 배선 — GameResult(8종·TOPIK) · 방탈출 연습 · 스펠링 비 · 예선 5종 연습", () => {
  const gr = src("components/games/GameResult.jsx");
  assert.match(gr, /import \{ nextSoloGame, soloLevelOf, soloRouteInfo \} from "@\/lib\/nextGame";/);
  assert.ok(gr.includes('data-testid="next-game-btn"'), "다음 1판 버튼");
  assert.match(gr, /▶ 다음 1판 바로 하기 · /, "한국어 문구");
  assert.match(gr, /▶ Next round · /, "영어 문구");
  assert.ok(gr.indexOf('data-testid="next-game-btn"') > gr.indexOf("matchFlow ?"), "공식 경기(matchFlow) 가지가 아닌 솔로 결과에만");
  // 기존 [다시 하기] · [나가기] 는 그대로 남아 있다
  assert.match(gr, /onClick=\{onRestart\}/);
  assert.match(gr, /\{en \? "Play again" : "다시 하기"\}/);
  assert.match(gr, /onClick=\{onExit\}/);
  assert.match(gr, /\{en \? "Exit" : "나가기"\}/);

  // 방탈출 연습 — 탈출 성공 화면의 resultActions + 아래 줄
  const esc = src("routes/_authed/escape.practice.jsx");
  assert.match(esc, /resultActions=\{/);
  assert.ok(esc.includes('data-testid="escape-next-round"'));
  assert.match(esc, /onClick=\{start\}/, "새 미로로 한 판 더");
  assert.match(esc, /▶ 다음 1판 바로 하기 \(새 미로\)/);
  assert.match(esc, /onExit=\{goSettings\}/, "기존 나가기 유지");

  // 스펠링 비 — 요약 화면에 [▶ 다음 1판] 큰 버튼 + 모드에 맞는 라우트
  const sb = src("lib/spellingBeeEngine.js");
  assert.ok(sb.includes('data-sb="nextgame" data-testid="sb-next-game"'));
  assert.match(sb, /sb-big-btn green" data-sb="nextgame"/);
  assert.match(sb, /act === 'nextgame'/, "클릭 처리");
  assert.match(sb, /\/english-battle\/typing' : '\/korean-battle\/typing/, "한국어/영어 모드별 라우트");
  assert.match(sb, /nextGame: '▶ 다음 1판 바로 하기 · 타이핑 배틀'/);
  assert.match(sb, /nextGame: '▶ Next round · Typing Battle'/);
  assert.match(sb, /data-sb="retry"[^>]*>\$\{esc\(T\.retry\)\}/, "기존 다시 도전하기 유지");
  assert.match(sb, /data-sb="tohome"/, "기존 모드 바꾸기 유지");

  // 예선 5종 연습 — 솔로 연습 화면에서만 다음 1판 버튼(공식 예선 QualifierRunner 는 그대로)
  const pp = src("components/games/PreliminaryPractice.jsx");
  assert.match(pp, /showNextGame = false/);
  assert.match(pp, /\{showNextGame && \(/);
  assert.ok(pp.includes('data-testid="next-game-btn"'));
  assert.match(src("routes/_authed/practice.jsx"), /<PreliminaryPractice[\s\S]*?showNextGame/);
  assert.doesNotMatch(src("components/tournaments/QualifierRunner.jsx"), /showNextGame/, "공식 대회 예선은 무변경");
  assert.doesNotMatch(src("components/games/PreliminaryRunner.jsx"), /showNextGame/, "공식 대회 예선 러너 무변경");
});

test("#8 문구 규칙 — 에듀스포츠(구 e스포츠 0) · 과금 0원 0", () => {
  for (const rel of ["components/quiz/InstantQuiz.jsx", "lib/instantQuiz.js", "lib/nextGame.js"]) {
    const text = src(rel);
    assert.ok(!/e스포츠/.test(text), `${rel} 에 구 용어 e스포츠 0`);
    assert.ok(!/과금\s*0원/.test(text), `${rel} 에 '과금 0원' 0`);
  }
  const comp = src("components/quiz/InstantQuiz.jsx");
  assert.match(comp, /badge: "⚡ 오늘의 10초 문제"/);
  assert.match(comp, /badge: "⚡ Today's 10-second quiz"/);
  assert.match(comp, /tabKo: "한국어"/);
  assert.match(comp, /tabEn: "English"/);
});

test("#9 SW_VERSION = 2027-01-01-dwell.1", () => {
  const sw = root("public/sw.js");
  assert.match(sw, /const SW_VERSION = "2027-01-01-dwell\.1";/);
  assert.match(sw, /self\.SW_VERSION = SW_VERSION;/);
  assert.match(sw, /오늘의 10초 문제/, "SW 주석에 이번 변경 기록");
});
