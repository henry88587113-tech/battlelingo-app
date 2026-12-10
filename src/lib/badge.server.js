// 참가 등록증(배지) — 참가번호 발급과 조회.
//
// 참가번호는 대회별로 고유하다: BL-<대회 연도>-<4자리 일련번호> (예: BL-2026-0413).
// 팀 신청서(TeamRegistration)의 팀원 각자에게 하나씩 발급되고, 한 번 발급되면 바뀌지 않는다.
// QR 에는 이 번호가 들어가고, 스캔하면 /verify/<번호> 가 열려 이름·팀명·대회를 보여 준다.
const YEAR_OF = (tournament) => {
  const ms = Date.parse(tournament?.starts_at || "");
  return new Date(Number.isFinite(ms) ? ms : Date.now()).getFullYear();
};

const numberLabel = (year, seq) => `BL-${year}-${String(seq).padStart(4, "0")}`;

const seqOf = (value) => {
  const digits = String(value || "").split("-").pop();
  const number = Number(digits);
  return Number.isFinite(number) ? number : 0;
};

const emailOf = (value) => String(value || "").trim().toLowerCase();

async function registrationsOf(admin, tournamentId) {
  const page = await admin.entities.TeamRegistration.filter(
    { tournament_id: tournamentId },
    { sort: "created_date", limit: 200 },
  ).catch(() => ({ items: [] }));
  return page.items || [];
}

// 이 대회의 모든 팀원에게 참가번호를 채워 넣는다(이미 있으면 그대로 둔다).
export async function ensureBadgeNumbers(base44, tournamentId) {
  const admin = base44.asServiceRole;
  const tournament = await admin.entities.Tournament.get(tournamentId).catch(() => null);
  if (!tournament) return [];
  const regs = await registrationsOf(admin, tournamentId);
  const year = YEAR_OF(tournament);
  let max = 0;
  regs.forEach((reg) => {
    (reg.members || []).forEach((member) => {
      max = Math.max(max, seqOf(member?.participant_no));
    });
  });
  const patches = [];
  regs.forEach((reg) => {
    let changed = false;
    const members = (reg.members || []).map((member) => {
      if (member?.participant_no) return member;
      if (!String(member?.name || member?.email || "").trim()) return member;
      max += 1;
      changed = true;
      return { ...member, participant_no: numberLabel(year, max) };
    });
    if (changed) patches.push({ id: reg.id, members, reg });
  });
  for (const patch of patches) {
    await admin.entities.TeamRegistration.update(patch.id, { members: patch.members }).catch(() => null);
    patch.reg.members = patch.members;
  }
  return regs;
}

function badgeOf(tournament, registration, member, photo = "") {
  return {
    number: member.participant_no || "",
    name: String(member.name || member.email || "").trim(),
    email: emailOf(member.email),
    team: String(registration.team_name || "").trim(),
    joined: member.joined !== false,
    photo: String(photo || "").trim(),
    photoRequired: Boolean(tournament?.photo_required),
    tournament: {
      id: tournament?.id || "",
      name: tournament?.name || "",
      starts_at: tournament?.starts_at || "",
      language: tournament?.language === "en" ? "en" : "ko",
    },
  };
}

// 내 등록증 목록: 내가 팀원으로 들어가 있는 모든 대회의 신청서에서 내 몫을 뽑는다.
export async function badgesForUser(base44, user) {
  const admin = base44.asServiceRole;
  const email = emailOf(user?.email);
  const name = String(user?.full_name || "").trim().toLowerCase();
  if (!email) return [];

  const page = await admin.entities.TeamRegistration.list({ limit: 500 }).catch(() => ({ items: [] }));
  const mine = (page.items || []).filter((reg) =>
    (reg.members || []).some(
      (member) =>
        emailOf(member?.email) === email ||
        (!member?.email && name && String(member?.name || "").trim().toLowerCase() === name),
    ),
  );
  if (!mine.length) return [];
  // 합류할 때 계정 이메일을 붙여 두므로, 이메일 없는 팀원도 이제 내 것으로 찾힌다.

  // 대회별 참가번호를 먼저 채운다(같은 대회를 여러 번 호출해도 번호는 그대로).
  const tournamentIds = [...new Set(mine.map((reg) => reg.tournament_id).filter(Boolean))];
  const freshByTournament = new Map();
  for (const tournamentId of tournamentIds) {
    const rows = await ensureBadgeNumbers(base44, tournamentId);
    freshByTournament.set(tournamentId, rows);
  }

  // 같은 이메일의 프로필이 여러 개면 사진이 있는 것을 우선 쓴다(예전 중복 프로필 대비).
  const profileRows = (
    await admin.entities.PlayerProfile.filter({ email }, { limit: 10 }).catch(() => ({ items: [] }))
  ).items || [];
  const profile = profileRows.find((row) => String(row?.profile_image_url || "").trim()) || profileRows[0] || null;
  const photo = String(profile?.profile_image_url || user?.photo || "").trim();

  const badges = [];
  for (const tournamentId of tournamentIds) {
    const tournament = await admin.entities.Tournament.get(tournamentId).catch(() => null);
    if (!tournament) continue;
    const regs = freshByTournament.get(tournamentId) || [];
    regs.forEach((reg) => {
      (reg.members || []).forEach((member) => {
        const isMine =
          emailOf(member?.email) === email ||
          (!member?.email && name && String(member?.name || "").trim().toLowerCase() === name);
        if (!isMine || !member?.participant_no) return;
        badges.push(badgeOf(tournament, reg, member, photo));
      });
    });
  }
  return badges.sort((a, b) => String(b.tournament.starts_at || "").localeCompare(String(a.tournament.starts_at || "")));
}

// 본인 확인(운영진 스캔): 참가번호 → 이름·팀명·대회. 비로그인으로도 열린다.
export async function badgeByNumberFor(base44, number) {
  const admin = base44.asServiceRole;
  const wanted = String(number || "").trim().toUpperCase();
  if (!wanted) return null;
  const page = await admin.entities.TeamRegistration.list({ limit: 500 }).catch(() => ({ items: [] }));
  const found = (page.items || [])
    .map((reg) => {
      const member = (reg.members || []).find(
        (row) => String(row?.participant_no || "").trim().toUpperCase() === wanted,
      );
      return member ? { reg, member } : null;
    })
    .filter(Boolean)[0];
  if (!found) return null;
  const tournament = await admin.entities.Tournament.get(found.reg.tournament_id).catch(() => null);
  const profileRows = (
    await admin.entities.PlayerProfile.filter({ email: emailOf(found.member.email) }, { limit: 10 }).catch(() => ({
      items: [],
    }))
  ).items || [];
  const profile = profileRows.find((row) => String(row?.profile_image_url || "").trim()) || profileRows[0] || null;
  return {
    ...badgeOf(tournament, found.reg, found.member, profile?.profile_image_url || ""),
    status: found.reg.status || "",
    tournamentId: found.reg.tournament_id,
  };
}