// 관리자 "회원별 게임 진행 이력" 집계 — 읽기 전용.
// 기존 회원관리(getMemberInsights)와 별개로, GameScore(개별 게임 기록)를 회원 단위로 묶는다.
// DB에는 아무것도 쓰거나 지우지 않는다.
import { normalizeCountry } from "@/lib/countries";

const BOT_DOMAIN = "@bot.battlelingo.local";
const KST_OFFSET = 9 * 60 * 60 * 1000;

const lower = (value) => String(value || "").trim().toLowerCase();
const rowsOf = (value) => (Array.isArray(value) ? value : value?.items || []);
const timeOf = (iso) => {
  const parsed = Date.parse(iso || "");
  return Number.isFinite(parsed) ? parsed : 0;
};
const kstDay = (iso) => {
  const time = timeOf(iso);
  return time ? new Date(time + KST_OFFSET).toISOString().slice(0, 10) : "";
};

/**
 * 테스트·봇 계정 판별.
 * - `henry88587113+blfx5@gmail.com`, `henry88587113+blt33@gmail.com`, `+bladmin` 같은 실험 계정
 * - `bot-*` / `@bot.battlelingo.local` 봇
 * - 이름에 `[BOT]` 이 들어간 기록
 */
export function isTestAccount(email, name) {
  const key = lower(email);
  if (String(name || "").includes("[BOT]")) return true;
  if (!key) return false;
  if (key.endsWith(BOT_DOMAIN)) return true;
  if (key.startsWith("bot-")) return true;
  return /\+bl(fx|t|admin|\d)/i.test(key);
}

async function loadList(admin, name, limit, sort = "-created_date") {
  try {
    return rowsOf(await admin.entities[name].list({ sort, limit }));
  } catch {
    return rowsOf(await admin.entities[name].list());
  }
}

async function loadUsers(admin) {
  try {
    return rowsOf(await admin.entities.User.list("-created_date", 5000));
  } catch {
    return rowsOf(await admin.entities.User.list());
  }
}

function emptyStats() {
  return { plays: 0, totalScore: 0, bestScore: 0, totalAccuracy: 0, lastPlayed: "", modes: {} };
}

