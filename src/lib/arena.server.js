import { QUESTION_BANK } from "@/lib/questionBank";
import { ENGLISH_BANK } from "@/lib/englishBank";
import { botIdentity, isBotEmail, isBotRoom } from "@/lib/bots";
import { relayGamesOf, roomDifficultyOf, normalizeQuestionsPerGame, TOURNAMENT_QUESTIONS_PER_GAME, DEFAULT_QUESTIONS_PER_GAME, RELAY_FINISH_GRACE_MS } from "@/lib/relay";
import { answerStatsFromScores, decideWinner } from "@/lib/winner";
import { logAudit, recordMatchResultFor, reconcilePromotionFor } from "@/lib/tournament.server";
import { roomSideForSlot, resolveWinnerTeam } from "@/lib/bracketPromotion";
import { pushRoomFinished } from "@/lib/rtdbArena";
import { rtdbGet } from "@/lib/firebase";
import { rtdbLiveScoreRowsOf, mergeScoreRows } from "@/lib/rtdbLiveScores";
import { recordUnifiedSession } from "@/lib/unifiedHistory";
import { serverNow } from "@/lib/serverClock";
import { settleBotScoresForRoom } from "@/lib/botSettlement.server";

const createClientError = (status, message) => Object.assign(new Error(message), { status });

// 2026-12-22: 느린 국제망(1~4분 지연)에서 경기가 먼저 확정된 뒤 도착한 점수를 버리지 않는다.
// 확정 후 이 창 안에 도착한 지연 점수는 GameScore 에 late_reconciled 로 기록하고,
// reconcileRoom 이 방·브래킷 점수를 다시 맞춘다(승자는 유지).
// 2026-12-23: 3분(180초)은 실전 느린 망(4~7분 지연·기기 시계 오차)에 모자랐다 — 5분으로 늘리고,
// 기기 시계와 무관한 "제출 시각(submittedAt)" 기준 구제 창을 같이 본다.
export const LATE_SCORE_GRACE_MS = 300000;
const LATE_CLOCK_SKEW_MS = 300000;
const RTB_SUBMIT_WAIT_MS = 5000;
const RTB_ACTIVE_WINDOW_MS = 90000;

const SEED_ANNOUNCEMENTS = [
  {
    title: "월드컵 2026 · 배틀링고 오픈 안내",
    category: "tournament",
    pinned: true,
    body:
      "8개 팀이 겨루는 월드컵 2026 배틀링고 오픈이 진행 중입니다. 예선은 타이핑 → 문장 배열 → 빈칸 채우기 → 이미지 클릭 → 듣기 객관식 순서로 치러지고, 승자는 자동으로 다음 라운드 룸으로 이동합니다. 대회 탭에서 브래킷과 라이브 룸을 확인하세요.",
  },
  {
    title: "영어 배틀 오픈 — English Battle is live",
    category: "update",
    pinned: false,
    body:
      "영어 배틀이 정식으로 열렸습니다. 8개 종목 192문항이 준비되어 있고, 초급·중급·고급 난이도를 골라 플레이할 수 있습니다. 영어 매치룸도 1:1 · 2:2 · 3:3으로 생성할 수 있으며, 듣기와 받아쓰기는 en-US 음성으로 출제됩니다.",
  },
  {
    title: "서버 점검 안내 (매주 화요일 04:00~05:00)",
    category: "notice",
    pinned: false,
    body:
      "보다 안정적인 아레나 운영을 위해 매주 화요일 새벽 4시부터 5시까지 서버 점검이 진행됩니다. 점검 시간에는 매치룸 입장과 점수 저장이 잠시 지연될 수 있습니다.",
  },
  {
    title: "랭킹 시즌 1 시작",
    category: "update",
    pinned: false,
    body:
      "랭킹 시즌 1이 시작되었습니다. 솔로 연습과 매치룸에서 쌓은 점수가 개인·팀 리더보드에 반영됩니다. 종목별 탭에서 내 기록을 확인하고, 마이페이지에서 소속 팀과 닉네임을 설정하세요.",
  },
  {
    title: "커뮤니티 오픈",
    category: "notice",
    pinned: false,
    body:
      "아레나 커뮤니티가 열렸습니다. 최근 경기 결과와 공지, 상위 플레이어 소식을 한 곳에서 확인할 수 있습니다. 좋은 매너와 존중하는 언어로 함께해 주세요.",
  },
];

const DEFAULT_SPONSOR = "BATTLE LINGO · KOREAN WORLD CUP";

export const TEAM_SIZE = { "1v1": 1, "2v2": 2, "3v3": 3 };
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const DEMO_TEAMS = [
  "서울 타이거즈",
  "부산 웨이브",
  "인천 팰컨스",
  "대구 라이온스",
  "광주 피닉스",
  "대전 스톰",
  "제주 오라클",
  "수원 블레이즈",
];

export function roundLabel(teams) {
  return teams <= 2 ? "결승" : `${teams}강`;
}

export function buildBracket(size) {
  const matches = [];
  let teams = size;
  let round = 1;
  while (teams >= 2) {
    const count = teams / 2;
    for (let i = 0; i < count; i += 1) {
      const isFinal = teams === 2;
      matches.push({
        id: `R${round}-${i + 1}`,
        round,
        round_label: roundLabel(teams),
        slot: i + 1,
        team_a: "",
        team_b: "",
        score_a: 0,
        score_b: 0,
        winner: "",
        status: "pending",
        room_id: "",
        room_code: "",
        next_match_id: isFinal ? "" : `R${round + 1}-${Math.floor(i / 2) + 1}`,
        next_slot: i % 2 === 0 ? "a" : "b",
      });
    }
    teams /= 2;
    round += 1;
  }
  return matches;
}

function randomCode() {
  let out = "";
  for (let i = 0; i < 6; i += 1) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return out;
}

async function uniqueCode(admin) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = randomCode();
    const taken = await admin.entities.MatchRoom.count({ code });
    if (!taken) return code;
  }
  return randomCode();
}

// The arena name a player joined with: profile nickname first, then full name.
async function nicknameOf(admin, user) {
  const page = await admin.entities.PlayerProfile.filter({ email: user.email }, { limit: 1, force: true }).catch(() => null);
  return page?.items?.[0]?.nickname || user.full_name || user.email;
}

export async function findRoomByCode(base44, code) {
  const page = await base44.asServiceRole.entities.MatchRoom.filter(
    { code: String(code || "").trim().toUpperCase() },
    { sort: "-created_date", limit: 1 },
  );
  return page.items?.[0] || null;
}

async function openRoom(base44, tournament, match) {
  const admin = base44.asServiceRole;
  const code = await uniqueCode(admin);
  const room = await admin.entities.MatchRoom.create({
    code,
    title: `${tournament.name} · ${match.round_label} ${match.slot}경기`,
    mode: tournament.mode || "3v3",
    format: tournament.format || "single",
    difficulty: roomDifficultyOf(tournament.difficulty),
    questions_per_game: normalizeQuestionsPerGame(tournament.questions_per_game, TOURNAMENT_QUESTIONS_PER_GAME),
    language: tournament.language === "en" ? "en" : "ko",
    status: "waiting",
    host_email: tournament.host_email || "",
    host_name: "AUTO HOST",
    team_size: TEAM_SIZE[tournament.mode] || 3,
    red_label: match.team_a,
    blue_label: match.team_b,
    red_names: [],
    red_emails: [],
    blue_names: [],
    blue_emails: [],
    red_score: 0,
    blue_score: 0,
    round_index: 1,
    game_type: (tournament.relay_games || [])[0] || "typing",
    relay_games: relayGamesOf(tournament),
    tournament_id: tournament.id,
    bracket_match_id: match.id,
    round_label: match.round_label,
  });
  return { room_id: room.id, room_code: code, status: "live" };
}

export async function createRoomFor(base44, user, input) {
  const admin = base44.asServiceRole;
  const code = await uniqueCode(admin);
  const name = await nicknameOf(admin, user);
  return admin.entities.MatchRoom.create({
    code,
    title: input.title?.trim() || `${name}의 ${input.mode} 룸`,
    mode: input.mode,
    format: input.format,
    difficulty: roomDifficultyOf(input.difficulty),
    questions_per_game: normalizeQuestionsPerGame(input.questionsPerGame, DEFAULT_QUESTIONS_PER_GAME),
    language: input.language === "en" ? "en" : "ko",
    status: "waiting",
    host_email: user.email,
    host_name: name,
    team_size: TEAM_SIZE[input.mode],
    red_label: "RED TEAM",
    blue_label: "BLUE TEAM",
    red_names: [name],
    red_emails: [user.email],
    blue_names: [],
    blue_emails: [],
    red_score: 0,
    blue_score: 0,
    round_index: 1,
    game_type: input.gameId || "typing",
    relay_games: relayGamesOf(input),
    // ⚡ 빠른 대전(자유 매치)에서 만든 1:1 사람 방 — 공식 대회(tournament_id)와는 무관하다.
    ...(input.quickMatch ? { quick_match: true } : {}),
  });
}

// 일반 유저용 AI 봇 1:1 연습 대결 방. 방장(유저)은 RED, 봇 한 명이 BLUE에 앉아
// 준비 완료 상태로 기다린다. 대회 방이 아니라서 공식 랭킹·전적에서는 빠진다.
export async function createBotRoomFor(base44, user, input) {
  const admin = base44.asServiceRole;
  const code = await uniqueCode(admin);
  const name = await nicknameOf(admin, user);
  const language = input?.language === "en" ? "en" : "ko";
  const difficulty = roomDifficultyOf(input?.difficulty);
  // 방식: 단판(1게임) 또는 5게임 릴레이(5종목). 릴레이는 종목 순서를 받아 방에 저장한다.
  const format = input?.format === "relay5" ? "relay5" : "single";
  const relayGames =
    format === "relay5" ? relayGamesOf({ relay_games: Array.isArray(input?.relayGames) ? input.relayGames : [] }) : [];
  const gameId = format === "relay5" ? relayGames[0] : input?.gameId || "typing";
  const bot = botIdentity("blue", 0);
  // ⚡ 3초 즉시매칭 — 사람이 없을 때 자동 출발한 로컬 AI 라이벌 방(외부 AI API 0건).
  const quickMatch = Boolean(input?.quickMatch);
  const levelKo = { beginner: "초급", intermediate: "중급", advanced: "고급" }[difficulty];
  const levelEn = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" }[difficulty];
  // 빠른 대전의 3단계 이름은 초급·중급·고수.
  const quickLevelKo = { beginner: "초급", intermediate: "중급", advanced: "고수" }[difficulty];
  const quickLevelEn = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Expert" }[difficulty];
  const formatText = format === "relay5"
    ? (language === "en" ? "5-Game Relay" : "5게임 릴레이")
    : (language === "en" ? "Single" : "단판");
  return admin.entities.MatchRoom.create({
    code,
    title: quickMatch
      ? language === "en"
        ? `⚡ Quick Match · 🤖 AI Rival (${quickLevelEn})`
        : `⚡ 빠른 대전 · 🤖 AI 라이벌 (${quickLevelKo})`
      : language === "en"
        ? `🤖 1:1 vs AI Bot · ${levelEn} · ${formatText}`
        : `🤖 AI 봇과 1:1 대결 · ${levelKo} · ${formatText}`,
    mode: "1v1",
    format,
    difficulty,
    questions_per_game: normalizeQuestionsPerGame(input?.questionsPerGame, DEFAULT_QUESTIONS_PER_GAME),
    language,
    status: "waiting",
    host_email: user.email,
    host_name: name,
    team_size: 1,
    red_label: name,
    blue_label: quickMatch ? (language === "en" ? "🤖 AI Rival" : "🤖 AI 라이벌") : "AI BOT",
    red_names: [name],
    red_emails: [user.email],
    blue_names: [bot.name],
    blue_emails: [bot.email],
    red_score: 0,
    blue_score: 0,
    round_index: 1,
    game_type: gameId,
    relay_games: relayGames,
    ...(quickMatch ? { quick_match: true } : {}),
  });
}

