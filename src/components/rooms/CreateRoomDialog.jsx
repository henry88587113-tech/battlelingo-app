import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Loader2, LogIn, Plus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import GamePicker from "@/components/games/GamePicker";
import { createBotRoom, createRoom } from "@/lib/server-fns";
import { useAuth } from "@/lib/AuthContext";
import { publishJoin, publishPlayer, publishRoom } from "@/lib/rtdbArena";
import { RELAY_DEFAULT, DEFAULT_QUESTIONS_PER_GAME, QUESTIONS_PER_GAME_PRESETS, ROOM_DIFFICULTIES, MAX_QUESTIONS_PER_GAME, MIN_QUESTIONS_PER_GAME } from "@/lib/relay";
import { SINGLE_GAMES, gameLabelOf } from "@/lib/games";
import { ROOM_TITLE_PRESETS, translateUi, useLang } from "@/lib/utils";
import { appPath } from "@/lib/basePath";

const MODES = ["1v1", "2v2", "3v3"];
const ROOM_DRAFT_KEY = "bl.roomDraft.v1";

// 비로그인 방문자가 매치룸 만들기를 누르면 지금 고른 설정을 보관해 두었다가
// 로그인하고 돌아왔을 때 그대로 다시 채워 준다(뮤즈 #1).
function readRoomDraft() {
  try {
    return JSON.parse(localStorage.getItem(ROOM_DRAFT_KEY) || "null");
  } catch {
    return null;
  }
}
function writeRoomDraft(draft) {
  try {
    localStorage.setItem(ROOM_DRAFT_KEY, JSON.stringify({ ...draft, updatedAt: Date.now() }));
  } catch {
    /* 저장소를 못 쓰는 환경에서도 로그인 안내는 그대로 동작한다 */
  }
}
function clearRoomDraft() {
  try {
    localStorage.removeItem(ROOM_DRAFT_KEY);
  } catch {
    /* noop */
  }
}
function isAuthError(error) {
  return Boolean(
    error &&
      (error.status === 401 ||
        error.status === 403 ||
        /unauthori[sz]ed/i.test(String(error.message || "")) ||
        String(error.code || "").toUpperCase() === "UNAUTHORIZED"),
  );
}
const FORMATS = [
  { id: "single", label: "단판 승부", en: "Single Game" },
  { id: "relay5", label: "5게임 릴레이", en: "5-Game Relay" },
];

function Segmented({ options, value, onChange }) {
  return (
    <div className="flex gap-1 rounded-xl border border-white/10 bg-black/25 p-1">
      {options.map((option) => {
        const id = typeof option === "string" ? option : option.id;
        const label = typeof option === "string" ? option : option.label;
        const active = value === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            className={`flex-1 rounded-lg px-2 py-2 text-xs font-medium transition ${
              active ? "bg-cyan-400 text-[#04101a]" : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
            }`}
          >
            {translateUi(label)}
          </button>
        );
      })}
    </div>
  );
}

