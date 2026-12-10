// ── 대진표 구조 계산 (팀 수 2~64) ───────────────────────────────────────
// 서버(tournament.server.js)와 화면(MatchBoard·팀 신청·대회 개설)이 같은 규칙을
// 쓰도록 순수 함수만 모아 둔다. 부전승은 1라운드에만 생기고, 한 팀이 두 번
// 받지 않는다. 총 실제 경기 수는 항상 팀 수 - 1.

export const MAX_BRACKET_TEAMS = 64;

// 한 웨이브(동시에 방을 여는 경기 수) 기본값. 8경기 동시 개설이 실측 안전선이다.
export const WAVE_SIZE_DEFAULT = 8;
// 웨이브 사이 간격(다음 웨이브 방을 여는 시각). 한 경기 4~7분 + 입장·전환 여유.
export const WAVE_GAP_MS = 10 * 60 * 1000;

export const ALL_ROUND_KEYS = ["R64", "R32", "R16", "QF", "SF", "FINAL"];

// BRACKET_ROUNDS[key] 가 있으면 본선 브래킷 라운드다.
export const BRACKET_ROUNDS = {
  R64: { label: "64강", order: 0, size: 64 },
  R32: { label: "32강", order: 1, size: 32 },
  R16: { label: "16강", order: 2, size: 16 },
  QF: { label: "8강", order: 3, size: 8 },
  SF: { label: "4강", order: 4, size: 4 },
  FINAL: { label: "결승", order: 5, size: 2 },
};

const LABELS = {
  R64: "64강",
  R32: "32강",
  R16: "16강",
  QF: "8강",
  SF: "4강",
  FINAL: "결승",
};

export function clampTeamCount(teamCount) {
  return Math.max(2, Math.min(MAX_BRACKET_TEAMS, Math.round(Number(teamCount) || 2)));
}

// 팀 수 n → n 이상인 가장 작은 2의 거듭제곱 p 기준 라운드 목록.
//   1라운드 경기 수 = n - p/2, 1라운드 부전승 수 = p - n, 2라운드 진출 = p/2팀.
//   이후 라운드는 2의 거듭제곱이라 부전승이 없고, 총 경기 수는 n - 1.
//   예) 50팀(p=64): 1라운드 18경기(36팀) + 부전승 14팀 → 32강 16 → 16강 8 → 8강 4 → 4강 2 → 결승
export function bracketShapeFor(teamCount) {
  const teams = clampTeamCount(teamCount);
  const size = 2 ** Math.ceil(Math.log2(teams));
  const rounds = [];
  let matchCount = teams - size / 2;
  const byeCount = size - teams;
  let remaining = matchCount + byeCount; // = size / 2
  let round = 1;
  rounds.push({ round, teams, matchCount, byeCount, slotSize: size });
  while (remaining > 1) {
    round += 1;
    rounds.push({ round, teams: remaining, matchCount: remaining / 2, byeCount: 0, slotSize: remaining });
    remaining /= 2;
  }
  return rounds;
}

// 라운드 키: 2팀=결승, 3~4팀=4강·결승, … 33~64팀=64강부터.
export function roundKeysFor(teamCount) {
  const total = bracketShapeFor(teamCount).length;
  return ALL_ROUND_KEYS.slice(ALL_ROUND_KEYS.length - total);
}

export function roundLabelOf(key, shape) {
  if (key === "FINAL" || key === "SF" || key === "QF") return LABELS[key];
  const slot = BRACKET_ROUNDS[key]?.size || 0;
  // 라운드 정원을 다 채웠을 때만 "N강". 부전승이 있어 실제 경기가 적으면 "1라운드".
  if (shape && slot && shape.matchCount * 2 >= slot) return LABELS[key];
  return "1라운드";
}

// 3·4위전: 16팀 이하 기존 대회는 그대로 만들고(리허설 등), 17팀 이상은
// 대회 설정(third_place)을 켰을 때만 만든다. 4강이 1경기뿐이면 성립하지 않는다.
export function thirdPlaceEnabledFor(tournament, teamCount) {
  const teams = clampTeamCount(teamCount);
  if (teams <= 16) return true;
  return tournament?.third_place === true;
}

export function waveSizeOf(tournament) {
  const raw = Number(tournament?.wave_size);
  if (!Number.isFinite(raw) || raw < 1) return WAVE_SIZE_DEFAULT;
  return Math.max(1, Math.min(32, Math.round(raw)));
}

// 라운드 안에서 k번째 경기가 몇 번째 웨이브인지(웨이브 크기 이하면 0).
export function waveIndexFor(matchIndex, matchCount, waveSize) {
  const size = Math.max(1, Number(waveSize) || WAVE_SIZE_DEFAULT);
  if (!(Number(matchCount) > size)) return 0;
  return Math.floor(Number(matchIndex || 0) / size);
}

// 팀 수에 따른 라운드 설명(화면·문서용): [{key,label,matches,byes}]
export function bracketPlanFor(teamCount) {
  const shape = bracketShapeFor(teamCount);
  const keys = roundKeysFor(teamCount);
  return shape.map((row, index) => ({
    key: keys[index],
    label: roundLabelOf(keys[index], row),
    round: index + 1,
    matches: row.matchCount,
    byes: row.byeCount,
  }));
}
