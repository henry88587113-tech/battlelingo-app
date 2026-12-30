// 2026-12-23 실전 직전 점검 회귀 테스트 —
//   경기 중 새로고침/재입장(대회 릴레이 이어하기) + EN 마감 배너·문항 신고 번역
//   node --import ./qa-gate/alias-register.mjs --test qa-gate/reload-en-tests.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { translateUi } from "@/lib/utils";
import { roomText } from "@/lib/roomText";

const HANGUL = /[\uac00-\ud7a3\u1100-\u11ff\u3130-\u318f]/;

test("EN — 경기 중 60초 선완주 마감 배너(문자열·숫자 치환)에 한글이 남지 않는다", () => {
  const samples = [
    "상대 팀 완주! 30초 뒤 마감됩니다",
    "상대 완주! 30초 남음 — 최대한 빨리 제출하세요!",
    "상대 팀 완주! 30초 뒤 마감 · 그 시점 점수로 경기가 종료됩니다.",
    "그 시점 점수로 경기가 종료됩니다.",
    "60초가 지나면 그 시점 점수로 경기가 끝나요. 지금 점수도 계속 반영됩니다.",
    "마감 시각이 지났습니다 — 경기를 확정하는 중입니다…",
    "마감 시각이 지났습니다 — 그 시점 점수로 경기를 확정합니다.",
    "5게임 완료",
    "시간 우위 승",
    "60초 타임어택 · 답한 만큼 점수",
  ];
  for (const key of samples) {
    const en = translateUi(key, "en");
    assert.ok(!HANGUL.test(en), `EN 번역에 한글 누수: ${key} -> ${en}`);
    assert.notEqual(en, key, `번역이 없음: ${key}`);
  }
});

test("EN — 게임 화면 준비·문항 신고 모달 문구에 한글이 남지 않는다", () => {
  const samples = [
    "게임 화면 준비 중…",
    "문항 신고",
    "보내는 중…",
    "신고 보내기",
    "접수 완료",
    "신고는 익명으로 처리되며 점수에 영향이 없습니다.",
    "오타·문장 이상",
    "정답이 틀림",
    "보기·힌트 오류",
    "지금 화면의 문제를 불러오는 중입니다. 문제가 뜬 뒤 다시 눌러 주세요.",
    "문항 신고 접수! 운영진이 바로 확인합니다.",
  ];
  for (const key of samples) {
    const en = translateUi(key, "en");
    assert.ok(!HANGUL.test(en), `EN 번역에 한글 누수: ${key} -> ${en}`);
    assert.notEqual(en, key, `번역이 없음: ${key}`);
  }
});

test("대회 릴레이 이어하기 — 점수가 늦게 도착해도 다음 게임으로 넘어가고, 낙관적 진행보다 뒤로 가지 않는다", () => {
  const src = readFileSync(new URL("../src/components/rooms/RoomArena.jsx", import.meta.url), "utf8");
  const start = src.indexOf("대회 릴레이: 이미 제출한 게임 수 다음 게임부터");
  assert.ok(start > 0, "이어하기 이펙트 주석을 찾지 못함");
  const block = src.slice(start, src.indexOf("// Live progress reaches the broadcast", start));
  // 한 번만 계산하던 raceInitRef 가드가 없어야 한다(뒤늦게 저장된 판도 이어짐)
  assert.doesNotMatch(block.replace(/\/\/.*$/gm, ""), /raceInitRef/);
  // 되돌아가지 않는다
  assert.match(block, /if \(next > myRaceRound\)/);
  assert.match(block, /\}, \[isRace, status, room\.id, user\?\.email, scores\]\);/);
});

test("대회 방 재입장 — 좌석 복구·하트비트·runStartRef 재설정 경로가 남아 있다", () => {
  const src = readFileSync(new URL("../src/components/rooms/RoomArena.jsx", import.meta.url), "utf8");
  // 좌석 동기화(joinRoom 없이 들어와도 RTDB 좌석에 등록)
  assert.match(src, /seatSyncRef\.current = key/);
  assert.match(src, /publishJoin\(room, \{ \.\.\.user, nickname: displayName, country: myCountry\(\) \}, mySide\)/);
  // 30초 하트비트
  assert.match(src, /publishPlayer\(room\.code, user\.id, \{ lastSeen: serverNow\(\) \}\)/);
  // 라운드마다 내 풀이 시작 시각을 새로 잡는다
  assert.match(src, /const key = `\$\{room\.id\}:\$\{myRaceRound\}`/);
  assert.match(src, /runStartRef\.current = serverNow\(\)/);
});

test("대회 릴레이 방 라벨(roomText) — RoomArena 의 tUi 키가 모두 EN 이다", () => {
  const src = readFileSync(new URL("../src/components/rooms/RoomArena.jsx", import.meta.url), "utf8");
  const keys = new Set();
  for (const m of src.matchAll(/tUi\(\s*["'`]([^"'`]+)["'`]/g)) keys.add(m[1]);
  assert.ok(keys.size >= 15, `tUi 키가 너무 적음: ${keys.size}`);
  for (const key of keys) {
    const en = roomText("en", key, null);
    assert.ok(!HANGUL.test(en), `roomText EN 누수: ${key} -> ${en}`);
  }
});
