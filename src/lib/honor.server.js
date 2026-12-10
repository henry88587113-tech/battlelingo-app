// 명예 등록증 — 마이페이지에서 내려받는 ① 참가자 등록증 ② 랭킹 1·2·3위 메달 등록증.
//
// 메달은 "랭킹 1·2·3위를 30일 이상 유지"해야 발급된다. 순위는 랭킹 페이지의
// 개인 리더보드(전체 언어·전체 게임, 누적 점수 기준)와 같은 규칙으로 계산한다.
// 유지 시작일은 PlayerProfile.top_rank_value / top_rank_since 에 누적한다.
//  - 1~3위에 새로 들어오면 그 순위와 시작 시각을 기록한다(순위가 바뀌면 새로 시작).
//  - 1~3위 밖으로 내려가면 기록을 지운다(연속 유지가 끊긴 것).
//  - 같은 순위를 이어서 지키는 동안에는 시작 시각을 그대로 둔다.
const DAY_MS = 86400000;
export const MEDAL_HOLD_DAYS = 30;

const isBotEmail = (email) => String(email || "").toLowerCase().endsWith("@bot.battlelingo.local");
const emailOf = (value) => String(value || "").trim().toLowerCase();

// 대회 참가번호가 없는 회원의 개인 코드(대회 발급 번호 BL-2026-0001 과 겹치지 않게 BL-U-).
function memberCode(email) {
  let h = 2166136261;
  const value = String(email || "member");
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const num = ((h >>> 0) % 9000) + 1000;
  return `BL-U-${num}`;
}

const MEDALS = [
  { place: 1, kind: "rank1", label: "1ST PLACE", title: "금메달", color: "gold" },
  { place: 2, kind: "rank2", label: "2ND PLACE", title: "은메달", color: "silver" },
  { place: 3, kind: "rank3", label: "3RD PLACE", title: "동메달", color: "bronze" },
];

// 랭킹 페이지(getRankings)의 개인 리더보드와 같은 집계.
// 전체 언어·전체 게임 기준 누적 점수 → 최고 점수 순으로 정렬한 상위 20명.
async function personalTop20(base44) {
  const admin = base44.asServiceRole;
  const [scorePage, roomPage] = await Promise.all([
    admin.entities.GameScore.list({ sort: "-created_date", limit: 1000 }).catch(() => ({ items: [] })),
    admin.entities.MatchRoom.list({ sort: "-created_date", limit: 200 }).catch(() => ({ items: [] })),
  ]);
  const botRoomIds = new Set(
    (roomPage.items || [])
      .filter((room) => [...(room.red_emails || []), ...(room.blue_emails || [])].some(isBotEmail))
      .map((room) => room.id),
  );
  const players = new Map();
  (scorePage.items || [])
    .filter((score) => !isBotEmail(score.player_email))
    .filter((score) => !botRoomIds.has(score.room_id))
    .forEach((score) => {
      const key = score.player_email || score.player_name;
      if (!key) return;
      const row = players.get(key) || { email: key, name: score.player_name || key, total: 0, best: 0, games: 0 };
      row.games += 1;
      row.total += score.score || 0;
      row.best = Math.max(row.best, score.score || 0);
      if (score.player_name) row.name = score.player_name;
      players.set(key, row);
    });
  return [...players.values()]
    .sort((a, b) => b.total - a.total || b.best - a.best)
    .slice(0, 20)
    .map((row, index) => ({ ...row, rank: index + 1 }));
}

function daysBetween(fromIso, now) {
  const ms = Date.parse(fromIso || "");
  if (!Number.isFinite(ms) || ms > now) return 0;
  return Math.floor((now - ms) / DAY_MS);
}

// 유지 기간 기록을 갱신한다(바뀔 때만 저장).
async function syncRankStreak(admin, profile, rank, now) {
  const stored = Number(profile?.top_rank_value || 0) || 0;
  const storedSince = String(profile?.top_rank_since || "").trim();
  let nextRank = 0;
  let nextSince = "";
  if (rank && rank <= 3) {
    if (stored === rank && storedSince && Number.isFinite(Date.parse(storedSince)) && Date.parse(storedSince) <= now) {
      nextRank = rank;
      nextSince = storedSince;
    } else {
      nextRank = rank;
      nextSince = new Date(now).toISOString();
    }
  }
  const patch = {};
  if (nextRank !== stored) patch.top_rank_value = nextRank;
  if (nextSince !== storedSince) patch.top_rank_since = nextSince;
  if (Object.keys(patch).length && profile?.id) {
    await admin.entities.PlayerProfile.update(profile.id, patch).catch(() => null);
    return { profile: { ...profile, ...patch }, changed: true };
  }
  return { profile, changed: false };
}

