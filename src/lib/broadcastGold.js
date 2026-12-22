// ================================================================
// 챔피언십 골드 & 딥 네이비 중계 보드 — 계산 + 다국어 실시간 해설
// ----------------------------------------------------------------
//  · momentumOf  : 양 팀 점수·정답률·콤보 기반 실시간 승률(모멘텀) %
//  · setScoreOf  : 5판 릴레이의 세트 스코어(라운드 승수)
//  · matchLines / escapeLines : 선택 언어로 실시간 중계 멘트를 만든다
// ================================================================
import { GAME_MAP } from "@/lib/games";
import { formatEscapeTime } from "@/lib/escapeRoom";

export const ESCAPE_DOOR_TOTAL = 25;

// 중계 티커 언어 선택기 — 성헌님이 정한 7개 언어
export const TICKER_LANGS = [
  { code: "ko", label: "한국어", short: "KO" },
  { code: "en", label: "English", short: "EN" },
  { code: "ja", label: "日本語", short: "JA" },
  { code: "zh", label: "中文", short: "ZH" },
  { code: "es", label: "Español", short: "ES" },
  { code: "vi", label: "Tiếng Việt", short: "VI" },
  { code: "fr", label: "Français", short: "FR" },
];

export const TICKER_LANG_CODES = TICKER_LANGS.map((item) => item.code);
export const TICKER_LANG_KEY = "bl-broadcast-ticker-lang";

export function normalizeTickerLang(code) {
  const value = String(code || "").trim().toLowerCase();
  return TICKER_LANG_CODES.includes(value) ? value : "ko";
}

export function tickerLangLabel(code) {
  return (TICKER_LANGS.find((item) => item.code === normalizeTickerLang(code)) || TICKER_LANGS[0]).label;
}

// ── 종목 이름(7개 언어) ─────────────────────────────────────────
const GAME_NAMES = {
  typing: {
    ko: "타자 배틀",
    en: "Typing Battle",
    ja: "タイピング対決",
    zh: "打字对决",
    es: "Duelo de mecanografía",
    vi: "Đấu gõ phím",
    fr: "Duel de frappe",
  },
  "sentence-order": {
    ko: "문장 배열",
    en: "Sentence Order",
    ja: "文の並べ替え",
    zh: "句子排序",
    es: "Orden de frase",
    vi: "Sắp xếp câu",
    fr: "Ordre de phrase",
  },
  "verb-typing": {
    ko: "동사 활용",
    en: "Verb Conjugation",
    ja: "動詞活用",
    zh: "动词活用",
    es: "Conjugación",
    vi: "Chia động từ",
    fr: "Conjugaison",
  },
  "fill-blank": {
    ko: "빈칸 채우기",
    en: "Fill in the Blank",
    ja: "空所補充",
    zh: "填空",
    es: "Completar el hueco",
    vi: "Điền chỗ trống",
    fr: "Texte à trous",
  },
  listening: {
    ko: "듣기 객관식",
    en: "Listening",
    ja: "聞き取り",
    zh: "听力",
    es: "Comprensión auditiva",
    vi: "Nghe hiểu",
    fr: "Écoute",
  },
  "listening-dictation": {
    ko: "듣기 받아쓰기",
    en: "Dictation",
    ja: "ディクテーション",
    zh: "听写",
    es: "Dictado",
    vi: "Chính tả",
    fr: "Dictée",
  },
  "image-click": {
    ko: "그림 찾기",
    en: "Image Match",
    ja: "絵合わせ",
    zh: "看图选词",
    es: "Asociar imagen",
    vi: "Chọn hình",
    fr: "Association d'images",
  },
  tikkitaka: {
    ko: "티키타카",
    en: "Tiki-Taka",
    ja: "ティキタカ",
    zh: "快速问答",
    es: "Tiki-Taka",
    vi: "Đối đáp",
    fr: "Tiki-Taka",
  },
};

export function gameNameIn(gameId, lang = "ko") {
  const code = normalizeTickerLang(lang);
  const row = GAME_NAMES[gameId];
  if (row) return row[code] || row.en || row.ko;
  return GAME_MAP[gameId]?.en || GAME_MAP[gameId]?.ko || gameId || "";
}

