// 관리자 회원관리·통계 집계. 서비스 롤로 읽고 테스트 봇은 전부 제외한다.
import { countryOf, normalizeCountry } from "@/lib/countries";
import { relayGamesOf } from "@/lib/relay";

const BOT_DOMAIN = "@bot.battlelingo.local";
const FINISHED = ["finished", "completed"];
const KST_OFFSET = 9 * 60 * 60 * 1000;

const lower = (value) => String(value || "").trim().toLowerCase();
const isBotEmail = (email) => lower(email).endsWith(BOT_DOMAIN);
const isBotName = (name) => String(name || "").includes("[BOT]");
const isBotScore = (row) => isBotEmail(row?.player_email) || isBotName(row?.player_name);
const rowsOf = (value) => (Array.isArray(value) ? value : value?.items || []);
const timeOf = (iso) => {
  const parsed = Date.parse(iso || "");
  return Number.isFinite(parsed) ? parsed : 0;
};
const kstDay = (iso) => {
  const time = timeOf(iso);
  return time ? new Date(time + KST_OFFSET).toISOString().slice(0, 10) : "";
};
const isFinished = (room) => FINISHED.includes(String(room?.status || "").trim().toLowerCase());
const rosterOf = (room) => [...(room?.red_emails || []), ...(room?.blue_emails || [])].map(lower).filter(Boolean);
const hasBot = (room) => rosterOf(room).some(isBotEmail);

async function loadPage(admin, name, limit) {
  return rowsOf(await admin.entities[name].list({ sort: "-created_date", limit }));
}

async function loadUsers(admin) {
  try {
    return rowsOf(await admin.entities.User.list("-created_date", 5000));
  } catch {
    return rowsOf(await admin.entities.User.list());
  }
}

export async function getMemberInsightsFor(base44) {
  const admin = base44.asServiceRole;
  const [users, profiles, rooms, scores] = await Promise.all([
    loadUsers(admin),
    loadPage(admin, "PlayerProfile", 5000),
    loadPage(admin, "MatchRoom", 1000),
    loadPage(admin, "GameScore", 3000),
  ]);

  // 회원 기준은 가입자 전원(User). 프로필이 없어도 목록에서 빠지지 않는다.
  const members = new Map();
  users
    .filter((user) => user?.email && !isBotEmail(user.email))
    .forEach((user) => {
      members.set(lower(user.email), {
        email: user.email,
        name: user.full_name || user.email,
        nickname: "",
        country: "KR",
        team: "",
        avatar: "",
        joinedAt: user.created_date || "",
        wins: 0,
        losses: 0,
        draws: 0,
        games: 0,
        score: 0,
        lastActive: user.created_date || "",
      });
    });

  profiles.forEach((profile) => {
    const row = members.get(lower(profile?.email));
    if (!row) return;
    row.nickname = profile.nickname || profile.display_name || row.nickname;
    row.country = normalizeCountry(profile.country);
    row.team = profile.team || "";
    row.avatar = profile.profile_image_url || "";
  });

  const finishedRooms = rooms.filter((room) => isFinished(room) && !hasBot(room));
  finishedRooms.forEach((room) => {
    const red = (room.red_emails || []).map(lower);
    const blue = (room.blue_emails || []).map(lower);
    const at = room.updated_date || room.created_date || "";
    [...red, ...blue].forEach((email) => {
      const row = members.get(email);
      if (!row) return;
      const mySide = red.includes(email) ? "red" : "blue";
      row.games += 1;
      if (!room.winner || room.winner === "draw") row.draws += 1;
      else if (room.winner === mySide) row.wins += 1;
      else row.losses += 1;
      if (timeOf(at) > timeOf(row.lastActive)) row.lastActive = at;
    });
  });

  const validScores = scores.filter((score) => !isBotScore(score) && members.has(lower(score.player_email)));
  const gameMap = new Map();
  const languages = { ko: 0, en: 0 };
  validScores.forEach((score) => {
    const row = members.get(lower(score.player_email));
    row.score += Number(score.score) || 0;
    if (timeOf(score.created_date) > timeOf(row.lastActive)) row.lastActive = score.created_date;

    const language = score.language === "en" ? "en" : "ko";
    languages[language] += 1;
    const key = `${score.game_type || ""}|${language}`;
    const stat = gameMap.get(key) || { gameId: score.game_type || "", language, plays: 0, total: 0 };
    stat.plays += 1;
    stat.total += Number(score.score) || 0;
    gameMap.set(key, stat);
  });

  const list = [...members.values()].map((row) => ({
    ...row,
    country: normalizeCountry(row.country),
    winRate: row.games ? Math.round((row.wins / row.games) * 100) : 0,
  }));

  const today = kstDay(new Date().toISOString());
  const countryCounts = new Map();
  list.forEach((row) => countryCounts.set(row.country, (countryCounts.get(row.country) || 0) + 1));
  const countries = [...countryCounts.entries()]
    .map(([code, count]) => ({ code, count, name: countryOf(code).ko }))
    .sort((a, b) => b.count - a.count);

  const gameStats = [...gameMap.values()]
    .map((stat) => ({ ...stat, avgScore: stat.plays ? Math.round(stat.total / stat.plays) : 0 }))
    .sort((a, b) => b.plays - a.plays);

  return {
    kpis: {
      members: list.length,
      countries: countries.length,
      matches: finishedRooms.length,
      newToday: users.filter((user) => user?.email && !isBotEmail(user.email) && kstDay(user.created_date) === today)
        .length,
      activeToday: list.filter((row) => kstDay(row.lastActive) === today).length,
    },
    members: list.sort((a, b) => b.score - a.score),
    countries,
    languages,
    gameStats,
    today,
  };
}

