import { qualifyCountFor } from "@/lib/relay";
import { teamSizeOfTournament } from "@/lib/teamMode";
import { buildTournamentFlow } from "@/lib/tournamentFlow";

// ── 팀 참가 신청 ──────────────────────────────────────────────────────
// 팀장이 사이트에서 팀명 + 팀원 N명(이름·이메일)을 등록하면 6자리 팀 코드가
// 발급되고, 그 명단이 대회 로스터(team_rosters)와 참가 Entry 로 그대로 들어간다.
// N은 대회 모드에 따라 1:1=1명 · 2:2=2명 · 3:3=3명 (teamSizeOfTournament).
// 예선·대진표는 이 로스터를 쓰므로 신청과 대회가 따로 놀지 않는다.

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const DEFAULT_TEAM_SIZE = 3;
// 브래킷 상한: 이 이상은 대진표를 만들 수 없으므로 접수 자체를 막는다.
const MAX_TEAMS = 64;

function capacityOf(tournament) {
  const raw = Number(tournament?.team_capacity);
  const value = Number.isFinite(raw) && raw > 0 ? raw : MAX_TEAMS;
  return Math.max(2, Math.min(MAX_TEAMS, Math.round(value)));
}

function fail(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

function randomCode() {
  let out = "";
  for (let i = 0; i < 6; i += 1) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return out;
}

async function uniqueTeamCode(admin) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = randomCode();
    const taken = await admin.entities.TeamRegistration.count({ code }).catch(() => 0);
    if (!taken) return code;
  }
  return randomCode();
}

const emailOf = (value) => String(value || "").trim().toLowerCase();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function maskEmail(value) {
  const email = emailOf(value);
  const [name, domain] = email.split("@");
  if (!domain) return "";
  const head = name.slice(0, 2);
  return `${head}${"*".repeat(Math.max(1, Math.min(6, name.length - 2)))}@${domain}`;
}

export function normalizeMembers(members) {
  return (members || [])
    .map((member) => ({ name: String(member?.name || "").trim(), email: emailOf(member?.email) }))
    .filter((member) => member.name || member.email);
}

function validateMembers(members, teamSize = DEFAULT_TEAM_SIZE) {
  const size = Math.max(1, Math.min(3, Math.round(Number(teamSize) || DEFAULT_TEAM_SIZE)));
  if (members.length !== size) {
    throw fail(`팀은 정확히 ${size}명이어야 합니다. (현재 ${members.length}명)`);
  }
  members.forEach((member) => {
    // 이름은 필수, 이메일은 선택(비워도 신청 완료). 좌석은 이름으로 매칭한다.
    if (!member.name) throw fail(`팀원 ${size}명의 이름을 모두 입력해 주세요.`);
    if (member.email && !EMAIL_RE.test(member.email)) {
      throw fail(`이메일 형식이 올바르지 않습니다: ${member.email}`);
    }
  });
  const emails = members.map((member) => member.email).filter(Boolean);
  if (new Set(emails).size !== emails.length) throw fail("같은 이메일을 두 번 넣을 수 없습니다.");
  const names = members.map((member) => member.name.trim());
  if (new Set(names).size !== names.length) throw fail("같은 이름을 두 번 넣을 수 없습니다.");
}

async function activeTournamentFor(admin, tournamentId) {
  if (tournamentId) return admin.entities.Tournament.get(tournamentId).catch(() => null);
  const page = await admin.entities.Tournament.list({ sort: "-created_date", limit: 40 });
  const rows = (page.items || []).filter((row) => row.pipeline === "team_bracket");
  if (!rows.length) return null;
  const open = rows.find((row) => {
    const close = Date.parse(row.registration_close_at || "");
    return row.status !== "finished" && (!Number.isFinite(close) || Date.now() <= close);
  });
  return open || rows[0];
}

function windowState(tournament) {
  if (!tournament) return { open: false, reason: "진행 중인 팀 대회가 없습니다." };
  const close = Date.parse(tournament.registration_close_at || "");
  if (Number.isFinite(close) && Date.now() > close) {
    return { open: false, reason: `신청이 마감되었습니다 (${new Date(close).toLocaleString("ko-KR")}).` };
  }
  if (tournament.status === "finished") return { open: false, reason: "대회가 종료되었습니다." };
  return { open: true, reason: "" };
}

