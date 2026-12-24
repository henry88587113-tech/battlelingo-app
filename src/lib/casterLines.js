// ================================================================
// AI 캐스터 멘트 — 한국어 / 영어 스포츠 아나운서 문장 생성
// ----------------------------------------------------------------
//  · 중계 화면의 실시간 데이터(선수 상태·방 상태)에서 잡은 '핵심 순간'을
//    방송 멘트로 바꾼다. 같은 순간이 반복돼도 문장이 똑같지 않도록
//    종류마다 여러 표현을 두고 돌려 쓴다(seed 기반).
//  · 숫자·시간은 TTS가 자연스럽게 읽도록 말로 풀어 쓴다.
//    ("01:23.456" → "1분 23초" / "1 minute 23 seconds")
//  · 여기서 만든 문장은 그대로 화면 자막(caption)과 음성 발화에 함께 쓴다.
// ================================================================

export const CASTER_MODES = [
  { id: "off", icon: "🔇", label: "캐스터 끄기", short: "끄기" },
  { id: "ko", icon: "🎙️", label: "한국어", short: "한국어" },
  { id: "en", icon: "🎙️", label: "영어", short: "영어" },
];

export const CASTER_MODE_KEY = "bl-broadcast-caster";

export function normalizeCasterMode(value) {
  const raw = String(value || "").trim().toLowerCase();
  return CASTER_MODES.some((row) => row.id === raw) ? raw : "off";
}

const pick = (list, seed) => {
  if (!Array.isArray(list) || !list.length) return "";
  const index = Math.abs(Number(seed) || 0) % list.length;
  return list[index];
};

// 2026-12-22: 팀명이 이미 "…팀" / "…Team" 으로 끝나면 "한국어 1팀 팀이"처럼 팀을 두 번 붙이지 않는다.
export function withTeam(team) {
  const name = String(team || "").trim();
  if (!name) return "";
  if (/(팀|team)$/i.test(name)) return name;
  return `${name} 팀`;
}

const fill = (tpl, vars) =>
  String(tpl || "").replace(/\{(\w+)\}/g, (_, key) => (vars[key] == null ? "" : String(vars[key])));

