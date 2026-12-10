import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Loader2, Trophy } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import GamePicker from "@/components/games/GamePicker";
import { createTournament } from "@/lib/server-fns";
import { RELAY_DEFAULT, ROOM_DIFFICULTIES, TOURNAMENT_QUESTIONS_PER_GAME } from "@/lib/relay";

const DEFAULT_TEAMS = [
  "서울 타이거즈",
  "부산 웨이브",
  "인천 팰컨스",
  "대구 라이온스",
  "광주 피닉스",
  "대전 스톰",
  "제주 오라클",
  "수원 블레이즈",
  "청주 크레인즈",
  "전주 스파크",
  "창원 다이노",
  "포항 스틸",
  "안양 로켓",
  "부천 파이터스",
  "울산 타이푼",
  "춘천 아이스",
];

const SIZES = [4, 8, 16];
const MODES = ["1v1", "2v2", "3v3"];

export default function CreateTournamentDialog() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [size, setSize] = useState(8);
  const [mode, setMode] = useState("3v3");
  const [difficulty, setDifficulty] = useState("all");
  const [language, setLanguage] = useState("ko");
  const [relayGames, setRelayGames] = useState(RELAY_DEFAULT);
  const [teamsText, setTeamsText] = useState(DEFAULT_TEAMS.slice(0, 8).join("\n"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const changeSize = (next) => {
    setSize(next);
    setTeamsText(DEFAULT_TEAMS.slice(0, next).join("\n"));
  };

  const submit = async () => {
    const teams = teamsText
      .split("\n")
      .map((team) => team.trim())
      .filter(Boolean);
    if (teams.length !== size) {
      setError(`${size}개 팀을 입력해 주세요. 현재 ${teams.length}개입니다.`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const tournament = await createTournament({
        data: {
          name: name.trim() || "새 토너먼트",
          size,
          teams,
          mode,
          format: "relay5",
          difficulty,
          language,
          relayGames,
          questionsPerGame: TOURNAMENT_QUESTIONS_PER_GAME,
        },
      });
      setOpen(false);
      navigate({ to: "/tournaments/$tournamentId", params: { tournamentId: tournament.id } });
    } catch (err) {
      setError(err?.message || "토너먼트를 만들지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 font-display text-xs font-semibold tracking-[0.1em] text-[#1a1204] transition hover:bg-amber-300"
        >
          <Trophy className="h-4 w-4" /> 토너먼트 개최
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto border-white/10 bg-[#070d24] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-lg text-white">토너먼트 개최</DialogTitle>
          <DialogDescription className="text-xs text-slate-400">
            팀을 등록하고 시작하면 8강·4강·결승 브래킷과 1라운드 룸이 자동으로 열립니다.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">Title</p>
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="예: 배틀링고 윈터컵"
              maxLength={60}
              className="border-white/15 bg-white/[0.04] text-white placeholder:text-slate-600"
            />
          </div>

          <div>
            <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">Teams</p>
            <div className="flex gap-1 rounded-xl border border-white/10 bg-black/25 p-1">
              {SIZES.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => changeSize(option)}
                  className={`flex-1 rounded-lg py-2 text-xs font-medium transition ${
                    size === option ? "bg-amber-400 text-[#1a1204]" : "text-slate-400 hover:bg-white/5"
                  }`}
                >
                  {option}팀
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">Mode</p>
              <div className="flex gap-1 rounded-xl border border-white/10 bg-black/25 p-1">
                {MODES.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setMode(option)}
                    className={`flex-1 rounded-lg py-1.5 text-[11px] transition ${
                      mode === option ? "bg-white/15 text-white" : "text-slate-400 hover:bg-white/5"
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">Format</p>
              <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-[11px] font-medium text-amber-100">
                5게임 릴레이 · 게임당 {TOURNAMENT_QUESTIONS_PER_GAME}문제 · 총 {TOURNAMENT_QUESTIONS_PER_GAME * 5}문제
              </div>
            </div>
          </div>

          <div>
            <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">Difficulty</p>
            <div className="flex gap-1 rounded-xl border border-white/10 bg-black/25 p-1">
              {ROOM_DIFFICULTIES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setDifficulty(item.id)}
                  className={`flex-1 rounded-lg py-1.5 text-[11px] transition ${
                    difficulty === item.id ? "bg-white/15 text-white" : "text-slate-400 hover:bg-white/5"
                  }`}
                >
                  {item.ko}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-slate-500">
              {difficulty === "all" ? "모든 난이도를 섞어 출제합니다." : "선택한 난이도의 문항으로 진행합니다."} 모든 매치룸에 그대로 적용됩니다.
            </p>
          </div>

          <div>
            <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">Language</p>
            <div className="flex gap-1 rounded-xl border border-white/10 bg-black/25 p-1">
              {[
                { id: "ko", label: "한국어 배틀" },
                { id: "en", label: "영어 배틀" },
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
            <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">
              Relay Games · 8개 중 5개
            </p>
            <GamePicker value={relayGames} onChange={setRelayGames} max={5} />
            <p className="mt-2 text-[11px] text-slate-500">
              {relayGames.length === 5 ? "선택한 순서대로 1~5라운드를 진행합니다." : `5개를 골라 주세요 (${relayGames.length}/5)`}
            </p>
          </div>

          <div>
            <p className="mb-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">
              Team Names · 한 줄에 한 팀
            </p>
            <Textarea
              value={teamsText}
              onChange={(event) => setTeamsText(event.target.value)}
              rows={Math.min(8, size)}
              className="border-white/15 bg-white/[0.04] text-sm text-white placeholder:text-slate-600"
            />
          </div>

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 py-3 font-display text-sm font-semibold text-[#1a1204] transition hover:bg-amber-300 disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trophy className="h-4 w-4" />}
            브래킷 생성
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}