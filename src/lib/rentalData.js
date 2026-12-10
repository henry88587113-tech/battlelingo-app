// 🏫 대회 대여 데이터 계층 — 신청·승인·개최자 프로필·대여 대회·팀·대진·경기 방.
// 공식 대회 데이터(Tournament scope: official)와 섞이지 않도록 모든 조회에 scope/rental_id 를 건다.
import { base44 } from "@/api/base44Client";
import { publishRoom } from "@/lib/rtdbArena";
import { createRoom, finishRoom } from "@/lib/server-fns";
import {
  RENTAL_SCOPE,
  createBracket,
  makeInviteCode,
  normalizeInviteCode,
  planOf,
  syncBracket,
  teamCapOf,
} from "@/lib/rental";

const lower = (value) => String(value || "").trim().toLowerCase();
// localClient 는 옵션 객체(sort/limit)를 주면 페이지({items})를, 문자열 정렬만 주면 배열을 돌려준다.
const itemsOf = (result) => (Array.isArray(result) ? result : result?.items || []);

/* ── 신청서 ───────────────────────────────────────────────── */

export async function listRentalApplications({ status = "" } = {}) {
  const rows = itemsOf(await base44.entities.RentalApplication.list({ sort: "-created_date", limit: 200 }));
  return rows.filter((row) => !status || row.status === status);
}

export async function submitRentalApplication(input) {
  const record = {
    org_name: String(input.orgName || "").trim(),
    org_type: input.orgType || "school",
    contact_name: String(input.contactName || "").trim(),
    email: lower(input.email),
    phone: String(input.phone || "").trim(),
    plan: input.plan || "single",
    tax_invoice: Boolean(input.taxInvoice),
    memo: String(input.memo || "").trim(),
    status: "pending",
    user_email: lower(input.userEmail || input.email),
  };
  if (!record.org_name) throw new Error("기관명을 입력해 주세요.");
  if (!record.contact_name) throw new Error("담당자 이름을 입력해 주세요.");
  if (!record.email.includes("@")) throw new Error("이메일 주소를 확인해 주세요.");
  if (record.phone.replace(/\D/g, "").length < 8) throw new Error("연락처를 확인해 주세요.");
  return base44.entities.RentalApplication.create(record);
}

export async function decideRentalApplication(application, decision, actor) {
  if (!application?.id) throw new Error("신청서를 찾을 수 없습니다.");
  if (decision === "approved") {
    const profile = await upsertOrganizerProfile({
      user_email: lower(application.user_email || application.email),
      org_name: application.org_name,
      plan: application.plan,
      application_id: application.id,
      approved_by: lower(actor?.email),
    });
    await base44.entities.RentalApplication.update(application.id, {
      status: "approved",
      decided_at: new Date().toISOString(),
      decided_by: lower(actor?.email),
    });
    return profile;
  }
  await base44.entities.RentalApplication.update(application.id, {
    status: "rejected",
    decided_at: new Date().toISOString(),
    decided_by: lower(actor?.email),
  });
  return null;
}

/* ── 개최자(기관) 프로필 ───────────────────────────────────── */

export async function organizerProfileFor(email) {
  const target = lower(email);
  if (!target) return null;
  const rows = itemsOf(await base44.entities.OrganizerProfile.filter({ user_email: target }, { limit: 5 }));
  return rows[0] || null;
}

export async function listOrganizerProfiles() {
  return itemsOf(await base44.entities.OrganizerProfile.list({ sort: "-created_date", limit: 200 }));
}

export async function upsertOrganizerProfile(input) {
  const email = lower(input.user_email);
  if (!email) throw new Error("개최자 이메일이 없습니다.");
  const plan = planOf(input.plan);
  const existing = await organizerProfileFor(email);
  const patch = {
    user_email: email,
    org_name: String(input.org_name || existing?.org_name || "").trim(),
    plan: plan.id,
    max_teams: Number(input.max_teams) || teamCapOf(plan.id),
    tournaments_left: input.tournaments_left !== undefined ? input.tournaments_left : plan.tournaments,
    status: "active",
    application_id: input.application_id || existing?.application_id || "",
    approved_by: input.approved_by || existing?.approved_by || "",
    approved_at: existing?.approved_at || new Date().toISOString(),
  };
  if (existing) return base44.entities.OrganizerProfile.update(existing.id, patch);
  return base44.entities.OrganizerProfile.create(patch);
}

