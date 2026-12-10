// 컨트롤 타워(체크인 현황판) — 읽기 전용 집계.
// 원칙: 이 파일은 DB 에 아무것도 쓰지 않는다.
//   · ensureStages() 처럼 '없으면 만든다'는 함수를 부르지 않는다(과거 대회·12/19 대회 보존).
//   · 어떤 update/create/delete 도 하지 않는다. 경기 조작은 기존 관리자 함수(tournament-fns)만 쓴다.

const LIMIT = 300;

const text = (value, max = 120) => String(value ?? "").slice(0, max).trim();

function fail(message, status) {
  return Object.assign(new Error(message), { status: status || 400 });
}

function slimTournament(row) {
  if (!row) return null;
  const rosters = Array.isArray(row.team_rosters) ? row.team_rosters.filter((item) => text(item?.label)) : [];
  return {
    id: row.id,
    name: text(row.name, 80),
    status: text(row.status, 20) || "draft",
    pipeline: text(row.pipeline, 30),
    mode: text(row.mode, 10) || "3v3",
    language: text(row.language, 10) || "ko",
    size: Number(row.size) || rosters.length || 0,
    team_capacity: Number(row.team_capacity) || Number(row.size) || rosters.length || 0,
    teamCount: rosters.length || (Array.isArray(row.teams) ? row.teams.filter(Boolean).length : 0),
    current_round: Number(row.current_round) || 0,
    starts_at: row.starts_at || "",
    ends_at: row.ends_at || "",
    registration_close_at: row.registration_close_at || "",
    created_date: row.created_date || "",
    champion: text(row.champion, 60),
    walkover_grace_minutes: Math.max(1, Math.min(30, Number(row.walkover_grace_minutes) || 5)),
    questions_per_game: Number(row.questions_per_game) || 0,
  };
}

function slimMatch(row) {
  return {
    id: row.id,
    tournament_id: row.tournament_id,
    match_key: text(row.match_key, 20),
    stage_key: text(row.stage_key, 10),
    round: Number(row.round) || 0,
    round_label: text(row.round_label, 20),
    mode: text(row.mode, 10),
    team_a: text(row.team_a, 60),
    team_b: text(row.team_b, 60),
    players_a: Array.isArray(row.players_a) ? row.players_a.map((name) => text(name, 30)) : [],
    players_b: Array.isArray(row.players_b) ? row.players_b.map((name) => text(name, 30)) : [],
    scores_a: Array.isArray(row.scores_a) ? row.scores_a.map((value) => Number(value) || 0) : [],
    scores_b: Array.isArray(row.scores_b) ? row.scores_b.map((value) => Number(value) || 0) : [],
    team_score_a: Number(row.team_score_a) || 0,
    team_score_b: Number(row.team_score_b) || 0,
    winner: text(row.winner, 60),
    status: text(row.status, 20) || "pending",
    result: text(row.result, 20),
    decided_by: text(row.decided_by, 20),
    absent_side: text(row.absent_side, 10),
    scheduled_at: row.scheduled_at || "",
    grace_minutes: Number(row.grace_minutes) || 0,
    auto_open_minutes: row.auto_open_minutes == null ? null : Number(row.auto_open_minutes),
    room_code: text(row.room_code, 12),
    room_id: text(row.room_id, 60),
    note: text(row.note, 200),
  };
}

function slimRoom(row) {
  if (!row) return null;
  const emails = (list) => (Array.isArray(list) ? list.map((value) => text(value, 120).toLowerCase()) : []);
  return {
    id: row.id,
    code: text(row.code, 12),
    status: text(row.status, 20),
    bracket_match_id: text(row.bracket_match_id, 60),
    team_size: Number(row.team_size) || 0,
    red_label: text(row.red_label, 60),
    blue_label: text(row.blue_label, 60),
    red_names: Array.isArray(row.red_names) ? row.red_names.map((name) => text(name, 30)) : [],
    blue_names: Array.isArray(row.blue_names) ? row.blue_names.map((name) => text(name, 30)) : [],
    red_emails: emails(row.red_emails),
    blue_emails: emails(row.blue_emails),
    red_score: Number(row.red_score) || 0,
    blue_score: Number(row.blue_score) || 0,
    winner: text(row.winner, 10),
    winner_reason: text(row.winner_reason, 20),
    scheduled_at: row.scheduled_at || "",
    updated_date: row.updated_date || "",
  };
}

