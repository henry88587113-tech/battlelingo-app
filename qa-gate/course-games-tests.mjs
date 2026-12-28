// 2026-12-28 🏆 대회 코스 프리셋 · 👾 몬스터 단어 막기 · 🧹 싹 정리 스피드 · 뮤즈 검수 4건 회귀 테스트
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/course-games-tests.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  COURSE_PRESETS,
  COURSE_PIPELINE,
  courseFormatOf,
  coursePresetOf,
  courseRoundCount,
  courseRoundMax,
  courseStampState,
  normalizeCourseGames,
  kstEndOfTodayIso,
} from "@/lib/course";
import { courseDeck, tidyDeckIndex, tidyLayoutFor, tidyBonusOrder } from "@/lib/courseSeed";
import { buildTidyRound } from "@/lib/tidySpeed";
import { TIDY_FLAT } from "@/data/tidyDataEn";
import { TIDY_FLAT as TIDY_FLAT_KO } from "@/data/tidyDataKo";
import {
  WD_BANKS,
  WD_DEFAULT_COUNT,
  WD_MAX_HEARTS,
  WD_POINTS_PER_ANSWER,
  buildWordDefenseQueue,
  wordDefenseQueueSize,
  wordDefenseBankOf,
  wordDefenseUi,
} from "@/lib/wordDefense";
import { COURSE_GAME_POOL, GAME_MAP, GAMES, LOCAL_BANK_GAME_IDS, QUICK_GAMES, SINGLE_GAMES } from "@/lib/games";
import { GAME_TYPES, isCorrectChoice } from "@/lib/gameUtils";
import { QUESTION_BANK } from "@/lib/questionBank";
import { ENGLISH_BANK } from "@/lib/englishBank";
import { ENGLISH_BEGINNER_BANK } from "@/lib/englishBeginnerBank";
import { createSpeechChain, ttsUrlFor, ttsVoiceFor, audioSupported, FREE_TTS_BASE } from "@/lib/speechChain";
import { enterUiPause, uiPauseActive } from "@/lib/gameplayMode";

const src = (rel) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

/* ── ① 대회 코스 프리셋 ─────────────────────────────────────────── */
test("① 프리셋 3종(1종 단판 · 3종 미니 · 5종 풀)과 기본 종목", () => {
  assert.deepEqual(COURSE_PRESETS.map((p) => p.id), ["single1", "relay3", "relay5"]);
  assert.deepEqual(COURSE_PRESETS.map((p) => p.rounds), [1, 3, 5]);
  assert.deepEqual(COURSE_PRESETS.map((p) => p.minutes), [3, 7, 15]);
  assert.equal(courseFormatOf("single1"), "single");
  assert.equal(courseFormatOf("relay3"), "relay5");
  assert.equal(courseFormatOf("relay5"), "relay5");
  for (const preset of COURSE_PRESETS) {
    const games = normalizeCourseGames(preset.id);
    assert.equal(games.length, preset.rounds, `${preset.id}: 종목 수 = 라운드 수`);
    assert.equal(new Set(games).size, games.length, `${preset.id}: 종목 중복 0`);
    for (const id of games) assert.ok(COURSE_GAME_POOL.includes(id), `${preset.id}: ${id} 가 코스 풀에 없음`);
  }
  // 새 2종은 코스 풀 · 단판 선택지 · AI 라이벌 선택지에 있고, 홈 8종 그리드(GAMES)에는 없다
  assert.ok(COURSE_GAME_POOL.includes("tidy-speed") && COURSE_GAME_POOL.includes("word-defense"));
  assert.equal(GAMES.length, 8, "홈 8종 그리드 변경 0");
  assert.ok(!GAMES.some((g) => g.id === "tidy-speed" || g.id === "word-defense"));
  assert.ok(SINGLE_GAMES.some((g) => g.id === "tidy-speed") && SINGLE_GAMES.some((g) => g.id === "word-defense"));
  assert.ok(QUICK_GAMES.some((g) => g.id === "tidy-speed") && QUICK_GAMES.some((g) => g.id === "word-defense"));
  assert.equal(QUICK_GAMES.length, 10);
  assert.deepEqual(LOCAL_BANK_GAME_IDS, ["word-defense", "tidy-speed"]);
  assert.ok(GAME_TYPES.includes("word-defense") && GAME_TYPES.includes("tidy-speed"));
  assert.ok(GAME_MAP["word-defense"].ko.includes("몬스터") && GAME_MAP["tidy-speed"].ko.includes("싹 정리"));
  // 종목 교체(길이 유지)
  assert.deepEqual(normalizeCourseGames("relay3", ["typing", "listening"]).length, 3);
  assert.equal(normalizeCourseGames("relay3", ["typing", "typing", "typing"]).length, 3);
  assert.equal(normalizeCourseGames("single1", ["word-defense", "typing"])[0], "word-defense");
  // 예산 마감 기본값 = 오늘 23:59 KST
  assert.ok(kstEndOfTodayIso().endsWith("Z"));
  assert.equal(coursePresetOf("nope"), null);
  assert.equal(COURSE_PIPELINE, "course");
});