// ── 실시간 승률(모멘텀) ─────────────────────────────────────────
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function momentumOf(model) {
  const redScore = Number(model?.red?.score) || 0;
  const blueScore = Number(model?.blue?.score) || 0;

  if (model?.finished) {
    if (model.winnerSide === "red") return { red: 100, blue: 0, live: false };
    if (model.winnerSide === "blue") return { red: 0, blue: 100, live: false };
    return { red: 50, blue: 50, live: false };
  }

  const total = redScore + blueScore;
  // 점수 차를 그대로 비율로 쓰면 1:0에서 100%가 되어 버린다. 차이를 눌러 부드러운 승률 곡선으로.
  const diff = redScore - blueScore;
  const scoreProb = total > 0 ? 0.5 + 0.5 * Math.tanh(diff / (total + 4)) : 0.5;

  const redPlayers = model?.red?.players || [];
  const bluePlayers = model?.blue?.players || [];
  const comboOf = (list) => list.reduce((sum, player) => sum + (Number(player?.combo) || 0), 0);
  const redCombo = comboOf(redPlayers);
  const blueCombo = comboOf(bluePlayers);

  const acc = model?.teamAccuracy;
  const redAcc = Number(acc?.red) || 0;
  const blueAcc = Number(acc?.blue) || 0;

  // 있는 신호만 가중 평균한다(정답률·콤보가 없을 때 50%로 끌어내리지 않는다).
  const signals = [{ weight: 0.7, value: scoreProb }];
  if (redAcc + blueAcc > 0) signals.push({ weight: 0.18, value: redAcc / (redAcc + blueAcc) });
  if (redCombo + blueCombo > 0) signals.push({ weight: 0.12, value: redCombo / (redCombo + blueCombo) });

  const weightSum = signals.reduce((sum, item) => sum + item.weight, 0);
  const prob = signals.reduce((sum, item) => sum + item.weight * item.value, 0) / weightSum;
  const red = Math.round(clamp(prob, 0.12, 0.88) * 100);
  return { red, blue: 100 - red, live: total > 0 || redCombo + blueCombo > 0 };
}

// ── 세트 스코어 ────────────────────────────────────────────────
export function setScoreOf(model) {
  const rounds = model?.sheet?.rounds || [];
  let red = 0;
  let blue = 0;
  rounds.forEach((round) => {
    const a = Number(round?.red?.score) || 0;
    const b = Number(round?.blue?.score) || 0;
    if (a > b) red += 1;
    else if (b > a) blue += 1;
  });
  const total = rounds.length || Number(model?.total) || 1;
  return { red, blue, total };
}

export function nextGameOf(model) {
  const lineup = (model?.room?.relay_games || []).slice(0, 5);
  if (!model?.relay || !lineup.length) return "";
  const next = lineup[Number(model.round) || 0];
  return next ? gameNameIn(next, model?.lang || "ko") : "";
}

// ================================================================
// 다국어 해설 문장
// ================================================================
const fmtPct = (value) => `${Math.round(Number(value) || 0)}%`;

function matchContext(model, lang = "ko") {
  const redScore = Number(model?.red?.score) || 0;
  const blueScore = Number(model?.blue?.score) || 0;
  const redLabel = model?.red?.label || "RED";
  const blueLabel = model?.blue?.label || "BLUE";
  const leaderSide = redScore === blueScore ? "tie" : redScore > blueScore ? "red" : "blue";
  const momentum = momentumOf(model);
  const players = [...(model?.red?.players || []), ...(model?.blue?.players || [])];
  const set = setScoreOf(model);
  const lineup = (model?.room?.relay_games || []).slice(0, 5);
  const nextGameId = model?.relay ? lineup[Number(model.round)] : "";
  return {
    nextGame: nextGameId ? gameNameIn(nextGameId, lang) : "",
    redScore,
    blueScore,
    redLabel,
    blueLabel,
    leaderSide,
    leader: leaderSide === "red" ? redLabel : blueLabel,
    gap: Math.abs(redScore - blueScore),
    momentum,
    set,
    round: Number(model?.round) || 1,
    total: Number(model?.total) || 1,
    game: model?.gameId || "",
    stage: model?.stage || "",
    mode: String(model?.mode || "3v3").replace("v", ":"),
    players: players.length,
    submitted: Number(model?.submittedCount) || 0,
    audience: Number(model?.audience?.responses) || 0,
    accuracy: model?.teamAccuracy || null,
    winner: model?.winnerLabel || "",
    finished: Boolean(model?.finished),
    relay: Boolean(model?.relay),
    tournament: model?.tournament?.name || "",
  };
}

