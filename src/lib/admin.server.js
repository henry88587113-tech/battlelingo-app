import { GAME_TYPES, normalizeKo } from "@/lib/gameUtils";
import { levelOf } from "@/lib/categories";
import { purgeTournamentFor } from "@/lib/tournament.server";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function newCode() {
  let out = "";
  for (let i = 0; i < 6; i += 1) out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  return out;
}

async function uniqueCode(admin) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = newCode();
    const taken = await admin.entities.MatchRoom.count({ code });
    if (!taken) return code;
  }
  return newCode();
}

async function clearRoomScores(admin, roomId) {
  await admin.entities.GameScore.deleteMany({ room_id: roomId });
}

async function reopenBracketMatch(admin, tournamentId, matchId) {
  if (!tournamentId || !matchId) return;
  const tournament = await admin.entities.Tournament.get(tournamentId);
  const bracket = (tournament.bracket || []).map((m) => ({ ...m }));
  const match = bracket.find((m) => m.id === matchId);
  if (!match) return;
  match.status = "live";
  match.winner = "";
  if (match.next_match_id) {
    const next = bracket.find((m) => m.id === match.next_match_id);
    if (next && next.status !== "finished" && next.status !== "live") {
      if (match.next_slot === "a") next.team_a = "";
      else next.team_b = "";
      next.status = "pending";
      next.room_id = "";
      next.room_code = "";
    }
  }
  await admin.entities.Tournament.update(tournament.id, { bracket, status: "live", champion: "" });
}

// 관리자 [삭제] 버튼 — 2026-12-26 B4: 예전에는 MatchRoom·Tournament 만 지워 BracketMatch·
// TournamentStage·TournamentEntry·GameScore·AuditLog·자동 공지·TeamRegistration 이 잔존했다.
// 이제 대회 완전 삭제(purgeTournamentFor)와 같은 경로를 쓴다(하위 데이터 전부 + 자동 공지).
export async function deleteTournamentFor(base44, tournamentId, actor = { email: "system" }) {
  return purgeTournamentFor(base44, actor, tournamentId);
}

export async function resetTournamentFor(base44, tournamentId) {
  const admin = base44.asServiceRole;
  const tournament = await admin.entities.Tournament.get(tournamentId);
  await admin.entities.MatchRoom.deleteMany({ tournament_id: tournamentId });
  const bracket = (tournament.bracket || []).map((match) => ({
    ...match,
    team_a: match.round === 1 ? match.team_a : "",
    team_b: match.round === 1 ? match.team_b : "",
    score_a: 0,
    score_b: 0,
    winner: "",
    status: "pending",
    room_id: "",
    room_code: "",
  }));
  return admin.entities.Tournament.update(tournamentId, {
    bracket,
    status: "draft",
    current_round: 0,
    champion: "",
  });
}

export async function rematchRoomFor(base44, roomId) {
  const admin = base44.asServiceRole;
  const room = await admin.entities.MatchRoom.get(roomId);
  await clearRoomScores(admin, roomId);
  await reopenBracketMatch(admin, room.tournament_id, room.bracket_match_id);
  return admin.entities.MatchRoom.update(roomId, {
    red_score: 0,
    blue_score: 0,
    round_index: 1,
    winner: "",
    tiebreak: false,
    status: (room.red_emails || []).length && (room.blue_emails || []).length ? "live" : "waiting",
  });
}

export async function forceDrawFor(base44, roomId) {
  const admin = base44.asServiceRole;
  const room = await admin.entities.MatchRoom.get(roomId);
  await admin.entities.MatchRoom.update(roomId, { winner: "draw", status: "finished" });

  const code = await uniqueCode(admin);
  const tiebreak = await admin.entities.MatchRoom.create({
    code,
    title: `${room.title || room.code} · 무승부 타이브레이커`,
    mode: room.mode,
    format: room.format === "relay5" ? "single" : room.format,
    difficulty: room.difficulty || "intermediate",
    questions_per_game: Number(room.questions_per_game) || 0,
    status: "live",
    host_email: room.host_email,
    host_name: room.host_name,
    team_size: room.team_size,
    red_label: room.red_label,
    blue_label: room.blue_label,
    red_names: room.red_names || [],
    red_emails: room.red_emails || [],
    blue_names: room.blue_names || [],
    blue_emails: room.blue_emails || [],
    red_score: 0,
    blue_score: 0,
    round_index: 1,
    game_type: room.game_type || "typing",
    relay_games: room.relay_games || [],
    tiebreak: true,
    tournament_id: room.tournament_id || "",
    bracket_match_id: room.bracket_match_id || "",
    round_label: room.round_label || "",
  });

  if (room.tournament_id && room.bracket_match_id) {
    const tournament = await admin.entities.Tournament.get(room.tournament_id);
    const bracket = (tournament.bracket || []).map((m) =>
      m.id === room.bracket_match_id
        ? { ...m, room_id: tiebreak.id, room_code: tiebreak.code, status: "live", winner: "" }
        : m,
    );
    await admin.entities.Tournament.update(tournament.id, { bracket });
  }
  return tiebreak;
}