export async function joinRoomFor(base44, user, input) {
  const admin = base44.asServiceRole;
  const room = await findRoomByCode(base44, input.code);
  if (!room) throw Object.assign(new Error("방 코드를 찾을 수 없습니다."), { status: 404 });
  if (room.status === "finished") throw Object.assign(new Error("이미 종료된 경기입니다."), { status: 400 });

  const email = user.email;
  const emailsOf = (side) => (side === "red" ? room.red_emails : room.blue_emails) || [];
  const namesOf = (side) => (side === "red" ? room.red_names : room.blue_names) || [];
  if (emailsOf("red").includes(email) || emailsOf("blue").includes(email)) return room;

  // 대회 방은 등록 명단(팀 로스터)으로 좌석이 잠겨 있다.
  //  · 이메일이 있는 팀원 → 이메일로 잠금
  //  · 이메일 없이 이름만 등록한 팀원 → 이름(아레나 닉네임)으로 확인
  // 둘 다 맞지 않는 계정은 좌석을 차지할 수 없다(외부인 난입 방지).
  const rosterNames = [...namesOf("red"), ...namesOf("blue")].filter(Boolean).length > 0;
  const rostered = [...emailsOf("red"), ...emailsOf("blue")].filter(Boolean).length > 0 || rosterNames;
  let nameSide = "";
  const playerName = await nicknameOf(admin, user);
  // 🏫 대여 대회 방은 사전 명단 없이 초대 코드를 아는 학생이 자유석으로 입장한다.
  if (room.tournament_id && rostered && !room.rental_id) {
    const nameKey = String(playerName || "").trim().toLowerCase();
    const matchesName = (side) =>
      nameKey && (namesOf(side) || []).some((value) => String(value || "").trim().toLowerCase() === nameKey);
    if (matchesName("red")) nameSide = "red";
    else if (matchesName("blue")) nameSide = "blue";
    if (!nameSide) {
      throw Object.assign(
        new Error("이 경기의 명단에 없는 계정입니다. 대회에 등록된 이름이나 이메일로 입장해 주세요."),
        { status: 403 },
      );
    }
  }
  let team = input.team;
  // A tournament room already lists its rosters: join the side you are on.
  if (!team && room.tournament_id) {
    if (nameSide) team = nameSide;
    else if (namesOf("red").includes(playerName)) team = "red";
    else if (namesOf("blue").includes(playerName)) team = "blue";
  }
  if (!team) team = emailsOf("red").length <= emailsOf("blue").length ? "red" : "blue";

  // Capacity counts joined players, not the pre-filled tournament roster.
  if (emailsOf(team).length >= room.team_size) {
    const other = team === "red" ? "blue" : "red";
    if (emailsOf(other).length >= room.team_size) {
      throw Object.assign(new Error("양 팀이 모두 가득 찼습니다."), { status: 400 });
    }
    team = other;
  }

  const joinedEmails = [...emailsOf(team), email];
  const joinedNames = namesOf(team).includes(playerName) ? namesOf(team) : [...namesOf(team), playerName];
  const patch =
    team === "red" ? { red_emails: joinedEmails, red_names: joinedNames } : { blue_emails: joinedEmails, blue_names: joinedNames };

  // Joining never starts the match: the room stays waiting until the host starts it.
  return admin.entities.MatchRoom.update(room.id, patch);
}

// Leaving only frees the slot: scores, ready flags and the room state stay put.
export async function leaveRoomFor(base44, user, code) {
  const admin = base44.asServiceRole;
  const room = await findRoomByCode(base44, code);
  if (!room) return { room: null };
  const email = String(user.email || "").toLowerCase();
  const profileName = await nicknameOf(admin, user);
  const myNames = [profileName, user.full_name]
    .filter(Boolean)
    .map((name) => String(name).trim().toLowerCase());
  const sameEmail = (value) => String(value || "").toLowerCase() === email;
  const notMine = (value) => !myNames.includes(String(value || "").trim().toLowerCase());

  const onRed = (room.red_emails || []).some(sameEmail);
  const onBlue = (room.blue_emails || []).some(sameEmail);
  // A spectator (or a rostered name that never joined) has no slot to free.
  if (!onRed && !onBlue) return { room };
  // 대회 방: 좌석은 등록 명단이므로 나가도 명단에서 빼지 않는다(외부인 재입장 방지).
  if (room.tournament_id && !room.rental_id) return { room };

  const patch = {};
  if (onRed) {
    patch.red_emails = (room.red_emails || []).filter((value) => !sameEmail(value));
    patch.red_names = (room.red_names || []).filter(notMine);
  }
  if (onBlue) {
    patch.blue_emails = (room.blue_emails || []).filter((value) => !sameEmail(value));
    patch.blue_names = (room.blue_names || []).filter(notMine);
  }
  return { room: await admin.entities.MatchRoom.update(room.id, patch) };
}

// Removing a room also removes its score history, so it never shows up again in
// the lobby, the home page or a player's record. Tournament rooms stay: the
// bracket still points at their code.
export async function deleteRoomFor(base44, user, code) {
  const admin = base44.asServiceRole;
  const room = await findRoomByCode(base44, code);
  if (!room) return { deleted: true, scores: 0 };
  if (room.tournament_id) {
    throw Object.assign(new Error("대회 경기 방은 삭제되지 않습니다."), { status: 400 });
  }
  const isHost = Boolean(room.host_email) && String(room.host_email) === String(user.email || "");
  const empty = !(room.red_emails || []).length && !(room.blue_emails || []).length;
  if (!isHost && !empty) {
    throw Object.assign(new Error("방장만 방을 삭제할 수 있습니다."), { status: 403 });
  }
  const scores = await admin.entities.GameScore.deleteMany({ room_id: room.id }).catch(() => null);
  await admin.entities.MatchRoom.delete(room.id);
  return { deleted: true, room_id: room.id, scores: scores?.deleted || 0 };
}

// The elected client flips the room to live after the countdown; the persistent
// record follows so a reload still knows the match is running.
export async function startRoomRoundFor(base44, data) {
  const admin = base44.asServiceRole;
  const room = await admin.entities.MatchRoom.get(data.roomId);
  if (room.status === "finished") return room;
  const updated = await admin.entities.MatchRoom.update(room.id, {
    status: "live",
    game_type: data.gameType || room.game_type,
    round_index: Math.max(room.round_index || 1, data.roundIndex || 1),
  });
  // 2026-12-30 (R16-1 P2⑥): 방이 라이브로 시작되면 대진표(BracketMatch)도 진행중(live)으로 표시 —
  // 관제탑 카드 배지가 라이브 중에도 "준비" 로 남던 문제. (종료·무효·이미 live 인 경기는 건드리지 않는다)
  if (room.tournament_id && room.bracket_match_id) {
    try {
      const match = await admin.entities.BracketMatch.get(room.bracket_match_id).catch(() => null);
      const current = String(match?.status || "");
      if (match && !["finished", "void", "live"].includes(current)) {
        await admin.entities.BracketMatch.update(match.id, { status: "live" });
      }
    } catch {
      /* 배지 동기화 실패가 라운드 시작을 막지 않는다 */
    }
  }
  return updated;
}

const emailKeyOf = (email) => String(email || "").trim().toLowerCase();
// Deterministic GameScore document id — 같은 (방, 선수, 라운드)는 하나의 문서로 수렴한다(멱등).
const scoreDocIdOf = (roomId, email, roundIndex) =>
  `gs_${roomId}_${String(email || "").toLowerCase().replace(/[^a-z0-9]/g, "_")}_${Number(roundIndex) || 1}`;

// ── 2026-12-25 (N1): 공식 집계 원본은 GameScore 하나다 ─────────────────────
//  · arenaV5/live(=_rt 미러) 점수 트리는 경기 중 '라이브 표시'용으로만 쓴다.
//  · 종료·재집계 시 RTDB 미러에만 있던 점수는 GameScore 로 1회 승격(persistMergedScoreRows)한 뒤
//    반드시 GameScore 만 다시 읽어 합산한다 — 미러와 저장소를 섞어 더하지 않는다.
async function gameScoreRowsOf(admin, roomId) {
  const page = await admin.entities.GameScore.filter({ room_id: roomId }, { limit: 500, force: true }).catch(() => ({ items: [] }));
  return page.items || [];
}

async function promoteLiveScoresAndReadGameScore(admin, room, dbRows, liveRows) {
  const base = dbRows || [];
  if (!(liveRows || []).length) return base;
  await persistMergedScoreRows(admin, room, mergeScoreRows(base, liveRows), base).catch(() => 0);
  return gameScoreRowsOf(admin, room.id);
}

// 최종 확정 시: RTDB 점수 트리 + 기존 GameScore 행을 합친 rows 중 아직 Firestore 에 없는
// (또는 더 낮은) 라운드 점수만 1회 일괄 setMerge 로 백업한다. 이미 같은 값이면 쓰지 않는다.
async function persistMergedScoreRows(admin, room, mergedRows, dbRows) {
  const byKey = new Map(
    (dbRows || []).map((row) => [`${emailKeyOf(row.player_email)}|${Number(row.round_index) || 1}`, row]),
  );
  const inRed = (email) => (room.red_emails || []).some((value) => emailKeyOf(value) === emailKeyOf(email));
  const writes = [];
  for (const row of mergedRows || []) {
    const key = `${emailKeyOf(row.player_email)}|${Number(row.round_index) || 1}`;
    const prev = byKey.get(key);
    if (prev && Number(prev.score || 0) >= Number(row.score || 0)) continue;
    const roundIndex = Number(row.round_index) || 1;
    const team = row.team === "red" || row.team === "blue" ? row.team : inRed(row.player_email) ? "red" : "blue";
    writes.push(
      admin.entities.GameScore.setMerge(scoreDocIdOf(room.id, row.player_email, roundIndex), {
        room_id: room.id,
        room_code: room.code,
        tournament_id: room.tournament_id || "",
        player_email: emailKeyOf(row.player_email),
        player_name: prev?.player_name || row.player_name || emailKeyOf(row.player_email),
        team,
        game_type: row.game_type || prev?.game_type || room.game_type || "typing",
        accuracy: Math.max(0, Math.round(Number(row.accuracy) || 0)),
        combo_max: Math.max(0, Math.round(Number(row.combo_max ?? row.combo) || 0)),
        elapsed_ms: Math.max(0, Math.round(Number(row.elapsed_ms) || 0)),
        ...(Number(row.capped_elapsed_ms) > 0 ? { capped_elapsed_ms: Math.max(0, Math.round(Number(row.capped_elapsed_ms) || 0)) } : {}),
        ...(row.timed_out === true ? { timed_out: true } : {}),
        answered_at: prev?.answered_at || new Date().toISOString(),
        ...(Number(row.submitted_at) > 0 ? { client_submitted_at: new Date(Number(row.submitted_at)).toISOString() } : {}),
        idempotency_key: `${room.id}:${emailKeyOf(row.player_email)}:${roundIndex}`,
        language: room.language === "en" ? "en" : "ko",
        difficulty: ["beginner", "intermediate", "advanced"].includes(room.difficulty) ? room.difficulty : "intermediate",
        mode: room.tournament_id ? "tournament" : "room",
        round_index: roundIndex,
        score: Math.max(0, Math.round(Number(row.score) || 0)),
        source: row.source === "rtdb" ? "rtdb" : "finalize",
      }),
    );
  }
  if (writes.length) await Promise.all(writes);
  return writes.length;
}
const sumScoresByTeam = (rows, side) =>
  Math.round((rows || []).filter((row) => row.team === side).reduce((sum, row) => sum + (Number(row.score) || 0), 0));
const scoresForEmails = (rows, emails) =>
  (emails || []).map((email) =>
    Math.round(
      (rows || [])
        .filter((row) => emailKeyOf(row.player_email) === emailKeyOf(email))
        .reduce((sum, row) => sum + (Number(row.score) || 0), 0),
    ),
  );

// 방 확정 시각(ms). 새 방은 finished_at, 옛 방은 updated_date/created_date 로 근사한다.
function finalizedAtOf(room) {
  const parsed = (value) => (typeof value === "number" ? value : Date.parse(String(value || "")));
  // 새 방은 finished_at 이 정확한 확정 시각 — 이후 재계산으로 updated_date 가 바뀌어도
  // 구제 창의 기준은 흔들리지 않는다. 옛 방만 updated_date/created_date 로 근사.
  const finished = parsed(room?.finished_at);
  if (Number.isFinite(finished) && finished > 0) return finished;
  const candidates = [room?.updated_date, room?.created_date].map(parsed).filter((value) => Number.isFinite(value) && value > 0);
  return candidates.length ? Math.max(...candidates) : 0;
}

// RTDB(arenaV5/rooms/CODE/players) 에서 지금 노드들을 읽는다.
async function rtbPlayersOf(room) {
  if (!room?.code) return [];
  try {
    const node = await rtdbGet(`arenaV5/rooms/${String(room.code).trim().toUpperCase()}/players`);
    if (!node || typeof node !== "object") return [];
    return Object.entries(node).map(([uid, value]) => ({ uid, ...(value && typeof value === "object" ? value : {}) }));
  } catch {
    return [];
  }
}