// 동시 합류: 두 팀원이 같은 순간에 코드를 넣으면 각자의 sync 가 상대가 만든
// Entry 를 보지 못해 같은 이메일의 참가 행이 두 개 생길 수 있다. 그대로 두면
// 예선 집계에서 팀원 수가 부풀어 정상 팀이 실격되므로, 이메일당 한 행만 남긴다.
async function dedupeEntries(admin, tournamentId) {
  const rows =
    (await admin.entities.TournamentEntry.filter({ tournament_id: tournamentId }, { limit: 500 }).catch(() => ({ items: [] }))).items || [];
  const seen = new Set();
  const extra = [];
  rows
    .slice()
    .sort((a, b) => String(a.created_date || "").localeCompare(String(b.created_date || "")))
    .forEach((row) => {
      const key = emailOf(row.email);
      if (!key) return;
      if (seen.has(key)) extra.push(row.id);
      else seen.add(key);
    });
  for (const id of extra) await admin.entities.TournamentEntry.delete(id).catch(() => null);
  return extra.length;
}

// 등록 팀 전체를 대회 로스터·참가 Entry 로 다시 반영한다.
async function syncTournamentFromRegistrations(admin, tournamentId) {
  const regs =
    (await admin.entities.TeamRegistration.filter({ tournament_id: tournamentId }, { limit: 200 })).items || [];
  const active = regs.filter((row) => row.status !== "REJECTED");
  const rosters = active.map((row) => ({
    label: String(row.team_name || "").trim(),
    // 한글 팀명(선택). 대진표·현황판이 한글명을 우선 표시한다(자동 변환 아님).
    ko: String(row.team_name_ko || "").trim(),
    // joined 를 함께 보존해야 참가자 가이드가 '팀원 합류' 완료 여부를 정확히 센다.
    members: (row.members || [])
      .map((member) => ({
        name: String(member?.name || "").trim(),
        email: emailOf(member?.email),
        joined: Boolean(member?.joined),
      }))
      .filter((member) => member.name || member.email),
  }));
  const labels = rosters.map((row) => row.label).filter(Boolean);
  const size = Math.max(2, labels.length);
  await admin.entities.Tournament.update(tournamentId, {
    team_rosters: rosters,
    teams: labels,
    size,
    // 팀 브래킷 대회는 등록한 팀이 모두 본선 대진에 오른다(예선은 순위·시드 결정).
    // 16팀 리허설 = 본선 16강 8경기, 50팀 본대회 = 64강 슬롯에 부전승 14팀.
    qualify_teams: Math.min(MAX_TEAMS, Math.max(2, size)),
  });

  const entries =
    (await admin.entities.TournamentEntry.filter({ tournament_id: tournamentId }, { limit: 500 })).items || [];
  const byEmail = new Map(entries.map((row) => [emailOf(row.email), row]));
  const patches = [];
  const creates = [];
  rosters.forEach((roster) => {
    roster.members.forEach((member) => {
      // 이메일이 없는 팀원은 Entry 를 만들지 않는다(좌석은 이름으로 매칭, 예선 순위는 이메일 있는 팀원 합산).
      if (!member.email) return;
      const found = byEmail.get(member.email);
      const payload = {
        email: member.email,
        nickname: member.name || member.email,
        team_label: roster.label,
        status: "APPROVED",
        verified: true,
        verify_code: "",
      };
      if (found) patches.push({ id: found.id, ...payload });
      else creates.push({ tournament_id: tournamentId, privacy_consent: true, ...payload });
    });
  });
  if (patches.length) await admin.entities.TournamentEntry.bulkUpdate(patches);
  for (let i = 0; i < creates.length; i += 100) {
    await admin.entities.TournamentEntry.bulkCreate(creates.slice(i, i + 100));
  }
  // 동시 합류로 생긴 중복 참가 행을 정리한다(마지막에 끝난 sync 가 남은 중복을 지운다).
  await dedupeEntries(admin, tournamentId);
  return { teams: labels.length, members: rosters.reduce((sum, row) => sum + row.members.length, 0) };
}

