import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Loader2,
  Lock,
  LogIn,
  Radio,
  Swords,
  Trophy,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { appPath } from "@/lib/basePath";
import { formatKstDateTime, normalizeInviteCode, planOf } from "@/lib/rental";
import { findByInviteCode, joinRentalTeam, listRentalMatches, listRentalTeams } from "@/lib/rentalData";

export const Route = createFileRoute("/_authed/rental/join/$code")({
  head: () => ({ meta: [{ title: "대회 초대 · BATTLE LINGO" }] }),
  component: RentalJoinPage,
});

const lower = (value) => String(value || "").trim().toLowerCase();

function RentalJoinPage() {
  const { code } = Route.useParams();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [tournament, setTournament] = useState(null);
  const [teams, setTeams] = useState([]);
  const [matches, setMatches] = useState([]);
  const [teamName, setTeamName] = useState("");
  const [playerNames, setPlayerNames] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const found = await findByInviteCode(normalizeInviteCode(code));
      setTournament(found);
      if (found?.id) {
        const [teamRows, matchRows] = await Promise.all([listRentalTeams(found.id), listRentalMatches(found.id)]);
        setTeams(teamRows);
        setMatches(matchRows);
      }
    } catch {
      setTournament(null);
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!tournament?.id) return undefined;
    let stop = () => {};
    try {
      stop = base44.entities.RentalTeam.subscribe(() => load());
    } catch {
      stop = () => {};
    }
    return () => {
      try {
        stop?.();
      } catch {
        /* 구독 해제 실패는 화면과 무관하다 */
      }
    };
  }, [tournament?.id, load]);

  const myTeams = useMemo(
    () => (user?.email ? teams.filter((team) => lower(team.captain_email) === lower(user.email)) : []),
    [teams, user?.email],
  );

  const myMatches = useMemo(() => {
    if (!myTeams.length) return [];
    const ids = new Set(myTeams.map((team) => team.id));
    return matches.filter((match) => ids.has(match.team_a_id) || ids.has(match.team_b_id));
  }, [matches, myTeams]);

  const teamSize = Number(tournament?.team_size) || 1;
  const cap = Number(tournament?.team_cap) || 8;
  const closed = tournament?.rental_status !== "open" || tournament?.status === "finished";

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(normalizeInviteCode(code));
      toast.success("입장 코드를 복사했습니다.");
    } catch {
      toast.error("코드를 복사하지 못했습니다.");
    }
  };

  const submitTeam = async (event) => {
    event.preventDefault();
    if (busy || !tournament) return;
    setBusy(true);
    setError("");
    try {
      const names = playerNames
        .split(/[,\n]/)
        .map((value) => value.trim())
        .filter(Boolean);
      await joinRentalTeam(tournament, user, { teamName, players: names });
      toast.success(`"${teamName}" 팀 등록 완료! 경기가 열리면 방 코드로 입장하세요.`);
      setTeamName("");
      setPlayerNames("");
      await load();
    } catch (err) {
      setError(err?.message || "팀을 등록하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="panel flex items-center justify-center gap-2 px-5 py-16 text-sm text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" /> 대회를 불러오는 중…
      </div>
    );
  }

  if (!tournament) {
    return (
      <div className="mx-auto max-w-xl">
        <div className="panel px-5 py-12 text-center">
          <Lock className="mx-auto h-8 w-8 text-slate-600" />
          <p className="mt-3 text-sm font-semibold text-white">초대 코드 {normalizeInviteCode(code)} 대회를 찾을 수 없습니다</p>
          <p className="mt-1 text-xs text-slate-400">주최 기관에 초대 링크를 다시 확인해 주세요.</p>
          <Link to="/rental" className="mt-4 inline-flex items-center gap-1.5 text-xs text-cyan-300">
            <ArrowLeft className="h-3.5 w-3.5" /> 대회 대여 안내
          </Link>
        </div>
      </div>
    );
  }

  const branding = tournament.branding || {};
  const color = branding.color || "#22d3ee";

  return (
    <div className="mx-auto max-w-4xl space-y-4 pb-20">
      <Link to={`/rental/stage/${tournament.id}`} className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 transition hover:text-cyan-200">
        <ArrowLeft className="h-3.5 w-3.5" /> 대회 중계 화면
      </Link>

      <section
        className="relative overflow-hidden rounded-3xl border border-white/10 px-5 py-6 sm:px-8 sm:py-8"
        style={{ background: `radial-gradient(circle at 8% 0%, ${color}30, transparent 55%), rgba(255,255,255,0.03)` }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3.5">
            {branding.logo ? (
              <img
                src={branding.logo}
                alt={branding.org_name || "기관 로고"}
                className="h-14 w-14 shrink-0 rounded-2xl border border-white/15 bg-white object-contain p-1"
              />
            ) : (
              <span
                className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl font-display text-lg font-bold text-[#04101a]"
                style={{ background: color }}
              >
                {(branding.org_name || tournament.organizer_name || "BL").slice(0, 1)}
              </span>
            )}
            <div className="min-w-0">
              <p className="font-display text-[10px] uppercase tracking-[0.2em] text-white/60">
                {branding.org_name || tournament.organizer_name || "BATTLE LINGO"} · 대회 대여
              </p>
              <h1 className="mt-1 break-keep text-xl font-bold text-white sm:text-2xl">{tournament.name}</h1>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-slate-300">
                <span className="inline-flex items-center gap-1"><Users className="h-3 w-3" /> {tournament.team_size === 3 ? "3:3 팀전" : "1:1 개인전"}</span>
                <span>{tournament.language === "en" ? "영어" : "한국어"}</span>
                <span>{tournament.format === "single" ? "단판" : "5게임 릴레이"}</span>
                {tournament.starts_at && <span>시작 {formatKstDateTime(tournament.starts_at)}</span>}
              </p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <span
              className={`rounded-full border px-3 py-1 font-display text-[10px] tracking-[0.14em] ${
                tournament.status === "finished"
                  ? "border-slate-500/40 bg-slate-500/10 text-slate-300"
                  : tournament.status === "live"
                    ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-200"
                    : "border-amber-400/40 bg-amber-400/10 text-amber-200"
              }`}
            >
              {tournament.status === "finished" ? "종료" : tournament.status === "live" ? "진행 중" : "참가 접수 중"}
            </span>
            <button
              type="button"
              onClick={copyCode}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.06] px-3 py-1.5 font-display text-xs tracking-[0.18em] text-white transition hover:border-cyan-300/60"
            >
              <Copy className="h-3 w-3" /> {normalizeInviteCode(code)}
            </button>
            <p className="font-display text-[9px] uppercase tracking-[0.16em] text-white/50">
              {teams.length} / {cap} 팀 · {planOf(tournament.plan).name}
            </p>
          </div>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
        {/* 팀 등록 */}
        <section className="panel space-y-3 p-5">
          <header>
            <p className="eyebrow">Entry</p>
            <h2 className="mt-1 text-base font-bold text-white">팀 등록</h2>
            <p className="mt-1 text-[11.5px] text-slate-400">
              {tournament.team_size === 3 ? "3명이 한 팀입니다. 팀원 이름을 쉼표로 구분해 적어 주세요." : "1명이 한 팀입니다."}
            </p>
          </header>

          {!user ? (
            <div className="rounded-xl border border-cyan-400/25 bg-cyan-400/[0.06] p-4">
              <p className="text-[12px] text-cyan-100">팀 등록과 경기 입장은 로그인 후 가능합니다.</p>
              <a
                href={appPath(`/login?returnTo=/rental/join/${normalizeInviteCode(code)}`)}
                className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-3.5 py-2 font-display text-[11px] font-bold text-[#04101a] transition hover:bg-cyan-300"
              >
                <LogIn className="h-3.5 w-3.5" /> 로그인 / 3초 가입
              </a>
            </div>
          ) : myTeams.length > 0 && closed ? (
            <div className="rounded-xl border border-emerald-400/30 bg-emerald-400/[0.07] p-4">
              <p className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5" /> "{myTeams.map((team) => team.name).join(', ')}" 팀으로 등록되어 있습니다
              </p>
              <p className="mt-1 text-[11px] text-slate-300">
                경기 방 코드는 아래 경기 목록에서 확인하세요.
              </p>
            </div>
          ) : closed ? (
            <p className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-[12px] text-slate-400">
              참가 접수가 마감되었습니다. 경기 방 코드는 아래 경기 목록에서 확인하세요.
            </p>
          ) : (
            <form onSubmit={submitTeam} className="space-y-3">
              {myTeams.length > 0 && (
                <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.05] px-3 py-2">
                  <p className="text-[11px] text-emerald-200">
                    이 계정으로 등록한 팀: {myTeams.map((team) => team.name).join(" · ")}
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-400">여러 반·여러 팀을 이어서 등록할 수 있습니다.</p>
                </div>
              )}
              <label className="block">
                <span className="mb-1 block text-[11px] text-slate-400">팀 이름 *</span>
                <input
                  value={teamName}
                  onChange={(event) => setTeamName(event.target.value)}
                  maxLength={24}
                  placeholder="예: 3학년 2반"
                  className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:border-cyan-400/50 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] text-slate-400">
                  {teamSize === 3 ? "팀원 이름 (쉼표로 구분, 최대 3명) *" : "참가자 이름 *"}
                </span>
                <input
                  value={playerNames}
                  onChange={(event) => setPlayerNames(event.target.value)}
                  placeholder={teamSize === 3 ? "예: 김민지, 이준호, 박서연" : "예: 김민지"}
                  className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:border-cyan-400/50 focus:outline-none"
                />
              </label>
              {error && <p className="text-[11px] text-rose-300">{error}</p>}
              <button
                type="submit"
                disabled={busy || !teamName.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2.5 font-display text-[11px] font-bold tracking-[0.06em] text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Users className="h-3.5 w-3.5" />} 팀 등록하기
              </button>
            </form>
          )}

          <div className="border-t border-white/5 pt-3">
            <p className="font-display text-[10px] uppercase tracking-[0.16em] text-slate-500">경기 입장 방법</p>
            <ol className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-slate-400">
              <li>1. 진행표에서 우리 팀 경기의 방 코드를 확인합니다.</li>
              <li>2. 팀원 모두 각자 기기로 그 방에 들어갑니다(1:1은 1명, 3:3은 3명).</li>
              <li>3. 준비를 누르고, 모두 준비되면 게임이 시작됩니다.</li>
            </ol>
          </div>
        </section>

        {/* 내 경기 / 진행 */}
        <section className="panel space-y-2.5 p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="eyebrow">Matches</p>
              <h2 className="mt-1 text-base font-bold text-white">{matches.length ? "경기 목록" : "진행 상황"}</h2>
            </div>
            <Link to={`/rental/stage/${tournament.id}`} className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2 py-1 text-[10px] text-slate-300 hover:border-cyan-400/40 hover:text-cyan-200">
              <Radio className="h-3 w-3" /> 중계
            </Link>
          </div>

          {matches.length === 0 ? (
            <p className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11.5px] text-slate-400">
              아직 대진표가 만들어지지 않았습니다. 참가가 모두 모이면 주최자가 대회를 시작합니다.
            </p>
          ) : (
            <ul className="max-h-[380px] space-y-1.5 overflow-y-auto pr-1">
              {matches
                .filter((match) => match.team_a_name || match.team_b_name)
                .map((match) => {
                  const myIds = new Set(myTeams.map((team) => team.id));
                  const isMine = myIds.has(match.team_a_id) || myIds.has(match.team_b_id);
                  return (
                    <li
                      key={match.id}
                      className={`rounded-xl border px-3 py-2 ${
                        isMine ? "border-cyan-400/50 bg-cyan-400/[0.08]" : "border-white/10 bg-white/[0.03]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-display text-[9px] uppercase tracking-[0.14em] text-slate-500">{match.round_label}</p>
                        <span className="font-display text-[9px] text-slate-500">
                          {match.status === "done" ? "종료" : match.status === "bye" ? "부전승" : match.status === "live" ? "진행 중" : "대기"}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[12px] text-white">
                        {match.team_a_name || "?"} <span className="text-slate-500">vs</span> {match.team_b_name || "?"}
                      </p>
                      {match.status === "done" && (
                        <p className="text-[10.5px] text-slate-400">
                          {match.score_a || 0} : {match.score_b || 0} · 승 {match.winner_team_id === match.team_a_id ? match.team_a_name : match.team_b_name}
                        </p>
                      )}
                      {match.room_code && match.status !== "done" && (
                        <div className="mt-1 flex items-center gap-2">
                          <Link
                            to="/rooms/$code"
                            params={{ code: match.room_code }}
                            className="inline-flex items-center gap-1 rounded-lg bg-cyan-400 px-2 py-1 font-display text-[10px] font-bold text-[#04101a] hover:bg-cyan-300"
                          >
                            <Swords className="h-3 w-3" /> {match.room_code} 입장
                          </Link>
                        </div>
                      )}
                    </li>
                  );
                })}
            </ul>
          )}

          <div className="border-t border-white/5 pt-3">
            <p className="font-display text-[10px] uppercase tracking-[0.16em] text-slate-500">참가 팀 {teams.length} / {cap}</p>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {teams.map((team) => (
                <span
                  key={team.id}
                  className={`rounded-full border px-2 py-0.5 text-[10.5px] ${
                    myTeams.some((mine) => mine.id === team.id)
                      ? "border-cyan-400/50 bg-cyan-400/15 text-cyan-100"
                      : "border-white/10 bg-white/[0.03] text-slate-300"
                  }`}
                >
                  {team.name}
                </span>
              ))}
            </div>
            {tournament.status === "finished" && (
              <Link
                to={`/rental/stage/${tournament.id}`}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-[11px] font-medium text-amber-100"
              >
                <Trophy className="h-3.5 w-3.5" /> 최종 성적 보기
              </Link>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