// 2026-12-30 (R16-1 P0①-2): RTDB 선수 노드(폰이 스스로 기록한 누적 score·roundIndex·status)와
// GameScore 행이 어긋나는 선수를 찾는다 — "미저장" 판정을 RTDB live/scores 뿐 아니라
// 선수 노드의 roundIndex·score 불일치까지 확장한 단일 기준(순수 함수 · 단위 테스트 대상).
//   · submitted_without_gamescore: status "submitted" 인데 GameScore 행이 하나도 없다
//   · missing_round_row: 선수 노드의 현재 라운드(roundIndex) 행이 아직 없다 (제출 상태이거나 roundScore>0)
//   · score_gap: 선수 노드 누적 score 가 GameScore 합보다 크다 (라운드가 통째로 빠졌다는 신호)
export function rtbScoreMismatchOf(rows, players) {
  const list = rows || [];
  const out = [];
  for (const player of players || []) {
    const email = emailKeyOf(player?.email);
    if (!email) continue;
    const mine = list.filter((row) => emailKeyOf(row?.player_email) === email);
    const savedSum = mine.reduce((sum, row) => sum + (Number(row.score) || 0), 0);
    const savedRounds = new Set(mine.map((row) => Number(row.round_index) || 1));
    const nodeScore = Number(player.score) || 0;
    const nodeRound = Number(player.roundIndex) || 0;
    const submitted = String(player.status || "") === "submitted";
    const reasons = [];
    if (submitted && mine.length === 0) reasons.push("submitted_without_gamescore");
    if (nodeRound > 0 && !savedRounds.has(nodeRound) && (submitted || Number(player.roundScore) > 0)) {
      reasons.push("missing_round_row");
    }
    if (nodeScore > savedSum) reasons.push("score_gap");
    if (!reasons.length) continue;
    out.push({
      player_email: email,
      status: String(player.status || ""),
      node_score: nodeScore,
      saved_sum: savedSum,
      node_round_index: nodeRound,
      saved_rounds: savedRounds.size,
      reasons,
    });
  }
  return out;
}

// 경기를 닫기 전에: RTDB 에 "제출" 상태이거나 최근까지 풀고 있는 선수가 있는데
// 그 라운드 GameScore 행이 아직 없거나, 선수 노드의 roundIndex·score 와 GameScore 가 어긋나면
// 잠깐(최대 5초) 기다린다 — 느린 망에서 마감 직전에 보낸 점수가 0점으로 굳는 일을 줄인다.
async function waitForRtbPendingScores(base44, room, rows) {
  const admin = base44.asServiceRole;
  let current = rows || [];
  const now = serverNow();
  const players = await rtbPlayersOf(room);
  // 대기 대상: 제출 상태이거나 최근(90초)까지 풀고 있던 선수
  const watched = players.filter((player) => {
    if (!emailKeyOf(player.email)) return false;
    const submitted = String(player.status || "") === "submitted";
    const recentlyActive =
      now - (Number(player.lastSeen) || 0) <= RTB_ACTIVE_WINDOW_MS && Number(player.roundScore) > 0;
    return submitted || recentlyActive;
  });
  const pendingNow = () => rtbScoreMismatchOf(current, watched);
  if (!pendingNow().length) return current;
  const until = Date.now() + RTB_SUBMIT_WAIT_MS;
  while (Date.now() < until) {
    await new Promise((resolve) => setTimeout(resolve, 700));
    const page = await admin.entities.GameScore.filter({ room_id: room.id }, { limit: 500, force: true }).catch(() => ({ items: [] }));
    current = page.items || [];
    if (!pendingNow().length) break;
  }
  return current;
}

// 방·브래킷 점수를 GameScore 합계로 다시 맞춘다(멱등).
// 2026-12-23: 방 점수만이 아니라 브래킷의 team_score_a/b·scores_a/b·winner·result("NORMAL")까지
// 일관되게 맞추고 감사로그(score.late_reconcile)를 남긴다. 점수 행이 하나도 없으면
// 아무것도 덮지 않는다(0으로 덮어쓰는 사고 방지).
export async function reconcileRoom(base44, roomId, actor = { email: "system" }, note = "") {
  const admin = base44.asServiceRole;
  const room = await admin.entities.MatchRoom.get(roomId).catch(() => null);
  if (!room) return null;
  const dbRows = await gameScoreRowsOf(admin, room.id);
  // RTDB 미러(arenaV5/live)에만 늦게 도착한 점수는 GameScore 로 1회 승격한 뒤
  // GameScore 합계로만 재집계한다(공식 집계 원본 = GameScore 단일).
  const liveRows = await rtdbLiveScoreRowsOf(room);
  const rows = await promoteLiveScoresAndReadGameScore(admin, room, dbRows, liveRows);
  if (!rows.length) {
    return {
      room,
      red: Number(room.red_score) || 0,
      blue: Number(room.blue_score) || 0,
      changed: false,
      bracketMatch: null,
      skipped: true,
    };
  }
  const lateRows = rows.filter((row) => row?.late_reconciled === true);
  const lateSig = lateRows.length
    ? `${lateRows.length}:${lateRows
        .map((row) => `${emailKeyOf(row.player_email)}|${Number(row.round_index) || 1}|${Number(row.score) || 0}`)
        .sort()
        .join(",")}`
    : "";
  const red = sumScoresByTeam(rows, "red");
  const blue = sumScoresByTeam(rows, "blue");
  const before = { red_score: Number(room.red_score) || 0, blue_score: Number(room.blue_score) || 0 };
  // 점수 우위가 분명하면 그 방향으로 승자도 맞춘다. 동점이면 기존 확정(시간·추첨 판정)을 유지한다.
  const computedWinner = red > blue ? "red" : blue > red ? "blue" : "";
  const roomPatch = {};
  if (red !== before.red_score || blue !== before.blue_score) {
    roomPatch.red_score = red;
    roomPatch.blue_score = blue;
  }
  // 2026-12-30 (R16-1 P0①-3): 확정 때 남긴 재시도 마킹(rescore_pending) — RTDB 선수 노드와 더 이상
  // 불일치가 없으면 해제한다.
  if (room.rescore_pending === true) {
    try {
      const rtbNow = await rtbPlayersOf(room);
      const unresolved = rtbScoreMismatchOf(rows, rtbNow).filter(
        (row) => row.status === "submitted" || row.reasons.includes("submitted_without_gamescore"),
      );
      if (!unresolved.length) roomPatch.rescore_pending = false;
    } catch {
      /* 점검 실패 시 마킹 유지 */
    }
  }
  if (computedWinner && String(room.status || "") === "finished" && room.winner !== computedWinner) {
    roomPatch.winner = computedWinner;
    roomPatch.winner_reason = room.winner_reason || "score";
  }
  let updatedRoom = room;
  let changed = false;
  if (Object.keys(roomPatch).length) {
    updatedRoom = await admin.entities.MatchRoom.update(room.id, roomPatch);
    changed = true;
  }
  let bracketMatch = null;
  let bracketChanged = false;
  let scoresA = null;
  let scoresB = null;
  let bracketWinner = "";
  let winnerFlipped = false;
  if (room.tournament_id && room.bracket_match_id) {
    bracketMatch = await admin.entities.BracketMatch.get(room.bracket_match_id).catch(() => null);
    if (bracketMatch) {
      // 2026-12-25: 방 진영(red/blue) ↔ 대진표 슬롯(team_a/team_b)을 이름으로 맞춘다 —
      // red === team_a 라고 가정하지 않는다(방 라벨이 뒤집혀 있으면 점수·승자가 반대로 기록된다).
      const aIsRed = roomSideForSlot(room, bracketMatch, "a") === "red";
      const emailsA = aIsRed ? room.red_emails : room.blue_emails;
      const emailsB = aIsRed ? room.blue_emails : room.red_emails;
      const teamScoreA = aIsRed ? red : blue;
      const teamScoreB = aIsRed ? blue : red;
      scoresA = scoresForEmails(rows, emailsA);
      scoresB = scoresForEmails(rows, emailsB);
      // 승자: 점수 우위 진영의 실제 라벨을 대진표 팀 이름으로 물린다. 동점이면 기존 winner 유지.
      const winSide = red > blue ? "red" : blue > red ? "blue" : "";
      bracketWinner = winSide
        ? resolveWinnerTeam({ match: bracketMatch, room, winnerRoomSide: winSide }) || bracketMatch.winner || ""
        : bracketMatch.winner || "";
      // 자동 확정 경기의 결과 코드 기본값은 NORMAL — 예전 자동 확정은 result 가 빈값이었다.
      const resultCode = String(bracketMatch.result || "") || "NORMAL";
      const sameArrays =
        JSON.stringify(bracketMatch.scores_a || []) === JSON.stringify(scoresA) &&
        JSON.stringify(bracketMatch.scores_b || []) === JSON.stringify(scoresB);
      const prevWinner = String(bracketMatch.winner || "").trim();
      const winnerDiffers = Boolean(bracketWinner) && prevWinner !== bracketWinner;
      const resultDiffers = String(bracketMatch.result || "") !== resultCode;
      if (
        Number(bracketMatch.team_score_a || 0) !== teamScoreA ||
        Number(bracketMatch.team_score_b || 0) !== teamScoreB ||
        !sameArrays ||
        winnerDiffers ||
        resultDiffers
      ) {
        bracketMatch = await admin.entities.BracketMatch.update(bracketMatch.id, {
          scores_a: scoresA,
          scores_b: scoresB,
          team_score_a: teamScoreA,
          team_score_b: teamScoreB,
          ...(bracketWinner ? { winner: bracketWinner } : {}),
          result: resultCode,
        });
        bracketChanged = true;
        winnerFlipped = winnerDiffers;
      }
    }
  }
  // (N1) 지연 구제(late_reconciled: true)는 합계가 그대로여도 감사 로그를 남긴다 — 단,
  // 같은 지연 행 구성으로는 한 번만(재시도·중복 틱이 같은 로그를 쌓지 않게 시그니처를 방에 저장).
  // 2026-12-25: 늦은 점수로 승자가 뒤집혔으면 진출팀도 바로 고친다 —
  // 잘못 올라가 있던 패자를 실제 승자로 바꾸고, 4강이면 3·4위전 패자 슬롯도 맞춘다.
  if (winnerFlipped && bracketMatch?.id) {
    await reconcilePromotionFor(base44, bracketMatch, {
      reason: note || "지연 점수로 승자가 뒤집혀 진출팀 정정",
    }).catch(() => null);
  }
  const latePending = lateRows.length > 0 && String(room.late_reconcile_sig || "") !== lateSig;
  if (changed || bracketChanged || latePending) {
    // 실시간 중계·방 미러(RTDB)에도 보정 점수를 민다 — 승리 오버레이·티커가 단일 최종값으로 갱신된다.
    if (room.code) {
      await pushRoomFinished(room.code, {
        redScore: red,
        blueScore: blue,
        ...(updatedRoom?.winner ? { winner: updatedRoom.winner } : {}),
      }).catch(() => null);
    }
    const tournament = room.tournament_id
      ? await admin.entities.Tournament.get(room.tournament_id).catch(() => null)
      : null;
    await logAudit(base44, actor, {
      action: "score.late_reconcile",
      target: `${tournament?.name || room.tournament_id || "match"} · ${bracketMatch?.match_key || room.code || room.id}`,
      reason: note || "지연 도착 점수 반영 — GameScore 합계로 방·브래킷 점수를 다시 맞춤(승자·진출팀 유지)",
      before: {
        red_score: before.red_score,
        blue_score: before.blue_score,
        ...(bracketMatch ? { team_score_b_before: Number(room.blue_score) || 0 } : {}),
      },
      after: {
        red_score: red,
        blue_score: blue,
        ...(scoresA ? { scores_a: scoresA, scores_b: scoresB } : {}),
        ...(bracketWinner ? { winner: bracketWinner } : {}),
        late_reconciled: lateRows.length > 0,
        late_rows: lateRows.length,
      },
      tournamentId: room.tournament_id || "",
    }).catch(() => null);
    if (latePending) {
      updatedRoom = await admin.entities.MatchRoom.update(room.id, { late_reconcile_sig: lateSig }).catch(() => updatedRoom);
    }
  }
  return { room: updatedRoom, red, blue, changed: changed || bracketChanged, lateReconciled: lateRows.length > 0, bracketMatch };
}

// 지연 점수 재집계 — 한 번의 일시 오류(읽기 타임아웃 등)로 포기하지 않는다.
// 모두 실패하면 마지막 오류를 던져, 클라이언트 점수 대기큐가 다시 보내게 한다(다음 호출은 자가 치유된다).
async function reconcileWithRetry(base44, roomId, actor, note, attempts = 3) {
  let lastError = null;
  let result = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      result = await reconcileRoom(base44, roomId, actor, note);
      if (result) return result;
    } catch (error) {
      lastError = error;
    }
    if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
  }
  if (lastError) throw lastError;
  return result;
}