test("② 라운드 문항 수 · 만점(문제당 10점) — tidy 15문항 150점", () => {
  assert.equal(courseRoundCount("tidy-speed", { questionsPerGame: 10 }), 15, "tidy 는 설정과 무관하게 15문항");
  assert.equal(courseRoundMax("tidy-speed"), 150);
  assert.equal(courseRoundCount("word-defense", { questionsPerGame: 10 }), 10);
  assert.equal(courseRoundCount("word-defense", { questionsPerGame: 4 }), 4);
  assert.equal(courseRoundMax("word-defense", { questionsPerGame: 10 }), 100);
  const typingCount = courseRoundCount("typing", { questionsPerGame: 10, difficulty: "beginner" });
  assert.ok(typingCount > 0 && typingCount <= 10);
});

test("③ 코스 카드 상태기계 — 예정/참가/입장/이어하기/완료/마감", () => {
  const now = 1_800_000_000_000;
  assert.equal(courseStampState({ status: "open", entry: null, stampCount: 0, total: 5, startsAt: now + 60000, now }), "upcoming");
  assert.equal(courseStampState({ status: "open", entry: null, stampCount: 0, total: 5, now }), "open");
  assert.equal(courseStampState({ status: "open", entry: { id: "e" }, stampCount: 0, total: 5, now }), "joined");
  assert.equal(courseStampState({ status: "open", entry: { id: "e" }, stampCount: 2, total: 5, now }), "resume");
  assert.equal(courseStampState({ status: "open", entry: { id: "e" }, stampCount: 5, total: 5, now }), "done");
  assert.equal(courseStampState({ status: "closed", entry: { id: "e" }, stampCount: 5, total: 5, now }), "done");
  assert.equal(courseStampState({ status: "closed", entry: { id: "e" }, stampCount: 2, total: 5, now }), "closed");
});

