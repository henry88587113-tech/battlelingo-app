import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Loader2, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import GamePicker from "@/components/games/GamePicker";
import { createPipelineTournament } from "@/lib/tournament-fns";
import { ROOM_DIFFICULTIES, TOURNAMENT_QUESTIONS_PER_GAME, TOURNAMENT_RELAY_DEFAULT } from "@/lib/relay";
import { bracketPlanFor } from "@/lib/bracket";

const inputClass =
  "w-full rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-cyan-400/50";

const toIso = (value) => (value ? new Date(value).toISOString() : "");

export default function CreatePipelineDialog({ compact = false }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: "",
    description: "",
    pipeline: "team_bracket",
    size: 10,
    teamCapacity: 16,
    thirdPlace: false,
    skipQualifier: false,
    waveSize: 8,
    mode: "3v3",
    difficulty: "beginner",
    language: "en",
    relayGames: TOURNAMENT_RELAY_DEFAULT,
    // 게임당 문제 수: 본대회 기본 10, 리허설은 5로 줄일 수 있다(최소 5).
    questionsPerGame: TOURNAMENT_QUESTIONS_PER_GAME,
    teams: "",
    eligibility: "대한민국 / 해외 거주 한국어 학습자",
    country_note: "참가국 제한 없음",
    prize: "우승 100만원 · 준우승 30만원",
    rules: "예선 5종 합산 점수로 순위를 정하고, 동점은 정확도 → 완료시간 → 핵심게임 → 재경기 순으로 처리합니다.",
    starts_at: "",
    ends_at: "",
    registration_close_at: "",
    target_players: 128,
    max_concurrent: 32,
    ops_hours: "평일 19:00~23:00 KST · 주말 13:00~22:00 KST",
  });

  const patch = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));
  const slots = useMemo(
    () => Math.max(1, Math.ceil((Number(form.target_players) || 1) / Math.max(1, Number(form.max_concurrent) || 1))),
    [form.target_players, form.max_concurrent],
  );

  const submit = async () => {
    setError("");
    if (form.name.trim().length < 2) return setError("대회 이름을 입력해 주세요.");
    const teamList = form.teams
      .split(/[,\n]/)
      .map((team) => team.trim())
      .filter(Boolean);
    // 팀 이름은 운영진 명단 붙여넣기로도 채울 수 있다(비워 두면 나중에 등록).
    if (form.pipeline === "team_bracket" && teamList.length && teamList.length !== Number(form.size)) {
      return setError(`팀 이름을 ${form.size}개로 맞춰 주세요. (현재 ${teamList.length}개 · 비워 두면 명단 등록 때 채워집니다)`);
    }
    if (teamList.length > 64) return setError("팀 이름은 64개까지 입력할 수 있습니다.");
    if (form.relayGames.length !== 5) return setError("대회 종목 5개를 선택해 주세요.");
    setBusy(true);
    try {
      const tournament = await createPipelineTournament({
        data: {
          name: form.name.trim(),
          description: form.description,
          size: Number(form.size),
          mode: form.mode,
          pipeline: form.pipeline,
          format: "relay5",
          difficulty: form.difficulty,
          language: form.language,
          relayGames: form.relayGames,
          questionsPerGame: Math.max(5, Math.min(30, Number(form.questionsPerGame) || TOURNAMENT_QUESTIONS_PER_GAME)),
          teams: teamList,
          starts_at: toIso(form.starts_at),
          ends_at: toIso(form.ends_at),
          registration_close_at: toIso(form.registration_close_at),
          eligibility: form.eligibility,
          prize: form.prize,
          rules: form.rules,
          teamCapacity: Math.max(2, Math.min(64, Number(form.teamCapacity) || 64)),
          thirdPlace: form.thirdPlace === true,
          skipQualifier: form.skipQualifier === true,
          waveSize: Math.max(1, Math.min(32, Number(form.waveSize) || 8)),
      target_players: Number(form.target_players) || 0,
          max_concurrent: Number(form.max_concurrent) || 0,
          ops_hours: form.ops_hours,
          country_note: form.country_note,
        },
      });
      setOpen(false);
      navigate({ to: "/tournaments/$tournamentId", params: { tournamentId: tournament.id } });
    } catch (err) {
      setError(err?.message || "대회를 만들지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className={
            compact
              ? "inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-[11px] text-slate-300 transition hover:border-white/30 hover:bg-white/5"
              : "inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 font-display text-xs font-semibold text-[#1a1204] transition hover:bg-amber-300"
          }
        >
          <Plus className="h-3.5 w-3.5" /> 대회 개최
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[86vh] max-w-2xl overflow-y-auto border-white/10 bg-[#0a1228] text-slate-100">
        <DialogHeader>
          <DialogTitle className="text-base text-white">대회 개최 · 파이프라인 설정</DialogTitle>
        </DialogHeader>

        <div className="grid gap-2.5 sm:grid-cols-2">
          <Field label="대회 이름" full>
            <input className={inputClass} value={form.name} onChange={(event) => patch("name", event.target.value)} placeholder="배틀링고 한국어 챔피언십" />
          </Field>
          <Field label="진행 방식">
            <select className={inputClass} value={form.pipeline} onChange={(event) => patch("pipeline", event.target.value)}>
              <option value="team_bracket" className="bg-[#0a1228]">팀 브래킷 (2~64팀 · 부전승 자동)</option>
              <option value="open" className="bg-[#0a1228]">오픈 챔피언십 (예선→TOP100→TOP32→조별→16강)</option>
            </select>
          </Field>
          <Field label="참가 인원 (팀 수 · 2~64)">
            <input
              className={inputClass}
              type="number"
              min="2"
              max="64"
              value={form.size}
              onChange={(event) => patch("size", Math.max(2, Math.min(64, Number(event.target.value) || 2)))}
            />
            {form.pipeline === "team_bracket" && (
              <span className="mt-1 block text-[10px] text-cyan-200/80">
                신청한 팀 전부 본선 · 부전승 자동 배치 ·
                {(() => {
                  const plan = bracketPlanFor(Number(form.size) || 2);
                  const first = plan[0];
                  return ` ${first.label} ${first.matches}경기${first.byes ? ` + 부전승 ${first.byes}팀` : ""} → ${plan[plan.length - 1].label}`;
                })()}
              </span>
            )}
          </Field>
          <Field label="모드">
            <select className={inputClass} value={form.mode} onChange={(event) => patch("mode", event.target.value)}>
              {["1v1", "2v2", "3v3"].map((mode) => (
                <option key={mode} value={mode} className="bg-[#0a1228]">{mode}</option>
              ))}
            </select>
          </Field>
          <Field label="대회 언어">
            <select className={inputClass} value={form.language} onChange={(event) => patch("language", event.target.value)}>
              <option value="ko" className="bg-[#0a1228]">한국어</option>
              <option value="en" className="bg-[#0a1228]">영어 (English)</option>
            </select>
          </Field>
          <Field label="난이도 (초보자 기본)">
            <select className={inputClass} value={form.difficulty} onChange={(event) => patch("difficulty", event.target.value)}>
              {ROOM_DIFFICULTIES.map((item) => (
                <option key={item.id} value={item.id} className="bg-[#0a1228]">{item.ko}</option>
              ))}
            </select>
          </Field>
          {form.pipeline === "team_bracket" && (
            <Field label="신청 정원 (최대 64팀)">
              <input
                className={inputClass}
                type="number"
                min="2"
                max="64"
                value={form.teamCapacity}
                onChange={(event) => patch("teamCapacity", Math.max(2, Math.min(64, Number(event.target.value) || 2)))}
              />
            </Field>
          )}
          {form.pipeline === "team_bracket" && (
            <Field label="라운드 운영 · 웨이브">
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.03] px-2 py-1.5 text-[11px] text-slate-300">
                  <input
                    type="checkbox"
                    checked={form.thirdPlace === true}
                    onChange={(event) => patch("thirdPlace", event.target.checked)}
                    className="h-3.5 w-3.5 accent-cyan-400"
                  />
                  3·4위전 (17팀 이상은 기본 OFF)
                </label>
                <label className="flex items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2 py-1.5 text-[11px] text-amber-100">
                  <input
                    type="checkbox"
                    checked={form.skipQualifier === true}
                    onChange={(event) => patch("skipQualifier", event.target.checked)}
                    className="h-3.5 w-3.5 accent-amber-400"
                  />
                  예선 건너뛰기 (시작 시각에 바로 16강)
                </label>
                <label className="flex items-center gap-1 text-[10px] text-slate-400">
                  웨이브당
                  <input
                    type="number"
                    min="1"
                    max="32"
                    value={form.waveSize}
                    onChange={(event) => patch("waveSize", Math.max(1, Math.min(32, Number(event.target.value) || 8)))}
                    className="w-14 rounded border border-white/12 bg-black/20 px-1 py-0.5 text-[10px] text-slate-200"
                  />
                  경기 동시
                </label>
              </div>
              <span className="mt-1 block text-[10px] text-slate-500">
                8경기 = 실측 안전선. 한 라운드가 넘으면 10분 간격 웨이브로 나눠 자동 개설합니다.
              </span>
            </Field>
          )}
          <Field label="진행 방식 · 게임당 문제 수">
            <div className="flex items-center gap-1.5">
              {[5, 8, 10, 15, 20].map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => patch("questionsPerGame", count)}
                  className={`rounded-lg border px-2 py-1 font-display text-[11px] transition ${
                    Number(form.questionsPerGame) === count
                      ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-100"
                      : "border-white/12 bg-white/[0.03] text-slate-400 hover:border-white/30"
                  }`}
                >
                  {count}
                </button>
              ))}
              <input
                className={`${inputClass} max-w-[76px]`}
                type="number"
                min="5"
                max="30"
                value={form.questionsPerGame}
                onChange={(event) => patch("questionsPerGame", Math.max(5, Math.min(30, Number(event.target.value) || 5)))}
              />
            </div>
            <span className="mt-1 block text-[10px] text-cyan-200/80">
              5게임 릴레이 고정 · 게임당 {Number(form.questionsPerGame) || 10}문제 · 한 경기 총 {(Number(form.questionsPerGame) || 10) * 5}문제
            </span>
          </Field>
          <div className="sm:col-span-2">
            <Field label={`대회 종목 5개 선택 (${form.relayGames.length}/5)`} full>
              <GamePicker value={form.relayGames} onChange={(next) => patch("relayGames", next)} max={5} />
            </Field>
          </div>
          <Field label="예상 참가자 / 최대 동접">
            <div className="flex items-center gap-1.5">
              <input className={inputClass} type="number" min="0" value={form.target_players} onChange={(event) => patch("target_players", event.target.value)} />
              <input className={inputClass} type="number" min="1" value={form.max_concurrent} onChange={(event) => patch("max_concurrent", event.target.value)} />
            </div>
          </Field>
          <Field label="참가국 / 자격">
            <input className={inputClass} value={form.eligibility} onChange={(event) => patch("eligibility", event.target.value)} />
          </Field>
          <Field label="상금">
            <input className={inputClass} value={form.prize} onChange={(event) => patch("prize", event.target.value)} />
          </Field>
          <Field label="신청 마감">
            <input className={inputClass} type="datetime-local" value={form.registration_close_at} onChange={(event) => patch("registration_close_at", event.target.value)} />
          </Field>
          <Field label="대회 시작">
            <input className={inputClass} type="datetime-local" value={form.starts_at} onChange={(event) => patch("starts_at", event.target.value)} />
          </Field>
          <Field label="대회 종료">
            <input className={inputClass} type="datetime-local" value={form.ends_at} onChange={(event) => patch("ends_at", event.target.value)} />
          </Field>
          <Field label="운영 시간">
            <input className={inputClass} value={form.ops_hours} onChange={(event) => patch("ops_hours", event.target.value)} />
          </Field>
          <Field label="규칙" full>
            <textarea className={`${inputClass} min-h-[64px]`} value={form.rules} onChange={(event) => patch("rules", event.target.value)} />
          </Field>
          {form.pipeline === "team_bracket" && (
            <Field label={`참가 팀 ${form.size}개 (쉼표로 구분)`} full>
              <textarea
                className={`${inputClass} min-h-[64px]`}
                value={form.teams}
                onChange={(event) => patch("teams", event.target.value)}
                placeholder="서울 타이거즈, 부산 웨이브, 인천 팰컨스, 대구 라이온스"
              />
            </Field>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-400/30 bg-cyan-400/[0.07] px-3 py-2">
          <p className="text-[11px] text-cyan-100">
            예약 슬롯 자동 계산 · <span className="font-display font-bold">{slots}</span>개 슬롯
          </p>
          <p className="text-[10px] text-slate-400">생성 즉시 대회 공지와 규칙이 공개됩니다</p>
        </div>

        {error && <p className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">{error}</p>}

        <button
          type="button"
          onClick={submit}
          disabled={busy}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 font-display text-xs font-semibold text-[#1a1204] transition hover:bg-amber-300 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} 대회 생성
        </button>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children, full }) {
  return (
    <label className={`block ${full ? "sm:col-span-2" : ""}`}>
      <span className="mb-1 block text-[10px] uppercase tracking-[0.16em] text-slate-500">{label}</span>
      {children}
    </label>
  );
}