const MATCH_TEXT = {
  ko: {
    program: (c) => c.tournament || "BATTLELINGO 한국어 월드컵",
    round: (c) => `GAME ${c.round}/${c.total} · ${gameNameIn(c.game, "ko")}`,
    score: (c) => `RED ${c.redLabel} ${c.redScore} : ${c.blueScore} BLUE ${c.blueLabel}`,
    lead: (c) =>
      c.leaderSide === "tie"
        ? `${c.redScore} : ${c.blueScore} 동점! 승부를 알 수 없습니다.`
        : `${c.leader} 팀이 ${c.gap}점 앞서 달리고 있습니다.`,
    momentum: (c) => `실시간 승률 RED ${c.momentum.red}% · BLUE ${c.momentum.blue}%`,
    accuracy: (c) =>
      c.accuracy && (Number(c.accuracy.red) || Number(c.accuracy.blue))
        ? `팀 정답률 RED ${fmtPct(c.accuracy.red)} · BLUE ${fmtPct(c.accuracy.blue)}`
        : "",
    submit: (c) => (c.players ? `${c.players}명 중 ${c.submitted}명이 답을 제출했습니다.` : ""),
    audience: (c) => (c.audience ? `관중 ${c.audience.toLocaleString("en-US")}명이 QR로 함께 풀고 있습니다.` : ""),
    finished: (c) => `경기 종료! ${c.winner} 승리 — 최종 ${c.redScore} : ${c.blueScore}`,
    nextRound: (c) => (c.nextGame ? `다음 종목은 ${c.nextGame}입니다.` : ""),
  },
  en: {
    program: (c) => c.tournament || "BATTLELINGO KOREAN WORLD CUP",
    round: (c) => `GAME ${c.round}/${c.total} · ${gameNameIn(c.game, "en")}`,
    score: (c) => `RED ${c.redLabel} ${c.redScore} : ${c.blueScore} BLUE ${c.blueLabel}`,
    lead: (c) =>
      c.leaderSide === "tie"
        ? `All square at ${c.redScore}-${c.blueScore} — anyone's game.`
        : `${c.leader} leads by ${c.gap} point${c.gap === 1 ? "" : "s"}.`,
    momentum: (c) => `Live win probability RED ${c.momentum.red}% · BLUE ${c.momentum.blue}%`,
    accuracy: (c) =>
      c.accuracy && (Number(c.accuracy.red) || Number(c.accuracy.blue))
        ? `Team accuracy RED ${fmtPct(c.accuracy.red)} · BLUE ${fmtPct(c.accuracy.blue)}`
        : "",
    submit: (c) => (c.players ? `${c.submitted} of ${c.players} players have submitted.` : ""),
    audience: (c) => (c.audience ? `${c.audience.toLocaleString("en-US")} fans are playing along by QR.` : ""),
    finished: (c) => `Game over! ${c.winner} wins it ${c.redScore} : ${c.blueScore}.`,
    nextRound: (c) => (c.nextGame ? `Up next: ${c.nextGame}.` : ""),
  },
  ja: {
    program: (c) => c.tournament || "BATTLELINGO 韓国語ワールドカップ",
    round: (c) => `GAME ${c.round}/${c.total} · ${gameNameIn(c.game, "ja")}`,
    score: (c) => `RED ${c.redLabel} ${c.redScore} : ${c.blueScore} BLUE ${c.blueLabel}`,
    lead: (c) =>
      c.leaderSide === "tie"
        ? `${c.redScore} : ${c.blueScore} の同点、まだ勝負は分かりません。`
        : `${c.leader} が ${c.gap} 点リードしています。`,
    momentum: (c) => `リアルタイム勝率 RED ${c.momentum.red}% · BLUE ${c.momentum.blue}%`,
    accuracy: (c) =>
      c.accuracy && (Number(c.accuracy.red) || Number(c.accuracy.blue))
        ? `チーム正答率 RED ${fmtPct(c.accuracy.red)} · BLUE ${fmtPct(c.accuracy.blue)}`
        : "",
    submit: (c) => (c.players ? `${c.players}人中${c.submitted}人が解答を送信しました。` : ""),
    audience: (c) => (c.audience ? `観客${c.audience.toLocaleString("en-US")}人がQRで一緒に挑戦中です。` : ""),
    finished: (c) => `試合終了！${c.winner} の勝利、${c.redScore} : ${c.blueScore}。`,
    nextRound: (c) => (c.nextGame ? `次の種目は${c.nextGame}です。` : ""),
  },
  zh: {
    program: (c) => c.tournament || "BATTLELINGO 韩语世界杯",
    round: (c) => `第 ${c.round}/${c.total} 局 · ${gameNameIn(c.game, "zh")}`,
    score: (c) => `RED ${c.redLabel} ${c.redScore} : ${c.blueScore} BLUE ${c.blueLabel}`,
    lead: (c) =>
      c.leaderSide === "tie" ? `${c.redScore} : ${c.blueScore} 平分，胜负未定。` : `${c.leader} 队领先 ${c.gap} 分。`,
    momentum: (c) => `实时胜率 RED ${c.momentum.red}% · BLUE ${c.momentum.blue}%`,
    accuracy: (c) =>
      c.accuracy && (Number(c.accuracy.red) || Number(c.accuracy.blue))
        ? `队伍正确率 RED ${fmtPct(c.accuracy.red)} · BLUE ${fmtPct(c.accuracy.blue)}`
        : "",
    submit: (c) => (c.players ? `${c.players} 名选手中 ${c.submitted} 名已提交答案。` : ""),
    audience: (c) => (c.audience ? `${c.audience.toLocaleString("en-US")} 名观众正通过二维码一起答题。` : ""),
    finished: (c) => `比赛结束！${c.winner} 获胜，${c.redScore} : ${c.blueScore}。`,
    nextRound: (c) => (c.nextGame ? `下一项是${c.nextGame}。` : ""),
  },
  es: {
    program: (c) => c.tournament || "BATTLELINGO COPA MUNDIAL DE COREANO",
    round: (c) => `RONDA ${c.round}/${c.total} · ${gameNameIn(c.game, "es")}`,
    score: (c) => `RED ${c.redLabel} ${c.redScore} : ${c.blueScore} BLUE ${c.blueLabel}`,
    lead: (c) =>
      c.leaderSide === "tie"
        ? `Empate ${c.redScore} : ${c.blueScore}, todo por decidir.`
        : `${c.leader} gana por ${c.gap} punto${c.gap === 1 ? "" : "s"}.`,
    momentum: (c) => `Probabilidad de victoria RED ${c.momentum.red}% · BLUE ${c.momentum.blue}%`,
    accuracy: (c) =>
      c.accuracy && (Number(c.accuracy.red) || Number(c.accuracy.blue))
        ? `Precisión RED ${fmtPct(c.accuracy.red)} · BLUE ${fmtPct(c.accuracy.blue)}`
        : "",
    submit: (c) => (c.players ? `${c.submitted} de ${c.players} jugadores han enviado.` : ""),
    audience: (c) => (c.audience ? `${c.audience.toLocaleString("en-US")} espectadores juegan con el QR.` : ""),
    finished: (c) => `¡Fin del partido! Gana ${c.winner} ${c.redScore} : ${c.blueScore}.`,
    nextRound: (c) => (c.nextGame ? `Siguiente prueba: ${c.nextGame}.` : ""),
  },
  vi: {
    program: (c) => c.tournament || "BATTLELINGO CÚP THẾ GIỚI TIẾNG HÀN",
    round: (c) => `VÁN ${c.round}/${c.total} · ${gameNameIn(c.game, "vi")}`,
    score: (c) => `RED ${c.redLabel} ${c.redScore} : ${c.blueScore} BLUE ${c.blueLabel}`,
    lead: (c) =>
      c.leaderSide === "tie"
        ? `Hòa ${c.redScore} : ${c.blueScore}, chưa biết ai thắng.`
        : `${c.leader} đang dẫn ${c.gap} điểm.`,
    momentum: (c) => `Tỷ lệ thắng RED ${c.momentum.red}% · BLUE ${c.momentum.blue}%`,
    accuracy: (c) =>
      c.accuracy && (Number(c.accuracy.red) || Number(c.accuracy.blue))
        ? `Độ chính xác RED ${fmtPct(c.accuracy.red)} · BLUE ${fmtPct(c.accuracy.blue)}`
        : "",
    submit: (c) => (c.players ? `${c.submitted}/${c.players} người chơi đã nộp bài.` : ""),
    audience: (c) => (c.audience ? `${c.audience.toLocaleString("en-US")} khán giả đang chơi cùng qua QR.` : ""),
    finished: (c) => `Kết thúc! ${c.winner} thắng ${c.redScore} : ${c.blueScore}.`,
    nextRound: (c) => (c.nextGame ? `Nội dung tiếp theo: ${c.nextGame}.` : ""),
  },
  fr: {
    program: (c) => c.tournament || "BATTLELINGO COUPE DU MONDE DU CORÉEN",
    round: (c) => `MANCHE ${c.round}/${c.total} · ${gameNameIn(c.game, "fr")}`,
    score: (c) => `RED ${c.redLabel} ${c.redScore} : ${c.blueScore} BLUE ${c.blueLabel}`,
    lead: (c) =>
      c.leaderSide === "tie"
        ? `Égalité ${c.redScore} : ${c.blueScore}, tout reste ouvert.`
        : `${c.leader} mène de ${c.gap} point${c.gap === 1 ? "" : "s"}.`,
    momentum: (c) => `Probabilité de victoire RED ${c.momentum.red}% · BLUE ${c.momentum.blue}%`,
    accuracy: (c) =>
      c.accuracy && (Number(c.accuracy.red) || Number(c.accuracy.blue))
        ? `Précision RED ${fmtPct(c.accuracy.red)} · BLUE ${fmtPct(c.accuracy.blue)}`
        : "",
    submit: (c) => (c.players ? `${c.submitted} joueur(s) sur ${c.players} ont validé.` : ""),
    audience: (c) => (c.audience ? `${c.audience.toLocaleString("en-US")} spectateurs jouent avec le QR.` : ""),
    finished: (c) => `Fin du match ! ${c.winner} l'emporte ${c.redScore} : ${c.blueScore}.`,
    nextRound: (c) => (c.nextGame ? `Prochaine épreuve : ${c.nextGame}.` : ""),
  },
};