// 내가 팀원으로 들어간 대회 중 가장 최근 신청서(소속=팀명, 참가번호).
function latestMyRegistration(rows, email, name) {
  const mine = (rows || []).filter((reg) =>
    (reg.members || []).some(
      (member) =>
        emailOf(member?.email) === email ||
        (!member?.email && name && String(member?.name || "").trim().toLowerCase() === name),
    ),
  );
  if (!mine.length) return null;
  const sorted = [...mine].sort((a, b) => String(b.created_date || "").localeCompare(String(a.created_date || "")));
  const reg = sorted[0];
  const member = (reg.members || []).find(
    (row) =>
      emailOf(row?.email) === email ||
      (!row?.email && name && String(row?.name || "").trim().toLowerCase() === name),
  );
  return { reg, member: member || {} };
}

async function tournamentOf(admin, tournamentId) {
  if (!tournamentId) return null;
  return admin.entities.Tournament.get(tournamentId).catch(() => null);
}

/**
 * 마이페이지 명예 등록증 데이터.
 * @returns {{participant:object, rank:object, medals:object[], registration:object|null}}
 */
export async function honorBadgesFor(base44, user) {
  const admin = base44.asServiceRole;
  const email = emailOf(user?.email);
  const fullName = String(user?.full_name || "").trim();
  const now = Date.now();

  // 프로필(첫 방문이면 아직 없다). 여기서 만들지 않는다 — 마이페이지가 같은 순간에
  // 프로필을 만들기 때문에 두 곳에서 만들면 프로필이 두 줄 생긴다. 없으면 기본값으로 보여 준다.
  const profile = (
    await admin.entities.PlayerProfile.filter({ email }, { limit: 1 }).catch(() => ({ items: [] }))
  ).items?.[0] || null;

  const nickname =
    String(profile?.nickname || "").trim() ||
    String(profile?.display_name || "").trim() ||
    fullName ||
    email.split("@")[0] ||
    "플레이어";

  // 소속: 프로필 소속팀 → 최근 대회 신청서의 팀명 → 기본값
  const regs = await admin.entities.TeamRegistration.list({ limit: 500 }).catch(() => ({ items: [] }));
  const myReg = latestMyRegistration(regs.items || [], email, nickname);
  const tournament = myReg ? await tournamentOf(admin, myReg.reg.tournament_id) : null;
  const affiliation =
    String(profile?.team || "").trim() ||
    String(myReg?.reg?.team_name_ko || myReg?.reg?.team_name || "").trim() ||
    "BattleLingo Member";
  const participantCode = String(myReg?.member?.participant_no || "").trim() || memberCode(email);

  // 랭킹(개인 리더보드) 순위와 유지 기간
  const ranked = await personalTop20(base44);
  const mine = ranked.find((row) => emailOf(row.email) === email) || null;
  const currentRank = mine?.rank || null;
  const { profile: fresh } = await syncRankStreak(admin, profile, currentRank, now);

  const heldRank = Number(fresh?.top_rank_value || 0) || 0;
  const heldSince = String(fresh?.top_rank_since || "").trim();
  const heldDays = heldRank >= 1 && heldRank <= 3 ? daysBetween(heldSince, now) : 0;

  const medals = MEDALS.map((medal) => {
    const holding = heldRank === medal.place;
    const days = holding ? heldDays : 0;
    return {
      ...medal,
      holding,
      eligible: holding && days >= MEDAL_HOLD_DAYS,
      days,
      daysLeft: holding ? Math.max(0, MEDAL_HOLD_DAYS - days) : MEDAL_HOLD_DAYS,
      since: holding ? heldSince : "",
      // 내 현재 순위가 이 메달 자리면 진행 중
      current: currentRank === medal.place,
    };
  });

  return {
    participant: {
      name: nickname,
      affiliation,
      photo: String(profile?.profile_image_url || user?.photo || "").trim(),
      code: participantCode,
      tournament: tournament
        ? { id: tournament.id, name: tournament.name || "", starts_at: tournament.starts_at || "" }
        : null,
    },
    rank: {
      current: currentRank,
      total: mine?.total ?? null,
      held: heldRank,
      since: heldSince,
      days: heldDays,
      eligible: heldRank >= 1 && heldDays >= MEDAL_HOLD_DAYS,
      medal: heldRank >= 1 ? MEDAL_HOLD_DAYS - Math.min(MEDAL_HOLD_DAYS, heldDays) : null,
      holdDays: MEDAL_HOLD_DAYS,
    },
    medals,
    checkedAt: new Date(now).toISOString(),
  };
}
