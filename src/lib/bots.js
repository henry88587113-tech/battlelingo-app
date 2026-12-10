export const BOT_EMAIL_DOMAIN = "bot.battlelingo.local";
export const BOT_NAMES = { red: ["민준", "도윤", "지훈"], blue: ["서연", "하린", "수아"] };

export function isBotEmail(email) {
  return String(email || "").trim().toLowerCase().endsWith(`@${BOT_EMAIL_DOMAIN}`);
}

export function isBotPlayer(player) {
  return Boolean(player?.isBot) || isBotEmail(player?.email);
}

export function botIdentity(team, slot) {
  const side = team === "blue" ? "blue" : "red";
  const index = Math.max(0, Math.min(2, Number(slot) || 0));
  return {
    uid: `bot-${side}-${index + 1}`,
    email: `bot-${side}-${index + 1}@${BOT_EMAIL_DOMAIN}`,
    name: `[BOT] ${BOT_NAMES[side][index] || index + 1}`,
    team: side,
    isBot: true,
  };
}

// ------------------------------------------------- AI 봇과 1:1 연습 대결
// 봇 난이도는 방의 difficulty(초급/중급/고급)에 그대로 저장한다. 같은 값이 출제
// 문항 난이도도 정하므로, 초급 봇은 쉬운 문제를 느리게, 고급 봇은 어려운 문제를
// 빠르게 푼다. accuracy = 한 문제를 맞힐 확률, speed = 진행 속도 배율,
// submitAt = 제한 시간 중 봇이 점수를 마감하는 시점(비율).
export const BOT_LEVELS = {
  beginner: {
    id: "beginner",
    ko: "초급",
    en: "Beginner",
    accuracy: 0.55,
    speed: 0.6,
    submitAt: 0.94,
    desc: "정답률 55% · 느린 풀이",
  },
  intermediate: {
    id: "intermediate",
    ko: "중급",
    en: "Intermediate",
    accuracy: 0.75,
    speed: 1,
    submitAt: 0.86,
    desc: "정답률 75% · 보통 속도",
  },
  advanced: {
    id: "advanced",
    ko: "고급",
    en: "Advanced",
    accuracy: 0.92,
    speed: 1.8,
    submitAt: 0.74,
    desc: "정답률 92% · 빠른 풀이",
  },
};

export function botLevelOf(room) {
  const key = String(room?.difficulty || "").trim();
  return BOT_LEVELS[key] ? key : "intermediate";
}

export function botLevelProfile(room) {
  return BOT_LEVELS[botLevelOf(room)];
}

export function botEmailsOf(room) {
  return [...(room?.red_emails || []), ...(room?.blue_emails || [])].filter((email) => isBotEmail(email));
}

// 봇이 한 자리라도 앉아 있는 방. 공식 랭킹·전적에서는 이런 방을 통째로 뺀다.
export function isBotRoom(room) {
  return botEmailsOf(room).length > 0;
}

// 일반 유저가 만든 AI 봇 연습 방(대회 방은 봇이 있어도 연습 방이 아니다).
export function isBotPracticeRoom(room) {
  return Boolean(room) && !room.tournament_id && isBotRoom(room);
}

// 방 명단에서 봇 자리만 뽑는다(이메일·이름·팀·uid).
export function botSeatsOf(room) {
  const collect = (emails, names, team) =>
    (emails || [])
      .map((email, index) => ({ email, name: (names || [])[index] || email, team }))
      .filter((entry) => isBotEmail(entry.email));
  return [
    ...collect(room?.red_emails, room?.red_names, "red"),
    ...collect(room?.blue_emails, room?.blue_names, "blue"),
  ].map((entry) => ({ ...entry, uid: String(entry.email).split("@")[0] }));
}