// 이미 확정된 방에 늦게 도착한 점수 — 409 로 버려지지 않고 여기로 들어온다.
async function submitLateScore(base44, room, user, data) {
  const admin = base44.asServiceRole;
  const email = user.email;
  const onRed = (room.red_emails || []).some((value) => emailKeyOf(value) === emailKeyOf(email));
  const onBlue = (room.blue_emails || []).some((value) => emailKeyOf(value) === emailKeyOf(email));
  if (!onRed && !onBlue) {
    throw createClientError(403, "이 방의 참가자만 점수를 제출할 수 있습니다.");
  }
  const team = onRed ? "red" : "blue";
  const roundIndex = Number(data.roundIndex) || Number(room.round_index) || 1;
  // 중복 방지(idempotency key): 같은 (방, 선수, 라운드)는 결정적 문서 ID + 이 키로 수렴하고
  // 점수는 max 로 유지된다 — 몇 번을 다시 보내도 이중 합산되지 않는다.
  const scoreId = `gs_${room.id}_${String(email).toLowerCase().replace(/[^a-z0-9]/g, "_")}_${roundIndex}`;
  const idempotencyKey = `${room.id}:${emailKeyOf(email)}:${roundIndex}`;
  let existing = null;
  try {
    existing = await admin.entities.GameScore.get(scoreId);
  } catch {
    existing = null;
  }
  const finalizedAt = finalizedAtOf(room);
  const now = serverNow();
  const withinGrace = !finalizedAt || now - finalizedAt <= LATE_SCORE_GRACE_MS;
  // data.submittedAt = 폰이 라운드를 마친 시각(대기큐에 처음 쌓인 시각).
  // (2026-12-23: submitScore validator 에 submittedAt 이 없어 zod 가 말없이 지웠다 → 이 구제가 늘 꺼져 있었다.)
  const clientAt =
    Number(data.submittedAt) || Date.parse(String(data.submittedAt || "")) || Number(data.clientSubmittedAt) || 0;
  const clientInGrace = clientAt > 0 && finalizedAt > 0 && clientAt <= finalizedAt + LATE_SCORE_GRACE_MS + LATE_CLOCK_SKEW_MS;
  const accepted = withinGrace || clientInGrace;
  // 구제 창 밖이어도 이미 저장된 행이 있으면(창 안에서 저장됐지만 재집계가 실패한 경우의 재시도)
  // 버리지 않고 재집계만 다시 돌린다 — 저장·집계 불일치를 스스로 고친다.
  if (!accepted && !existing) {
    // 창 밖 — 점수는 바꾸지 않지만 조용히 사라지지 않게 기록한다.
    await logAudit(base44, { email: "system" }, {
      action: "score.late_expired",
      target: `${room.title || room.code || room.id} · R${roundIndex}`,
      reason: `확정 후 ${Math.round((now - finalizedAt) / 1000)}초 지연 도착 — 구제 창(${Math.round(LATE_SCORE_GRACE_MS / 1000)}초) 밖`,
      after: { player_email: email, team, round_index: roundIndex, score: Math.round(Number(data.score) || 0) },
      tournamentId: room.tournament_id || "",
    }).catch(() => null);
    return { room, lateReconciled: false, lateExpired: true, red: Number(room.red_score) || 0, blue: Number(room.blue_score) || 0 };
  }
  const elapsedMs = Math.max(0, Math.round(Number(data.elapsedMs) || 0));
  const cappedElapsedMs = Math.max(0, Math.round(Number(data.cappedElapsedMs) || 0));
  if (accepted) {
    const nextScore = Math.max(Number(existing?.score) || 0, Math.round(Number(data.score) || 0));
    const row = {
      room_id: room.id,
      room_code: room.code,
      tournament_id: room.tournament_id || "",
      player_email: email,
      player_name: existing?.player_name || user.full_name || email,
      team,
      game_type: data.gameType || existing?.game_type || room.game_type || "typing",
      accuracy: Math.round(Number(data.accuracy) || 0),
      combo_max: Math.round(Number(data.combo) || 0),
      elapsed_ms: elapsedMs || Number(existing?.elapsed_ms) || 0,
      ...(cappedElapsedMs > 0 ? { capped_elapsed_ms: cappedElapsedMs } : {}),
      ...(data.timedOut === true || existing?.timed_out === true ? { timed_out: true } : {}),
      answered_at: new Date().toISOString(),
      late_reconciled: true,
      late_received_at: new Date().toISOString(),
      idempotency_key: idempotencyKey,
      language: room.language === "en" ? "en" : "ko",
      difficulty: ["beginner", "intermediate", "advanced"].includes(room.difficulty) ? room.difficulty : "intermediate",
      mode: room.tournament_id ? "tournament" : "room",
      round_index: roundIndex,
      score: nextScore,
    };
    await admin.entities.GameScore.setMerge(scoreId, row);
    // (N1) 지연 구제 감사 로그 — 점수가 실제로 새로 반영됐을 때만 남긴다(재전송 중복 로그 방지).
    if (!existing || Number(existing.score || 0) < nextScore) {
      await logAudit(base44, { email: "system" }, {
        action: "score.late_reconciled",
        target: `${room.title || room.code || room.id} · R${roundIndex}`,
        reason: `확정 후 ${Math.max(0, Math.round((now - finalizedAt) / 1000))}초 지연 도착 점수 반영 · ${user.full_name || email} ${nextScore}점`,
        before: { red_score: Number(room.red_score) || 0, blue_score: Number(room.blue_score) || 0 },
        after: { player_email: email, team, round_index: roundIndex, score: nextScore, late_reconciled: true },
        tournamentId: room.tournament_id || "",
      }).catch(() => null);
    }
  }
  // 저장 직후 재집계 — 방·브래킷(점수·승자·result)을 GameScore 합계로 다시 맞춘다(재시도 포함).
  const reconciled = await reconcileWithRetry(
    base44,
    room.id,
    { email: "system" },
    `지연 도착 점수 반영 · ${user.full_name || email} R${roundIndex} ${Math.round(Number(data.score) || 0)}점 (확정 후 ${Math.max(0, Math.round((now - finalizedAt) / 1000))}초)`,
  );
  try {
    recordUnifiedSession({
      site: "battlelingo",
      game: data.gameType,
      minutes: Math.max(1, Math.round(elapsedMs / 60000)),
      score: Math.round(Number(data.score) || 0),
      accuracy: Math.round(Number(data.accuracy) || 0),
      total: Number(data.total) || 0,
      email,
      id: `battlelingo:${room.id}:${email}:${roundIndex}`,
    }).catch(() => {});
  } catch {
    /* 무시 */
  }
  return {
    room: reconciled?.room || room,
    red: reconciled?.red ?? (Number(room.red_score) || 0),
    blue: reconciled?.blue ?? (Number(room.blue_score) || 0),
    lateReconciled: true,
    lateExpired: false,
    autoFinished: false,
    decision: null,
  };
}

