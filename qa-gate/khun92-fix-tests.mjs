// KHUN92 (2026-12-21) P0·P1 수리 회귀 테스트 — node --import ./qa-gate/alias-register.mjs --test qa-gate/khun92-fix-tests.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  clampRoundScore,
  playerCumulativeScore,
  playerCardScore,
  teamLiveScore,
  savedTotalExceptRound,
} from "@/lib/scoreMath";
import { resolveRoomStatus } from "@/lib/roomFlow";
import { mergeLiveRoom } from "@/lib/roomMerge";
import { buildResultOutcome } from "@/lib/resultOutcome";
import { buildScoreSheet } from "@/lib/broadcast";
import { nextMatchDetection } from "@/lib/casterEvents";
import { buildCasterLine } from "@/lib/casterLines";
import { sanitizeOffset, MAX_OFFSET_MS } from "@/lib/serverClock";

test("P0① 진행 점수 피드백 루프 — 문항당 2× onProgress 가 와도 5문항×10점 라운드는 50을 넘지 않는다", () => {
  const questionCount = 5;
  const rows = []; // 아직 저장된 행 없음
  // 게임 컴포넌트는 정답 제출(picked)과 다음 문제 이동(index) 때 한 문제에 onProgress 를 2번 보낸다.
  const sequence = [];
  for (let q = 1; q <= 5; q += 1) sequence.push(q * 10, q * 10);
  let maxCumulative = 0;
  let maxRound = 0;
  for (const raw of sequence) {
    const roundScore = clampRoundScore(raw, questionCount);
    const cumulative = playerCumulativeScore({ rows, email: "a@b.c", roundIndex: 1, roundScore, questionCount });
    maxCumulative = Math.max(maxCumulative, cumulative);
    maxRound = Math.max(maxRound, roundScore);
  }
  assert.equal(maxRound, 50);
  assert.equal(maxCumulative, 50);
  // 완료 콜백(result.score=50)까지 더해도 50
  assert.equal(playerCumulativeScore({ rows, email: "a@b.c", roundIndex: 1, roundScore: 50, questionCount: 5 }), 50);
  // 예전 버그(부풀려진 350 을 다시 base 에 더함)와 같은 값이 들어와도 상한이 막는다
  assert.equal(clampRoundScore(350, 5), 50);
  assert.equal(playerCumulativeScore({ rows, email: "a@b.c", roundIndex: 1, roundScore: 350, questionCount: 5 }), 50);
});

test("P0① 여러 라운드 누적 = GameScore 합계(이번 라운드 제외) + 상한 걸린 이번 판 점수", () => {
  const rows = [
    { player_email: "a@b.c", team: "red", round_index: 1, score: 50 },
    { player_email: "a@b.c", team: "red", round_index: 2, score: 50 },
    { player_email: "a@b.c", team: "red", round_index: 3, score: 30 },
    { player_email: "a@b.c", team: "red", round_index: 4, score: 20 },
  ];
  assert.equal(savedTotalExceptRound(rows, "a@b.c", 5), 150);
  for (let raw = 10; raw <= 500; raw += 10) {
    const cumulative = playerCumulativeScore({ rows, email: "a@b.c", roundIndex: 5, roundScore: raw, questionCount: 5 });
    assert.ok(cumulative <= 200, `누적 ${cumulative} 이 상한 200 초과`);
  }
  assert.equal(playerCumulativeScore({ rows, email: "a@b.c", roundIndex: 5, roundScore: 50, questionCount: 5 }), 200);
});

test("P0①·④ 카드 점수 = 팀 합계 (상한 걸린 진행 점수 포함)", () => {
  const rows = [{ player_email: "a@b.c", team: "red", round_index: 1, score: 50 }];
  const players = [
    // RTDB에 부풀려진 옛 score(1050)가 남아 있어도 무시하고 GameScore 50 + clamp(999→50) = 100
    { email: "a@b.c", team: "red", roundIndex: 2, roundScore: 999, roundMax: 50, score: 1050 },
    { email: "d@e.f", team: "red", roundIndex: 2, roundScore: 20, roundMax: 50, score: 20 },
  ];
  assert.equal(playerCardScore(rows, players[0]), 100);
  assert.equal(playerCardScore(rows, players[1]), 20);
  assert.equal(teamLiveScore(rows, players, "red"), 120);
  // 이미 저장된 라운드가 있으면 GameScore 가 정답(재도전 진행 점수로 늘리지 않는다)
  assert.equal(playerCardScore(rows, { ...players[0], roundIndex: 1, roundScore: 50 }), 50);
});