const EVENT_TEXT = {
  ko: {
    correct: (e) => `${e.name} 선수 정답! +${e.delta}점`,
    combo: (e) => `${e.name} 선수 ${e.combo}연속 정답! 기세가 무섭습니다.`,
    wrong: (e) => `${e.name} 선수 오답 — 붉은 경고가 켜졌습니다.`,
    door: (e) => `${e.name} 선수가 ${e.icon || "🚪"} ${e.door}번 문을 열었습니다!`,
    lock: (e) => `${e.name} 선수 오답 — 문이 1.5초 잠겼습니다.`,
    escaped: (e) => `${e.name} 선수 탈출 성공! 🎉 기록 ${e.time}.`,
  },
  en: {
    correct: (e) => `${e.name} is correct! +${e.delta}`,
    combo: (e) => `${e.name} is on a ${e.combo}-answer streak!`,
    wrong: (e) => `${e.name} misses it — red warning.`,
    door: (e) => `${e.name} opens ${e.icon || "🚪"} door ${e.door}!`,
    lock: (e) => `${e.name} is wrong — door locked for 1.5s.`,
    escaped: (e) => `${e.name} escapes! 🎉 ${e.time}`,
  },
  ja: {
    correct: (e) => `${e.name} 正解！ +${e.delta}点`,
    combo: (e) => `${e.name} ${e.combo}連続正解！`,
    wrong: (e) => `${e.name} 誤答 — 赤い警告。`,
    door: (e) => `${e.name} が ${e.icon || "🚪"} ${e.door} 番の扉を開けました！`,
    lock: (e) => `${e.name} 誤答 — 扉が1.5秒ロック。`,
    escaped: (e) => `${e.name} が脱出！ 🎉 記録 ${e.time}。`,
  },
  zh: {
    correct: (e) => `${e.name} 答对！ +${e.delta} 分`,
    combo: (e) => `${e.name} 连续答对 ${e.combo} 题！`,
    wrong: (e) => `${e.name} 答错 — 红色警告。`,
    door: (e) => `${e.name} 打开了 ${e.icon || "🚪"} 第 ${e.door} 道门！`,
    lock: (e) => `${e.name} 答错 — 门锁闭 1.5 秒。`,
    escaped: (e) => `${e.name} 成功逃脱！🎉 用时 ${e.time}。`,
  },
  es: {
    correct: (e) => `¡${e.name} acierta! +${e.delta}`,
    combo: (e) => `¡${e.name} suma ${e.combo} aciertos seguidos!`,
    wrong: (e) => `${e.name} falla — aviso rojo.`,
    door: (e) => `¡${e.name} abre la ${e.icon || "🚪"} puerta ${e.door}!`,
    lock: (e) => `${e.name} falla — puerta bloqueada 1,5 s.`,
    escaped: (e) => `¡${e.name} escapa! 🎉 ${e.time}`,
  },
  vi: {
    correct: (e) => `${e.name} trả lời đúng! +${e.delta}`,
    combo: (e) => `${e.name} đúng ${e.combo} câu liên tiếp!`,
    wrong: (e) => `${e.name} trả lời sai — cảnh báo đỏ.`,
    door: (e) => `${e.name} mở ${e.icon || "🚪"} cửa ${e.door}!`,
    lock: (e) => `${e.name} trả lời sai — cửa bị khóa 1,5 giây.`,
    escaped: (e) => `${e.name} đã thoát! 🎉 Thời gian ${e.time}.`,
  },
  fr: {
    correct: (e) => `${e.name} trouve la réponse ! +${e.delta}`,
    combo: (e) => `${e.name} enchaîne ${e.combo} bonnes réponses !`,
    wrong: (e) => `${e.name} se trompe — alerte rouge.`,
    door: (e) => `${e.name} ouvre la ${e.icon || "🚪"} porte ${e.door} !`,
    lock: (e) => `${e.name} se trompe — porte verrouillée 1,5 s.`,
    escaped: (e) => `${e.name} s'échappe ! 🎉 ${e.time}`,
  },
};