export async function submitRoomScore(base44, user, data) {
  const admin = base44.asServiceRole;
  // ── 2026-12-25(⚡ fastscore): 직렬 왕복 8 → 4~5 ─────────────────────────
  // 방 조회와 "이 방의 점수 행" 조회는 서로 의존이 없다 → 병렬 1왕복으로 합친다.
  // (예전: MatchRoom.get → GameScore.get(단건, 신규면 404) → setMerge → filter → rtdbGet → updateIf(tx) → get)
  const [room, preexistingPage] = await Promise.all([
    admin.entities.MatchRoom.get(data.roomId),
    admin.entities.GameScore.filter({ room_id: data.roomId }, { limit: 500, force: true }).catch(() => null),
  ]);
  // 2026-12-22: 확정된 방에 늦게 도착한 점수도 버리지 않는다(느린 국제망 1~4분 지연).
  // 구제 창 안이면 GameScore 에 late_reconciled 로 기록하고 방·브래킷을 다시 맞춘다.
  if (String(room.status || "") === "finished") {
    return submitLateScore(base44, room, user, data);
  }
  const email = user.email;
  const onRed = (room.red_emails || []).includes(email);
  const onBlue = (room.blue_emails || []).includes(email);
  // Only a player on this room's roster may post a score for it.
  if (!onRed && !onBlue) {
    throw createClientError(403, "이 방의 참가자만 점수를 제출할 수 있습니다.");
  }
  const team = onRed ? "red" : "blue";
  const roundIndex = data.roundIndex || room.round_index || 1;
  const elapsedMs = Math.max(0, Math.round(Number(data.elapsedMs) || 0));
  // 2026-12-30 (R16-1 P1④): 기록용 elapsed_ms 는 실제 경과(rawElapsed). 예전 상한 캡(+2000)은
  //  부정 방지·검수용으로만 capped_elapsed_ms 에 함께 남기고, 라운드 시간 만료 자동 제출은 timed_out.
  const cappedElapsedMs = Math.max(0, Math.round(Number(data.cappedElapsedMs) || 0));
  const timedOut = data.timedOut === true;

  // 2026-12-25(⚡ fastscore): 여기서 publishLiveScore 로 RTDB 미러를 또 쓰지 않는다.
  // 클라이언트(RoomArena publishLiveScoreNow)가 이미 같은 경로에 먼저 썼고, 중복 쓰기는
  // 왕복 2번과 _rt 문서 쓰기만 늘렸다.

  const patch = {
    room_code: room.code,
    tournament_id: room.tournament_id || "",
    player_name: user.full_name || email,
    team,
    game_type: data.gameType,
    accuracy: Math.round(data.accuracy),
    combo_max: Math.round(data.combo),
    elapsed_ms: elapsedMs,
    ...(cappedElapsedMs > 0 ? { capped_elapsed_ms: cappedElapsedMs } : {}),
    ...(timedOut ? { timed_out: true } : {}),
    // 동점 ㉢(정답 제출 시각 합)·㉣(단일 최속) 판정용 제출 시각.
    answered_at: new Date().toISOString(),
    language: room.language === "en" ? "en" : "ko",
    difficulty: ["beginner", "intermediate", "advanced"].includes(room.difficulty) ? room.difficulty : "intermediate",
    mode: room.tournament_id ? "tournament" : "room",
    ...(data.submittedAt ? { client_submitted_at: new Date(Number(data.submittedAt) || data.submittedAt).toISOString() } : {}),
  };

  // 2026-12-28 🧹 싹 정리 스피드 — 동점 기준(남은 0.1초)과 공정성 검수 필드.
  // 서버 검증: 범위 보정·시계 정합성(경고 기록, 거부 아님 — 기존 원칙 유지).
  if (data.gameType === "tidy-speed") {
    const clampedLeft = Math.max(0, Math.min(60000, Math.round(Number(data.timeLeftMs) || 0)));
    const tidyFlags = [];
    let finalLeft = clampedLeft;
    if (Math.abs(elapsedMs + clampedLeft - 60000) > 1500) {
      finalLeft = Math.max(0, 60000 - elapsedMs);
      tidyFlags.push("clock_mismatch");
    }
    patch.time_left_ms = finalLeft;
    patch.tidy_set = String(data.tidySet || "").slice(0, 40);
    patch.tidy_seed = String(data.tidySeed || "").slice(0, 80);
    patch.tidy_wrong = Math.max(0, Math.min(99, Math.round(Number(data.tidyWrong) || 0)));
    if (Array.isArray(data.tidySlots)) patch.tidy_slots = data.tidySlots.slice(0, 12).map((s) => String(s).slice(0, 60));
    if (elapsedMs < 6000 && Math.round(Number(data.score) || 0) >= 120) tidyFlags.push("too_fast");
    if (tidyFlags.length) patch.tidy_flag = tidyFlags.join(",");
  }

  // ── 2026-12-22 P0②: 결정적 GameScore 문서를 가장 먼저 단일 setDoc(merge) 로 쓴다 ──
  // 예전에는 앞선 필터 조회들 + 뒤의 MatchRoom.updateIf 가 8초 타임아웃으로 끊기면
  // 점수 문서 자체가 고아가 됐다. 이제 점수는 최우선으로 저장된다.
  // 같은 (방, 선수, 라운드) 행은 결정적 문서 ID 로 수렴하며 점수는 max 로 유지한다.
  const scoreId = `gs_${room.id}_${String(email).toLowerCase().replace(/[^a-z0-9]/g, "_")}_${roundIndex}`;
  // 2026-12-25(⚡ fastscore): 단건 GameScore.get(scoreId) 을 하지 않고 이미 읽은 이 방 점수 행에서
  // 찾아 재사용한다(신규 제출이면 예전엔 404 왕복이 1번 더 들었다). 500건으로 잘린 페이지에서
  // 못 찾은 경우에만 단건 조회로 안전하게 내려간다.
  const preRows = preexistingPage?.items || [];
  const emailKey = emailKeyOf(email);
  const sameRoundRows = preRows.filter(
    (row) => emailKeyOf(row?.player_email) === emailKey && Number(row?.round_index || 1) === Number(roundIndex),
  );
  let existing = preRows.find((row) => row?.id === scoreId) || sameRoundRows[0] || null;
  // 페이지 조회가 실패했거나 500건으로 잘렸는데 못 찾았을 때만 단건 조회로 보완한다.
  if (!existing && (!preexistingPage || preRows.length >= 500)) {
    try {
      existing = await admin.entities.GameScore.get(scoreId);
    } catch {
      existing = null;
    }
  }
  const prevBest = Math.max(Number(existing?.score) || 0, ...sameRoundRows.map((row) => Number(row?.score) || 0));
  const rawScore = Math.round(data.score);
  // 🧹 싹 정리 스피드는 15문항 × 10점 = 150점 상한 그대로 저장한다.
  const cappedScore = data.gameType === "tidy-speed" ? Math.max(0, Math.min(150, rawScore)) : rawScore;
  const nextScore = existing || sameRoundRows.length ? Math.max(prevBest, cappedScore) : cappedScore;
  const mergedRow = {
    ...patch,
    room_id: room.id,
    player_email: email,
    round_index: roundIndex,
    score: nextScore,
    // 같은 (방, 선수, 라운드) 재전송은 같은 키로 수렴한다(이중 합산 없음).
    idempotency_key: `${room.id}:${emailKeyOf(email)}:${roundIndex}`,
  };
  // 점수 행 저장(setMerge)과 RTDB 라이브 점수 트리 읽기는 서로 무관 → 병렬 1왕복.
  const [, liveRows] = await Promise.all([
    admin.entities.GameScore.setMerge(scoreId, mergedRow),
    rtdbLiveScoreRowsOf(room),
  ]);

  // 📊 통합 학습 관리 — 이번 라운드 기록도 4개 사이트 공용 기록에 남긴다(best-effort)
  try {
    recordUnifiedSession({
      site: "battlelingo",
      game: data.gameType,
      minutes: Math.max(1, Math.round(elapsedMs / 60000)),
      score: Math.round(Number(data.score) || 0),
      accuracy: Math.round(Number(data.accuracy) || 0),
      total: Number(data.total) || 0,
      email,
      id: `battlelingo:${room.id}:${email}:${roundIndex}`,
    }).catch(() => {});
  } catch (e) { /* 무시 */ }

  // Team totals stay a room-wide sum: every round, every team member.
  // 2026-12-23: RTDB 단일 통로(arenaV5/live/{code}/scores)에만 도착한 점수도 합산·진도 판정에 넣는다.
  // (Firestore 제출이 느리게 유실된 선수도 RTDB 트리에 있으면 제출 완료로 본다 — 무대기 직진 오판 방지)
  // 2026-12-25(⚡ fastscore): 점수 행 조회를 setMerge 보다 먼저(병렬) 했으므로, 방금 쓴 행을
  // 목록 끝에 직접 반영해 합계·진도 판정이 예전과 똑같이 이번 점수를 포함하게 한다.
  const fsRows = [...preRows.filter((row) => row?.id !== scoreId), { ...mergedRow, id: scoreId }];
  let allRows = mergeScoreRows(fsRows, liveRows);
  let red = sumScoresByTeam(allRows, "red");
  let blue = sumScoresByTeam(allRows, "blue");

  // This round's progress decides whether the relay may move on.
  const roster = [...(room.red_emails || []), ...(room.blue_emails || [])].filter(Boolean);
  const countSubmitted = (rows) =>
    new Set(
      rows
        .filter((row) => Number(row.round_index || 1) === Number(roundIndex))
        .map((row) => emailKeyOf(row.player_email)),
    ).size;
  let submittedPlayers = countSubmitted(allRows);
  const expectedPlayers = roster.length;
  let roundComplete = expectedPlayers > 0 && submittedPlayers >= expectedPlayers;

  // 2026-12-28 🏁 동시 제출 경합 구제 — 두 선수가 거의 같은 순간(±1초)에 제출하면 위 '직전 조회'(preRows)가
  //   상대의 방금 저장된 행을 못 봐 submittedPlayers < expectedPlayers 로 남고, 방이 영영 finished 되지 않는다.
  //   '아직 다 안 왔다'고 나온 경우에만 방금 저장된 행을 다시 읽어(force) 합계·제출 인원을 맞춘다.
  //   (평소 fastscore 경로는 추가 조회 없음 — 경합일 때만 1왕복.)
  if (!roundComplete && expectedPlayers > 1) {
    const freshPage = await admin.entities.GameScore.filter({ room_id: room.id }, { limit: 500, force: true }).catch(() => null);
    const freshRows = freshPage?.items || [];
    if (freshRows.length) {
      const merged = mergeScoreRows(freshRows, liveRows);
      const submitted = countSubmitted(merged);
      if (submitted > submittedPlayers) {
        allRows = merged;
        red = sumScoresByTeam(allRows, "red");
        blue = sumScoresByTeam(allRows, "blue");
        submittedPlayers = submitted;
        roundComplete = expectedPlayers > 0 && submittedPlayers >= expectedPlayers;
      }
    }
  }

  // ── 릴레이 무대기 직진 규칙 ───────────────────────────────────────
  // 대회 릴레이 방에서는 라운드 전원 제출을 기다리지 않는다. 각 선수는 자기
  // 속도로 5게임을 끝내고, 한쪽(팀 전원)이 5게임을 먼저 끝내면 상대에게
  // 60초 카운트다운을 걸고 그 시점 점수로 마감한다.
  const raceMode = Boolean(room.tournament_id) && room.format === "relay5";
  const totalRounds = Math.max(1, relayGamesOf(room).length || 5);
  const roundsOfPlayer = (email) =>
    new Set(
      allRows
        .filter((row) => String(row.player_email || "").toLowerCase() === String(email).toLowerCase())
        .map((row) => Number(row.round_index) || 1),
    );
  const sideDone = (emails) => {
    const sideRoster = (emails || []).filter(Boolean);
    if (!sideRoster.length) return false;
    // 정원 미달(예: 2 vs 2)에서도 경기가 끝나도록, 이 방에 실제로 들어온
    // 선수(점수 행이 있는 사람)만 '끝냄' 판정에 넣는다. 들어오지 않은 좌석은
    // 0점으로 남고, 그 때문에 라운드가 서는 일이 없어진다.
    const present = sideRoster.filter((member) => roundsOfPlayer(member).size > 0);
    if (!present.length) return false;
    return present.every((member) => {
      const done = roundsOfPlayer(member);
      for (let index = 1; index <= totalRounds; index += 1) if (!done.has(index)) return false;
      return true;
    });
  };
  const redDone = raceMode ? sideDone(room.red_emails) : false;
  const blueDone = raceMode ? sideDone(room.blue_emails) : false;
  const advanceRelay = !raceMode && room.format === "relay5" && roundComplete && roundIndex < totalRounds;
  const bothDoneNow = raceMode && redDone && blueDone;

  const newDeadline = raceMode && (redDone || blueDone) ? serverNow() + RELAY_FINISH_GRACE_MS : 0;
  // 2026-12-21 KHUN92: 원자적(CAS) 갱신 + 단조 round_index.
  // 2026-12-22: finish_deadline_at 도 단조 — 이미 걸린 마감 시각은 다시 밀지 않는다.
  // (상대 득점이 들어올 때마다 60초가 리셋된 버그의 원인은 CAS 가 낡은 room 읽기로
  //  새 마감 시각을 되썼기 때문이다.)
  const cas = await admin.entities.MatchRoom.updateIf(
    room.id,
    (current) => Boolean(current) && String(current.status || "") !== "finished",
    (current) => {
      const existingDeadline = Number(current?.finish_deadline_at) || 0;
      const deadline = bothDoneNow ? serverNow() : existingDeadline || newDeadline || 0;
      return {
        red_score: red,
        blue_score: blue,
        round_index: Math.max(Number(current?.round_index) || 1, advanceRelay ? roundIndex + 1 : roundIndex),
        status: String(current?.status || "") === "waiting" ? "live" : current?.status,
        finish_deadline_at: deadline,
        ...(raceMode && (redDone || blueDone) && !current?.finish_forced_by
          ? { finish_forced_by: redDone && blueDone ? "both" : redDone ? "red" : "blue" }
          : {}),
      };
    },
  );
  const updated = cas?.applied ? cas.current : await admin.entities.MatchRoom.get(room.id);

  // ── N1 (2026-12-25): 경합 구제 — 방을 읽을 때는 진행 중이었는데 이 점수 저장(setMerge)이
  //    서버에 닿는 사이 방이 확정됐다(느린 망 R16-1 에서 확정 직후 도착한 R5 50점 누락).
  //    CAS 가 적용되지 않았고 방이 이미 finished 면, 이 행을 late_reconciled 로 표시하고
  //    GameScore 합계로 방·브래킷을 다시 맞춘다(감사 로그 포함).
  if (String(updated?.status || "") === "finished") {
    await admin.entities.GameScore.setMerge(scoreId, { late_reconciled: true, late_received_at: new Date().toISOString() }).catch(() => null);
    await logAudit(base44, { email: "system" }, {
      action: "score.late_reconciled",
      target: `${updated.title || updated.code || updated.id} · R${roundIndex}`,
      reason: `확정 직후 도착(경합) · ${user.full_name || email} ${nextScore}점 — GameScore 합계로 재집계`,
      after: { player_email: email, team, round_index: roundIndex, score: nextScore, late_reconciled: true },
      tournamentId: updated.tournament_id || "",
    }).catch(() => null);
    const reconciled = await reconcileWithRetry(
      base44,
      room.id,
      { email: "system" },
      `경합 지연 점수 반영 · ${user.full_name || email} R${roundIndex} ${nextScore}점`,
    ).catch(() => null);
    return {
      room: reconciled?.room || updated,
      red: reconciled?.red ?? red,
      blue: reconciled?.blue ?? blue,
      roundComplete: false,
      expectedPlayers: 0,
      submittedPlayers: 0,
      autoFinished: false,
      decision: null,
      lateReconciled: true,
      lateExpired: false,
    };
  }

  // 마지막 라운드에서 전원 제출 → 서버가 스스로 경기를 확정한다.
  let autoFinished = false;
  let decision = null;
  let finalRoom = updated;
  const bothDone = raceMode ? bothDoneNow : roundComplete && isFinalRound(room, roundIndex);
  if (bothDone && room.status !== "finished" && updated.status !== "finished") {
    const elapsed = elapsedByTeam(allRows, room);
    const finalized = await finalizeRoomWithRetry(base44, room, {
      redScore: red,
      blueScore: blue,
      redElapsedMs: elapsed.red,
      blueElapsedMs: elapsed.blue,
    });
    finalRoom = finalized.room;
    decision = finalized.decision;
    autoFinished = true;
  }
  return {
    room: finalRoom,
    red,
    blue,
    roundComplete,
    expectedPlayers,
    submittedPlayers,
    autoFinished,
    decision,
    raceMode,
    redDone,
    blueDone,
    finishDeadlineAt: Number(finalRoom?.finish_deadline_at) || 0,
  };
}

export async function saveSoloScore(base44, user, data) {
  const created = await base44.asServiceRole.entities.GameScore.create({
    player_email: user.email,
    player_name: user.full_name || user.email,
    team: "solo",
    game_type: data.gameType,
    round_index: 1,
    score: Math.round(data.score),
    accuracy: Math.round(data.accuracy),
    combo_max: Math.round(data.combo),
    language: data.language === "en" ? "en" : "ko",
    difficulty: data.difficulty || "beginner",
    mode: "solo",
  });
  // 📊 통합 학습 관리 — 4개 사이트 공용 기록(best-effort, 게임 흐름을 막지 않는다)
  try {
    recordUnifiedSession({
      site: "battlelingo",
      game: data.gameType,
      minutes: data.elapsedMs ? Math.max(1, Math.round(data.elapsedMs / 60000)) : 1,
      score: Math.round(Number(data.score) || 0),
      accuracy: Math.round(Number(data.accuracy) || 0),
      total: Number(data.total) || 0,
      email: user.email,
    }).catch(() => {});
  } catch (e) { /* 무시 */ }
  return created;
}

async function advanceBracket(base44, tournamentId, matchId, winnerSide, room) {
  const admin = base44.asServiceRole;
  const tournament = await admin.entities.Tournament.get(tournamentId);
  const bracket = (tournament.bracket || []).map((m) => ({ ...m }));
  const match = bracket.find((m) => m.id === matchId);
  if (!match) return tournament;

  const winnerTeam =
    (winnerSide === "red" ? room?.red_label : room?.blue_label) ||
    (winnerSide === "red" ? match.team_a : match.team_b);
  match.winner = winnerTeam;
  match.status = "finished";
  if (room) {
    match.score_a = room.red_score || 0;
    match.score_b = room.blue_score || 0;
  }

  if (match.next_match_id) {
    const next = bracket.find((m) => m.id === match.next_match_id);
    if (next) {
      if (match.next_slot === "a") next.team_a = winnerTeam;
      else next.team_b = winnerTeam;
      if (next.team_a && next.team_b && next.status !== "live" && next.status !== "finished") {
        Object.assign(next, await openRoom(base44, tournament, next));
      }
    }
  }

  const pendingRound = bracket.find((m) => m.status !== "finished");
  const patch = {
    bracket,
    current_round: pendingRound ? pendingRound.round : Math.max(...bracket.map((m) => m.round)),
  };
  if (!pendingRound) {
    patch.status = "finished";
    patch.champion = winnerTeam;
  }
  return admin.entities.Tournament.update(tournament.id, patch);
}

// 마지막 라운드인가: 단판은 항상, 5게임 릴레이는 마지막 라운드에서만.
function isFinalRound(room, roundIndex) {
  if (room?.format !== "relay5") return true;
  const total = Math.max(1, relayGamesOf(room).length || 5);
  return Number(roundIndex) >= total;
}

// 팀 소요 시간 = 로스터 선수들의 제출 elapsed_ms 합. 미제출자는 최댓값으로 계산.
function elapsedByTeam(rows, room) {
  const list = rows || [];
  const maxRow = list.reduce((max, row) => Math.max(max, Number(row?.elapsed_ms) || 0), 0);
  const fallback = maxRow || 60000;
  const sumOf = (emails) => {
    const roster = (emails || []).filter(Boolean);
    if (!roster.length) return 0;
    return roster.reduce((total, email) => {
      const own = list.filter(
        (row) =>
          String(row?.player_email || "").toLowerCase() === String(email).toLowerCase() &&
          Number(row?.elapsed_ms) > 0,
      );
      return total + (own.length ? own.reduce((sum, row) => sum + Number(row.elapsed_ms), 0) : fallback);
    }, 0);
  };
  return { red: sumOf(room.red_emails), blue: sumOf(room.blue_emails) };
}