test("P0③ finished 는 DB·RTDB 어느 쪽이든 항상 이긴다 / live+timer0 은 waiting 으로 내리지 않는다", () => {
  const now = Date.now();
  assert.equal(resolveRoomStatus({ status: "finished" }, now), "finished");
  assert.equal(resolveRoomStatus({ status: "live", db_status: "finished", timer_ends_at: now + 60000 }, now), "finished");
  // live + timerEndsAt 0 → waiting 금지
  assert.equal(resolveRoomStatus({ status: "live", timer_ends_at: 0 }, now), "live");
  assert.equal(resolveRoomStatus({ status: "live", timer_ends_at: now + 30000 }, now), "live");

  // DB finished + RTDB live → finished, 최종 점수는 DB 값 유지
  const merged = mergeLiveRoom(
    { code: "QA", status: "finished", red_score: 50, blue_score: 420, round_index: 5 },
    { status: "live", redScore: 190, blueScore: 420, currentRound: 3, timerEndsAt: 0, players: {} },
  );
  assert.equal(merged.status, "finished");
  assert.equal(merged.db_status, "finished");
  assert.equal(merged.red_score, 50);
  assert.equal(merged.round_index, 5); // finished 면 round_index 도 되돌아가지 않는다
  assert.equal(resolveRoomStatus(merged, now), "finished");
  // RTDB 만 finished 여도 finished
  const merged2 = mergeLiveRoom({ code: "QA", status: "live", round_index: 2 }, { status: "finished", players: {} });
  assert.equal(merged2.status, "finished");
  // round_index 단조 증가
  const merged3 = mergeLiveRoom({ code: "QA", status: "live", round_index: 4 }, { status: "live", currentRound: 3, players: {} });
  assert.equal(merged3.round_index, 4);
});

