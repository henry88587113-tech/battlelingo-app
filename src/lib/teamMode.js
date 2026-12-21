// ── 대회 팀 정원 해석 (1:1 → 1명 · 2:2 → 2명 · 3:3 → 3명) ───────────────
// 팀 참가 신청(team-register)·참가자 허브·마이페이지·서버 검증이 모두 같은 값을 쓴다.
// 대회 문서에는 보통 mode("1v1"·"2v2"·"3v3", 가끔 "2:2" 표기)가 있고,
// 예전/수동 문서에는 team_size(1~3)만 있을 수 있어 둘 다 읽는다.
export const TOURNAMENT_TEAM_SIZE = { "1v1": 1, "2v2": 2, "3v3": 3 };

const VALID_SIZES = [1, 2, 3];

export function teamSizeOfMode(mode, fallback = 0) {
  const raw = String(mode ?? "").trim().toLowerCase().replace(/\s+/g, "");
  if (!raw) return fallback;
  const paired = raw.match(/^([123])(?:v|vs|:|×|x)\1$/);
  if (paired) return Number(paired[1]);
  if (TOURNAMENT_TEAM_SIZE[raw]) return TOURNAMENT_TEAM_SIZE[raw];
  const single = raw.match(/^([123])$/);
  return single ? Number(single[1]) : fallback;
}

export function teamSizeOfTournament(tournament, fallback = 3) {
  const byMode = teamSizeOfMode(tournament?.mode, 0);
  if (VALID_SIZES.includes(byMode)) return byMode;
  const raw = Math.round(Number(tournament?.team_size));
  if (VALID_SIZES.includes(raw)) return raw;
  return fallback;
}

// getTeamBoard 응답(board.teamSize) → 대회 모드 → team_size → 기본 3명.
export function teamSizeOfBoard(board, fallback = 3) {
  const raw = Math.round(Number(board?.teamSize));
  if (VALID_SIZES.includes(raw)) return raw;
  return teamSizeOfTournament(board?.tournament, fallback);
}