/* ── ② 싹 정리 스피드 — 같은 시드 = 같은 세트·배치·보너스 순서 ────── */
test("④ 싹 정리 — 설계서 테스트 벡터와 완전히 같은 세트·배치·보너스 순서", () => {
  assert.equal(TIDY_FLAT.length, 30);
  assert.equal(TIDY_FLAT_KO.length, 30);
  assert.deepEqual(courseDeck("demo-seed", 30).slice(0, 5), [2, 1, 10, 23, 3]);
  assert.deepEqual(courseDeck("2026-12-28-daily", 30).slice(0, 5), [3, 7, 26, 8, 6]);
  assert.deepEqual(courseDeck("2026-12-28-weekly", 30).slice(0, 5), [13, 15, 2, 28, 3]);
  assert.equal(tidyDeckIndex("demo-seed", 1), 2);
  const set1 = TIDY_FLAT[2];
  assert.equal(`${set1.roomId}:${set1.setId}`, "store:1");

  // 한·영 같은 시드 → 같은 세트 ID
  const en = buildTidyRound({ language: "en", seed: "demo-seed", roundIndex: 1 });
  const ko = buildTidyRound({ language: "ko", seed: "demo-seed", roundIndex: 1 });
  assert.equal(en.setKey, "store:1");
  assert.equal(ko.setKey, "store:1", "ko·en 같은 시드 = 같은 세트 ID");

  // 12칸 배치 순서(테스트 벡터 그대로)
  assert.deepEqual(
    en.cards.map((c) => c.id),
    [
      "s1_chocopie", "s1_candy", "s1_hotbar", "s1_kimbap", "s1_bananamilk", "s1_riceball",
      "s1_cola", "s1_milk", "s1_chips", "s1_ramen", "s1_cookie", "s1_water",
    ],
  );
  assert.equal(en.cards.length, 12);
  assert.equal(ko.cards.length, 12);
  assert.deepEqual(ko.cards.map((c) => c.id), en.cards.map((c) => c.id), "ko·en 이 같은 자리(카드 ID) 순서");
  assert.deepEqual(en.bonusOrder.drinks, [2, 1, 0]);
  assert.deepEqual(en.bonusOrder.snacks, [2, 0, 1]);
  assert.deepEqual(en.bonusOrder.ready, [2, 1, 0]);
  // 라운드마다 다른 세트(중복 없음)
  const keys = [1, 2, 3, 4, 5].map((r) => buildTidyRound({ language: "en", seed: "demo-seed", roundIndex: r }).setKey);
  assert.equal(new Set(keys).size, 5);
  // 꼭짓점이 정답 1개: 카드마다 cat 이 상자 3개 중 하나, 상자마다 정확히 4장
  const counts = {};
  en.cards.forEach((c) => { counts[c.cat] = (counts[c.cat] || 0) + 1; });
  assert.deepEqual(Object.values(counts).sort(), [4, 4, 4]);
  // 보너스 문제 정답 1개 — opts 에 정답이 정확히 1번
  for (const cat of en.cats) {
    const b = en.set.bonus[cat];
    assert.equal(b.opts.filter((o) => o === b.ans).length, 1, `${cat} 보너스 정답 1개`);
    assert.equal(new Set(b.opts).size, b.opts.length, `${cat} 보너스 보기 중복 0`);
  }
  assert.equal(tidyLayoutFor("x", 1, [1, 2, 3]).length, 3);
  assert.deepEqual([...tidyBonusOrder("x", 1, "drinks")].sort(), [0, 1, 2]);
});

/* ── ③ 몬스터 단어 막기 ─────────────────────────────────────────── */
test("⑤ 몬스터 단어 막기 — 111문항 × 2언어 · 정답 정확히 1개(복수 정답 0)", () => {
  assert.equal(wordDefenseQueueSize("ko"), 111);
  assert.equal(wordDefenseQueueSize("en"), 111);
  for (const lang of ["ko", "en"]) {
    const bank = wordDefenseBankOf(lang);
    assert.equal(bank.tenseKeys.length, 3);
    for (const key of bank.tenseKeys) assert.equal(bank.tenseBank[key].length, 15);
    const prompts = new Set();
    for (const m of bank.meaningBank) {
      assert.ok(m.prompt && m.answer && Array.isArray(m.wrong) && m.wrong.length === 2);
      assert.ok(!m.wrong.includes(m.answer), `${lang}: ${m.prompt} 오답에 정답 중복`);
      assert.equal(new Set([m.answer, ...m.wrong]).size, 3, `${lang}: ${m.prompt} 보기 3개 중복`);
      assert.ok(!prompts.has(m.prompt), `${lang}: ${m.prompt} 중복 문항`);
      prompts.add(m.prompt);
    }
    // 문제 하나 만들면 정답 위치(ans)에 정답이 정확히 1개
    const queue = buildWordDefenseQueue({ language: lang, limit: 20 });
    assert.equal(queue.length, 20);
    assert.equal(new Set(queue.map((q) => q.prompt)).size, 20, "한 판에 같은 문제 두 번 없음");
    for (const q of queue) {
      assert.ok(q.ans >= 0 && q.ans <= 2);
      if (q.kind === "meaning") {
        assert.equal(q.choices.filter((c) => c === q.choices[q.ans]).length, 1);
        assert.equal(new Set(q.choices).size, 3);
      } else {
        assert.ok(q.kind === "tense" && q.ans >= 0 && q.ans <= 2);
      }
    }
  }
  assert.equal(WD_MAX_HEARTS, 3);
  assert.equal(WD_POINTS_PER_ANSWER, 10);
  assert.equal(WD_DEFAULT_COUNT, 8);
  assert.equal(wordDefenseUi("en").tense.join(","), "Past,Present,Future");
  assert.equal(wordDefenseUi("ko").tense.join(","), "과거,현재,미래");
  assert.equal(WD_BANKS.ko.meaningBank.length, 66);
});