/** 탈출 시간(ms) → 말로 읽기 좋은 형태 */
export function speakTime(ms, mode = "ko") {
  const value = Math.max(0, Math.round(Number(ms) || 0));
  const total = Math.floor(value / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  if (mode === "en") {
    const m = minutes ? `${minutes} minute${minutes === 1 ? "" : "s"}` : "";
    const s = `${seconds} second${seconds === 1 ? "" : "s"}`;
    return [m, s].filter(Boolean).join(" ");
  }
  return [minutes ? `${minutes}분` : "", `${seconds}초`].filter(Boolean).join(" ");
}

/* ------------------------------- 한국어 ------------------------------- */

const KO = {
  // 캐스터를 켠 직후 반드시 나가는 인사 — 한 문장으로 고정해 "켜졌다"는 것이 바로 들리게 한다.
  hello: ["자, 캐스터 마이크 켰습니다! 지금부터 배틀링고 중계를 함께 하겠습니다."],
  intro: [
    "안녕하세요, 배틀링고 중계석입니다. 지금부터 25개의 문을 뚫고 탈출을 노리는 선수들의 레이스를 생생하게 전해 드립니다.",
    "배틀링고 중계석입니다. 긴장감 넘치는 이 미로, 지금부터 끝까지 함께 달리겠습니다.",
    "자, 캐스터 마이크 켰습니다! 미로 속 선수들의 숨소리까지 전해 드리겠습니다.",
  ],
  start: [
    "출발합니다! {count}명의 선수가 미로에 들어섰습니다. 첫 번째 문부터 치열합니다!",
    "경기 시작! {count}명의 도전자가 25개의 문을 향해 달려갑니다. 누가 먼저 왕관을 쓸까요?",
    "레이스가 시작됐습니다! {count}명의 선수가 미로 속으로 뛰어들었습니다!",
  ],
  lead: [
    "선두가 바뀌었습니다! {name} 선수, {doors}개의 문을 열고 앞으로 치고 나옵니다!",
    "{name} 선수! {doors}문까지 돌파하며 1위로 올라섭니다. 관중석이 뜨겁습니다!",
    "판이 뒤집혔습니다! {name} 선수가 {doors}문에서 선두를 가져갑니다!",
    "순위표가 요동칩니다! {name} 선수가 이제 맨 앞, {doors}문입니다!",
  ],
  // 문 하나를 통과할 때마다 나가는 진행 멘트 — 도입 인사 뒤에도 자막·음성이 계속 움직이게 한다.
  door: [
    "{name} 선수, {doors}번째 문 통과! 지금 흐름이 뜨겁습니다!",
    "{name} 선수 {doors}문 완료입니다. 남은 문은 {left}개!",
    "{name} 선수 계속 달립니다, {doors}문 돌파! 관중석이 들썩입니다!",
    "{name} 선수 {doors}문까지 왔습니다. 아직 끝나지 않았습니다!",
  ],
  boss: [
    "드디어 보스 문입니다! {name} 선수가 마지막 관문에 들어섰습니다!",
    "보스 문 앞에 {name} 선수! 여기서 막히면 모든 것이 물거품이 됩니다. 집중하세요!",
    "{name} 선수, 보스 문 진입! 관중들이 숨을 죽이고 있습니다!",
  ],
  bossCleared: [
    "보스 문 돌파! {name} 선수, 탈출구가 눈앞입니다!",
    "해냈습니다! {name} 선수가 보스 문을 부수고 나옵니다. 이제 마지막 스퍼트!",
  ],
  lock: [
    "아, 아쉽습니다! {name} 선수, 오답으로 1.5초 동안 문이 잠깁니다!",
    "{name} 선수 실수가 나왔습니다. 1.5초 잠금! 이 1.5초가 치명적일 수 있습니다!",
    "타이밍을 놓쳤습니다! {name} 선수, 1.5초 잠금에 걸렸습니다!",
  ],
  win: [
    "탈출! 우승입니다! {name} 선수가 {time} 기록으로 가장 먼저 미로를 뚫었습니다!",
    "{name} 선수의 우승! {time}, 놀라운 속도로 25개의 문을 모두 열었습니다!",
    "끝났습니다! {name} 선수, {time}에 탈출하며 정상에 섰습니다!",
  ],
  escape: [
    "{name} 선수도 탈출 성공! {time}입니다!",
    "{name} 선수, {time} 기록으로 결승선을 넘습니다!",
    "또 한 명 탈출! {name} 선수, {time}!",
  ],
  matchStart: [
    "경기가 시작되었습니다! 양 팀의 첫 문제가 열립니다!",
    "자, 대회 경기 시작! 두 팀이 첫 문제부터 정면으로 붙습니다!",
  ],
  // #9: 결승 중계 오프닝 — "결승 중계"를 분명히 말하고 시작한다.
  matchStartFinal: [
    "결승 중계입니다! 지금부터 최종 우승을 가리는 결승전이 시작됩니다!",
    "자, 결승전 시작입니다! 이기는 팀이 오늘의 최종 우승자가 됩니다!",
    "결승 중계 시작합니다! 양 팀의 첫 문제가 열리고, 최종 우승의 주인공이 가려집니다!",
  ],
  matchLead: [
    "{teamLead}이 앞서갑니다! 지금 스코어 {red} 대 {blue}!",
    "흐름이 {teamLead} 쪽으로 넘어갑니다! {red} 대 {blue}!",
    "리드를 {teamLead}이 가져갑니다! {red} 대 {blue}!",
  ],
  matchUpdate: [
    "현재 스코어 {red} 대 {blue}! {teamLead}이 {gap}점 앞서갑니다!",
    "경기 계속됩니다! 지금 스코어 {red} 대 {blue}, {teamLead} 리드입니다!",
    "점수가 움직이고 있습니다! {red} 대 {blue}, {teamLead}이 앞서고 있습니다!",
  ],
  matchUpdateTie: [
    "현재 스코어 {red} 대 {blue}, 양 팀이 팽팽한 접전을 벌이고 있습니다!",
    "지금은 {red} 대 {blue} 동점 상황입니다! 다음 문제가 승부처가 됩니다!",
  ],
  matchRound: [
    "다음 라운드로 넘어갑니다! 지금 스코어 {red} 대 {blue}!",
    "라운드 완료! 양 팀의 현재 스코어는 {red} 대 {blue}입니다!",
  ],
  victory: [
    "경기 종료! {teamLead}의 승리입니다! 최종 스코어 {red} 대 {blue}!",
    "끝났습니다! {teamLead}이 {red} 대 {blue}로 경기를 가져갑니다!",
  ],
  // #9: 결승 종료 — 최종 우승 세리머니.
  victoryFinal: [
    "결승전 종료! {teamLead}이 최종 우승을 차지합니다! 최종 스코어 {red} 대 {blue}!",
    "결승 중계, 이렇게 끝납니다! {teamLead}, 최종 우승입니다! {red} 대 {blue}!",
    "끝났습니다! {teamLead}의 최종 우승! 결승전 최종 스코어 {red} 대 {blue}!",
  ],
};

/* -------------------------------- 영어 -------------------------------- */

const EN = {
  hello: ["Caster mic is on! Let's call the BattleLingo broadcast together."],
  intro: [
    "Welcome to the Battlelingo broadcast booth. Twenty-five doors, one escape — and the race starts right now.",
    "This is the Battlelingo broadcast booth. Sit tight, the maze is about to get loud.",
    "Caster on! Let's follow every door, every mistake and every escape, live.",
  ],
  start: [
    "And they're off! {count} players are in the maze, and the first door is already a fight!",
    "The race is underway! {count} players charging at twenty-five doors. Who takes the crown?",
    "We are live! {count} players have entered the maze. Here we go!",
  ],
  lead: [
    "Lead change! {name} storms into first with {doors} doors cleared!",
    "{name} takes over the top spot — {doors} doors down! The crowd is on their feet!",
    "The board just flipped! {name} is your new leader at {doors} doors!",
    "Momentum shift! {name} moves to the front with {doors} doors open!",
  ],
  door: [
    "{name} clears door number {doors}! The pace is picking up!",
    "That's {doors} doors for {name} — {left} to go!",
    "{name} keeps rolling, {doors} doors down!",
    "{name} is through {doors} doors now. Still plenty of maze left!",
  ],
  boss: [
    "Here comes the boss door! {name} steps into the final gate!",
    "{name} is at the boss door — one mistake and it all slips away. Focus!",
    "Boss door for {name}! The whole arena is holding its breath!",
  ],
  bossCleared: [
    "Boss door down! {name} is through — the exit is in sight!",
    "Sheer nerve! {name} breaks the boss door open. Final sprint time!",
  ],
  lock: [
    "Oh, that hurts! {name} misses and the door locks for 1.5 seconds!",
    "A rare slip from {name} — a 1.5-second lockout! Those seconds matter!",
    "Bad timing! {name} is locked out for 1.5 seconds!",
  ],
  win: [
    "Escape! We have a champion! {name} clears the maze in {time}!",
    "{name} wins it! Twenty-five doors, {time}, absolutely stunning!",
    "It's over! {name} escapes in {time} and takes the top of the podium!",
  ],
  escape: [
    "{name} escapes as well! {time}!",
    "Another one out! {name} crosses the line in {time}!",
    "{name} is out of the maze — {time}!",
  ],
  matchStart: [
    "The match is live! Both teams open their first question!",
    "Here we go — the match starts, and the first question is on the board!",
  ],
  matchStartFinal: [
    "This is the GRAND FINAL broadcast! The championship is on the line right now!",
    "Welcome to the final! Win this match and take the championship!",
  ],
  matchLead: [
    "{team} pulls ahead! It's {red} to {blue}!",
    "The momentum swings to {team}! {red} to {blue}!",
    "{team} takes the lead — {red} to {blue}!",
  ],
  matchUpdate: [
    "Score update: it's {red} to {blue}! {team} leads by {gap}!",
    "Still going strong — {red} to {blue}, with {team} in front!",
    "The scoreboard keeps moving: {red} to {blue}, {team} ahead!",
  ],
  matchUpdateTie: [
    "It's all square at {red} to {blue}! Both teams are neck and neck!",
    "We're tied at {red} to {blue} — the next question could break it open!",
  ],
  matchRound: [
    "Moving to the next round! Current score, {red} to {blue}!",
    "Round complete! The teams stand at {red} to {blue}!",
  ],
  victory: [
    "That's the match! {team} wins it, {red} to {blue}!",
    "Final whistle! {team} takes it {red} to {blue}!",
  ],
  victoryFinal: [
    "The final is over! {team} are the CHAMPIONS! Final score {red} to {blue}!",
    "That's it — {team} take the championship! The final ends {red} to {blue}!",
  ],
};

const TABLES = { ko: KO, en: EN };

/**
 * 캐스터 멘트 한 줄을 만든다.
 * @param {string} kind start | lead | boss | bossCleared | lock | win | escape | intro | matchStart | matchLead | victory
 * @param {object} data name, doors, count, time, team, red, blue, gap
 * @param {"ko"|"en"} mode
 * @param {number} [seed] 같은 순간이 반복될 때 다른 표현을 고르는 값
 */
export function buildCasterLine(kind, data = {}, mode = "ko", seed = 0) {
  const table = TABLES[mode === "en" ? "en" : "ko"];
  let list = table[kind];
  const en = mode === "en";
  const vars = { ...data };
  if (vars.timeMs != null) vars.time = speakTime(vars.timeMs, mode);
  if (vars.team != null) vars.teamLead = withTeam(vars.team);
  // 점수는 항상 지금 값으로: red/blue 가 모두 숫자면 동점 여부·점수차를 여기서 다시 계산한다.
  const red = Number(vars.red);
  const blue = Number(vars.blue);
  const hasScore = vars.red != null && vars.blue != null && Number.isFinite(red) && Number.isFinite(blue);
  if (hasScore) vars.gap = Math.abs(red - blue);
  const tie = hasScore ? red === blue : Boolean(vars.tie);
  // #9: 결승 경기(vars.final)는 오프닝/우승 멘트를 전용 결승 문장으로 낸다.
  if (vars.final) {
    if (kind === "matchStart" && table.matchStartFinal) list = table.matchStartFinal;
    if (kind === "victory" && table.victoryFinal) list = table.victoryFinal;
  }
  if (kind === "matchUpdate") {
    // 동점은 점수가 정말 같을 때만. 0:0(아직 득점 전)에는 "동점" 진행 멘트를 내지 않는다.
    if (hasScore && red === 0 && blue === 0) return "";
    if (tie) list = table.matchUpdateTie;
    else if (!vars.teamLead) return "";
  }
  if (["matchLead", "matchRound", "victory"].includes(kind)) {
    if (kind !== "matchRound" && !vars.teamLead && !vars.team) return "";
  }
  if (!list) return "";
  const text = fill(pick(list, seed || Math.floor(Math.random() * 997)), vars);
  return text.replace(/\s+/g, " ").trim();
}