// 로그인 회원의 1회 무료 체험 즉시 시작. 이미 프로필이 있으면 그대로 돌려준다.
export async function startFreeTrial(user, orgName = "") {
  if (!user?.email) throw new Error("로그인 후 무료 체험을 시작할 수 있습니다.");
  const existing = await organizerProfileFor(user.email);
  if (existing) return existing;
  return upsertOrganizerProfile({
    user_email: user.email,
    org_name: orgName || user.full_name || user.email.split("@")[0],
    plan: "trial",
    tournaments_left: 1,
    approved_by: "self-trial",
  });
}

export async function adjustOrganizerProfile(profile, patch) {
  if (!profile?.id) throw new Error("프로필을 찾을 수 없습니다.");
  return base44.entities.OrganizerProfile.update(profile.id, patch);
}

/* ── 대여 대회 ─────────────────────────────────────────────── */

async function uniqueInviteCode() {
  const rows = itemsOf(await base44.entities.Tournament.list({ sort: "-created_date", limit: 300 }));
  const used = new Set(rows.map((row) => normalizeInviteCode(row.invite_code)).filter(Boolean));
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const code = makeInviteCode(6);
    if (!used.has(code)) return code;
  }
  return makeInviteCode(8);
}

export async function createRentalTournament(user, profile, input) {
  if (!user?.email) throw new Error("로그인 후 대회를 만들 수 있습니다.");
  const isAdmin = user.role === "admin";
  if (!isAdmin && !profile) throw new Error("대회 대여 승인 후 스튜디오를 사용할 수 있습니다.");
  if (!isAdmin && profile.status && profile.status !== "active") throw new Error("개최자 승인이 필요합니다.");
  if (!isAdmin && typeof profile.tournaments_left === "number" && profile.tournaments_left <= 0) {
    throw new Error("남은 대회 횟수가 없습니다. 대여 관리에서 플랜을 확인해 주세요.");
  }

  const plan = planOf(isAdmin ? "pro" : profile.plan);
  const cap = Math.min(Number(profile?.max_teams) || teamCapOf(plan.id), teamCapOf(plan.id));
  const teamSize = input.teamMode === "3v3" ? 3 : 1;
  const teamCap = Math.max(2, Math.min(cap, Number(input.teamCap) || cap));
  const customQuestions = Array.isArray(input.customQuestions) ? input.customQuestions : [];
  const questionSource = input.questionSource === "custom" ? "custom" : "bank";

  if (questionSource === "custom" && customQuestions.length < 4) {
    throw new Error("내 문제는 4문항 이상 등록해야 대회를 열 수 있습니다.");
  }

  const invite_code = await uniqueInviteCode();
  const relayGames =
    Array.isArray(input.relayGames) && input.relayGames.length
      ? input.relayGames.slice(0, 8)
      : ["typing", "sentence-order", "fill-blank", "listening-dictation", "tikkitaka"];

  const record = await base44.entities.Tournament.create({
    name: String(input.name || "").trim(),
    description: String(input.description || "").trim(),
    scope: RENTAL_SCOPE,
    pipeline: "rental",
    organizer_id: user.id,
    organizer_email: lower(user.email),
    organizer_name: String(input.orgName || profile?.org_name || user.full_name || "").trim(),
    invite_code,
    branding: {
      org_name: String(input.orgName || profile?.org_name || "").trim(),
      logo: String(input.logo || ""),
      color: String(input.color || "#22d3ee"),
    },
    question_source: questionSource,
    custom_questions: questionSource === "custom" ? customQuestions : [],
    plan: plan.id,
    team_cap: teamCap,
    team_size: teamSize,
    mode: teamSize === 3 ? "3v3" : "1v1",
    language: input.language === "en" ? "en" : "ko",
    format: input.format === "single" ? "single" : "relay5",
    relay_games: relayGames,
    questions_per_game: input.format === "single" ? 10 : 5,
    starts_at: input.startsAt || "",
    status: "draft",
    rental_status: "open",
    host_email: lower(user.email),
    host_name: String(input.orgName || profile?.org_name || "").trim(),
    team_rosters: [],
    champion: "",
  });

  if (!isAdmin && profile?.id && typeof profile.tournaments_left === "number") {
    await base44.entities.OrganizerProfile.update(profile.id, {
      tournaments_left: Math.max(0, profile.tournaments_left - 1),
    });
  }
  return record;
}