// 승자 계산 + MatchRoom finished 저장 + 대회 브래킷 진출. 서버가 스스로 호출한다.
async function finalizeRoom(base44, room, { redScore, blueScore, redElapsedMs = 0, blueElapsedMs = 0, manualWinner = "" }) {
  const admin = base44.asServiceRole;
  // 동점 ㉢·㉣ 판정에 쓸 제출 시각은 점수 기록에서 읽는다.
  const rowsPage = await admin.entities.GameScore.filter({ room_id: room.id }, { limit: 500, force: true }).catch(() => ({ items: [] }));
  const dbRows = rowsPage.items || [];
  // ── 2026-12-23 RTDB 단일 통로 → Firestore 1회 일괄 확정 ──
  // (2026-12-25 N1) 공식 집계 원본은 GameScore 하나다 — RTDB 라이브 트리(arenaV5/live/{code}/scores)에만
  //   있던 점수는 확정 전에 GameScore 로 1회 승격(persistMergedScoreRows)하고,
  //   합계는 반드시 GameScore 만 다시 읽어 낸다(라이브 미러를 공식 합산에 섞지 않는다).
  const liveRows = await rtdbLiveScoreRowsOf(room);
  const gameScoreRows = await promoteLiveScoresAndReadGameScore(admin, room, dbRows, liveRows);
  let scoreRows = gameScoreRows;
  // ── 2026-12-24 (QF-1 PM5LEP 사고): 사람 vs 봇 대회 경기 — 사람 진영이 5게임을 모두 마쳤으면
  //    방을 닫기 전에 봇 진영의 5게임 점수를 시드 고정 시뮬레이션으로 먼저 기록한다.
  //    (방 마감은 유예 종료보다 먼저 올 수 있다 — 이 기록이 없으면 봇이 0점으로 굳는다.)
  try {
    const botSettle = await settleBotScoresForRoom(base44, room, { rows: scoreRows, now: serverNow() });
    if (botSettle.written > 0) {
      scoreRows = await gameScoreRowsOf(admin, room.id);
    }
  } catch {
    /* 봇 정산 실패해도 경기 확정은 계속한다(스케줄러가 다시 정산) */
  }
  // H-6: 최종 점수는 GameScore 합계가 단일 기준이다(브래킷·방·중계 모두 같은 숫자).
  const rowRed = Math.round(scoreRows.filter((row) => row.team === "red").reduce((sum, row) => sum + (Number(row.score) || 0), 0));
  const rowBlue = Math.round(scoreRows.filter((row) => row.team === "blue").reduce((sum, row) => sum + (Number(row.score) || 0), 0));
  const finalRed = scoreRows.length ? rowRed : Math.max(0, Math.round(Number(redScore) || 0));
  const finalBlue = scoreRows.length ? rowBlue : Math.max(0, Math.round(Number(blueScore) || 0));
  // 2026-12-30 (R16-1 P0①-3): 확정 시점에 RTDB 선수 노드가 "submitted" 인데 GameScore 가 비어 있거나
  // 누적 score·roundIndex 와 어긋나는 선수가 있으면 — 조용히 굳히지 않고 불일치 경고·재시도 마킹을 남긴다.
  // (그 선수의 지연 도착 점수는 확정 후 5분 구제 창 안에 late_reconcile 로 반영·재집계된다)
  let finalizeMismatch = null;
  try {
    const rtbPlayersNow = await rtbPlayersOf(room);
    const mismatched = rtbScoreMismatchOf(scoreRows, rtbPlayersNow).filter(
      (row) => row.status === "submitted" || row.reasons.includes("submitted_without_gamescore"),
    );
    if (mismatched.length) {
      finalizeMismatch = { count: mismatched.length, players: mismatched, at: new Date().toISOString() };
      console.warn(
        "[finalize] RTDB 선수 노드와 GameScore 불일치 — 재시도 마킹(rescore_pending):",
        JSON.stringify(mismatched),
      );
    }
  } catch {
    /* 불일치 점검 실패가 확정을 막지 않는다 */
  }
  const redSubmitted = scoreRows.some((row) => row.team === "red");
  const blueSubmitted = scoreRows.some((row) => row.team === "blue");
  // C-3: 0:0·한쪽만 제출인데 동점이면 공개 추첨 금지 — 운영진 몰수 경로로만.
  if (finalRed === finalBlue && !(redSubmitted && blueSubmitted)) {
    throw createClientError(400, "양 팀 제출이 없거나 한쪽만 제출된 경기는 추첨으로 확정할 수 없습니다. 운영진 몰수 처리로 진행해 주세요.");
  }
  const redAnswer = answerStatsFromScores(scoreRows, room.red_emails);
  const blueAnswer = answerStatsFromScores(scoreRows, room.blue_emails);
  const decision = decideWinner({
    redScore: finalRed,
    blueScore: finalBlue,
    redMs: redElapsedMs,
    blueMs: blueElapsedMs,
    redAnswerSum: redAnswer.sum,
    blueAnswerSum: blueAnswer.sum,
    redFastest: redAnswer.fastest,
    blueFastest: blueAnswer.fastest,
    final: true,
  });
  const winner = manualWinner || decision.side;
  const winner_reason = manualWinner ? "manual" : decision.reason;
  const finishPatch = {
    red_score: finalRed,
    blue_score: finalBlue,
    status: "finished",
    winner,
    winner_reason,
    red_elapsed_ms: Math.max(0, Math.round(Number(redElapsedMs) || 0)),
    blue_elapsed_ms: Math.max(0, Math.round(Number(blueElapsedMs) || 0)),
    tiebreak: ["time", "answered", "sudden", "lottery"].includes(winner_reason),
    finish_deadline_at: 0,
    // 2026-12-22: 지연 점수 구제 창(late reconcile)의 기준 시각.
    finished_at: new Date().toISOString(),
    // 2026-12-23: 확정 멱등 키 — 같은 방이 두 번 확정(중복 저장)되지 않게 하는 표식.
    finalize_idem: `${room.id}:${finalRed}:${finalBlue}:${winner}`,
    // 2026-12-30 (R16-1 P0①-3): 미저장 의심 선수가 있으면 불일치 기록 + 재시도 마킹(이후 재집계가 해제).
    ...(finalizeMismatch ? { finalize_mismatch: finalizeMismatch, rescore_pending: true } : {}),
  };
  // CAS(단 1회 확정): 이미 다른 호출이 finished 로 닫았으면 방·브래킷을 다시 쓰지 않고 현재 값을 돌려준다.
  let updated = null;
  if (typeof admin.entities.MatchRoom.updateIf === "function") {
    const cas = await admin.entities.MatchRoom.updateIf(
      room.id,
      (current) => Boolean(current) && String(current.status || "") !== "finished",
      finishPatch,
    );
    if (!cas?.applied) {
      const current = cas?.current || (await admin.entities.MatchRoom.get(room.id).catch(() => room));
      if (room.code && current) {
        await pushRoomFinished(room.code, {
          winner: current.winner || winner,
          winner_reason: current.winner_reason || winner_reason,
          redScore: Number(current.red_score) || finalRed,
          blueScore: Number(current.blue_score) || finalBlue,
        }).catch(() => null);
      }
      return { room: current || room, tournament: null, decision, skipped: true };
    }
    updated = cas.current;
  } else {
    updated = await admin.entities.MatchRoom.update(room.id, finishPatch);
  }
  // M-4: 확정 즉시 RTDB 방을 finished 로 밀어 준다(클라이언트가 더 풀지 못하게).
  if (room.code) await pushRoomFinished(room.code, { winner, winner_reason, redScore: finalRed, blueScore: finalBlue }).catch(() => null);
  if (finalizeMismatch) {
    // 관제탑·감사로그에 불일치 경고를 남긴다(개인정보: 기존 감사로그와 같은 선수 이메일만).
    await logAudit(base44, { email: "system" }, {
      action: "score.finalize_mismatch",
      target: `${room.title || room.code || room.id}`,
      reason: `확정 시점 RTDB 선수 노드와 GameScore 불일치 ${finalizeMismatch.count}명 — 재시도 마킹(rescore_pending) · 지연 구제(late_reconcile)로 재집계`,
      after: finalizeMismatch,
      tournamentId: room.tournament_id || "",
    }).catch(() => null);
  }
  let tournament = null;
  if (room.tournament_id && room.bracket_match_id) {
    // 경기 결과를 BracketMatch 에 기록하고 다음 라운드를 자동으로 채운다.
    // (관리자 수동 입력과 같은 경로 — 당일 수동 보정도 그대로 가능)
    // 2026-12-25: 방 진영(red/blue)을 team_a/team_b 라고 가정하지 않는다 — 방 라벨 ↔ 대진표 팀 이름으로
    // 슬롯을 맞추고, 승자 팀 이름(room 라벨)을 그대로 넘긴다.
    const bracketMatch = await admin.entities.BracketMatch.get(room.bracket_match_id).catch(() => null);
    const aIsRed = !bracketMatch || roomSideForSlot(room, bracketMatch, "a") === "red";
    const rows = scoreRows;
    const scoresFor = (emails) =>
      (emails || []).map((email) =>
        Math.round(
          rows
            .filter((row) => String(row.player_email || "").toLowerCase() === String(email || "").toLowerCase())
            .reduce((sum, row) => sum + (Number(row.score) || 0), 0),
        ),
      );
    const emailsA = aIsRed ? room.red_emails : room.blue_emails;
    const emailsB = aIsRed ? room.blue_emails : room.red_emails;
    const winnerTeam = bracketMatch
      ? resolveWinnerTeam({ match: bracketMatch, room: updated || room, winnerRoomSide: winner })
      : winner === "red"
        ? room.red_label || ""
        : room.blue_label || "";
    await recordMatchResultFor(
      base44,
      { email: "system" },
      {
        matchId: room.bracket_match_id,
        // 슬롯(a/b) 폴백 — 이름이 안 맞을 때만 쓴다.
        winner: winner === "red" ? "a" : "b",
        // 이름 기준 승자(방 라벨) — 방 진영이 뒤집혀 있어도 올바른 팀이 올라간다.
        winnerTeam,
        scoresA: scoresFor(emailsA),
        scoresB: scoresFor(emailsB),
        teamScoreA: aIsRed ? finalRed : finalBlue,
        teamScoreB: aIsRed ? finalBlue : finalRed,
        // 2026-12-23: 자동 확정 결과 코드 — 예전엔 빈값("")으로 남았다(봇 경기는 NORMAL).
        result: "NORMAL",
        note: winner_reason === "manual" ? "경기방 수동 확정" : winner_reason === "lottery" ? `공개 추첨으로 결정됨 · ${decision.detail}` : winner_reason === "answered" || winner_reason === "sudden" ? `동점 ${winner_reason === "answered" ? "제출 시각" : "서든데스"} 판정 · ${decision.detail}` : "경기방 자동 확정",
      },
    ).catch((error) => {
      console.warn("[bracket] auto advance failed:", error?.message || error);
    });
    tournament = await admin.entities.Tournament.get(room.tournament_id).catch(() => null);
  } else if (room.tournament_id) {
    tournament = await advanceBracket(base44, room.tournament_id, room.bracket_match_id, winner, updated).catch(
      () => null,
    );
  }
  return { room: updated, tournament, decision };
}

// 확정(종료 시 1회 일괄 저장)은 잠깐의 타임아웃·경합으로 포기하지 않는다 — 최대 3회 지수 백오프.
// 입력 검증 오류(4xx)는 재시도하지 않는다. 같은 방은 finalize_idem + CAS 로 중복 저장되지 않는다.
async function finalizeRoomWithRetry(base44, room, opts, attempts = 3) {
  let lastError = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await finalizeRoom(base44, room, opts);
    } catch (error) {
      if (error?.status && error.status >= 400 && error.status < 500) throw error;
      lastError = error;
      if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
    }
  }
  throw lastError;
}