// ── 시작 직전 명단 정합(안전망) ─────────────────────────────────────
// 대회 단계가 잠기거나(참가 신청 마감) 경기가 시작되기 직전에 부른다.
//  · Entry(APPROVED)에 있는 이메일 = 그 팀의 좌석 → joined:true (+joined_at 보정)
//  · 이메일이 있는데 Entry 가 없으면 joined:false
//  · 이메일 없이 이름만 등록된 좌석은 Entry 로 확인할 수 없으므로 건드리지 않는다
//  · 로스터에 있는데 Entry 가 없는 이메일은 Entry 를 만들어 준다(참가 행 누락 방지)
// 이미 맞으면 쓰기 0건(멱등). 동시 합류로 남은 중복 Entry 도 함께 정리한다.
export async function reconcileTeamMembersFor(base44, tournamentId) {
  const admin = base44.asServiceRole;
  const summary = { teams: 0, seats: 0, joined: 0, unjoined: 0, created: 0, deduped: 0 };
  if (!tournamentId) return summary;
  const regPage = await admin.entities.TeamRegistration.filter(
    { tournament_id: tournamentId },
    { limit: 200 },
  ).catch(() => ({ items: [] }));
  const regs = (regPage.items || []).filter((row) => row.status !== "REJECTED");
  summary.teams = regs.length;
  if (!regs.length) return summary;

  // 1) 로스터에 있는 이메일의 참가 행이 없으면 만든다.
  let entries =
    (await admin.entities.TournamentEntry.filter({ tournament_id: tournamentId }, { limit: 500 }).catch(() => ({ items: [] }))).items || [];
  const have = new Set(entries.map((row) => emailOf(row.email)).filter(Boolean));
  const creates = [];
  regs.forEach((reg) => {
    const label = String(reg.team_name || "").trim();
    (reg.members || []).forEach((member) => {
      const email = emailOf(member.email);
      if (!email || have.has(email)) return;
      have.add(email);
      creates.push({
        tournament_id: tournamentId,
        privacy_consent: true,
        email,
        nickname: String(member.name || email).trim(),
        team_label: label,
        status: "APPROVED",
        verified: true,
        verify_code: "",
      });
    });
  });
  for (let i = 0; i < creates.length; i += 100) {
    await admin.entities.TournamentEntry.bulkCreate(creates.slice(i, i + 100)).catch(() => null);
  }
  summary.created = creates.length;
  if (creates.length) {
    entries =
      (await admin.entities.TournamentEntry.filter({ tournament_id: tournamentId }, { limit: 500 }).catch(() => ({ items: [] }))).items || entries;
  }

  // 2) 동시 합류로 생긴 중복 참가 행을 정리한다.
  summary.deduped = await dedupeEntries(admin, tournamentId).catch(() => 0);

  // 3) 좌석 joined 를 Entry 와 맞춘다.
  const approved = new Map();
  entries
    .filter((row) => String(row.status || "").toUpperCase() === "APPROVED" && emailOf(row.email))
    .forEach((row) => approved.set(emailOf(row.email), row));
  const at = new Date().toISOString();
  for (const reg of regs) {
    const label = String(reg.team_name || "").trim();
    const patch = {};
    (reg.members || []).forEach((member, index) => {
      summary.seats += 1;
      const email = emailOf(member.email);
      if (!email) return;
      const entry = approved.get(email);
      // 다른 팀으로 옮겨간 참가 행이면 이 좌석의 합류로 보지 않는다.
      const sameTeam =
        !entry || !String(entry.team_label || "").trim() || String(entry.team_label).trim() === label;
      const shouldJoin = Boolean(entry && sameTeam);
      if (shouldJoin && !member.joined) {
        patch[`members.${index}.joined`] = true;
        if (!member.joined_at) patch[`members.${index}.joined_at`] = at;
        summary.joined += 1;
      } else if (!shouldJoin && member.joined) {
        patch[`members.${index}.joined`] = false;
        summary.unjoined += 1;
      }
    });
    if (Object.keys(patch).length) {
      await admin.entities.TeamRegistration.updateMany({ id: reg.id }, { $set: patch }).catch(() => null);
    }
  }
  return summary;
}