export async function getBroadcastConfigFor(base44) {
  const admin = base44.asServiceRole;
  const page = await admin.entities.BroadcastConfig.list({ limit: 1 });
  return page.items?.[0] || null;
}

export async function saveBroadcastConfigFor(base44, patch) {
  const admin = base44.asServiceRole;
  const page = await admin.entities.BroadcastConfig.list({ limit: 1 });
  const current = page.items?.[0];
  if (!current) return admin.entities.BroadcastConfig.create({ sponsor_text: patch.sponsor_text || "", ...patch });
  return admin.entities.BroadcastConfig.update(current.id, patch);
}

function normalizeQuestion(row) {
  const gameType = String(row.game_type || row.game || "").trim();
  if (!GAME_TYPES.includes(gameType)) {
    throw new Error(`알 수 없는 게임 종류입니다: ${gameType || "(비어 있음)"}`);
  }
  const prompt = String(row.prompt || "").trim();
  const answer = String(row.answer || "").trim();
  if (!prompt || !answer) throw new Error("prompt와 answer는 필수입니다.");

  const toList = (value) => {
    if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
    if (typeof value === "string" && value.trim()) return value.split("|").map((item) => item.trim()).filter(Boolean);
    return [];
  };

  const difficulty = ["beginner", "intermediate", "advanced"].includes(row.difficulty)
    ? row.difficulty
    : "beginner";

  // Exactly one correct option: the answer string must match one choice (or one
  // image card) and nothing else.
  const choices = toList(row.choices);
  const cards = Array.isArray(row.cards) ? row.cards : [];
  const options = choices.length ? choices : cards.map((card) => String(card?.label || ""));
  if (options.length) {
    const hits = options.filter((option) => normalizeKo(option) === normalizeKo(answer)).length;
    if (hits !== 1) throw new Error("객관식 문항은 정답이 정확히 1개여야 합니다.");
  }

  return {
    game_type: gameType,
    language: row.language === "en" ? "en" : "ko",
    prompt,
    prompt_en: String(row.prompt_en || row.hint || "").trim(),
    answer,
    choices,
    tokens: toList(row.tokens),
    cards,
    image: String(row.image || "").trim(),
    explanation: String(row.explanation || "").trim(),
    hint: String(row.hint || "").trim(),
    topic: String(row.topic || "").trim(),
    difficulty,
    level: row.level === "topik1" || row.level === "topik2" ? row.level : levelOf(difficulty),
    points: Number(row.points) || 100,
  };
}

export async function saveQuestionFor(base44, data) {
  const admin = base44.asServiceRole;
  const record = normalizeQuestion(data);
  if (data.id) return admin.entities.Question.update(data.id, record);
  return admin.entities.Question.create(record);
}

export async function deleteQuestionFor(base44, id) {
  const admin = base44.asServiceRole;
  await admin.entities.Question.delete(id);
  return { deleted: true };
}

export async function recordViewerAnswerFor(base44, user, input) {
  const admin = base44.asServiceRole;
  const page = await admin.entities.BroadcastConfig.list({ limit: 1 });
  const config = page.items?.[0];
  if (!config) throw Object.assign(new Error("관전자 퀴즈가 아직 준비되지 않았습니다."), { status: 400 });
  if (config.quiz_open === false) throw Object.assign(new Error("응답이 마감되었습니다."), { status: 400 });
  const choices = config.quiz_choices || [];
  if (!choices.includes(input.choice)) {
    throw Object.assign(new Error("보기에 없는 답입니다."), { status: 400 });
  }

  const correct = Boolean(config.quiz_answer) && input.choice === config.quiz_answer;
  const rows = (config.quiz_responses || []).filter((row) => row.email !== user.email);
  rows.push({ email: user.email, team: input.team, choice: input.choice, correct });
  const trimmed = rows.slice(-500);
  await admin.entities.BroadcastConfig.update(config.id, { quiz_responses: trimmed });
  return { correct, answer: config.quiz_answer || "", responses: trimmed.length };
}

export async function resetViewerResponsesFor(base44) {
  const admin = base44.asServiceRole;
  const page = await admin.entities.BroadcastConfig.list({ limit: 1 });
  const config = page.items?.[0];
  if (!config) return { cleared: 0 };
  const cleared = (config.quiz_responses || []).length;
  await admin.entities.BroadcastConfig.update(config.id, { quiz_responses: [] });
  return { cleared };
}

export async function importQuestionsFor(base44, rows) {
  const admin = base44.asServiceRole;
  if (!Array.isArray(rows) || !rows.length) throw new Error("가져올 문제가 없습니다.");
  const records = rows.map((row) => normalizeQuestion(row));
  const created = await admin.entities.Question.bulkCreate(records);
  return { created: Array.isArray(created) ? created.length : records.length };
}