export async function finishRoomFor(base44, user, data) {
  const admin = base44.asServiceRole;
  const room = await admin.entities.MatchRoom.get(data.roomId);
  // 이미 종료된 방은 다시 확정하지 않는다(자동 종료 후 수동 확정 중복 방지).
  if (String(room.status || "") === "finished") {
    return {
      room,
      tournament: null,
      decision: decideWinner({
        redScore: room.red_score,
        blueScore: room.blue_score,
        redMs: room.red_elapsed_ms,
        blueMs: room.blue_elapsed_ms,
      }),
    };
  }
  // C-3: 경기를 시작한 뒤(live)에만 확정할 수 있다. 대기(waiting)·카운트다운 중 호출은 거부.
  if (String(room.status || "") !== "live") {
    throw Object.assign(new Error("경기를 시작한 뒤에만 확정할 수 있습니다."), { status: 400 });
  }
  const email = String(user?.email || "").toLowerCase();
  const isAdmin = user?.role === "admin";
  const hostEmail = String(room.host_email || "").toLowerCase();
  const isHost = Boolean(hostEmail) && hostEmail === email;
  const onRoster = [...(room.red_emails || []), ...(room.blue_emails || [])]
    .filter(Boolean)
    .some((value) => String(value).toLowerCase() === email);
  // 비권한자 거부: 관리자 · 방장 · 대여 대회 개최자만 직접 확정할 수 있다.
  // 대회 방의 60초 선완주 마감(auto close)은 마감 시각이 지난 뒤 로스터 선수가 호출할 수 있다.
  let isOrganizer = false;
  if (!isAdmin && !isHost) {
    const rental = room.rental_id
      ? await admin.entities.Tournament.get(room.rental_id).catch(() => null)
      : null;
    isOrganizer = Boolean(rental && String(rental.organizer_email || "").toLowerCase() === email);
  }
  const deadlineAt = Number(room.finish_deadline_at) || 0;
  // 2026-12-21 KHUN92: 기기 시계(Date.now)와 보정 시계(serverNow)를 섞지 않는다 — 항상 serverNow.
  const deadlinePassed = deadlineAt > 0 && serverNow() >= deadlineAt - 1500;
  const autoCloseAllowed = onRoster && deadlinePassed && !data.winner;
  if (!isAdmin && !isHost && !isOrganizer && !autoCloseAllowed) {
    if (onRoster) {
      throw Object.assign(new Error("60초 마감 시각이 지난 뒤에만 경기를 확정할 수 있습니다."), { status: 403 });
    }
    throw Object.assign(new Error("방장 또는 운영진만 경기를 확정할 수 있습니다."), { status: 403 });
  }
  // H-6: 최종 점수는 GameScore 합계 단일 기준(클라이언트가 넘긴 라이브 점수는 쓰지 않는다).
  // 2026-12-22: 방을 닫기 전에 RTDB 에 "제출" 상태로 남은 선수가 있으면 잠깐 기다려
  // 지연 도착 행을 반영한다(느린 망에서 마감 직전 제출이 0점으로 굳지 않게).
  const initialFsRows = (
    await admin.entities.GameScore.filter({ room_id: room.id }, { limit: 500, force: true }).catch(() => ({ items: [] }))
  ).items || [];
  // 2026-12-23: RTDB 단일 통로에만 있는 점수(느린 망에서 Firestore 제출이 유실된 선수)도
  // 확정 전에 먼저 합쳐 — "아직 제출된 점수가 없습니다" 오거부 0건.
  const initialLiveRows = await rtdbLiveScoreRowsOf(room);
  // (N1) RTDB 미러에만 있던 점수는 GameScore 로 1회 승격한 뒤, 공식 합계는 GameScore 만 쓴다.
  const initialRows = await promoteLiveScoresAndReadGameScore(admin, room, initialFsRows, initialLiveRows);
  const scoreRows = await waitForRtbPendingScores(base44, room, initialRows);
  if (!scoreRows.length) {
    throw Object.assign(new Error("아직 제출된 점수가 없습니다. 경기를 시작하고 점수가 기록된 뒤에만 확정할 수 있습니다."), { status: 400 });
  }
  const redScore = Math.round(scoreRows.filter((row) => row.team === "red").reduce((sum, row) => sum + (Number(row.score) || 0), 0));
  const blueScore = Math.round(scoreRows.filter((row) => row.team === "blue").reduce((sum, row) => sum + (Number(row.score) || 0), 0));
  const redSubmitted = scoreRows.some((row) => row.team === "red");
  const blueSubmitted = scoreRows.some((row) => row.team === "blue");
  // C-3: 추첨(lottery)은 양 팀 모두 제출했을 때만. 0:0·한쪽만 제출은 거부.
  if (redScore === blueScore && !data.winner && !(redSubmitted && blueSubmitted)) {
    throw Object.assign(
      new Error("양 팀 제출이 없거나 한쪽만 제출된 경기는 추첨으로 확정할 수 없습니다. 운영진 몰수 처리로 진행해 주세요."),
      { status: 400 },
    );
  }
  const redElapsedMs = Number(data.redElapsedMs ?? room.red_elapsed_ms) || 0;
  const blueElapsedMs = Number(data.blueElapsedMs ?? room.blue_elapsed_ms) || 0;
  return finalizeRoomWithRetry(base44, room, {
    redScore,
    blueScore,
    redElapsedMs: redElapsedMs || 0,
    blueElapsedMs: blueElapsedMs || 0,
    manualWinner: data.winner || "",
  });
}

export async function createTournamentFor(base44, user, input) {
  const admin = base44.asServiceRole;
  const teams = (input.teams || []).map((t) => String(t).trim()).filter(Boolean);
  if (teams.length !== input.size) {
    throw Object.assign(new Error(`${input.size}개 팀 이름을 모두 입력해 주세요.`), { status: 400 });
  }
  return admin.entities.Tournament.create({
    name: input.name,
    description: input.description || "",
    size: input.size,
    status: "draft",
    host_email: user.email,
    host_name: user.full_name || user.email,
    mode: input.mode || "3v3",
    format: input.format || "single",
    difficulty: roomDifficultyOf(input.difficulty),
    questions_per_game: normalizeQuestionsPerGame(input.questionsPerGame, TOURNAMENT_QUESTIONS_PER_GAME),
    language: input.language === "en" ? "en" : "ko",
    relay_games: relayGamesOf(input),
    teams,
    bracket: buildBracket(input.size),
    current_round: 0,
    champion: "",
  });
}

export async function startBracketFor(base44, tournamentId) {
  const admin = base44.asServiceRole;
  const tournament = await admin.entities.Tournament.get(tournamentId);
  const teams = tournament.teams || [];
  if (teams.length !== tournament.size) {
    throw Object.assign(new Error("참가 팀 목록이 완성되지 않았습니다."), { status: 400 });
  }

  const bracket = (tournament.bracket || []).length
    ? tournament.bracket.map((m) => ({ ...m }))
    : buildBracket(tournament.size);

  const firstRound = bracket.filter((m) => m.round === 1);
  firstRound.forEach((match, index) => {
    match.team_a = teams[index * 2] || "";
    match.team_b = teams[index * 2 + 1] || "";
    match.status = "ready";
    match.winner = "";
    match.score_a = 0;
    match.score_b = 0;
  });

  for (const match of firstRound) {
    if (match.team_a && match.team_b) {
      Object.assign(match, await openRoom(base44, tournament, match));
    }
  }

  return admin.entities.Tournament.update(tournament.id, {
    bracket,
    status: "live",
    current_round: 1,
    champion: "",
  });
}

// 수동 호출 전용 데모 시드. ensureArenaSeed()를 비롯한 어떤 페이지 로드 경로에서도
// 호출하지 않습니다 (자동 재생성 금지).
export async function seedDemoTournament(base44) {
  const admin = base44.asServiceRole;
  const bracket = buildBracket(8);
  const firstRound = bracket.filter((m) => m.round === 1);
  firstRound.forEach((match, index) => {
    match.team_a = DEMO_TEAMS[index * 2];
    match.team_b = DEMO_TEAMS[index * 2 + 1];
    match.status = "ready";
  });

  const tournament = await admin.entities.Tournament.create({
    name: "월드컵 2026 · 배틀링고 오픈",
    description: "8팀 자동 브래킷 데모. 8강이 진행 중이며 승자는 자동으로 4강에 진출합니다.",
    size: 8,
    status: "live",
    host_email: "arena@battlelingo.kr",
    host_name: "BATTLE LINGO",
    mode: "3v3",
    format: "single",
    teams: DEMO_TEAMS,
    bracket,
    current_round: 1,
    champion: "",
  });

  const settle = (id, winner, scoreA, scoreB) => {
    const match = bracket.find((m) => m.id === id);
    match.status = "finished";
    match.winner = winner;
    match.score_a = scoreA;
    match.score_b = scoreB;
  };
  settle("R1-1", DEMO_TEAMS[0], 3240, 2810);
  settle("R1-2", DEMO_TEAMS[2], 3015, 2985);

  const semifinal = bracket.find((m) => m.id === "R2-1");
  semifinal.team_a = DEMO_TEAMS[0];
  semifinal.team_b = DEMO_TEAMS[2];
  semifinal.status = "ready";

  const liveMatches = [semifinal, bracket.find((m) => m.id === "R1-3"), bracket.find((m) => m.id === "R1-4")];
  for (const match of liveMatches) {
    Object.assign(match, await openRoom(base44, tournament, match));
  }

  const rows = [
    { team: "red", player_name: "김하늘", player_email: "red1@demo.kr", score: 1180, accuracy: 94, combo_max: 12 },
    { team: "red", player_name: "이도윤", player_email: "red2@demo.kr", score: 1020, accuracy: 88, combo_max: 9 },
    { team: "red", player_name: "박서연", player_email: "red3@demo.kr", score: 980, accuracy: 91, combo_max: 11 },
    { team: "blue", player_name: "최민준", player_email: "blue1@demo.kr", score: 1090, accuracy: 90, combo_max: 10 },
    { team: "blue", player_name: "정하린", player_email: "blue2@demo.kr", score: 1010, accuracy: 86, combo_max: 8 },
    { team: "blue", player_name: "강태오", player_email: "blue3@demo.kr", score: 870, accuracy: 82, combo_max: 7 },
  ];

  await admin.entities.MatchRoom.update(semifinal.room_id, {
    red_names: rows.filter((r) => r.team === "red").map((r) => r.player_name),
    red_emails: rows.filter((r) => r.team === "red").map((r) => r.player_email),
    blue_names: rows.filter((r) => r.team === "blue").map((r) => r.player_name),
    blue_emails: rows.filter((r) => r.team === "blue").map((r) => r.player_email),
    status: "live",
    game_type: "typing",
    round_index: 3,
  });

  await admin.entities.GameScore.bulkCreate(
    rows.map((row) => ({
      ...row,
      room_id: semifinal.room_id,
      room_code: semifinal.room_code,
      tournament_id: tournament.id,
      game_type: "typing",
      round_index: 3,
      mode: "room",
    })),
  );

  const redTotal = rows.filter((r) => r.team === "red").reduce((sum, r) => sum + r.score, 0);
  const blueTotal = rows.filter((r) => r.team === "blue").reduce((sum, r) => sum + r.score, 0);
  await admin.entities.MatchRoom.update(semifinal.room_id, { red_score: redTotal, blue_score: blueTotal });

  await admin.entities.Tournament.update(tournament.id, { bracket });
}

async function seedBroadcastConfig(base44) {
  const admin = base44.asServiceRole;
  const page = await admin.entities.BroadcastConfig.list({ limit: 1, force: true });
  if ((page.items || []).length) return page.items[0];
  const quiz = QUESTION_BANK.find((item) => item.game_type === "fill-blank");
  return admin.entities.BroadcastConfig.create({
    sponsor_text: DEFAULT_SPONSOR,
    quiz_prompt: quiz?.prompt || "다음 빈칸에 알맞은 말은?",
    quiz_choices: quiz?.choices || [],
    quiz_answer: quiz?.answer || "",
    quiz_open: true,
    quiz_reveal: false,
    quiz_streak: 0,
  });
}

export async function ensureArenaSeed(base44) {
  const admin = base44.asServiceRole;
  const total = await admin.entities.Question.count({});
  const english = await admin.entities.Question.count({ language: "en" });
  if (total === 0 || total === english) {
    await admin.entities.Question.bulkCreate(QUESTION_BANK);
  }
  await seedBroadcastConfig(base44);
  // 데모 대회·데모 방은 자동 생성하지 않습니다. 시드가 필요하면 관리자가 직접
  // seedDemoTournament()를 호출해야 하며, 페이지 로드 경로에서는 절대 실행되지 않습니다.
}

export async function ensureEnglishSeed(base44) {
  const admin = base44.asServiceRole;
  const existing = await admin.entities.Question.count({ language: "en" });
  if (existing > 0) return;
  await admin.entities.Question.bulkCreate(ENGLISH_BANK);
}

export async function ensureAnnouncementSeed(base44) {
  const admin = base44.asServiceRole;
  const existing = await admin.entities.Announcement.count({});
  if (existing > 0) return;
  const now = Date.now();
  await admin.entities.Announcement.bulkCreate(
    SEED_ANNOUNCEMENTS.map((item, index) => ({
      ...item,
      author: "BATTLE LINGO 운영팀",
      published_at: new Date(now - index * 86400000).toISOString(),
    })),
  );
}

// --------------------------------------------------------------- test bots