// 공개 보드: 비로그인도 읽을 수 있다(서비스 롤로 읽고, 이메일은 마스킹).
export async function teamBoardFor(base44, { tournamentId = "", viewerEmail = "", viewerRole = "", viewerName = "" } = {}) {
  const admin = base44.asServiceRole;
  const tournament = await activeTournamentFor(admin, tournamentId);
  if (!tournament) {
    return { tournament: null, teams: [], preparedTeams: [], count: 0, open: false, reason: "진행 중인 팀 대회가 없습니다.", teamSize: DEFAULT_TEAM_SIZE };
  }
  const regs =
    (await admin.entities.TeamRegistration.filter({ tournament_id: tournament.id }, { limit: 200 })).items || [];
  const viewer = emailOf(viewerEmail);
  const viewerKey = String(viewerName || "").trim().toLowerCase();
  const isAdmin = viewerRole === "admin";
  // 이메일을 넣지 않은 팀원도 이름으로 자기 팀을 찾을 수 있게 한다.
  const isMine = (member) =>
    (viewer && emailOf(member?.email) === viewer) || (viewerKey && String(member?.name || "").trim().toLowerCase() === viewerKey);
  const launched = (await admin.entities.BracketMatch.count({ tournament_id: tournament.id })) > 0;
  const state = windowState(tournament);
  const teams = regs
    .filter((row) => row.status !== "REJECTED")
    .sort((a, b) => (a.created_date || "").localeCompare(b.created_date || ""))
    .map((row) => {
      const members = normalizeMembers(row.members);
      const mine = Boolean((viewer || viewerKey) && members.some(isMine));
      // 운영진이 미리 준비한 테스트·관리자 팀(source test/admin)에 아직 주인 없는 빈 좌석이 있으면
      // 팀 코드를 공개해 카드 버튼으로 바로 합류할 수 있게 한다. (내 팀·운영진은 항상 코드 표시)
      const openSeats = (row.members || []).filter((item) => item && !item.joined && !emailOf(item.email)).length;
      const prepared = openSeats > 0 && ["test", "admin"].includes(String(row.source || "").toLowerCase());
      return {
        id: row.id,
        code: mine || isAdmin || prepared ? row.code : "",
        joinable: prepared,
        open_seats: openSeats,
        team_name: row.team_name,
        team_name_ko: row.team_name_ko || "",
        captain_name: row.captain_name,
        status: row.status,
        mine: Boolean(mine),
        reserve: mine || isAdmin ? row.reserve || null : null,
        swaps: Array.isArray(row.reserve_history) ? row.reserve_history.length : 0,
        members: members.map((member) => ({
          name: member.name,
          email: member.email ? (mine || isAdmin ? member.email : maskEmail(member.email)) : "",
          joined: (row.members || []).some(
            (item) => (member.email ? emailOf(item.email) === member.email : String(item.name || "").trim() === member.name) && item.joined,
          ),
        })),
        created_date: row.created_date,
      };
    });
  // 카드 버튼으로 바로 합류할 수 있는 준비된 팀(빈 좌석이 있고 코드가 공개된 팀).
  const preparedTeams = teams
    .filter((team) => team.joinable)
    .map((team) => ({
      code: team.code,
      team_name: team.team_name,
      team_name_ko: team.team_name_ko,
      open_seats: team.open_seats,
      members: team.members.map((member) => ({ name: member.name, joined: member.joined })),
    }));
  const myTeam = viewer ? teams.find((team) => team.mine) : null;
  // 마이페이지 "내 다음 경기" + "내 대회 흐름도": 64강이든 16강이든 로스터 팀명으로 찾는다.
  // 부전승 카드(BYE)와 끝난 경기는 빼고, 예정 시각 → 라운드 순으로 가장 이른 경기.
  let nextMatch = null;
  let flow = null;
  if (myTeam) {
    const bracketRows =
      (await admin.entities.BracketMatch.filter({ tournament_id: tournament.id }, { sort: "round", limit: 200 })).items || [];
    const stageRows =
      (await admin.entities.TournamentStage.filter({ tournament_id: tournament.id }, { limit: 60 }).catch(() => ({ items: [] }))).items || [];
    flow = buildTournamentFlow({
      tournament,
      myTeam,
      bracketRows,
      stages: stageRows,
      teamSize: teamSizeOfTournament(tournament),
    });
    const mine = bracketRows.filter(
      (row) =>
        row.team_a === myTeam.team_name || row.team_b === myTeam.team_name,
    );
    const open = mine
      .filter((row) => !["finished", "void"].includes(row.status) && row.result !== "BYE")
      .sort((a, b) => (a.round || 0) - (b.round || 0));
    const pick = open[0] || null;
    if (pick) {
      nextMatch = {
        id: pick.id,
        match_key: pick.match_key,
        round: pick.round,
        round_label: pick.round_label,
        team_a: pick.team_a,
        team_b: pick.team_b,
        opponent: pick.team_a === myTeam.team_name ? pick.team_b : pick.team_a,
        scheduled_at: pick.scheduled_at || "",
        room_code: pick.room_code || "",
        status: pick.status,
      };
    }
  }
  // 대회 모드(1:1=1명·2:2=2명·3:3=3명)에 맞춘 한 팀 정원.
  const teamSize = teamSizeOfTournament(tournament);
  return {
    tournament: {
      id: tournament.id,
      name: tournament.name,
      mode: tournament.mode,
      team_size: teamSize,
      size: tournament.size,
      language: tournament.language,
      status: tournament.status,
      champion: tournament.champion || "",
      starts_at: tournament.starts_at,
      ends_at: tournament.ends_at || "",
      registration_close_at: tournament.registration_close_at,
      qualify_teams: tournament.qualify_teams,
      questions_per_game: Number(tournament.questions_per_game) || 10,
      relay_games: tournament.relay_games || [],
      team_count: teams.length,
      max_teams: capacityOf(tournament),
      capacity: capacityOf(tournament),
    },
    teams,
    preparedTeams,
    myTeam,
    nextMatch,
    flow,
    count: teams.length,
    capacity: capacityOf(tournament),
    open: state.open && !launched && teams.length < capacityOf(tournament),
    reason: launched
      ? "본선 대진이 이미 만들어져 신청이 닫혔습니다."
      : teams.length >= capacityOf(tournament)
        ? `정원 마감 (${capacityOf(tournament)}팀)`
        : state.reason,
    isAdmin,
    teamSize,
  };
}