/* ── ④ 뮤즈 검수 FAIL ① — 문장 배열 복수 정답(억울한 오답 0) ─────── */
test("⑥ 문장 배열 — 정답·인정 어순 모두 통과 · 인정 어순은 같은 단어로만 구성", () => {
  const all = [...QUESTION_BANK, ...ENGLISH_BANK, ...ENGLISH_BEGINNER_BANK].filter((q) => q.game_type === "sentence-order");
  assert.ok(all.length >= 100);
  const norm = (s) => String(s || "").replace(/\s+/g, " ").trim().toLowerCase();
  for (const q of all) {
    assert.equal(isCorrectChoice(q.answer, q), true, `정답이 거부됨: ${q.answer}`);
    for (const alt of q.accepts || []) {
      assert.equal(isCorrectChoice(alt, q), true, `인정 어순이 거부됨: ${alt}`);
      const a = norm(alt).split(" ").sort().join(" ");
      const b = norm(q.answer).split(" ").sort().join(" ");
      assert.equal(a, b, `인정 어순이 정답과 같은 단어가 아님: ${alt}`);
    }
  }
  // 뮤즈가 잡은 실제 사례
  const target = QUESTION_BANK.find((q) => q.game_type === "sentence-order" && q.answer === "친구와 같이 영화를 봤어요");
  assert.ok(target, "친구와 같이 영화를 봤어요 문항이 있어야 한다");
  assert.equal(isCorrectChoice("친구와 영화를 같이 봤어요", target), true, "뮤즈 FAIL ①: 자연스러운 다른 어순도 정답");
  assert.equal(isCorrectChoice("영화를 같이 친구와 봤어요", target), false, "어색한 어순은 여전히 오답");
  // 부사 위치가 움직이는 대표 문항들
  const pairs = [
    ["오늘 날씨가 정말 좋아요", "오늘 정말 날씨가 좋아요"],
    ["저는 매일 한국어를 공부해요", "저는 한국어를 매일 공부해요"],
    ["그는 피곤했지만 일을 끝까지 마쳤어요", "그는 피곤했지만 끝까지 일을 마쳤어요"],
  ];
  for (const [answer, alt] of pairs) {
    const q = QUESTION_BANK.find((row) => row.game_type === "sentence-order" && row.answer === answer);
    assert.ok(q, answer);
    assert.equal(isCorrectChoice(alt, q), true, `${answer} ← ${alt}`);
  }
});