export async function listRentalTournaments({ organizerEmail = "", all = false } = {}) {
  const rows = itemsOf(await base44.entities.Tournament.filter({ scope: RENTAL_SCOPE }, { sort: "-created_date", limit: 200 }));
  const list = rows;
  if (all) return list;
  const target = lower(organizerEmail);
  return list.filter((row) => lower(row.organizer_email) === target);
}

export async function getRentalTournament(id) {
  return base44.entities.Tournament.get(id);
}

export async function updateRentalTournament(tournament, patch) {
  return base44.entities.Tournament.update(tournament.id, patch);
}

export async function findByInviteCode(code) {
  const normalized = normalizeInviteCode(code);
  if (!normalized) return null;
  const rows = itemsOf(await base44.entities.Tournament.filter({ invite_code: normalized }, { limit: 5 }));
  const found = rows.find((row) => row.scope === RENTAL_SCOPE) || null;
  return found;
}

/* ── 참가 팀 ─────────────────────────────────────────────── */

export async function listRentalTeams(tournamentId) {
  return itemsOf(await base44.entities.RentalTeam.filter({ tournament_id: tournamentId }, { sort: "created_date", limit: 200 }));
}

export async function joinRentalTeam(tournament, user, { teamName, players = [] }) {
  if (!tournament?.id) throw new Error("대회를 찾을 수 없습니다.");
  if (!user?.email) throw new Error("로그인 후 팀을 등록할 수 있습니다.");
  if (["finished", "closed"].includes(tournament.rental_status) || tournament.status === "finished") {
    throw new Error("이미 참가 접수가 끝난 대회입니다.");
  }
  const name = String(teamName || "").trim();
  if (name.length < 2) throw new Error("팀 이름을 2자 이상 입력해 주세요.");
  if (name.length > 24) throw new Error("팀 이름은 24자까지 가능합니다.");
  const list = await listRentalTeams(tournament.id);
  const cap = Number(tournament.team_cap) || teamCapOf(tournament.plan);
  if (list.length >= cap) throw new Error(`정원(${cap}팀)이 모두 찼습니다.`);
  if (list.some((row) => lower(row.name) === lower(name))) throw new Error("같은 이름의 팀이 이미 있습니다.");
  // 한 계정(담당 교사·강사)이 여러 팀을 대신 등록할 수 있다. 한도만 둔다.
  const mine = list.filter((row) => lower(row.captain_email) === lower(user.email));
  if (mine.length >= Math.min(8, Math.max(2, cap - 1))) {
    throw new Error("이 계정으로 등록할 수 있는 팀 수를 넘었습니다.");
  }

  const size = Number(tournament.team_size) || 1;
  const cleanPlayers = (Array.isArray(players) ? players : [])
    .map((value) => String(value || "").trim())
    .filter(Boolean)
    .slice(0, size);
  if (!cleanPlayers.length) cleanPlayers.push(user.full_name || user.email.split("@")[0]);
  if (cleanPlayers.length > size) throw new Error(`이 대회는 ${size}명 팀입니다.`);
  const roster = cleanPlayers.map((player) => ({ name: player, email: "" }));

  return base44.entities.RentalTeam.create({
    tournament_id: tournament.id,
    name,
    players: roster,
    captain_email: lower(user.email),
    captain_name: cleanPlayers[0],
    status: "joined",
  });
}

export async function removeRentalTeam(team) {
  if (!team?.id) return null;
  return base44.entities.RentalTeam.delete(team.id);
}

/* ── 대진표 ───────────────────────────────────────────────── */

export async function listRentalMatches(tournamentId) {
  const rows = itemsOf(await base44.entities.RentalMatch.filter({ tournament_id: tournamentId }, { limit: 200 }));
  return rows.sort(
    (a, b) => (a.round_index || 0) - (b.round_index || 0) || (a.slot || 0) - (b.slot || 0),
  );
}