export default function CreateRoomDialog({ language = "ko", basePath = "/rooms", open: openProp, onOpenChange, hideTrigger = false }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [innerOpen, setInnerOpen] = useState(false);
  const open = openProp ?? innerOpen;
  const setOpen = onOpenChange ?? setInnerOpen;
  const [lang] = useLang();
  const [title, setTitle] = useState("");
  // 추천 템플릿은 한국어 원문 그대로 저장하고(다른 언어 화면에서도 같은 방으로 보이게),
  // 입력칸에는 지금 화면 언어로 보여 준다. 직접 입력하면 그 문구가 그대로 방 제목이 된다.
  const [titlePreset, setTitlePreset] = useState("친선 매치");
  const titleValue = titlePreset ? translateUi(titlePreset, lang) : title;
  const [mode, setMode] = useState("3v3");
  const [format, setFormat] = useState("single");
  const [difficulty, setDifficulty] = useState("all");
  const [questionsPerGame, setQuestionsPerGame] = useState(DEFAULT_QUESTIONS_PER_GAME);
  const [relayGames, setRelayGames] = useState(RELAY_DEFAULT);
  const [gameId, setGameId] = useState("typing");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needLogin, setNeedLogin] = useState(false);

  const draftPayload = () => ({
    title,
    titlePreset,
    mode,
    format,
    difficulty,
    questionsPerGame,
    relayGames,
    gameId,
    pending: true,
  });

  // 로그인하고 돌아오면 보관해 둔 방 설정을 그대로 채우고 만들기 창을 다시 연다.
  useEffect(() => {
    if (!user) return;
    const draft = readRoomDraft();
    if (!draft?.pending) return;
    if (typeof draft.titlePreset === "string") setTitlePreset(draft.titlePreset);
    if (typeof draft.title === "string") setTitle(draft.title);
    if (MODES.includes(draft.mode)) setMode(draft.mode);
    if (["single", "relay5"].includes(draft.format)) setFormat(draft.format);
    if (typeof draft.difficulty === "string") setDifficulty(draft.difficulty);
    if (Number.isFinite(Number(draft.questionsPerGame))) {
      setQuestionsPerGame(Math.max(MIN_QUESTIONS_PER_GAME, Math.min(MAX_QUESTIONS_PER_GAME, Math.round(Number(draft.questionsPerGame)))));
    }
    if (Array.isArray(draft.relayGames) && draft.relayGames.length) setRelayGames(draft.relayGames);
    if (typeof draft.gameId === "string") setGameId(draft.gameId);
    clearRoomDraft();
    setNeedLogin(false);
    setOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const goLogin = (path = "/login") => {
    writeRoomDraft(draftPayload());
    const back = typeof window !== "undefined" ? window.location.pathname + window.location.search : "/";
    if (typeof window !== "undefined") {
      window.location.href = appPath(`${path}?returnTo=${encodeURIComponent(back)}`);
    }
  };

  const submit = async () => {
    setError("");
    // 비로그인 방문자는 서버 함수를 부를 필요 없이(401 "Unauthorized") 바로 로그인 안내를 띄운다.
    if (!user) {
      writeRoomDraft(draftPayload());
      setNeedLogin(true);
      return;
    }
    setBusy(true);
    try {
      const room = await createRoom({
        data: {
          title: (titlePreset || title).trim(),
          mode,
          format,
          difficulty,
          questionsPerGame,
          language,
          gameId: format === "single" ? gameId : undefined,
          relayGames: format === "relay5" ? relayGames : [],
        },
      });
      clearRoomDraft();
      await publishRoom(room);
      await publishJoin(room, user);
      setOpen(false);
      navigate({ to: `${basePath}/$code`, params: { code: room.code } });
    } catch (err) {
      if (isAuthError(err)) {
        writeRoomDraft(draftPayload());
        setNeedLogin(true);
        return;
      }
      setError(err?.message || translateUi("방을 만들지 못했습니다.", lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!hideTrigger && (
        <DialogTrigger asChild>
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-xs font-semibold tracking-[0.1em] text-[#04101a] transition hover:bg-cyan-300"
          >
            <Plus className="h-4 w-4" /> 매치룸 만들기
          </button>
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[90vh] overflow-y-auto border-white/10 bg-[#070d24] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-lg text-white">매치룸 만들기</DialogTitle>
          <DialogDescription className="text-xs text-slate-400">
            인원과 경기 방식을 고르면 6자리 코드가 발급됩니다.
            {language === "en" && (
              <span className="ml-1 text-violet-300">ENGLISH BATTLE · 영어 문제로 진행됩니다.</span>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {(!user || needLogin) && (
            <div
              role="alert"
              data-testid="room-login-required"
              className="rounded-xl border border-amber-400/35 bg-amber-400/10 p-3 text-left"
            >
              <p className="flex items-center gap-1.5 text-[12px] font-semibold text-amber-100">
                <LogIn className="h-3.5 w-3.5 shrink-0" />
                {translateUi("매치룸을 만들려면 먼저 로그인해 주세요.", lang)}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-amber-100/85">
                {translateUi("지금 고른 방 설정은 그대로 저장해 두었다가 로그인 후 그대로 이어서 방을 열어 드립니다.", lang)}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => goLogin("/login")}
                  data-testid="btn-room-login"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-2 font-display text-[11px] font-bold text-[#04101a] transition hover:bg-cyan-300"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  {translateUi("로그인하고 계속하기", lang)}
                </button>
                <button
                  type="button"
                  onClick={() => goLogin("/register")}
                  data-testid="btn-room-register"
                  className="text-[11px] font-medium text-cyan-200 underline underline-offset-2 transition hover:text-cyan-100"
                >
                  {translateUi("처음이신가요? 무료로 회원가입", lang)}
                </button>
              </div>
            </div>
          )}
          <div>
            <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">Room Name</p>
            <Input
              value={titleValue}
              onChange={(event) => {
                setTitle(event.target.value);
                setTitlePreset("");
              }}
              placeholder="예: 결승 리벤지 매치"
              maxLength={60}
              className="border-white/15 bg-white/[0.04] text-white placeholder:text-slate-600"
            />
            <p className="mb-1.5 mt-2.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">
              {translateUi("빠른 방 제목", lang)}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ROOM_TITLE_PRESETS.map((preset) => {
                const active = titlePreset === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setTitlePreset(preset);
                      setTitle("");
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] transition ${
                      active
                        ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-100"
                        : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25 hover:text-slate-200"
                    }`}
                  >
                    {translateUi(preset, lang)}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">Team Size</p>
            <Segmented options={MODES} value={mode} onChange={setMode} />
          </div>

          <div>
            <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">Format</p>
            <Segmented options={FORMATS} value={format} onChange={setFormat} />
            <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
              {format === "relay5"
                ? "8개 종목 중 5개를 골라 5라운드 누적 점수로 승부합니다."
                : "한 종목을 골라 단판으로 팀 총점을 겨룹니다."}
            </p>
          </div>

          <div>
            <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">Difficulty</p>
            <Segmented
              options={ROOM_DIFFICULTIES.map((item) => ({ id: item.id, label: translateUi(item.ko, lang) }))}
              value={difficulty}
              onChange={setDifficulty}
            />
            <p className="mt-2 text-[11px] text-slate-500">
              {translateUi(
                difficulty === "all"
                  ? "모든 난이도의 문항을 섞어서 출제합니다."
                  : "선택한 난이도의 문항으로 라운드가 출제됩니다.",
                lang,
              )}
            </p>
          </div>

          <div>
            <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">
              {translateUi("문제 수", lang)} · {translateUi("게임당", lang)}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              {QUESTIONS_PER_GAME_PRESETS.map((option) => {
                const active = questionsPerGame === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setQuestionsPerGame(option)}
                    className={`rounded-lg border px-3 py-1.5 text-[11px] font-medium transition ${
                      active
                        ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-100"
                        : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25 hover:text-slate-200"
                    }`}
                  >
                    {option}
                  </button>
                );
              })}
              <label className="ml-1 inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1 text-[11px] text-slate-400">
                {translateUi("직접", lang)}
                <input
                  type="number"
                  min={MIN_QUESTIONS_PER_GAME}
                  max={MAX_QUESTIONS_PER_GAME}
                  value={questionsPerGame}
                  onChange={(event) => {
                    const next = Number(event.target.value);
                    if (!Number.isFinite(next)) return;
                    setQuestionsPerGame(Math.max(MIN_QUESTIONS_PER_GAME, Math.min(MAX_QUESTIONS_PER_GAME, Math.round(next))));
                  }}
                  // 정원 입력과 같은 사고 방지 — 휠 스크롤이 숫자를 바꾸지 않게 포커스를 먼저 뺀다.
                  onWheel={(event) => event.currentTarget.blur()}
                  className="w-12 rounded border border-white/15 bg-black/30 px-1.5 py-0.5 text-center text-[11px] text-white outline-none focus:border-cyan-400/60"
                />
              </label>
            </div>
            <p className="mt-2 text-[11px] text-slate-500">
              {format === "relay5"
                ? `${translateUi(`게임당 ${questionsPerGame}문제`, lang)} · ${translateUi(`총 ${questionsPerGame * 5}문제`, lang)}`
                : translateUi(`총 ${questionsPerGame}문제`, lang)}
            </p>
          </div>

          {format === "relay5" ? (
            <div>
              <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">Relay Games</p>
              <GamePicker value={relayGames} onChange={setRelayGames} max={5} language={language} />
            </div>
          ) : (
            <div>
              <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">Game</p>
              <div className="flex flex-wrap gap-1.5">
                {SINGLE_GAMES.map((game) => {
                  const active = gameId === game.id;
                  return (
                    <button
                      key={game.id}
                      type="button"
                      onClick={() => setGameId(game.id)}
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] transition ${
                        active
                          ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-100"
                          : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25 hover:text-slate-200"
                      }`}
                    >
                      {gameLabelOf(game.id, language)}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-[11px] text-slate-500">선택한 종목 하나로 단판 승부를 진행합니다.</p>
            </div>
          )}

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <button
            type="button"
            onClick={submit}
            disabled={busy || (format === "relay5" && relayGames.length !== 5)}
            data-testid="btn-room-open"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 py-3 font-display text-sm font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : user ? <Plus className="h-4 w-4" /> : <LogIn className="h-4 w-4" />}
            {user ? translateUi("룸 열기", lang) : translateUi("로그인하고 방 열기", lang)}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const BOT_LEVELS_UI = [
  { id: "beginner", ko: "초급", en: "Beginner", desc: "정답률 55% · 느린 풀이", descEn: "55% correct · slow" },
  { id: "intermediate", ko: "중급", en: "Intermediate", desc: "정답률 75% · 보통 속도", descEn: "75% correct · normal" },
  { id: "advanced", ko: "고급", en: "Advanced", desc: "정답률 92% · 빠른 풀이", descEn: "92% correct · fast" },
];

// 🤖 AI 봇 1:1 대결의 경기 방식 — 단판(1게임) 또는 5게임 릴레이(5종목 5라운드).
const BOT_FORMATS_UI = [
  { id: "single", ko: "단판 (1게임)", en: "Single (1 game)" },
  { id: "relay5", ko: "5게임 릴레이 (5종목)", en: "5-Game Relay (5 games)" },
];

// 🤖 AI 봇과 1:1 대결 — 일반 유저가 혼자서도 실전처럼 붙는 연습 방.
// 방을 만들면 봇 한 명이 BLUE에 자동 입장·준비 완료로 앉는다(공식 랭킹·전적 제외).
// 홈·한국어·영어·매치룸 어디서든 같은 버튼으로 쓸 수 있게 여기에 둔다.
export function BotBattleLauncher({ language = "ko", basePath = "/rooms", variant = "button", className = "" }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState("single");
  const [difficulty, setDifficulty] = useState("intermediate");
  const [relayGames, setRelayGames] = useState(RELAY_DEFAULT);
  const [gameId, setGameId] = useState("typing");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ko = language !== "en";
  const level = BOT_LEVELS_UI.find((item) => item.id === difficulty) || BOT_LEVELS_UI[1];

  const start = async () => {
    // 비로그인 게스트는 봇 방(서버 생성)을 만들 수 없으므로, 무반응 대신 로그인 화면으로 보낸다.
    // (로그인 뒤 이 화면으로 돌아와 바로 시작할 수 있게 returnTo를 붙인다 — 2026-12-14)
    if (!user) {
      setError(
        ko
          ? "AI 봇 대결은 로그인이 필요합니다. 로그인 화면으로 이동합니다."
          : "A 1:1 bot match needs an account. Taking you to the sign-in screen.",
      );
      const back = typeof window !== "undefined" ? window.location.pathname + window.location.search : "/";
      if (typeof window !== "undefined") {
        window.location.href = appPath(`/login?returnTo=${encodeURIComponent(back)}`);
      }
      return;
    }
    setBusy(true);
    setError("");
    try {
      const room = await createBotRoom({
        data: {
          language: ko ? "ko" : "en",
          difficulty,
          format,
          gameId: format === "single" ? gameId : undefined,
          relayGames: format === "relay5" ? relayGames : [],
        },
      });
      await publishRoom(room).catch(() => {});
      if (user) await publishJoin(room, user).catch(() => {});
      const botEmail = (room.blue_emails || [])[0] || "";
      if (botEmail) {
        await publishPlayer(room.code, String(botEmail).split("@")[0], {
          name: (room.blue_names || [])[0] || "[BOT]",
          email: botEmail,
          team: "blue",
          isBot: true,
          ready: true,
          status: "waiting",
          score: 0,
          combo: 0,
          accuracy: 0,
          elapsedMs: 0,
          currentPrompt: "",
          joinedAt: Date.now(),
        }).catch(() => {});
      }
      setOpen(false);
      navigate({ to: `${basePath}/$code`, params: { code: room.code } });
    } catch (err) {
      setError(err?.message || (ko ? "AI 봇 대결 방을 만들지 못했습니다." : "Could not start the bot match."));
    } finally {
      setBusy(false);
    }
  };

  const trigger =
    variant === "banner" ? (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`group relative w-full overflow-hidden rounded-2xl border border-violet-400/30 bg-gradient-to-r from-violet-600/25 via-cyan-500/10 to-transparent p-4 text-left transition hover:border-cyan-400/50 ${className}`}
      >
        <span className="flex items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/10 bg-black/30 font-display text-lg font-bold text-violet-200">
            AI
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-white">🤖 AI 봇과 1:1 대결</span>
            <span className="mt-0.5 block text-[11px] text-slate-400">
              혼자서도 실전처럼 · 단판 / 5게임 릴레이 · 초급·중급·고급 봇
            </span>
          </span>
          <span className="shrink-0 rounded-xl bg-cyan-400 px-3 py-2 font-display text-[11px] font-bold text-[#04101a] transition group-hover:bg-cyan-300">
            바로 시작
          </span>
        </span>
      </button>
    ) : (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-2 rounded-xl border border-violet-400/40 bg-violet-500/15 px-4 py-2.5 font-display text-xs font-semibold text-violet-100 transition hover:bg-violet-500/25 ${className}`}
      >
        <span aria-hidden="true">🤖</span> AI 봇과 1:1 대결
      </button>
    );

  return (
    <>
      {trigger}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto border-white/10 bg-[#070d24] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-lg text-white">🤖 AI 봇과 1:1 대결</DialogTitle>
            <DialogDescription className="text-xs text-slate-400">
              {ko
                ? "경기 방식(단판 / 5게임 릴레이)과 종목·봇 난이도를 고르면 봇이 바로 입장합니다. 준비를 누르면 카운트다운 후 시작!"
                : "Pick a format (single or 5-game relay), the game(s) and a bot level. The bot joins instantly — press Ready to start."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">
                {ko ? "경기 방식" : "Format"}
              </p>
              <Segmented
                options={BOT_FORMATS_UI.map((item) => ({ id: item.id, label: ko ? item.ko : item.en }))}
                value={format}
                onChange={setFormat}
              />
              <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                {format === "relay5"
                  ? ko
                    ? "5종목을 1라운드부터 5라운드까지 치러 누적 점수로 승부합니다. 봇도 매 라운드 같은 난이도로 플레이합니다."
                    : "Five games, five rounds, cumulative score. The bot plays every round at the same level."
                  : ko
                    ? "한 종목을 골라 단판으로 겨룹니다."
                    : "One game, one round."}
              </p>
            </div>

            {format === "relay5" ? (
              <div>
                <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">
                  {ko ? "릴레이 종목 (5개)" : "Relay games (5)"}
                </p>
                <GamePicker value={relayGames} onChange={setRelayGames} max={5} language={language} />
                <p className="mt-2 text-[11px] text-slate-500">
                  {relayGames.length === 5
                    ? ko
                      ? "선택한 순서대로 1~5라운드가 진행됩니다."
                      : "Rounds 1–5 follow the order you picked."
                    : ko
                      ? `5개를 골라 주세요 (${relayGames.length}/5)`
                      : `Pick 5 games (${relayGames.length}/5)`}
                </p>
              </div>
            ) : (
            <div>
              <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">
                {ko ? "종목" : "Game"}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {SINGLE_GAMES.map((game) => {
                  const active = gameId === game.id;
                  return (
                    <button
                      key={game.id}
                      type="button"
                      onClick={() => setGameId(game.id)}
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] transition ${
                        active
                          ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-100"
                          : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25 hover:text-slate-200"
                      }`}
                    >
                      {gameLabelOf(game.id, language)}
                    </button>
                  );
                })}
              </div>
            </div>
            )}

            <div>
              <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">
                {ko ? "봇 난이도" : "Bot level"}
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {BOT_LEVELS_UI.map((item) => {
                  const active = difficulty === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setDifficulty(item.id)}
                      className={`rounded-xl border px-2 py-2.5 text-center transition ${
                        active ? "border-violet-400/60 bg-violet-500/20" : "border-white/10 bg-white/[0.03] hover:border-white/25"
                      }`}
                    >
                      <span className={`block text-xs font-semibold ${active ? "text-white" : "text-slate-300"}`}>
                        {ko ? item.ko : item.en}
                      </span>
                      <span className="mt-0.5 block text-[10px] leading-tight text-slate-500">
                        {ko ? item.desc : item.descEn}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-[11px] text-slate-500">
                {ko
                  ? "고른 난이도의 문항으로 진행되고, 봇은 그 난이도만큼 빠르고 정확하게 풉니다."
                  : "Questions come from the same level, and the bot answers at that skill."}
              </p>
            </div>

            {!user && (
              <p className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-[11px] leading-relaxed text-amber-200">
                {ko
                  ? "AI 봇 대결은 로그인 후 바로 시작할 수 있어요. 솔로 연습(8종 게임·예선)은 로그인 없이 지금 바로 가능합니다."
                  : "A 1:1 bot match starts right after you sign in. Solo practice (8 games and the preliminary) is open without signing in."}
              </p>
            )}
            {error && <p className="text-xs text-rose-400">{error}</p>}

            <button
              type="button"
              onClick={start}
              disabled={busy || (format === "relay5" && relayGames.length !== 5)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 py-3 font-display text-sm font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <span aria-hidden="true">🤖</span>}
              {!user
                ? ko
                  ? "로그인하고 AI 봇 대결 시작"
                  : "Sign in to start the bot match"
                : ko
                  ? format === "relay5"
                    ? `${level.ko} 봇과 5게임 릴레이 시작`
                    : `${level.ko} 봇과 대결 시작`
                  : format === "relay5"
                    ? `Start 5-game relay vs ${level.en} bot`
                    : `Start vs ${level.en} bot`}
            </button>
            <p className="text-center text-[10px] text-slate-600">
              {ko ? "연습 경기는 공식 랭킹·전적에 반영되지 않습니다." : "Practice matches do not count toward rankings."}
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}