export async function registerTeamFor(base44, user, { tournamentId, teamName, teamNameKo = "", members, bypassDeadline = false }) {
  const admin = base44.asServiceRole;
  const tournament = await activeTournamentFor(admin, tournamentId);
  if (!tournament) throw fail("진행 중인 팀 대회가 없습니다.", 404);
  const state = windowState(tournament);
  if (!state.open && !bypassDeadline) throw fail(state.reason || "신청이 마감되었습니다.", 403);

  const teamSize = teamSizeOfTournament(tournament);
  const list = normalizeMembers(members);
  validateMembers(list, teamSize);
  const name = String(teamName || "").trim();
  if (name.length < 1) throw fail("팀명을 입력해 주세요.");
  if (name.length > 30) throw fail("팀명은 30자 이내로 입력해 주세요.");
  const nameKo = String(teamNameKo || "").trim();
  if (nameKo.length > 30) throw fail("한글 팀명은 30자 이내로 입력해 주세요.");

  const email = emailOf(user?.email);
  const myName = String(user?.full_name || "").trim().toLowerCase();
  const isMember =
    list.some((member) => (member.email && member.email === email)) ||
    (myName && list.some((member) => member.name.trim().toLowerCase() === myName));
  if (!bypassDeadline && !isMember) {
    throw fail(`팀장은 팀원 ${teamSize}명 중 한 명으로 본인을 포함해야 합니다. (이메일 또는 본인 이름)`, 403);
  }

  const regs =
    (await admin.entities.TeamRegistration.filter({ tournament_id: tournament.id }, { limit: 200 })).items || [];
  const active = regs.filter((row) => row.status !== "REJECTED");
  const capacity = capacityOf(tournament);
  if (active.length >= capacity) {
    throw fail(`정원 마감입니다 (${capacity}팀). 초과 접수는 받지 않습니다.`, 409);
  }
  if (active.some((row) => String(row.team_name || "").trim() === name)) {
    throw fail("같은 팀명이 이미 등록되어 있습니다.");
  }
  list.forEach((member) => {
    if (!member.email) return;
    const other = active.find((row) => normalizeMembers(row.members).some((item) => item.email === member.email));
    if (other) throw fail(`${member.email} 은(는) 이미 '${other.team_name}' 팀에 등록되어 있습니다.`);
  });
  const entries =
    (await admin.entities.TournamentEntry.filter({ tournament_id: tournament.id }, { limit: 500 })).items || [];
  list.forEach((member) => {
    if (!member.email) return;
    const found = entries.find((row) => emailOf(row.email) === member.email && row.status !== "REJECTED");
    if (found && String(found.team_label || "").trim() && String(found.team_label).trim() !== name) {
      throw fail(`${member.email} 은(는) 이미 '${found.team_label}' 팀으로 등록되어 있습니다.`);
    }
  });

  // 후보(예비 선수) 슬롯은 두지 않는다. 신청 팀은 대회 모드의 정원(2:2=2명·3:3=3명·1:1=1명)만 등록한다.

  const code = await uniqueTeamCode(admin);
  const registration = await admin.entities.TeamRegistration.create({
    tournament_id: tournament.id,
    code,
    team_name: name,
    // 한글 팀명(선택). 입력하지 않으면 빈 문자열이며 화면은 기존 팀명을 쓴다.
    team_name_ko: nameKo,
    captain_email: email,
    captain_name: String(user?.full_name || "").trim() || list.find((member) => member.email === email)?.name || "",
    members: list.map((member) => {
      const mine = (member.email && member.email === email) || (!member.email && myName && member.name.trim().toLowerCase() === myName);
      return { ...member, joined: Boolean(mine), joined_at: mine ? new Date().toISOString() : "" };
    }),
    reserve: null,
    reserve_history: [],
    status: "APPROVED",
    source: bypassDeadline ? "admin" : "self",
    note: "",
  });

  await syncTournamentFromRegistrations(admin, tournament.id);
  return { registration, code };
}