export async function startRentalTournament(tournament, teams) {
  if (!tournament?.id) throw new Error("대회를 찾을 수 없습니다.");
  if ((teams || []).length < 2) throw new Error("팀이 2팀 이상 모여야 대회를 시작할 수 있습니다.");
  const existing = await listRentalMatches(tournament.id);
  if (existing.length) {
    for (const row of existing) await base44.entities.RentalMatch.delete(row.id);
  }
  const bracket = createBracket(
    (teams || []).map((team) => ({ id: team.id, name: team.name })),
  );
  const created = [];
  for (const match of bracket) {
    created.push(
      await base44.entities.RentalMatch.create({
        tournament_id: tournament.id,
        ...match,
      }),
    );
  }
  await base44.entities.Tournament.update(tournament.id, {
    status: "live",
    rental_status: "closed",
    started_at: new Date().toISOString(),
  });
  return created;
}

export async function saveRentalMatch(match, patch) {
  if (!match?.id) throw new Error("경기를 찾을 수 없습니다.");
  return base44.entities.RentalMatch.update(match.id, patch);
}

export async function saveRentalMatches(rows) {
  const out = [];
  for (const row of rows || []) {
    if (!row?.id) continue;
    out.push(await base44.entities.RentalMatch.update(row.id, { ...row, id: undefined }));
  }
  return out;
}

// 다음 라운드로 승자를 올리고 부전승을 정리한 뒤, 달라진 경기만 저장한다.
export async function advanceBracket(matches) {
  const next = syncBracket(matches || []);
  const before = new Map((matches || []).map((row) => [row.id, row]));
  const changed = next.filter((row) => {
    const old = before.get(row.id);
    if (!old) return false;
    return (
      old.team_a_id !== row.team_a_id ||
      old.team_b_id !== row.team_b_id ||
      old.winner_team_id !== row.winner_team_id ||
      old.status !== row.status
    );
  });
  await saveRentalMatches(changed);
  return next;
}

export function nextPendingMatch(matches, roundIndex) {
  return (matches || []).find(
    (row) => row.round_index === roundIndex && row.status === "pending" && row.team_a_id && row.team_b_id,
  );
}

/* ── 경기 방 열기 ────────────────────────────────────────── */

export async function openRentalMatchRoom(tournament, match) {
  if (!tournament?.id || !match?.id) throw new Error("대회·경기 정보가 없습니다.");
  if (match.room_code) {
    const found = itemsOf(await base44.entities.MatchRoom.filter({ code: match.room_code }, { limit: 1 }));
    if (found[0]) return found[0];
  }
  if (!match.team_a_id || !match.team_b_id) throw new Error("두 팀이 모두 정해진 경기만 방을 열 수 있습니다.");

  const isCustom = tournament.question_source === "custom";
  const format = tournament.format === "single" ? "single" : "relay5";
  const gameId =
    format === "single" ? (isCustom ? "topik" : (tournament.relay_games || ["typing"])[0] || "typing") : undefined;

  const room = await createRoom({
    data: {
      title: `${tournament.name} · ${match.round_label}`,
      mode: tournament.mode === "3v3" ? "3v3" : "1v1",
      format,
      difficulty: "all",
      questionsPerGame: Number(tournament.questions_per_game) || (format === "single" ? 10 : 5),
      language: tournament.language === "en" ? "en" : "ko",
      gameId,
      relayGames: format === "relay5" ? tournament.relay_games || [] : [],
    },
  });

  const branding = tournament.branding || {};
  const updated = await base44.entities.MatchRoom.update(room.id, {
    tournament_id: tournament.id,
    rental_id: tournament.id,
    rental_org: branding.org_name || tournament.organizer_name || "",
    rental_logo: branding.logo || "",
    rental_color: branding.color || "#22d3ee",
    round_label: match.round_label,
    red_label: match.team_a_name || "RED",
    blue_label: match.team_b_name || "BLUE",
    red_emails: [],
    red_names: [],
    blue_emails: [],
    blue_names: [],
    red_score: 0,
    blue_score: 0,
  });
  await publishRoom(updated);
  await saveRentalMatch(match, {
    room_code: updated.code,
    room_id: updated.id,
    status: "live",
  });
  return updated;
}