test("P0④·⑤ 결과 화면 승패 분기 + 최종 합계 = 라운드 행 합계 (stale room.red_score 무시)", () => {
  const lineup = ["typing", "sentence-order", "fill-blank", "verb-typing", "image-click"];
  const rows = [
    // RED: 두 선수의 합계 = 190 (예전 KHUN92 의 실제 GameScore 합)
    { player_email: "s1@x.kr", player_name: "Sulli", team: "red", round_index: 1, game_type: "typing", score: 50, elapsed_ms: 30000, accuracy: 100 },
    { player_email: "s2@x.kr", player_name: "Minaah", team: "red", round_index: 1, game_type: "typing", score: 40, elapsed_ms: 30000, accuracy: 80 },
    { player_email: "s1@x.kr", team: "red", round_index: 2, game_type: "sentence-order", score: 50, elapsed_ms: 20000, accuracy: 100 },
    { player_email: "s2@x.kr", team: "red", round_index: 2, game_type: "sentence-order", score: 50, elapsed_ms: 20000, accuracy: 100 },
    // BLUE: 420
    { player_email: "b1@x.kr", player_name: "G", team: "blue", round_index: 1, game_type: "typing", score: 30, elapsed_ms: 39000, accuracy: 60 },
    { player_email: "b2@x.kr", player_name: "J", team: "blue", round_index: 1, game_type: "typing", score: 50, elapsed_ms: 39000, accuracy: 100 },
    { player_email: "b1@x.kr", team: "blue", round_index: 2, score: 50, elapsed_ms: 22000 },
    { player_email: "b2@x.kr", team: "blue", round_index: 2, score: 50, elapsed_ms: 22000 },
    { player_email: "b1@x.kr", team: "blue", round_index: 3, score: 50, elapsed_ms: 14000 },
    { player_email: "b2@x.kr", team: "blue", round_index: 3, score: 50, elapsed_ms: 14000 },
    { player_email: "b1@x.kr", team: "blue", round_index: 4, score: 10, elapsed_ms: 13000 },
    { player_email: "b2@x.kr", team: "blue", round_index: 4, score: 30, elapsed_ms: 13000 },
    { player_email: "b1@x.kr", team: "blue", round_index: 5, score: 50, elapsed_ms: 11000 },
    { player_email: "b2@x.kr", team: "blue", round_index: 5, score: 50, elapsed_ms: 11000 },
  ];
  const room = { code: "QA", format: "relay5", relay_games: lineup, status: "finished", winner: "blue", red_score: 9999, blue_score: 8888 };
  const redPlayers = [{ email: "s1@x.kr", name: "Sulli" }, { email: "s2@x.kr", name: "Minaah" }];
  const bluePlayers = [{ email: "b1@x.kr", name: "G" }, { email: "b2@x.kr", name: "J" }];
  const tournament = { id: "T1", status: "live", champion: "" };
  const bracketMatch = { match_key: "R16-1", round_label: "16강", next_match_key: "QF-1", winner: "한국어 2팀" };
  const nextMatch = { match_key: "QF-1", round_label: "8강", room_code: "" };

  // 패자(RED) 화면
  const lost = buildResultOutcome({ room, mySide: "red", scores: rows, relay: true, redPlayers, bluePlayers, lineup, tournament, bracketMatch, nextMatch });
  assert.equal(lost.won, false);
  assert.equal(lost.draw, false);
  assert.equal(lost.champion, false);
  assert.equal(lost.redScore, 190);
  assert.equal(lost.blueScore, 420);
  assert.equal(lost.redScore, lost.roundSums.red); // 합계 = 라운드 행 합
  assert.equal(lost.blueScore, lost.roundSums.blue);
  // 화면의 기록지 합계도 같은 숫자
  const sheet = buildScoreSheet({ rows, lineup, redPlayers, bluePlayers, relay: true, language: "ko" });
  assert.equal(sheet.totals.red.score, 190);
  assert.equal(sheet.totals.blue.score, 420);

  // 승자(BLUE) 화면 — 다음 라운드 존재, 아직 챔피언 아님
  const won = buildResultOutcome({ room, mySide: "blue", scores: rows, relay: true, redPlayers, bluePlayers, lineup, tournament, bracketMatch, nextMatch });
  assert.equal(won.won, true);
  assert.equal(won.champion, false);
  assert.equal(won.hasNext, true);
  assert.equal(won.redScore, 190);

  // 결승에서 이기고 다음 경기가 없으면 챔피언
  const finalMatch = { match_key: "FINAL-1", round_label: "결승", stage_key: "FINAL", next_match_key: "", winner: "한국어 2팀" };
  const champ = buildResultOutcome({
    room,
    mySide: "blue",
    scores: rows,
    relay: true,
    redPlayers,
    bluePlayers,
    lineup,
    tournament: { id: "T1", status: "finished", champion: "한국어 2팀" },
    bracketMatch: finalMatch,
    nextMatch: null,
  });
  assert.equal(champ.won, true);
  assert.equal(champ.champion, true);

  // 회귀(라이브 검증에서 발견): 4강 행에서 champion 과 winner 가 둘 다 ''(빈 문자열)인 순간
  // '' === '' 가 참이 돼 4강 승자가 "우승!"으로 보이던 경쟁 상태.
  const sfBlank = { match_key: "SF-1", round_label: "4강", stage_key: "SF", next_match_key: "FINAL-1", winner: "" };
  const blankChamp = buildResultOutcome({
    room: { ...room, winner: "blue" },
    mySide: "blue",
    scores: rows,
    relay: true,
    redPlayers,
    bluePlayers,
    lineup,
    tournament: { id: "T1", status: "live", champion: "" },
    bracketMatch: sfBlank,
    nextMatch: { match_key: "FINAL-1", round_label: "결승", room_code: "" },
  });
  assert.equal(blankChamp.won, true);
  assert.equal(blankChamp.champion, false);
});