// 좌석 하나만 갱신한다(members 배열 전체를 쓰지 않는다).
//  · $set 은 그 좌석의 필드만 건드리므로, 같은 순간에 다른 팀원이 자기 좌석을
//    쓰는 것과 충돌하지 않는다(마지막 쓰기 승리 문제 제거).
//  · 필터에 읽어 둔 좌석의 이메일(없으면 이름)을 함께 걸어, 그 사이 다른 경로가
//    명단을 바꿨으면 updated:0 으로 돌아온다(compare-and-set).
//  · 바꿀 것이 없으면 쓰지 않는다(멱등).
async function confirmSeatOnce(admin, registrationId, member, index, { email, at }) {
  const patch = {};
  if (!member.joined) patch[`members.${index}.joined`] = true;
  if (!member.joined_at) patch[`members.${index}.joined_at`] = at;
  // 이메일 없이 등록된 팀원이 코드로 합류하면, 합류한 계정의 이메일을 붙여
  // 이후 마이페이지·좌석 잠금이 그 계정을 팀원으로 알아보게 한다.
  if (!member.email && email) patch[`members.${index}.email`] = email;
  if (!Object.keys(patch).length) return true;
  const guard = member.email
    ? { [`members.${index}.email`]: member.email }
    : { [`members.${index}.name`]: String(member.name || "") };
  const result = await admin.entities.TeamRegistration.updateMany(
    { id: registrationId, ...guard },
    { $set: patch },
  );
  return Number(result?.updated ?? 0) > 0;
}

// 아직 주인이 없는 빈 좌석(이메일 없음 · 아직 합류 전) — 미리 만들어 둔 팀의
// 자리(예: '1팀 선수1')에 코드를 아는 참가자가 들어올 때 이 좌석 하나를 차지한다.
const isOpenSeat = (item) => Boolean(item) && !item.joined && !emailOf(item.email);

export async function confirmTeamMemberFor(base44, user, { code, name = "" }) {
  const admin = base44.asServiceRole;
  const email = emailOf(user?.email);
  const typedName = String(name || "").trim().toLowerCase();
  const myName = String(user?.full_name || "").trim().toLowerCase();
  const normalizedCode = String(code || "").trim().toUpperCase();
  const displayName =
    String(name || "").trim() ||
    String(user?.full_name || "").trim() ||
    String(user?.email || "").split("@")[0] ||
    "팀원";
  const isMine = (item) =>
    (email && emailOf(item.email) === email) ||
    (typedName && String(item.name || "").trim().toLowerCase() === typedName) ||
    (myName && String(item.name || "").trim().toLowerCase() === myName);

  let registration = null;
  // 읽기 → 내 좌석만 $set → 다시 읽어 확인. 다른 경로가 명단을 통째로 덮었을 때만
  // 재시도한다(정상 경로는 1회로 끝난다). 재시도 사이 지터 20~80ms.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const page = await admin.entities.TeamRegistration.filter({ code: normalizedCode }, { limit: 1 });
    registration = page.items?.[0];
    if (!registration) throw fail("팀 코드를 찾을 수 없습니다.", 404);
    const rows = (registration.members || []).map((member, index) => ({ member, index }));
    const mineSeats = rows.filter(({ member }) => isMine(member));
    const at = new Date().toISOString();

    if (!mineSeats.length) {
      // 1) 내 이메일/이름으로 된 좌석이 없다 → 주인 없는 빈 좌석 하나를 내 자리로 등록.
      //    (관리자가 미리 만들어 둔 팀에 참가자가 팀 코드로 처음 합류하는 경로)
      if (!email) throw fail("로그인 후 팀 코드로 합류할 수 있습니다.", 403);
      const openSeat = rows.find(({ member }) => isOpenSeat(member));
      if (!openSeat) {
        throw fail("이 팀은 이미 정원이 찼습니다. 팀장이 등록한 이름이나 이메일로 로그인해 주세요.", 409);
      }
      // compare-and-set: 그 좌석이 그 사이 다른 사람에게 배정되지 않았을 때만 내 이름·이메일로 바꾼다.
      const claim = await admin.entities.TeamRegistration.updateIf(
        registration.id,
        (current) => isOpenSeat((current?.members || [])[openSeat.index]),
        (current) => ({
          members: (current.members || []).map((member, index) =>
            index === openSeat.index
              ? { ...member, name: displayName, email, joined: true, joined_at: at }
              : member,
          ),
        }),
      ).catch(() => null);
      if (claim?.applied) {
        registration = claim.current || (await admin.entities.TeamRegistration.get(registration.id).catch(() => registration));
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 20 + Math.floor(Math.random() * 60)));
      continue;
    }

    for (const seat of mineSeats) {
      await confirmSeatOnce(admin, registration.id, seat.member, seat.index, { email, at }).catch(() => false);
    }
    // 내 좌석이 실제로 joined 로 남았는지 새로 읽어 확인한다.
    const check = await admin.entities.TeamRegistration.get(registration.id).catch(() => null);
    const mineNow = (check?.members || []).filter(isMine);
    if (mineNow.length && mineNow.every((item) => item.joined)) {
      registration = check;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 20 + Math.floor(Math.random() * 60)));
  }
  await syncTournamentFromRegistrations(admin, registration.tournament_id);
  return registration;
}