export async function getMemberGameHistoryFor(base44) {
  const admin = base44.asServiceRole;
  const [users, profiles, scores, registrations] = await Promise.all([
    loadUsers(admin),
    loadList(admin, "PlayerProfile", 5000),
    loadList(admin, "GameScore", 5000),
    loadList(admin, "TeamRegistration", 1000),
  ]);

  // 대회 신청서의 팀명을 소속팀 보조 정보로 쓴다(프로필 소속팀이 비어 있을 때만).
  const registrationTeam = new Map();
  registrations.forEach((registration) => {
    const team = registration?.team_name_ko || registration?.team_name || "";
    if (!team) return;
    const stamp = timeOf(registration.created_date);
    const emails = [
      registration.captain_email,
      ...(Array.isArray(registration.members) ? registration.members.map((member) => member?.email) : []),
    ];
    emails.map(lower).filter(Boolean).forEach((email) => {
      const prev = registrationTeam.get(email);
      if (!prev || stamp >= prev.stamp) registrationTeam.set(email, { team, stamp });
    });
  });

  const members = new Map();
  const ensure = (email, fallbackName) => {
    const key = lower(email);
    if (!key) return null;
    let row = members.get(key);
    if (!row) {
      row = {
        email: String(email),
        name: fallbackName || String(email),
        nickname: "",
        team: "",
        country: "KR",
        joinedAt: "",
        isTest: isTestAccount(email, fallbackName),
        active: false,
        ...emptyStats(),
      };
      members.set(key, row);
    }
    return row;
  };

  // 가입자(User)가 기준. 프로필이 없어도 목록에서 빠지지 않는다.
  users.forEach((user) => {
    if (!user?.email) return;
    const row = ensure(user.email, user.full_name || user.email);
    if (!row) return;
    row.name = user.full_name || row.name;
    row.joinedAt = user.created_date || row.joinedAt;
    row.active = String(user.status || "").toLowerCase() !== "disabled";
  });

  profiles.forEach((profile) => {
    if (!profile?.email) return;
    const row = ensure(profile.email, profile.nickname || profile.display_name || profile.email);
    if (!row) return;
    row.nickname = profile.nickname || profile.display_name || row.nickname;
    row.country = normalizeCountry(profile.country);
    if (profile.team) row.team = profile.team;
    if (!row.joinedAt) row.joinedAt = profile.created_date || "";
  });

  // 이미 삭제된 테스트 계정도 "전체 보기"에서는 기록과 함께 보이도록 GameScore에서도 모은다.
  scores.forEach((score) => {
    const row = ensure(score.player_email, score.player_name);
    if (!row) return;
    const value = Number(score.score) || 0;
    const accuracy = Number(score.accuracy) || 0;
    row.plays += 1;
    row.totalScore += value;
    row.totalAccuracy += accuracy;
    if (value > row.bestScore) row.bestScore = value;
    const mode = score.mode || "solo";
    row.modes[mode] = (row.modes[mode] || 0) + 1;
    const at = score.answered_at || score.created_date || "";
    if (timeOf(at) > timeOf(row.lastPlayed)) row.lastPlayed = at;
  });

  const list = [...members.values()].map((row) => {
    const registration = registrationTeam.get(lower(row.email));
    return {
      email: row.email,
      name: row.name,
      nickname: row.nickname,
      team: row.team || registration?.team || "",
      country: row.country,
      joinedAt: row.joinedAt,
      isTest: row.isTest,
      plays: row.plays,
      avgScore: row.plays ? Math.round(row.totalScore / row.plays) : 0,
      bestScore: row.bestScore,
      avgAccuracy: row.plays ? Math.round((row.totalAccuracy / row.plays) * 10) / 10 : 0,
      lastPlayed: row.lastPlayed,
      modes: row.modes,
    };
  });

  const real = list.filter((row) => !row.isTest);
  const test = list.filter((row) => row.isTest);
  const today = kstDay(new Date().toISOString());
  const played = real.filter((row) => row.plays > 0);

  return {
    today,
    kpis: {
      members: real.length,
      newToday: real.filter((row) => kstDay(row.joinedAt) === today).length,
      playedMembers: played.length,
      totalPlays: played.reduce((sum, row) => sum + row.plays, 0),
    },
    test: {
      members: test.length,
      plays: test.reduce((sum, row) => sum + row.plays, 0),
    },
    members: list.sort((a, b) => {
      const aTime = timeOf(a.lastPlayed || a.joinedAt);
      const bTime = timeOf(b.lastPlayed || b.joinedAt);
      return bTime - aTime;
    }),
  };
}

export async function getMemberGameDetailFor(base44, email) {
  const admin = base44.asServiceRole;
  const key = lower(email);
  if (!key) return { email, games: [], truncated: false };

  const tournaments = await loadList(admin, "Tournament", 200);
  const names = new Map(tournaments.map((item) => [item.id, item.name]));

  let rows = rowsOf(await admin.entities.GameScore.filter({ player_email: email }, { sort: "-created_date", limit: 500 }));
  if (rows.length === 0) {
    // 대소문자가 다른 기록이 있을 때만: 전체에서 한 번 걸러 본다.
    const all = await loadList(admin, "GameScore", 5000);
    rows = all.filter((row) => lower(row.player_email) === key);
  }

  const games = rows
    .map((row) => ({
      id: row.id,
      at: row.answered_at || row.created_date || "",
      mode: row.mode || "solo",
      gameType: row.game_type || "",
      language: row.language === "en" ? "en" : "ko",
      difficulty: row.difficulty || "",
      score: Number(row.score) || 0,
      accuracy: Number(row.accuracy) || 0,
      comboMax: Number(row.combo_max) || 0,
      elapsedMs: Number(row.elapsed_ms) || 0,
      roundIndex: Number(row.round_index) || 0,
      roomCode: row.room_code || "",
      context: row.tournament_id ? names.get(row.tournament_id) || "" : row.room_code || "",
    }))
    .sort((a, b) => timeOf(b.at) - timeOf(a.at));

  return { email, games, truncated: rows.length >= 500 };
}
