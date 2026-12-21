// 대회 시각 도우미 (KST) — /tournaments 목록과 마이페이지 '오늘의 대회 3단계 카드'가 함께 쓴다.
// 날짜·시각 계산만 한다(데이터 쓰기 없음).

export function kstDateParts(value) {
  const ms = typeof value === "number" ? value : Date.parse(String(value || ""));
  if (!Number.isFinite(ms)) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .formatToParts(new Date(ms))
    .reduce((acc, part) => {
      if (part.type !== "literal") acc[part.type] = part.value;
      return acc;
    }, {});
  const hour = String(Number(parts.hour) % 24).padStart(2, "0");
  return {
    dateKey: `${parts.year}-${parts.month}-${parts.day}`,
    month: parts.month,
    day: parts.day,
    hhmm: `${hour}:${parts.minute}`,
    minutes: Number(hour) * 60 + Number(parts.minute),
  };
}

// 오늘 밤 23:00 KST · 오늘 14:00 KST · 12. 19. 20:00 KST
export function startTimeLabel(value, now) {
  const start = kstDateParts(value);
  if (!start) return "-";
  const today = kstDateParts(now);
  if (today && start.dateKey === today.dateKey) {
    return start.minutes >= 18 * 60 ? `오늘 밤 ${start.hhmm} KST` : `오늘 ${start.hhmm} KST`;
  }
  return `${start.month}. ${start.day}. ${start.hhmm} KST`;
}

// upcoming = 시작 전 · live = 오늘 진행 중 · finished = 종료 · past = 지난 날짜 대회(기록행)
export function tournamentPhaseOf(tournament, now) {
  if (tournament?.status === "finished" || tournament?.champion) return "finished";
  const startsMs = Date.parse(tournament?.starts_at || "");
  const endsMs = Date.parse(tournament?.ends_at || "");
  if (Number.isFinite(endsMs) && endsMs <= now) return "finished";
  if (!Number.isFinite(startsMs)) return "live";
  if (startsMs > now) return "upcoming";
  const start = kstDateParts(startsMs);
  const today = kstDateParts(now);
  if (start && today && start.dateKey !== today.dateKey) return "past";
  return "live";
}
