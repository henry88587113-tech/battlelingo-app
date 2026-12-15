import { useEffect, useMemo, useState } from "react";
import { Loader2, Minus, Plus, Rocket, Swords, Timer, Trophy, Users } from "lucide-react";
import EscapeQuestionPicker from "@/components/escape/EscapeQuestionPicker";
import {
  DEFAULT_TIER_COUNTS,
  ESCAPE_DOORS,
  ESCAPE_TEAM_ROOM_PLAYERS,
  ESCAPE_TEAM_SIZE,
  ESCAPE_TIER_ORDER,
  ESCAPE_TIERS,
  normalizeTierCounts,
} from "@/lib/escapeRoom";
import { autoEscapeSelection, escapePoolFor, escapeSelectionStatus } from "@/lib/escapePool";
import { useLang } from "@/lib/utils";

const PRESETS = [
  { id: "standard", ko: "표준 12·10·3", en: "Standard", counts: { easy: 12, normal: 10, boss: 3 } },
  { id: "easy", ko: "쉬움 위주 15·8·2", en: "Easy", counts: { easy: 15, normal: 8, boss: 2 } },
  { id: "boss", ko: "보스 위주 9·11·5", en: "Boss", counts: { easy: 9, normal: 11, boss: 5 } },
];

/**
 * 방탈출 대회 만들기 — 방(실시간 경주)/예선 기록전 공통 폼.
 * 주최자가 25문항을 난이도별로 자동 배분하거나 직접 고른다.
 */