test("P1 캐스터 — 경기 중 켜면(off→on) 즉시 현재 스코어 멘트, 첫 리드·점수 변화·라운드·종료 감지", () => {
  const liveMatch = { status: "live", red: 30, blue: 20, redTeam: "RED", blueTeam: "BLUE", round: 2 };

  // 꺼져 있던 동안 기준선은 계속 갱신(matchMode=false)
  const offState = { matchStatus: "live", matchSide: "red", matchRed: 30, matchBlue: 20, matchLeader: "RED", matchMode: false, matchRound: 2 };
  const turnedOn = nextMatchDetection(offState, liveMatch, true);
  const onEvent = turnedOn.events.find((e) => e.kind === "matchUpdate");
  assert.ok(onEvent, "off→on 시 즉시 멘트 이벤트가 있어야 한다");
  assert.equal(onEvent.opts.force, true);
  assert.equal(onEvent.data.red, 30);
  assert.equal(onEvent.data.blue, 20);
  assert.equal(turnedOn.detection.matchMode, true);

  // 동점 → 첫 리드도 matchLead
  const tieState = { matchStatus: "live", matchSide: "", matchRed: 0, matchBlue: 0, matchMode: true, matchRound: 1 };
  const firstLead = nextMatchDetection(tieState, { status: "live", red: 10, blue: 0, redTeam: "RED", blueTeam: "BLUE", round: 1 }, true);
  assert.ok(firstLead.events.some((e) => e.kind === "matchLead"));

  // 같은 리더에서 점수 변화 → matchUpdate
  const scoreState = { matchStatus: "live", matchSide: "red", matchRed: 10, matchBlue: 0, matchLeader: "RED", matchMode: true, matchRound: 1 };
  const scored = nextMatchDetection(scoreState, { status: "live", red: 20, blue: 10, redTeam: "RED", blueTeam: "BLUE", round: 1 }, true);
  assert.ok(scored.events.some((e) => e.kind === "matchUpdate"));

  // 라운드 완료 → matchRound
  const roundState = { matchStatus: "live", matchSide: "red", matchRed: 20, matchBlue: 10, matchLeader: "RED", matchMode: true, matchRound: 1 };
  const nextRound = nextMatchDetection(roundState, { status: "live", red: 20, blue: 10, redTeam: "RED", blueTeam: "BLUE", round: 2 }, true);
  assert.ok(nextRound.events.some((e) => e.kind === "matchRound"));

  // 종료 → victory
  const endState = { matchStatus: "live", matchSide: "red", matchRed: 20, matchBlue: 10, matchLeader: "RED", matchMode: true, matchRound: 2 };
  const ended = nextMatchDetection(endState, { status: "finished", red: 20, blue: 10, redTeam: "RED", blueTeam: "BLUE", round: 2, winner: "red" }, true);
  assert.ok(ended.events.some((e) => e.kind === "victory"));

  // 템플릿(ko/en)이 실제로 존재해야 멘트가 나간다
  for (const kind of ["matchUpdate", "matchRound", "matchLead", "matchStart", "victory"]) {
    assert.ok(buildCasterLine(kind, { team: "RED", red: 20, blue: 10, gap: 10 }, "ko", 1).length > 5, `ko ${kind}`);
    assert.ok(buildCasterLine(kind, { team: "RED", red: 20, blue: 10, gap: 10 }, "en", 1).length > 5, `en ${kind}`);
  }
  // useAiCaster 경기 감지 의존성에 mode 포함 + 주기 멘트(15~20초) 존재 확인
  const hookSource = readFileSync(new URL("../src/hooks/useAiCaster.js", import.meta.url), "utf8");
  assert.match(hookSource, /effectiveMatch\?\.round,\s*mode,\s*enqueue/);
  assert.match(hookSource, /17000/);
});

test("P1 serverClock — ±2시간 같은 이상한 오프셋(-2h, +135분)은 0으로 버린다", () => {
  assert.equal(sanitizeOffset(-2 * 3600 * 1000), 0);
  assert.equal(sanitizeOffset(135 * 60 * 1000), 0);
  assert.equal(sanitizeOffset(MAX_OFFSET_MS + 1), 0);
  assert.equal(sanitizeOffset(-(MAX_OFFSET_MS + 1)), 0);
  assert.equal(sanitizeOffset(90_000), 90_000); // 1분 30초 오차는 보정으로 인정
  assert.equal(sanitizeOffset(-90_000), -90_000);
  assert.equal(sanitizeOffset(NaN), 0);
  assert.equal(sanitizeOffset(undefined), 0);
});

test("P0② localClient 필터는 전체 getDocs 대신 where 질의 + 타임아웃 가드를 쓴다", () => {
  const src = readFileSync(new URL("../src/api/localClient.js", import.meta.url), "utf8");
  assert.match(src, /async function fetchFiltered/);
  assert.match(src, /where\(field, "==", cond\)/);
  assert.match(src, /withTimeout\(/);
  assert.match(src, /NET_TIMEOUT_MS = 8000/);
  const shim = readFileSync(new URL("../src/local/start-shim.jsx", import.meta.url), "utf8");
  assert.match(shim, /SERVER_FN_TIMEOUT_MS/);
});