// 경기 방이 끝났으면 점수·승자를 대진표에 기록한다. 열린 방이 없으면 그대로.
export async function pullRentalResults(tournament, matches) {
  const rows = (matches || []).map((row) => ({ ...row }));
  let changed = false;
  for (const match of rows) {
    if (!match.room_code || match.status === "done") continue;
    const found = itemsOf(await base44.entities.MatchRoom.filter({ code: match.room_code }, { limit: 1 }));
    const room = found[0];
    if (!room) continue;
    if (room.status !== "finished") {
      if (match.status !== "live") {
        match.status = "live";
        await saveRentalMatch(match, { status: "live" });
        changed = true;
      }
      continue;
    }
    const scoreA = Number(room.red_score) || 0;
    const scoreB = Number(room.blue_score) || 0;
    const declared = String(room.winner || "");
    let winner = "";
    if (declared === "red") winner = match.team_a_id;
    else if (declared === "blue") winner = match.team_b_id;
    else if (scoreA !== scoreB) winner = scoreA > scoreB ? match.team_a_id : match.team_b_id;
    if (!winner) continue;
    match.score_a = scoreA;
    match.score_b = scoreB;
    match.winner_team_id = winner;
    match.status = "done";
    await saveRentalMatch(match, {
      score_a: scoreA,
      score_b: scoreB,
      winner_team_id: winner,
      status: "done",
      finished_at: new Date().toISOString(),
    });
    changed = true;
  }
  const synced = changed ? await advanceBracket(rows) : rows;
  return synced;
}

// 개최자가 스튜디오에서 경기 방 점수를 그대로 확정한다(참가자가 방을 닫아도 결과가 남는다).
export async function finalizeRentalMatch(tournament, match) {
  const found = itemsOf(await base44.entities.MatchRoom.filter({ code: match.room_code }, { limit: 1 }));
  const room = found[0];
  if (!room) throw new Error("경기 방을 찾을 수 없습니다.");
  const redScore = Number(room.red_score) || 0;
  const blueScore = Number(room.blue_score) || 0;
  const winner = redScore === blueScore ? undefined : redScore > blueScore ? "red" : "blue";
  await finishRoom({ data: { roomId: room.id, redScore, blueScore, winner } });
  return pullRentalResults(tournament, [match]);
}

export async function setRentalMatchWinner(match, winnerId, matches) {
  const patch = {
    winner_team_id: winnerId,
    status: "done",
    finished_at: new Date().toISOString(),
  };
  // 방이 남아 있으면 실제 점수도 함께 남긴다(리포트·중계에 0:0 대신 실점수).
  if (match.room_code) {
    const found = itemsOf(await base44.entities.MatchRoom.filter({ code: match.room_code }, { limit: 1 }).catch(() => null));
    const room = found[0];
    if (room) {
      patch.score_a = Number(room.red_score) || 0;
      patch.score_b = Number(room.blue_score) || 0;
      // 방이 아직 열려 있으면 개최자가 고른 승자로 방도 함께 확정해 둔다.
      if (room.status !== "finished") {
        await finishRoom({
          data: {
            roomId: room.id,
            winner: winnerId === match.team_a_id ? "red" : "blue",
            redScore: patch.score_a,
            blueScore: patch.score_b,
          },
        }).catch(() => null);
      }
    }
  }
  await saveRentalMatch(match, patch);
  const rows = (matches || []).map((row) => (row.id === match.id ? { ...row, ...patch } : row));
  return advanceBracket(rows);
}

export async function finishRentalTournament(tournament) {
  return base44.entities.Tournament.update(tournament.id, {
    status: "finished",
    rental_status: "finished",
    finished_at: new Date().toISOString(),
  });
}

export async function deleteRentalTournament(tournament) {
  if (!tournament?.id) return null;
  await base44.entities.RentalMatch.deleteMany({ tournament_id: tournament.id }).catch(() => null);
  await base44.entities.RentalTeam.deleteMany({ tournament_id: tournament.id }).catch(() => null);
  await base44.entities.MatchRoom.deleteMany({ tournament_id: tournament.id }).catch(() => null);
  return base44.entities.Tournament.delete(tournament.id);
} 