const t = (table, lang) => table[normalizeTickerLang(lang)] || table.ko;

// 경기 중계 문장 — 최신 이벤트를 앞에, 그다음 현재 상태 요약.
export function matchLines(model, lang = "ko", events = []) {
  if (!model) return [];
  const text = t(MATCH_TEXT, lang);
  const eventsText = t(EVENT_TEXT, lang);
  const ctx = matchContext(model, lang);
  const lines = [];

  // 2026-12-22: 경기 종료 뒤에는 최종 스코어 한 줄만 — 예전 이벤트·옛 최종 스코어가
  // 440:0 · 440:190 처럼 둘 다 흔들리던 문제를 없앤다.
  if (ctx.finished) {
    return [text.finished(ctx), text.score(ctx), text.program(ctx)].filter((line) => line && String(line).trim());
  }

  events.forEach((event) => {
    const build = eventsText[event.kind];
    if (build) lines.push(build(event));
  });

  if (ctx.finished) {
    lines.push(text.finished(ctx), text.score(ctx));
  } else {
    lines.push(text.lead(ctx), text.momentum(ctx));
    lines.push(text.round(ctx));
    const accuracy = text.accuracy(ctx);
    if (accuracy) lines.push(accuracy);
    const submit = text.submit(ctx);
    if (submit) lines.push(submit);
    const audience = text.audience(ctx);
    if (audience) lines.push(audience);
    const next = text.nextRound(ctx);
    if (next) lines.push(next);
  }

  lines.push(text.program(ctx));
  return lines.filter((line) => line && String(line).trim());
}