// 관리자 테스트 봇: 방장이 대기실에서 봇을 채운다. spectate면 방장 슬롯까지 비우고
// 전 슬롯을 봇으로 채워 방장이 관전만 한다.
export async function fillBotSeatsFor(base44, user, data) {
  if (user?.role !== "admin") throw createClientError(403, "관리자만 테스트 봇을 채울 수 있습니다.");
  const admin = base44.asServiceRole;
  const room = await admin.entities.MatchRoom.get(data.roomId);
  if (!room) throw createClientError(404, "방을 찾을 수 없습니다.");
  if (room.status === "finished") throw createClientError(400, "이미 종료된 방입니다.");
  const hostEmail = String(room.host_email || "").toLowerCase();
  if (!hostEmail || hostEmail !== String(user.email || "").toLowerCase()) {
    throw createClientError(403, "방장만 테스트 봇을 채울 수 있습니다.");
  }
  const size = Number(room.team_size) || 1;
  const spectate = data.mode === "spectate";
  const entriesOf = (emails, names) => {
    const list = [];
    (emails || []).forEach((email, index) => {
      if (spectate && String(email || "").toLowerCase() === hostEmail) return;
      list.push({ email, name: (names || [])[index] || email });
    });
    return list;
  };
  const fillSide = (entries, team) => {
    const list = [...entries];
    for (let slot = 0; slot < size; slot += 1) {
      if (list.length >= size) break;
      const bot = botIdentity(team, slot);
      if (list.some((entry) => String(entry.email || "").toLowerCase() === bot.email)) continue;
      list.push({ email: bot.email, name: bot.name });
    }
    return list.slice(0, size);
  };

  const red = fillSide(entriesOf(room.red_emails, room.red_names), "red");
  const blue = fillSide(entriesOf(room.blue_emails, room.blue_names), "blue");
  const updated = await admin.entities.MatchRoom.update(room.id, {
    red_emails: red.map((entry) => entry.email),
    red_names: red.map((entry) => entry.name),
    blue_emails: blue.map((entry) => entry.email),
    blue_names: blue.map((entry) => entry.name),
  });
  const bots = [...red.map((entry) => ({ ...entry, team: "red" })), ...blue.map((entry) => ({ ...entry, team: "blue" }))]
    .filter((entry) => isBotEmail(entry.email))
    .map((entry) => ({ email: entry.email, name: entry.name, team: entry.team, uid: String(entry.email).split("@")[0] }));
  return { room: updated, bots, mode: spectate ? "spectate" : "fill" };
}

// 봇의 라운드 점수를 기록한다. 한 라운드 한 선수 한 행(upsert)이며, 팀 총점은
// 방 전체 합계로 다시 계산하고 relay5 전원 제출이면 다음 라운드로 넘긴다.
export async function submitBotScoreFor(base44, user, data) {
  const admin = base44.asServiceRole;
  const room = await admin.entities.MatchRoom.get(data.roomId);
  if (!room) throw createClientError(404, "방을 찾을 수 없습니다.");
  // 관리자 테스트 봇이거나, 일반 유저가 만든 AI 봇 연습 방(봇이 명단에 있는 1:1 방)이면
  // 방장 화면이 직접 봇 점수를 기록할 수 있다. 봇 점수는 어차피 랭킹에서 빠진다.
  const botPractice = isBotRoom(room) && !room.tournament_id;
  if (user?.role !== "admin" && !botPractice) {
    throw createClientError(403, "관리자만 테스트 봇 점수를 기록할 수 있습니다.");
  }
  if (room.status === "finished") throw createClientError(400, "이미 종료된 방입니다.");
  const hostEmail = String(room.host_email || "").toLowerCase();
  if (!hostEmail || hostEmail !== String(user.email || "").toLowerCase()) {
    throw createClientError(403, "방장만 테스트 봇 점수를 기록할 수 있습니다.");
  }
  const email = String(data.botEmail || data.playerEmail || "").trim().toLowerCase();
  const redEmails = (room.red_emails || []).map((value) => String(value || "").toLowerCase());
  const blueEmails = (room.blue_emails || []).map((value) => String(value || "").toLowerCase());
  const onRed = redEmails.includes(email);
  const onBlue = blueEmails.includes(email);
  if (!isBotEmail(email) || (!onRed && !onBlue)) {
    throw createClientError(403, "이 방의 테스트 봇만 점수를 제출할 수 있습니다.");
  }
  const team = onRed ? "red" : "blue";
  const roundIndex = data.roundIndex || room.round_index || 1;
  const elapsedMs = Math.max(0, Math.round(Number(data.elapsedMs) || 0));
  const teamEmails = onRed ? redEmails : blueEmails;
  const teamNames = (onRed ? room.red_names : room.blue_names) || [];
  const nameIndex = teamEmails.indexOf(email);
  const playerName = teamNames[nameIndex] || data.botName || email;

  const patch = {
    room_code: room.code,
    tournament_id: room.tournament_id || "",
    player_name: playerName,
    team,
    game_type: data.gameType,
    accuracy: Math.round(Number(data.accuracy) || 0),
    combo_max: Math.round(Number(data.combo) || 0),
    elapsed_ms: elapsedMs,
    language: room.language === "en" ? "en" : "ko",
    difficulty: ["beginner", "intermediate", "advanced"].includes(room.difficulty) ? room.difficulty : "intermediate",
    mode: "room",
  };
  const nextScore = Math.round(Number(data.score) || 0);

  // 같은 (방, 봇, 라운드) 행이 있으면 점수만 최댓값으로 올린다.
  const existingPage = await admin.entities.GameScore.filter(
    { room_id: room.id, player_email: email, round_index: roundIndex },
    { limit: 1, force: true },
  );
  const existing = existingPage.items?.[0] || null;
  if (existing) {
    await admin.entities.GameScore.update(existing.id, {
      ...patch,
      score: Math.max(Number(existing.score) || 0, nextScore),
    });
  } else {
    await admin.entities.GameScore.create({
      ...patch,
      room_id: room.id,
      player_email: email,
      round_index: roundIndex,
      score: nextScore,
    });
  }

  const allPage = await admin.entities.GameScore.filter({ room_id: room.id }, { limit: 500, force: true });
  const allRows = allPage.items || [];
  const red = Math.round(
    allRows.filter((row) => row.team === "red").reduce((sum, row) => sum + (Number(row.score) || 0), 0),
  );
  const blue = Math.round(
    allRows.filter((row) => row.team === "blue").reduce((sum, row) => sum + (Number(row.score) || 0), 0),
  );
  const roster = [...(room.red_emails || []), ...(room.blue_emails || [])].filter(Boolean);
  const submittedPage = await admin.entities.GameScore.filter({ room_id: room.id, round_index: roundIndex }, { limit: 200, force: true });
  const submittedPlayers = new Set((submittedPage.items || []).map((row) => row.player_email)).size;
  const expectedPlayers = roster.length;
  const roundComplete = expectedPlayers > 0 && submittedPlayers >= expectedPlayers;
  // 대회 릴레이(무대기 직진 + 60초 마감)는 봇 경기도 사람 경기와 같은 규칙을 쓴다.
  const raceMode = Boolean(room.tournament_id) && room.format === "relay5";
  const totalRounds = Math.max(1, relayGamesOf(room).length || 5);
  const sideDone = (emails) => {
    const list = (emails || []).filter(Boolean);
    if (!list.length) return false;
    return list.every((member) => {
      const done = new Set(
        allRows
          .filter((row) => String(row.player_email || "").toLowerCase() === String(member).toLowerCase())
          .map((row) => Number(row.round_index) || 1),
      );
      for (let index = 1; index <= totalRounds; index += 1) if (!done.has(index)) return false;
      return true;
    });
  };
  const redDone = raceMode ? sideDone(room.red_emails) : false;
  const blueDone = raceMode ? sideDone(room.blue_emails) : false;
  const advanceRelay = !raceMode && room.format === "relay5" && roundComplete && roundIndex < totalRounds;
  const patchRoom = {
    red_score: red,
    blue_score: blue,
    round_index: advanceRelay ? roundIndex + 1 : Math.max(room.round_index || 1, roundIndex),
  };
  if (raceMode && room.status !== "finished") {
    if ((redDone || blueDone) && !room.finish_deadline_at) {
      patchRoom.finish_deadline_at = serverNow() + RELAY_FINISH_GRACE_MS;
      patchRoom.finish_forced_by = redDone && blueDone ? "both" : redDone ? "red" : "blue";
    }
    if (redDone && blueDone) patchRoom.finish_deadline_at = serverNow();
  }
  const botRoomUpdated = await admin.entities.MatchRoom.updateIf(
    room.id,
    (current) => Boolean(current) && String(current.status || "") !== "finished",
    (current) => {
      const existingDeadline = Number(current?.finish_deadline_at) || 0;
      const deadline =
        raceMode && redDone && blueDone
          ? serverNow()
          : existingDeadline || Number(room.finish_deadline_at) || Number(patchRoom.finish_deadline_at) || 0;
      return {
        red_score: red,
        blue_score: blue,
        round_index: Math.max(Number(current?.round_index) || 1, advanceRelay ? roundIndex + 1 : roundIndex),
        finish_deadline_at: deadline,
        ...(patchRoom.finish_forced_by && !current?.finish_forced_by ? { finish_forced_by: patchRoom.finish_forced_by } : {}),
      };
    },
  );
  const updated = botRoomUpdated?.applied ? botRoomUpdated.current : await admin.entities.MatchRoom.get(room.id);

  // 봇이 마지막 제출자여도 마지막 라운드 전원 제출이면 자동 종료.
  let autoFinished = false;
  let decision = null;
  let finalRoom = updated;
  const bothDone = raceMode ? redDone && blueDone : roundComplete && isFinalRound(room, roundIndex);
  if (bothDone && room.status !== "finished" && updated.status !== "finished") {
    const elapsed = elapsedByTeam(allRows, room);
    const finalized = await finalizeRoomWithRetry(base44, room, {
      redScore: red,
      blueScore: blue,
      redElapsedMs: elapsed.red,
      blueElapsedMs: elapsed.blue,
    });
    finalRoom = finalized.room;
    decision = finalized.decision;
    autoFinished = true;
  }
  return { room: finalRoom, red, blue, roundComplete, expectedPlayers, submittedPlayers, autoFinished, decision };
}

export async function clearBotSeatsFor(base44, user, data) {
  if (user?.role !== "admin") throw createClientError(403, "관리자만 테스트 봇을 내보낼 수 있습니다.");
  const admin = base44.asServiceRole;
  const room = await admin.entities.MatchRoom.get(data.roomId);
  if (!room) throw createClientError(404, "방을 찾을 수 없습니다.");
  if (String(room.host_email || "").toLowerCase() !== String(user.email || "").toLowerCase()) {
    throw createClientError(403, "방장만 테스트 봇을 내보낼 수 있습니다.");
  }
  const keep = (emails, names) => {
    const outEmails = [];
    const outNames = [];
    (emails || []).forEach((email, index) => {
      if (isBotEmail(email)) return;
      outEmails.push(email);
      outNames.push((names || [])[index] || email);
    });
    return { emails: outEmails, names: outNames };
  };
  const red = keep(room.red_emails, room.red_names);
  const blue = keep(room.blue_emails, room.blue_names);
  await admin.entities.MatchRoom.update(room.id, {
    red_emails: red.emails, red_names: red.names,
    blue_emails: blue.emails, blue_names: blue.names,
  });
  const scorePage = await admin.entities.GameScore.filter({ room_id: room.id }, { limit: 200, force: true });
  const botRows = (scorePage.items || []).filter((row) => isBotEmail(row.player_email));
  for (const row of botRows) await admin.entities.GameScore.delete(row.id).catch(() => null);
  const allPage = await admin.entities.GameScore.filter({ room_id: room.id }, { limit: 500, force: true });
  const allRows = allPage.items || [];
  const redTotal = Math.round(
    allRows.filter((row) => row.team === "red").reduce((sum, row) => sum + (Number(row.score) || 0), 0),
  );
  const blueTotal = Math.round(
    allRows.filter((row) => row.team === "blue").reduce((sum, row) => sum + (Number(row.score) || 0), 0),
  );
  const updated = await admin.entities.MatchRoom.update(room.id, {
    red_score: redTotal,
    blue_score: blueTotal,
  });
  return { room: updated, removed: botRows.length };
}

// 오래된 오픈 방(로비 신호가 끊긴 유령 방)을 DB에서 정리한다.
const STALE_ROOM_MS = 10 * 60 * 1000;
const STALE_OPEN_STATUSES = ["waiting", "countdown", "live"];

export async function reapStaleRoomFor(base44, user, data) {
  const admin = base44.asServiceRole;
  const room = await admin.entities.MatchRoom.get(data.roomId).catch(() => null);
  if (!room) return { deleted: false };
  if (room.tournament_id) return { deleted: false };
  if (!STALE_OPEN_STATUSES.includes(String(room.status || "").trim().toLowerCase())) return { deleted: false };
  const created = Date.parse(room.created_date || "");
  if (!Number.isFinite(created) || serverNow() - created < STALE_ROOM_MS) return { deleted: false };
  const isHost = String(room.host_email || "").toLowerCase() === String(user?.email || "").toLowerCase();
  if (!isHost && user?.role !== "admin") return { deleted: false };
  const scorePage = await admin.entities.GameScore.filter({ room_id: room.id }, { limit: 1, force: true });
  if ((scorePage.items || []).length > 0) return { deleted: false };
  await admin.entities.MatchRoom.delete(room.id);
  return { deleted: true, code: room.code };
}