export async function getMemberHistoryFor(base44, email) {
  const admin = base44.asServiceRole;
  const key = lower(email);
  if (!key) return { email, matches: [], games: [] };

  const [roomPage, scorePage, tournamentPage] = await Promise.all([
    admin.entities.MatchRoom.list({ sort: "-created_date", limit: 1000 }),
    admin.entities.GameScore.filter({ player_email: email }, { sort: "-created_date", limit: 200 }),
    admin.entities.Tournament.list({ sort: "-created_date", limit: 200 }),
  ]);

  const tournaments = new Map(rowsOf(tournamentPage).map((item) => [item.id, item.name]));
  const matches = rowsOf(roomPage)
    .filter((room) => isFinished(room) && !hasBot(room))
    .filter((room) => rosterOf(room).includes(key))
    .map((room) => {
      const red = (room.red_emails || []).map(lower);
      const side = red.includes(key) ? "red" : "blue";
      const myScore = side === "red" ? Number(room.red_score) || 0 : Number(room.blue_score) || 0;
      const opponentScore = side === "red" ? Number(room.blue_score) || 0 : Number(room.red_score) || 0;
      const result = !room.winner || room.winner === "draw" ? "draw" : room.winner === side ? "win" : "lose";
      const gameIds = (room.format === "relay5" ? relayGamesOf(room) : [room.game_type || ""]).filter(Boolean);
      return {
        id: room.id,
        code: room.code || "",
        date: room.updated_date || room.created_date || "",
        mode: room.mode || "1v1",
        format: room.format || "single",
        gameIds,
        language: room.language === "en" ? "en" : "ko",
        myScore,
        opponentScore,
        result,
        reason: room.winner_reason || "",
        roundLabel: room.round_label || "",
        tournament: room.tournament_id ? tournaments.get(room.tournament_id) || "" : "",
      };
    })
    .sort((a, b) => timeOf(b.date) - timeOf(a.date));

  const games = rowsOf(scorePage)
    .filter((row) => !isBotScore(row))
    .map((row) => ({
      id: row.id,
      gameType: row.game_type || "",
      score: Number(row.score) || 0,
      accuracy: Number(row.accuracy) || 0,
      comboMax: Number(row.combo_max) || 0,
      date: row.created_date || "",
      language: row.language === "en" ? "en" : "ko",
      mode: row.mode || "solo",
    }));

  return { email, matches, games };
}