/* ── ⑤ 뮤즈 검수 FAIL ② — 듣기 음성 2단 무료 체인 ──────────────── */
test("⑦ 듣기 음성 복구 — 0원 Edge-TTS HTML Audio → speechSynthesis → 텍스트 폴백", async () => {
  assert.ok(ttsUrlFor("안녕하세요", "ko-KR").startsWith(FREE_TTS_BASE));
  assert.match(ttsUrlFor("안녕하세요", "ko-KR"), /voice=ko-KR-SunHiNeural/);
  assert.match(ttsUrlFor("Hello", "en-US"), /voice=en-US-[A-Za-z]+Neural/);
  assert.equal(ttsVoiceFor("en-US"), "en-US-AvaMultilingualNeural");
  assert.equal(audioSupported({ Audio: function Audio() {} }), true);
  assert.equal(audioSupported({}), false);

  // ① Audio 재생 성공 → speaking true · failed false (speechSynthesis 없는 기기여도 성공)
  const states = [];
  let playedUrl = "";
  class GoodAudio {
    constructor() { this.onplaying = null; this.onended = null; this.onerror = null; }
    play() {
      playedUrl = this.src;
      return Promise.resolve();
    }
    pause() {}
  }
  const chain1 = createSpeechChain({ lang: "ko-KR", AudioCtor: GoodAudio, onState: (p) => states.push(p), setTimer: () => 1, clearTimer: () => {} });
  assert.equal(chain1.supported, true, "speechSynthesis 없어도 Audio 가 있으면 지원");
  assert.equal(chain1.speak("안녕하세요"), true);
  await new Promise((r) => setTimeout(r, 5));
  assert.match(playedUrl, /api\/tts\?text=/);
  assert.ok(states.some((s) => s.speaking === true && s.failed === false), "재생 시작 → speaking");
  assert.equal(states.some((s) => s.failed === true), false);

  // ② Audio 실패 → speechSynthesis 폴백으로 넘어간다
  const calls = [];
  class BadAudio {
    constructor() { this.onplaying = null; this.onended = null; this.onerror = null; }
    play() {
      this.onerror?.();
      return Promise.reject(new Error("load failed"));
    }
    pause() {}
  }
  const speech = { speak: (t) => { calls.push(t); return true; }, cancel: () => {} };
  const chain2 = createSpeechChain({ lang: "ko-KR", AudioCtor: BadAudio, speechController: speech, onState: () => {}, setTimer: () => 1, clearTimer: () => {} });
  chain2.speak("반갑습니다");
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(calls, ["반갑습니다"], "Audio 실패 시 speechSynthesis 폴백 1회");

  // ③ 둘 다 실패 → failed true (문장 텍스트 폴백)
  const states3 = [];
  const speechFail = { speak: () => { states3.push({ speaking: false, failed: true }); return false; }, cancel: () => {} };
  const chain3 = createSpeechChain({ lang: "en-US", AudioCtor: BadAudio, speechController: speechFail, onState: (p) => states3.push(p), setTimer: () => 1, clearTimer: () => {} });
  chain3.speak("Hello");
  await new Promise((r) => setTimeout(r, 5));
  assert.ok(states3.some((s) => s.failed === true), "둘 다 실패 → 텍스트 폴백");

  // 훅이 체인을 쓰고, 재생 버튼이 supported=false 로 잠기지 않게(오디오 있으면 지원)
  const hook = src("hooks/useKoreanSpeech.js");
  assert.match(hook, /createSpeechChain/);
  assert.match(hook, /audioSupported\(window\)/);
  assert.match(hook, /createSpeechController/, "기존 speechSynthesis 폴백 유지");
  assert.match(hook, /return \{ supported, speaking, failed, speak \}/);
  const round = src("components/games/ChoiceRound.jsx");
  assert.match(round, /data-testid="listening-replay-btn"/);
  const dict = src("components/games/ListeningDictation.jsx");
  assert.match(dict, /data-testid="dictation-replay-btn"/);
});

/* ── ⑥ 뮤즈 검수 #3·#4 — 3단계 안내 통일 · 티키타카 15초 · 언어 메뉴 일시정지 ── */
test("⑧ 전 종목 3단계 안내 · 티키타카 15초 · 언어 메뉴 열면 타이머 정지", () => {
  const tikk = src("components/games/TikitakaGame.jsx");
  assert.match(tikk, /beginner: 15/);
  assert.match(tikk, /paused = false/);
  const switcher = src("components/layout/AppShell.jsx");
  assert.match(switcher, /enterUiPause\(\)/, "언어 메뉴를 열면 일시정지");
  const player = src("components/games/GamePlayer.jsx");
  assert.match(player, /const gamePaused = tutorialPaused \|\| uiPaused;/);
  assert.match(player, /paused=\{gamePaused\}/);
  // 일시정지 카운터는 중첩 호출에도 안전
  assert.equal(uiPauseActive(), false);
  const release1 = enterUiPause();
  assert.equal(uiPauseActive(), true);
  const release2 = enterUiPause();
  release1();
  assert.equal(uiPauseActive(), true, "다른 홀더가 남아 있으면 유지");
  release2();
  assert.equal(uiPauseActive(), false);
  // 새 종목 2종은 자체 3단계 안내 카드(컴포넌트 안) — 8개 언어/한영
  assert.match(src("components/games/WordDefense.jsx"), /wd-guide/);
  assert.match(src("components/games/TidySpeed.jsx"), /ts-guide/);
  // 루트 라우트: 오늘의 대회 카드 1개가 홈·마이페이지 맨 위에 있고, 새 메뉴는 없다
  assert.match(src("routes/_authed/index.jsx"), /<TodayCourseCard \/>/);
  assert.match(src("routes/_authed/mypage.jsx"), /<TodayCourseCard \/>/);
  assert.match(src("components/admin/AdminTournaments.jsx"), /<AdminCoursePanel \/>/);
});