// 방탈출 중계 문장
const ESCAPE_TEXT = {
  ko: {
    intro: (c) => `${c.count}명의 선수가 25개의 문을 열며 탈출을 노립니다.`,
    lead: (c) => (c.lead ? `선두는 ${c.lead.name} — ${c.lead.doors}/25문.` : ""),
    gap: (c) => (c.lead && c.second ? `2위와 ${c.gap}문 차입니다.` : ""),
    escaped: (c) => (c.escaped ? `${c.escaped}명이 이미 탈출에 성공했습니다.` : ""),
    active: (c) => (c.active ? `${c.active.name} 선수가 ${c.active.door}번 문에 도전 중입니다.` : ""),
    alive: (c) => (c.count ? `${c.alive}명이 아직 미로를 탐색 중입니다.` : ""),
    rules: () => "쉬움 12 · 보통 10 · 보스 3, 오답은 1.5초 잠금.",
    empty: () => "참가자를 기다리고 있습니다. 대기실에서 선수를 기다리는 중입니다.",
    program: (c) => c.eventName || "BATTLELINGO 방탈출 챔피언십",
  },
  en: {
    intro: (c) => `${c.count} players are racing through 25 doors.`,
    lead: (c) => (c.lead ? `${c.lead.name} leads with ${c.lead.doors}/25 doors.` : ""),
    gap: (c) => (c.lead && c.second ? `The gap to second is ${c.gap} door(s).` : ""),
    escaped: (c) => (c.escaped ? `${c.escaped} players have already escaped.` : ""),
    active: (c) => (c.active ? `${c.active.name} is attempting door ${c.active.door}.` : ""),
    alive: (c) => (c.count ? `${c.alive} players are still exploring the maze.` : ""),
    rules: () => "Easy 12 · Normal 10 · Boss 3; a wrong answer locks for 1.5 seconds.",
    empty: () => "Waiting for players to join the escape room.",
    program: (c) => c.eventName || "BATTLELINGO ESCAPE CHAMPIONSHIP",
  },
  ja: {
    intro: (c) => `${c.count}人が25の扉を開けて脱出を目指しています。`,
    lead: (c) => (c.lead ? `首位は ${c.lead.name}、${c.lead.doors}/25扉。` : ""),
    gap: (c) => (c.lead && c.second ? `2位とは ${c.gap} 扉差です。` : ""),
    escaped: (c) => (c.escaped ? `${c.escaped}人がすでに脱出しました。` : ""),
    active: (c) => (c.active ? `${c.active.name} が ${c.active.door} 番の扉に挑戦中です。` : ""),
    alive: (c) => (c.count ? `${c.alive}人がまだ迷路を探索中です。` : ""),
    rules: () => "かんたん12・ふつう10・ボス3、誤答は1.5秒ロック。",
    empty: () => "参加者を待っています。",
    program: (c) => c.eventName || "BATTLELINGO 脱出チャンピオンシップ",
  },
  zh: {
    intro: (c) => `${c.count} 名选手正在挑战 25 道门。`,
    lead: (c) => (c.lead ? `${c.lead.name} 领先，已通过 ${c.lead.doors}/25 道门。` : ""),
    gap: (c) => (c.lead && c.second ? `与第二名相差 ${c.gap} 道门。` : ""),
    escaped: (c) => (c.escaped ? `${c.escaped} 名选手已成功逃脱。` : ""),
    active: (c) => (c.active ? `${c.active.name} 正在挑战第 ${c.active.door} 道门。` : ""),
    alive: (c) => (c.count ? `还有 ${c.alive} 名选手在迷宫中探索。` : ""),
    rules: () => "简单 12 · 普通 10 · 首领 3，答错锁定 1.5 秒。",
    empty: () => "正在等待选手加入。",
    program: (c) => c.eventName || "BATTLELINGO 密室挑战赛",
  },
  es: {
    intro: (c) => `${c.count} jugadores compiten por 25 puertas.`,
    lead: (c) => (c.lead ? `${c.lead.name} lidera con ${c.lead.doors}/25 puertas.` : ""),
    gap: (c) => (c.lead && c.second ? `Diferencia con el segundo: ${c.gap} puerta(s).` : ""),
    escaped: (c) => (c.escaped ? `${c.escaped} jugadores ya han escapado.` : ""),
    active: (c) => (c.active ? `${c.active.name} intenta la puerta ${c.active.door}.` : ""),
    alive: (c) => (c.count ? `${c.alive} jugadores siguen explorando.` : ""),
    rules: () => "Fácil 12 · Normal 10 · Jefe 3; un fallo bloquea 1,5 s.",
    empty: () => "Esperando jugadores en la sala.",
    program: (c) => c.eventName || "BATTLELINGO CAMPEONATO ESCAPE",
  },
  vi: {
    intro: (c) => `${c.count} người chơi đang chinh phục 25 cánh cửa.`,
    lead: (c) => (c.lead ? `${c.lead.name} dẫn đầu với ${c.lead.doors}/25 cửa.` : ""),
    gap: (c) => (c.lead && c.second ? `Cách người thứ hai ${c.gap} cửa.` : ""),
    escaped: (c) => (c.escaped ? `${c.escaped} người đã thoát thành công.` : ""),
    active: (c) => (c.active ? `${c.active.name} đang thử cửa ${c.active.door}.` : ""),
    alive: (c) => (c.count ? `${c.alive} người vẫn đang tìm đường.` : ""),
    rules: () => "Dễ 12 · Thường 10 · Trùm 3, sai bị khóa 1,5 giây.",
    empty: () => "Đang chờ người chơi vào phòng.",
    program: (c) => c.eventName || "BATTLELINGO GIẢI ĐẤU THOÁT HIỂM",
  },
  fr: {
    intro: (c) => `${c.count} joueurs affrontent 25 portes.`,
    lead: (c) => (c.lead ? `${c.lead.name} mène avec ${c.lead.doors}/25 portes.` : ""),
    gap: (c) => (c.lead && c.second ? `${c.gap} porte(s) d'écart avec le deuxième.` : ""),
    escaped: (c) => (c.escaped ? `${c.escaped} joueurs se sont déjà échappés.` : ""),
    active: (c) => (c.active ? `${c.active.name} tente la porte ${c.active.door}.` : ""),
    alive: (c) => (c.count ? `${c.alive} joueurs explorent encore.` : ""),
    rules: () => "Facile 12 · Normal 10 · Boss 3 ; une erreur verrouille 1,5 s.",
    empty: () => "En attente de joueurs dans la salle.",
    program: (c) => c.eventName || "BATTLELINGO CHAMPIONNAT ESCAPE",
  },
};