export async function updateTeamFor(base44, actor, { registrationId, teamName, teamNameKo, members, reserve }) {
  const admin = base44.asServiceRole;
  const registration = await admin.entities.TeamRegistration.get(registrationId);
  const tournament = await admin.entities.Tournament.get(registration.tournament_id).catch(() => null);
  const teamSize = teamSizeOfTournament(tournament);
  const list = normalizeMembers(members);
  validateMembers(list, teamSize);
  const name = String(teamName || "").trim();
  if (!name) throw fail("팀명을 입력해 주세요.");
  const regs =
    (await admin.entities.TeamRegistration.filter(
      { tournament_id: registration.tournament_id },
      { limit: 200 },
    )).items || [];
  const duplicate = regs.find(
    (row) => row.id !== registration.id && row.status !== "REJECTED" && String(row.team_name || "").trim() === name,
  );
  if (duplicate) throw fail("같은 팀명이 이미 등록되어 있습니다.");
  list.forEach((member) => {
    const other = regs.find(
      (row) =>
        row.id !== registration.id &&
        row.status !== "REJECTED" &&
        normalizeMembers(row.members).some((item) => item.email === member.email),
    );
    if (other) throw fail(`${member.email} 은(는) 이미 '${other.team_name}' 팀에 등록되어 있습니다.`);
  });
  const previous = normalizeMembers(registration.members);
  const reserveRow =
    reserve === undefined ? registration.reserve || null : normalizeMembers(reserve ? [reserve] : [])[0] || null;
  if (reserveRow) {
    if (!reserveRow.name || !EMAIL_RE.test(reserveRow.email)) throw fail("후보는 이름과 올바른 이메일이 필요합니다.");
    if (list.some((member) => member.email === reserveRow.email)) throw fail("후보 이메일이 팀원과 같습니다.");
  }
  // 쓰기 직전에 최신 명단을 다시 읽는다: 그 사이 팀원이 코드로 합류해 joined 가
  // 켜졌다면 그 값을 보존해야 한다(명단 편집이 합류를 덮어쓰지 않게).
  const fresh = await admin.entities.TeamRegistration.get(registration.id).catch(() => registration);
  const freshMembers = fresh.members || [];
  const updated = await admin.entities.TeamRegistration.update(registration.id, {
    team_name: name,
    ...(teamNameKo === undefined ? {} : { team_name_ko: String(teamNameKo || "").trim().slice(0, 30) }),
    reserve: reserveRow,
    members: list.map((member) => {
      const old = previous.find((item) => item.email === member.email);
      const state = freshMembers.find((item) => emailOf(item.email) === member.email);
      return { ...member, joined: Boolean(state ? state.joined : old), joined_at: state?.joined_at || "" };
    }),
  });
  await syncTournamentFromRegistrations(admin, registration.tournament_id);
  return updated;
}

// 경기가 이미 시작(또는 종료)된 팀은 후보 교체가 불가능하다.
async function teamMatchStarted(admin, tournamentId, label) {
  const page = await admin.entities.BracketMatch.filter({ tournament_id: tournamentId }, { limit: 200 });
  const rows = page.items || [];
  return rows.some(
    (row) =>
      (String(row.team_a || "").trim() === label || String(row.team_b || "").trim() === label) &&
      ["live", "finished", "void"].includes(String(row.status || "")) ,
  );
}