export default function EscapeEventForm({
  defaultMode = "room",
  busy = false,
  error = "",
  submitLabel,
  onSubmit,
  showStartsAt = true,
}) {
  const [mode, setMode] = useState(defaultMode);
  // 방 게임 방식 — 개인전 / 3:3 팀전(블루 3 vs 레드 3).
  const [teamMode, setTeamMode] = useState("solo");
  const [name, setName] = useState("");
  const [language, setLanguage] = useState("ko");
  const [capacity, setCapacity] = useState(defaultMode === "qualifier" ? "100" : "8");
  const [startsAt, setStartsAt] = useState("");
  const [tierCounts, setTierCounts] = useState(DEFAULT_TIER_COUNTS);
  const [questionMode, setQuestionMode] = useState("auto");
  const [selection, setSelection] = useState([]);
  // 자동 배분은 폼을 열 때마다 다른 25문을 뽑는다(같은 문항 재사용 방지).
  const [autoSeed] = useState(() => Math.floor(Math.random() * 900000) + 1000);

  const [uiLang] = useLang();
  const ko = uiLang !== "en";
  const pool = useMemo(() => escapePoolFor(language), [language]);
  const status = useMemo(() => escapeSelectionStatus(pool, selection, tierCounts), [pool, selection, tierCounts]);
  const tierCheck = normalizeTierCounts(tierCounts);

  useEffect(() => {
    if (questionMode === "auto") setSelection(autoEscapeSelection(pool, tierCounts, autoSeed));
  }, [pool, tierCounts, questionMode, autoSeed]);

  useEffect(() => {
    // 언어를 바꾸면 문항 키가 달라진다 → 다시 고르게 한다.
    setSelection((current) => current.filter((item) => pool.some((question) => question.key === item.key)));
  }, [pool]);

  const changeMode = (next) => {
    setMode(next);
    setCapacity(next === "qualifier" ? "100" : teamMode === "team3v3" ? String(ESCAPE_TEAM_ROOM_PLAYERS) : "8");
  };

  // 3:3 팀전을 고르면 정원은 6명(블루 3 · 레드 3)으로 고정된다.
  const changeTeamMode = (next) => {
    setTeamMode(next);
    setCapacity(next === "team3v3" ? String(ESCAPE_TEAM_ROOM_PLAYERS) : "8");
  };
  const teamRoom = mode === "room" && teamMode === "team3v3";

  // 정원 — 입력한 숫자 그대로가 방의 정원이 된다. 비었거나 0 이면 기본값(8, 예선 100).
  const capacityMax = mode === "qualifier" ? 2000 : 100;
  const capacityNum = useMemo(() => {
    if (teamRoom) return ESCAPE_TEAM_ROOM_PLAYERS;
    const n = Math.round(Number(String(capacity).replace(/[^0-9]/g, "")));
    if (!Number.isFinite(n) || n < 1) return mode === "qualifier" ? 100 : 8;
    return Math.max(1, Math.min(capacityMax, n));
  }, [capacity, capacityMax, mode, teamRoom]);

  const changeTier = (tier, delta) => {
    const next = { ...tierCounts, [tier]: Math.max(0, Math.min(25, (tierCounts[tier] || 0) + delta)) };
    if (normalizeTierCounts(next).total > ESCAPE_DOORS) return;
    setTierCounts(next);
  };

  const submit = () => {
    if (busy) return;
    const payload = {
      mode,
      name: name.trim() || (mode === "qualifier" ? (ko ? "방탈출 예선 기록전" : "Escape Qualifier") : ko ? "25문항 방탈출 대회" : "25-Door Escape"),
      language,
      capacity: capacityNum,
      startsAt,
      tierCounts,
      selection,
      questionMode,
      teamMode: mode === "room" ? teamMode : "solo",
    };
    onSubmit?.(payload);
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-1 rounded-xl border border-white/10 bg-black/25 p-1">
        {[
          { id: "room", ko: "지금 방 열기", en: "Open room", icon: Users },
          { id: "qualifier", ko: "예선 기록전", en: "Qualifier", icon: Trophy },
        ].map((option) => {
          const Icon = option.icon;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => changeMode(option.id)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-medium transition ${
                mode === option.id ? "bg-cyan-400 text-[#04101a]" : "text-slate-400 hover:bg-white/5"
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {ko ? option.ko : option.en}
            </button>
          );
        })}
      </div>

      <p className="text-[11px] leading-relaxed text-slate-500">
        {mode === "room"
          ? ko
            ? "대기실에서 3·2·1 동시 출발 후 각자 같은 미로·같은 25문으로 겨루고, 탈출 기록으로 순위를 정합니다. 문마다 4지선다·타이핑·문장 나열 미션이 나오고 보스 문은 연속 3~5문제를 맞혀야 열립니다."
            : "Everyone starts on 3·2·1 with the same maze and same 25 doors; escape time decides the ranking. Doors mix multiple choice, typing and sentence order, and boss doors need 3–5 in a row."
          : ko
            ? "참가자는 각자 1회 도전해 완주 기록(문 25개 + 1/1000초)만 제출합니다. 최대 1,000명+ 규모의 예선에 맞춘 경량 구조입니다."
            : "Each player runs once and submits one record. Built for qualifiers of 1,000+ players."}
      </p>

      <div className="grid gap-2 sm:grid-cols-2">
        {mode === "room" ? (
          <div className="sm:col-span-2">
            <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">
              {ko ? "게임 방식" : "Game mode"}
            </p>
            <div className="grid gap-1.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => changeTeamMode("solo")}
                data-testid="escape-teammode-solo"
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left transition ${
                  teamMode === "solo"
                    ? "border-cyan-400/60 bg-cyan-400/12 text-white"
                    : "border-white/10 bg-white/[0.02] text-slate-400 hover:border-white/25"
                }`}
              >
                <Users className="h-4 w-4 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-[12px] font-semibold">{ko ? "개인전" : "Solo"}</span>
                  <span className="block text-[10px] text-slate-400">{ko ? "각자 기록으로 순위" : "Ranked individually"}</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => changeTeamMode("team3v3")}
                data-testid="escape-teammode-3v3"
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left transition ${
                  teamMode === "team3v3"
                    ? "border-amber-300/60 bg-amber-300/12 text-white"
                    : "border-white/10 bg-white/[0.02] text-slate-400 hover:border-white/25"
                }`}
              >
                <Swords className="h-4 w-4 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-[12px] font-semibold">
                    {ko ? "3:3 팀전 (블루 vs 레드)" : "3 vs 3 teams (Blue vs Red)"}
                  </span>
                  <span className="block text-[10px]">
                    <span className="text-[#93c5fd]">🔵 {ko ? "블루" : "Blue"} {ESCAPE_TEAM_SIZE}</span>
                    <span className="mx-1 text-slate-500">vs</span>
                    <span className="text-[#fca5a5]">🔴 {ko ? "레드" : "Red"} {ESCAPE_TEAM_SIZE}</span>
                    <span className="ml-1 text-slate-400">{ko ? "· 팀 합산 점수" : "· team total"}</span>
                  </span>
                </span>
              </button>
            </div>
          </div>
        ) : null}
        <div>
          <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">{ko ? "대회 이름" : "Name"}</p>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={60}
            placeholder={ko ? "예: 배틀링고 방탈출 예선" : "e.g. BattleLingo Escape Qualifier"}
            className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none placeholder:text-slate-600 focus:border-cyan-400/50"
          />
        </div>
        <div>
          <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">{ko ? "언어" : "Language"}</p>
          <div className="flex gap-1 rounded-xl border border-white/10 bg-black/25 p-1">
            {[
              { id: "ko", label: ko ? "한국어" : "Korean" },
              { id: "en", label: "English" },
            ].map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setLanguage(option.id)}
                className={`flex-1 rounded-lg py-1.5 text-[11px] transition ${
                  language === option.id ? "bg-white/15 text-white" : "text-slate-400 hover:bg-white/5"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-1.5 flex items-center justify-between gap-2 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">
            <span>
              {teamRoom
                ? ko
                  ? `방 인원 (${ESCAPE_TEAM_SIZE}:${ESCAPE_TEAM_SIZE} 고정)`
                  : `Room size (${ESCAPE_TEAM_SIZE}v${ESCAPE_TEAM_SIZE})`
                : mode === "qualifier"
                  ? ko
                    ? "정원 (최대 2,000)"
                    : "Capacity (max 2,000)"
                  : ko
                    ? "방 인원"
                    : "Room size"}
            </span>
            {/* 입력한 숫자가 실제 방 정원으로 만들어지는지 바로 보이게 한다 */}
            <span data-testid="escape-capacity-preview" className="font-normal tracking-normal text-cyan-300">
              {ko ? `정원 ${capacityNum}명` : `${capacityNum} players`}
            </span>
          </p>
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={capacityMax}
              value={teamRoom ? String(ESCAPE_TEAM_ROOM_PLAYERS) : capacity}
              disabled={teamRoom}
              onChange={(event) => setCapacity(String(event.target.value).replace(/[^0-9]/g, "").slice(0, 4))}
              onBlur={() => setCapacity(String(capacityNum))}
              // 마우스 휠로 스크롤할 때 숫자가 1씩 바뀌는 사고(1명→0명)를 막는다 — 휠이 오면 포커스를 먼저 뺀다.
              onWheel={(event) => event.currentTarget.blur()}
              className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none focus:border-cyan-400/50 disabled:opacity-70"
            />
            <span className="shrink-0 text-[11px] text-slate-500">{ko ? "명" : "players"}</span>
          </div>
          {teamRoom ? (
            <p className="mt-1 text-[10px] text-slate-500">
              {ko
                ? `블루 ${ESCAPE_TEAM_SIZE}명 + 레드 ${ESCAPE_TEAM_SIZE}명 — 들어오는 순서대로 인원이 적은 팀에 배정되고, 대기실에서 바꿀 수 있습니다.`
                : `Blue ${ESCAPE_TEAM_SIZE} + Red ${ESCAPE_TEAM_SIZE} — a new player joins the smaller team; teams can be switched in the lobby.`}
            </p>
          ) : null}
        </div>
        {showStartsAt ? (
          <div>
            <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">
              {ko ? "시작 일시 (선택)" : "Starts at (optional)"}
            </p>
            <input
              type="datetime-local"
              value={startsAt}
              onChange={(event) => setStartsAt(event.target.value)}
              className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-[12px] text-white outline-none focus:border-cyan-400/50"
            />
          </div>
        ) : null}
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">
            {ko ? "난이도 배분" : "Difficulty mix"} · {tierCheck.total}/{ESCAPE_DOORS}
          </p>
          <div className="flex flex-wrap gap-1">
            {PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setTierCounts(preset.counts)}
                className="rounded-lg border border-white/10 px-2 py-1 text-[10px] text-slate-400 transition hover:border-cyan-400/40 hover:text-cyan-100"
              >
                {ko ? preset.ko : preset.en}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {ESCAPE_TIER_ORDER.map((tier) => {
            const meta = ESCAPE_TIERS[tier];
            return (
              <div key={tier} className="rounded-xl border px-2 py-1.5" style={{ borderColor: `${meta.color}44`, background: meta.soft }}>
                <p className="font-display text-[9px] uppercase tracking-[0.14em]" style={{ color: meta.color }}>
                  {ko ? meta.ko : meta.en}
                </p>
                <div className="mt-1 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => changeTier(tier, -1)}
                    className="grid h-6 w-6 place-items-center rounded-md border border-white/15 text-slate-300 hover:bg-white/10"
                    aria-label={`${meta.ko} 줄이기`}
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="font-display text-base font-bold tabular-nums text-white">{tierCounts[tier] || 0}</span>
                  <button
                    type="button"
                    onClick={() => changeTier(tier, 1)}
                    className="grid h-6 w-6 place-items-center rounded-md border border-white/15 text-slate-300 hover:bg-white/10"
                    aria-label={`${meta.ko} 늘리기`}
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        {!tierCheck.ok ? (
          <p className="mt-2 text-[11px] text-amber-300">
            {ko ? `총 25문이 되어야 합니다 (보스 1문 이상). 지금 ${tierCheck.total}문.` : `Total must be 25 with at least 1 boss door (now ${tierCheck.total}).`}
          </p>
        ) : null}
      </div>

      <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-black/25 p-1">
        {[
          { id: "auto", ko: "난이도 자동 배분", en: "Auto by level", icon: Timer },
          { id: "manual", ko: "25문 직접 선택", en: "Pick 25", icon: Trophy },
        ].map((option) => {
          const Icon = option.icon;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => setQuestionMode(option.id)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] transition ${
                questionMode === option.id ? "bg-white/15 text-white" : "text-slate-400 hover:bg-white/5"
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {ko ? option.ko : option.en}
            </button>
          );
        })}
      </div>

      {questionMode === "manual" ? (
        <EscapeQuestionPicker
          language={language}
          tierCounts={tierCounts}
          selection={selection}
          onChange={setSelection}
        />
      ) : (
        <div className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5 text-[11px] text-slate-400">
          {ko
            ? `자동 배분: 쉬움 ${tierCounts.easy} · 보통 ${tierCounts.normal} · 보스 ${tierCounts.boss} 문항을 문제은행에서 무작위로 고르고, 참가자 전원에게 같은 문항이 출제됩니다. 문마다 🔒 4지선다 · ⌨️ 타이핑 · 🧩 문장 나열이 번갈아 나오며, 보스 문은 연속 3~5문제 미션으로 바뀌어 3문제 → 4문제 → 5문제 순서로 어려워집니다.`
            : `Auto: ${tierCounts.easy} easy · ${tierCounts.normal} normal · ${tierCounts.boss} boss questions drawn once and shared by every player. Doors alternate 🔒 multiple choice, ⌨️ typing and 🧩 sentence order, and boss doors become 3–5 in a row (3 → 4 → 5).`}
          {status.complete ? (
            <span className="ml-1 text-emerald-300">{ko ? ` (${status.total}문 준비 완료)` : ` (${status.total} ready)`}</span>
          ) : null}
        </div>
      )}

      {error ? <p className="text-[11px] text-rose-400">{error}</p> : null}

      <button
        type="button"
        onClick={submit}
        disabled={busy || !tierCheck.ok || !status.complete}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 py-3 font-display text-sm font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-50"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />}
        {submitLabel || (mode === "qualifier" ? (ko ? "예선 대회 만들기" : "Create qualifier") : ko ? "방 만들기" : "Open room")}
      </button>
    </div>
  );
}