export function escapeLines({ rows = [], lang = "ko", events = [], eventName = "" }) {
  const text = t(ESCAPE_TEXT, lang);
  const eventsText = t(EVENT_TEXT, lang);
  const list = (rows || []).filter(Boolean);
  const lead = list[0] || null;
  const second = list[1] || null;
  const doorsOf = (row) => Math.min(ESCAPE_DOOR_TOTAL, Number(row?.doors) || 0);
  const escapedRows = list.filter((row) => row.escapedMs != null);
  const active = list.find((row) => row.activeDoor) || null;
  const ctx = {
    count: list.length,
    lead: lead ? { name: lead.name, doors: doorsOf(lead) } : null,
    second: second ? { name: second.name, doors: doorsOf(second) } : null,
    gap: lead && second ? Math.max(0, doorsOf(lead) - doorsOf(second)) : 0,
    escaped: escapedRows.length,
    alive: list.length - escapedRows.length,
    active: active ? { name: active.name, door: active.activeDoor } : null,
    eventName,
  };

  const lines = [];
  events.forEach((event) => {
    if (event.kind === "escaped") {
      lines.push(eventsText.escaped({ name: event.name, time: event.time }));
      return;
    }
    const build = eventsText[event.kind];
    if (build) lines.push(build(event));
  });

  if (!list.length) {
    lines.push(text.empty(), text.rules());
    return lines.filter(Boolean);
  }

  [text.intro(ctx), text.lead(ctx), text.gap(ctx), text.escaped(ctx), text.active(ctx), text.alive(ctx), text.rules()]
    .filter(Boolean)
    .forEach((line) => lines.push(line));
  lines.push(text.program(ctx));
  return lines.filter((line) => line && String(line).trim());
}

export function escapeTimeText(ms) {
  return formatEscapeTime(ms);
}