// 대회 선택 드롭다운용 목록: 이름·상태·팀 수·진행 라운드까지만(경기 조회 없음 → 읽기 최소).
export async function controlTournamentListFor(base44) {
  const admin = base44.asServiceRole;
  const page = await admin.entities.Tournament.list({ sort: "-created_date", limit: 60 });
  return (page.items || [])
    .filter((row) => row.pipeline !== "sim")
    .map((row) => {
      const slim = slimTournament(row);
      return {
        id: slim.id,
        name: slim.name,
        status: slim.status,
        mode: slim.mode,
        size: slim.size,
        teamCount: slim.teamCount,
        current_round: slim.current_round,
        starts_at: slim.starts_at,
        ends_at: slim.ends_at,
        registration_close_at: slim.registration_close_at,
        created_date: slim.created_date,
        champion: slim.champion,
      };
    });
}

// 대회 하나의 현황판 데이터(읽기 전용).
export async function controlBoardFor(base44, tournamentId) {
  const admin = base44.asServiceRole;
  const id = text(tournamentId, 60);
  if (!id) throw fail("대회를 선택해 주세요.", 400);
  const tournament = await admin.entities.Tournament.get(id).catch(() => null);
  if (!tournament) throw fail("대회를 찾을 수 없습니다.", 404);

  const [stagePage, matchPage, roomPage, teamPage] = await Promise.all([
    admin.entities.TournamentStage.filter({ tournament_id: id }, { sort: "order", limit: 30 }).catch(() => ({ items: [] })),
    admin.entities.BracketMatch.filter({ tournament_id: id }, { sort: "round", limit: LIMIT }).catch(() => ({ items: [] })),
    admin.entities.MatchRoom.filter({ tournament_id: id }, { limit: LIMIT }).catch(() => ({ items: [] })),
    admin.entities.TeamRegistration.filter({ tournament_id: id }, { limit: LIMIT }).catch(() => ({ items: [] })),
  ]);

  const stages = (stagePage.items || [])
    .filter((row) => row && row.key)
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0))
    .map((row) => ({
      key: text(row.key, 10),
      order: Number(row.order) || 0,
      status: text(row.status, 20),
      open_at: row.open_at || "",
      close_at: row.close_at || "",
    }));

  const matches = (matchPage.items || [])
    .map(slimMatch)
    .sort(
      (a, b) =>
        a.round - b.round ||
        String(a.scheduled_at || "").localeCompare(String(b.scheduled_at || "")) ||
        String(a.match_key).localeCompare(String(b.match_key)),
    );

  const rooms = (roomPage.items || []).map(slimRoom).filter(Boolean);

  const teams = (teamPage.items || [])
    .filter((row) => row.status !== "REJECTED")
    .map((row) => ({
      id: row.id,
      team_name: text(row.team_name, 60),
      team_name_ko: text(row.team_name_ko, 60),
      code: text(row.code, 10),
      status: text(row.status, 20),
      members: (Array.isArray(row.members) ? row.members : [])
        .map((member) => ({
          name: text(member?.name, 30),
          email: text(member?.email, 120).toLowerCase(),
        }))
        .filter((member) => member.name || member.email),
    }))
    .sort((a, b) => (a.team_name || "").localeCompare(b.team_name || ""));

  return {
    tournament: slimTournament(tournament),
    stages,
    matches,
    rooms,
    teams,
    serverNow: Date.now(),
  };
}

// 카드 상세: 그 경기의 방·문제별 점수(GameScore)를 그때그때 읽는다.
export async function controlMatchDetailFor(base44, { matchId }) {
  const admin = base44.asServiceRole;
  const id = text(matchId, 60);
  if (!id) throw fail("경기를 선택해 주세요.", 400);
  const match = await admin.entities.BracketMatch.get(id).catch(() => null);
  if (!match) throw fail("경기를 찾을 수 없습니다.", 404);
  let room = null;
  let scores = [];
  if (match.room_id) {
    [room] = await Promise.all([
      admin.entities.MatchRoom.get(match.room_id).catch(() => null),
      admin.entities.GameScore.filter({ room_id: match.room_id }, { sort: "created_date", limit: 120 })
        .then((page) => {
          scores = (page.items || []).map((row) => ({
            id: row.id,
            player_email: text(row.player_email, 120).toLowerCase(),
            player_name: text(row.player_name, 30),
            team: text(row.team, 10),
            game_type: text(row.game_type, 30),
            score: Number(row.score) || 0,
            correct: Number(row.correct) || 0,
            total: Number(row.total) || 0,
            round_index: Number(row.round_index) || 0,
            answered_at: Number(row.answered_at) || 0,
            created_date: row.created_date || "",
          }));
        })
        .catch(() => ({ items: [] })),
    ]);
  }
  return {
    match: slimMatch(match),
    room: slimRoom(room),
    scores: scores.sort((a, b) => (a.round_index || 0) - (b.round_index || 0)),
  };
}