// 후보 1명을 정식 팀원과 1회 교체한다(경기 시작 전에만). 교체 이력은 남긴다.
export async function swapReserveFor(base44, actor, { registrationId, outEmail = "" }) {
  const admin = base44.asServiceRole;
  const registration = await admin.entities.TeamRegistration.get(registrationId);
  if (!registration) throw fail("팀을 찾을 수 없습니다.", 404);
  const reserve = registration.reserve && registration.reserve.email ? normalizeMembers([registration.reserve])[0] : null;
  if (!reserve) throw fail("등록된 후보가 없습니다. 먼저 후보를 등록해 주세요.");
  if ((registration.reserve_history || []).length >= 1) throw fail("후보 교체는 팀당 1회만 가능합니다.");
  const label = String(registration.team_name || "").trim();
  if (await teamMatchStarted(admin, registration.tournament_id, label)) {
    throw fail("이미 경기가 시작되어 후보를 투입할 수 없습니다.");
  }
  const members = normalizeMembers(registration.members);
  const target = outEmail ? members.find((member) => member.email === emailOf(outEmail)) : members[members.length - 1];
  if (!target) throw fail("교체할 정식 팀원을 찾을 수 없습니다.");
  // 교체는 그 좌석 하나만 바꾼다(다른 좌석의 joined 를 덮지 않는다).
  const seatMembers = registration.members || [];
  const seatIndex = seatMembers.findIndex((member) => emailOf(member.email) === target.email);
  if (seatIndex < 0) throw fail("교체할 좌석을 찾을 수 없습니다.", 404);
  const seatGuard = seatMembers[seatIndex].email
    ? { [`members.${seatIndex}.email`]: seatMembers[seatIndex].email }
    : { [`members.${seatIndex}.name`]: String(seatMembers[seatIndex].name || "") };
  const swapped = await admin.entities.TeamRegistration.updateMany(
    { id: registration.id, ...seatGuard },
    {
      $set: {
        [`members.${seatIndex}`]: { name: reserve.name, email: reserve.email, joined: false, joined_at: "" },
        reserve: null,
      },
      $push: {
        reserve_history: {
          out: target.email,
          in: reserve.email,
          at: new Date().toISOString(),
          by: String(actor?.email || ""),
        },
      },
    },
  );
  if (!Number(swapped?.updated || 0)) {
    throw fail("명단이 방금 바뀌어 교체하지 못했습니다. 다시 시도해 주세요.", 409);
  }
  const updated = await admin.entities.TeamRegistration.get(registration.id);
  // 다음 경기 좌석 잠금 목록까지 새 명단으로 맞춘다(이미 만든 방이 있으면 함께 갱신).
  await syncTournamentFromRegistrations(admin, registration.tournament_id);
  // 교체되어 나간 선수의 예선 기록이 팀 합산에 남으면 시드가 부풀려진다.
  // 후보가 들어온 팀의 명단에 없는(나간) 선수 Entry 를 정리한다.
  if (target.email) {
    const stale =
      (await admin.entities.TournamentEntry.filter(
        { tournament_id: registration.tournament_id, email: emailOf(target.email) },
        { limit: 5 },
      ).catch(() => ({ items: [] }))).items || [];
    for (const row of stale) await admin.entities.TournamentEntry.delete(row.id).catch(() => null);
  }
  const rooms = await admin.entities.MatchRoom.filter({ tournament_id: registration.tournament_id }, { limit: 60 });
  for (const room of rooms.items || []) {
    if (room.status !== "waiting") continue;
    const swapList = (list, label2) =>
      String(label2 || "").trim() === label ? list.map((value) => (emailOf(value) === target.email ? reserve.email : value)) : list;
    await admin.entities.MatchRoom
      .update(room.id, {
        red_emails: swapList(room.red_emails || [], room.red_label),
        blue_emails: swapList(room.blue_emails || [], room.blue_label),
      })
      .catch(() => null);
  }
  return updated;
}

export async function decideTeamFor(base44, actor, { registrationId, status }) {
  const admin = base44.asServiceRole;
  if (!["APPROVED", "REJECTED", "PENDING"].includes(status)) throw fail("허용되지 않은 처리입니다.");
  const registration = await admin.entities.TeamRegistration.get(registrationId);
  const updated = await admin.entities.TeamRegistration.update(registration.id, { status });
  await syncTournamentFromRegistrations(admin, registration.tournament_id);
  return updated;
}