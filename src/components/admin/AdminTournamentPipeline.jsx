import { useCallback, useEffect, useState } from "react";
import { CalendarClock, Loader2, Play, Send, ShieldCheck, Trophy, Users, Zap } from "lucide-react";
import AdminAuditLog from "@/components/admin/AdminAuditLog";
import AdminLiveBoard from "@/components/admin/AdminLiveBoard";
import AdminMatchControl from "@/components/admin/AdminMatchControl";
import { AdminLightGuide } from "@/components/tournaments/LightGuide";
import { AGE_LABELS, ENTRY_STATUS, STAGE_META, STAGE_STATUS, formatKst } from "@/lib/tournament";
import { fromLocalInput, toLocalInput } from "@/lib/matchSchedule";
import {
  adminAutoAssign,
  adminCheckRosterAccounts,
  adminDecideEntry,
  adminFixRosterEmail,
  adminImportTeams,
  adminResendNotice,
  adminSetStageStatus,
  adminSetStageTime,
  adminSetTournamentOptions,
  adminStartBracket,
  adminStartRoundNow,
  getTournament,
  runTournamentScheduler,
} from "@/lib/tournament-fns";
import { useTournamentScheduler } from "@/hooks/useTournamentScheduler";

export default function AdminTournamentPipeline({ tournaments = [], onChanged }) {
  const [selectedId, setSelectedId] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [autoSummary, setAutoSummary] = useState("");
  const [rosterText, setRosterText] = useState("");
  const [rosterResult, setRosterResult] = useState("");
  const [rosterCheck, setRosterCheck] = useState(null);
  const [checkBusy, setCheckBusy] = useState("");

  useEffect(() => {
    if (!selectedId && tournaments.length) setSelectedId(tournaments[0].id);
  }, [tournaments, selectedId]);

  const load = useCallback(async () => {
    if (!selectedId) return;
    setLoading(true);
    try {
      const result = await getTournament({ data: { tournamentId: selectedId } });
      setData(result);
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    load();
  }, [load]);

  // Opens due rooms and rules no-shows while this screen stays open.
  useTournamentScheduler(selectedId, load);

  const run = async (key, action) => {
    setBusy(key);
    setError("");
    try {
      await action();
      await load();
      onChanged?.();
    } catch (err) {
      setError(err?.message || "처리하지 못했습니다.");
    } finally {
      setBusy("");
    }
  };

  // 🔦 불빛 순서 가이드의 한 단계 버튼 → 기존 동작과 같은 경로로 연결
  const runGuideAction = (key) => {
    const id = data?.tournament?.id;
    if (!id) return;
    if (key === "bracket") {
      return run("bracket", () => adminStartBracket({ data: { tournamentId: id } }));
    }
    if (key === "round-now") {
      return run("round-now", async () => {
        const res = await adminStartRoundNow({ data: { tournamentId: id } });
        setAutoSummary(res.message || `방 열기 · ${res.started}경기 방 개설`);
      });
    }
    if (key === "auto") {
      return run("auto", async () => {
        const summary = await runTournamentScheduler({ data: { tournamentId: id } });
        setAutoSummary(`점검 ${summary.checked}경기 · 개설 ${summary.opened} · 부전승 ${summary.noShow} · 무효 ${summary.void || 0}`);
      });
    }
  };

  const checkRoster = async () => {
    const id = data?.tournament?.id;
    if (!id) return;
    setCheckBusy("check");
    setError("");
    try {
      const res = await adminCheckRosterAccounts({ data: { tournamentId: id } });
      setRosterCheck(res);
    } catch (err) {
      setError(err?.message || "명단 점검에 실패했습니다.");
    } finally {
      setCheckBusy("");
    }
  };

  const fixEmail = async (item, newEmail) => {
    const id = data?.tournament?.id;
    if (!id || !newEmail) return;
    setCheckBusy(item.email);
    setError("");
    try {
      await adminFixRosterEmail({
        data: { tournamentId: id, teamLabel: item.teamLabel, oldEmail: item.email, newEmail },
      });
      const res = await adminCheckRosterAccounts({ data: { tournamentId: id } });
      setRosterCheck(res);
      await load();
    } catch (err) {
      setError(err?.message || "이메일을 고치지 못했습니다.");
    } finally {
      setCheckBusy("");
    }
  };

  if (!tournaments.length) {
    return <p className="panel px-4 py-8 text-center text-sm text-slate-500">운영할 대회가 없습니다.</p>;
  }

  const entries = data?.entries || [];
  const pending = entries.filter((entry) => ["PENDING", "VERIFIED", "REVIEW"].includes(entry.status));
  const reservations = data?.reservations || [];
  const matches = data?.matches || [];
  const firstBracket = (data?.stages || []).find((stage) => ["R64", "R32", "R16", "QF", "SF"].includes(stage.key));

  return (
    <section className="panel p-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="eyebrow">Pipeline Control</p>
          <h2 className="mt-1 text-lg font-semibold text-white">대회 파이프라인 운영</h2>
          <p className="mt-1 text-[11px] text-slate-500">참가 승인 · 예약 · 결과 확정 · 조편성 · 브래킷을 단계 순서대로 운영합니다.</p>
        </div>
        <select
          value={selectedId}
          onChange={(event) => setSelectedId(event.target.value)}
          className="max-w-[260px] rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-2 text-[11px] text-slate-200 outline-none"
        >
          {tournaments.map((tournament) => (
            <option key={tournament.id} value={tournament.id} className="bg-[#0a1228]">
              {tournament.name}
            </option>
          ))}
        </select>
      </div>

      {error && <p className="mt-2 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">{error}</p>}

      {loading || !data ? (
        <p className="mt-3 flex items-center gap-2 px-1 py-6 text-[11px] text-slate-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> 파이프라인을 불러오는 중…
        </p>
      ) : (
        <div className="mt-3 space-y-3">
          {/* 🔦 운영자 불빛 순서 가이드: ① 참가팀 → ② 대진표 → ③ 방 열기 → ④ 우승자 */}
          <AdminLightGuide
            tournament={data.tournament}
            matches={data.matches || []}
            stages={data.stages || []}
            busy={busy}
            onAction={runGuideAction}
          />

          <div className="grid gap-2 md:grid-cols-2">
            {data.stages.map((stage) => {
              const meta = STAGE_META[stage.key];
              const status = STAGE_STATUS[stage.status];
              return (
                <div key={stage.key} className={`rounded-xl border px-2.5 py-2 ${status.tone}`}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold">
                      {meta.ko} <span className="ml-1 text-[9px] opacity-70">{status.label}</span>
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {(stage.status === "OPEN" || stage.status === "IN_PROGRESS" || stage.status === "PROVISIONAL") && (
                        <button
                          type="button"
                          disabled={busy === `stage-${stage.key}`}
                          onClick={() =>
                            run(`stage-${stage.key}`, () =>
                              adminSetStageStatus({ data: { tournamentId: data.tournament.id, key: stage.key, status: "CONFIRMED" } }),
                            )
                          }
                          className="rounded-md bg-emerald-400 px-2 py-0.5 font-display text-[9px] font-bold text-[#04120c] transition hover:bg-emerald-300 disabled:opacity-60"
                        >
                          확정
                        </button>
                      )}
                      {stage.status === "OPEN" && (
                        <button
                          type="button"
                          disabled={busy === `stage-${stage.key}`}
                          onClick={() =>
                            run(`stage-${stage.key}`, () =>
                              adminSetStageStatus({ data: { tournamentId: data.tournament.id, key: stage.key, status: "IN_PROGRESS" } }),
                            )
                          }
                          className="rounded-md border border-white/20 px-2 py-0.5 text-[9px] text-slate-200 transition hover:bg-white/10 disabled:opacity-60"
                        >
                          진행 시작
                        </button>
                      )}
                      {stage.status === "IN_PROGRESS" && (
                        <button
                          type="button"
                          disabled={busy === `stage-${stage.key}`}
                          onClick={() =>
                            run(`stage-${stage.key}`, () =>
                              adminSetStageStatus({ data: { tournamentId: data.tournament.id, key: stage.key, status: "PROVISIONAL" } }),
                            )
                          }
                          className="rounded-md border border-white/20 px-2 py-0.5 text-[9px] text-slate-200 transition hover:bg-white/10 disabled:opacity-60"
                        >
                          가결과
                        </button>
                      )}
                    </div>
                  </div>
                  {stage.locked && <p className="mt-0.5 text-[9px] text-amber-300">{stage.lockReason}</p>}
                  {stage.close_at && <p className="mt-0.5 text-[9px] opacity-60">마감 {formatKst(stage.close_at)}</p>}
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    <label className="flex items-center gap-1 text-[8px] text-slate-400">
                      시작
                      <input
                        type="datetime-local"
                        defaultValue={toLocalInput(stage.open_at)}
                        onBlur={(event) =>
                          run(`time-${stage.key}`, () =>
                            adminSetStageTime({
                              data: { tournamentId: data.tournament.id, key: stage.key, openAt: fromLocalInput(event.target.value) },
                            }),
                          )
                        }
                        className="rounded border border-white/10 bg-black/20 px-1 py-0.5 text-[9px] text-slate-200"
                      />
                    </label>
                    <label className="flex items-center gap-1 text-[8px] text-slate-400">
                      종료
                      <input
                        type="datetime-local"
                        defaultValue={toLocalInput(stage.close_at)}
                        onBlur={(event) =>
                          run(`time-${stage.key}`, () =>
                            adminSetStageTime({
                              data: { tournamentId: data.tournament.id, key: stage.key, closeAt: fromLocalInput(event.target.value) },
                            }),
                          )
                        }
                        className="rounded border border-white/10 bg-black/20 px-1 py-0.5 text-[9px] text-slate-200"
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>

          {data.tournament.pipeline !== "open" && (
            <div className="rounded-xl border border-cyan-400/25 bg-cyan-400/[0.04] p-3">
              <p className="flex items-center gap-1.5 font-display text-[9px] uppercase tracking-[0.18em] text-cyan-200">
                <Users className="h-3 w-3" /> 팀 로스터 붙여넣기 (3명 1팀 · 참가 승인까지 한 번에)
              </p>
              <textarea
                value={rosterText}
                onChange={(event) => setRosterText(event.target.value)}
                placeholder={"한 줄에 한 팀 — 팀명, 이름, 이메일, 이름, 이메일, 이름, 이메일\n서울 타이거즈, 김민수, min@example.com, 이서연, seo@example.com, 박준, jun@example.com"}
                className="mt-2 min-h-[96px] w-full rounded-lg border border-white/12 bg-black/20 px-2.5 py-2 text-[11px] text-slate-100 outline-none placeholder:text-slate-600 focus:border-cyan-400/50"
              />
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] text-slate-500">
                  {rosterResult || `현재 ${data.tournament.team_rosters?.length || 0}팀 · 본선 ${data.tournament.qualify_teams || "-"}팀`}
                </span>
                <button
                  type="button"
                  disabled={busy === "roster" || !rosterText.trim()}
                  onClick={() =>
                    run("roster", async () => {
                      const res = await adminImportTeams({ data: { tournamentId: data.tournament.id, text: rosterText } });
                      setRosterResult(`${res.teams}팀 · ${res.members}명 등록 · 본선 ${res.qualify_teams}팀`);
                      setRosterText("");
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-cyan-400 px-2.5 py-1 font-display text-[10px] font-semibold text-[#04101a] transition hover:bg-cyan-300 disabled:opacity-50"
                >
                  {busy === "roster" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Users className="h-3 w-3" />} 명단 등록
                </button>
                <button
                  type="button"
                  disabled={checkBusy === "check"}
                  onClick={checkRoster}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/50 bg-emerald-400/10 px-2.5 py-1 font-display text-[10px] font-semibold text-emerald-200 transition hover:bg-emerald-400/20 disabled:opacity-50"
                >
                  {checkBusy === "check" ? <Loader2 className="h-3 w-3 animate-spin" /> : null} 이메일 점검
                </button>
              </div>
              {rosterCheck && (
                <div className="mt-2 rounded-lg border border-white/10 bg-black/20 px-2.5 py-2 text-[10.5px]" data-testid="roster-check">
                  <p className="text-slate-300">
                    명단 {rosterCheck.total}명 중 {rosterCheck.ok}명 계정 확인 ·{" "}
                    <span className={rosterCheck.missing?.length ? "font-semibold text-rose-300" : "text-emerald-300"}>
                      불일치/미가입 {rosterCheck.missing?.length || 0}명
                    </span>
                  </p>
                  {(rosterCheck.missing || []).map((item) => (
                    <div key={`${item.teamLabel}-${item.email}`} className="mt-1.5 rounded-md border border-rose-400/25 bg-rose-500/5 px-2 py-1.5">
                      <p className="text-rose-100">
                        <b>{item.teamLabel}</b> · {item.name || "-"} · <span className="font-mono">{item.email}</span>
                      </p>
                      {item.suggestions?.length ? (
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          <span className="text-slate-400">비슷한 가입 계정:</span>
                          {item.suggestions.map((sug) => (
                            <button
                              key={sug.email}
                              type="button"
                              disabled={Boolean(checkBusy)}
                              onClick={() => fixEmail(item, sug.email)}
                              className="rounded border border-emerald-400/50 bg-emerald-400/10 px-1.5 py-0.5 text-[10px] text-emerald-100 transition hover:bg-emerald-400/25 disabled:opacity-50"
                              title={`${sug.full_name || ""} · ${sug.email}`}
                            >
                              이 이메일로 승인/수정: <span className="font-mono">{sug.email}</span>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="mt-0.5 text-slate-500">가입한 계정이 없습니다 — 참가자에게 먼저 가입하게 안내해 주세요.</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="grid gap-2 lg:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <p className="flex items-center gap-1.5 font-display text-[9px] uppercase tracking-[0.18em] text-slate-500">
                <Users className="h-3 w-3" /> 참가 승인 ({pending.length} 대기)
              </p>
              <div className="mt-2 max-h-[240px] space-y-1.5 overflow-y-auto">
                {entries.length === 0 && <p className="py-3 text-center text-[11px] text-slate-500">신청자가 없습니다.</p>}
                {entries.map((entry) => {
                  const status = ENTRY_STATUS[entry.status];
                  return (
                    <div key={entry.id} className="rounded-lg border border-white/10 bg-black/15 px-2 py-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="min-w-0">
                          <span className="truncate text-[11px] text-slate-100">{entry.nickname}</span>
                          <span className="ml-1.5 text-[9px] text-slate-500">
                            {entry.country} · {AGE_LABELS[entry.age_band] || "-"}
                            {entry.team_label ? ` · ${entry.team_label}` : ""}
                          </span>
                        </span>
                        <span className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] ${status.tone}`}>{status.label}</span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {entry.status !== "APPROVED" && (
                          <button
                            type="button"
                            disabled={Boolean(busy)}
                            onClick={() =>
                              run(`entry-${entry.id}`, () =>
                                adminDecideEntry({ data: { entryId: entry.id, decision: "APPROVED" } }),
                              )
                            }
                            className="rounded border border-emerald-400/40 bg-emerald-400/10 px-1.5 py-0.5 text-[9px] text-emerald-200 transition hover:bg-emerald-400/20 disabled:opacity-60"
                          >
                            승인
                          </button>
                        )}
                        {entry.status !== "REVIEW" && (
                          <button
                            type="button"
                            disabled={Boolean(busy)}
                            onClick={() =>
                              run(`entry-${entry.id}`, () =>
                                adminDecideEntry({ data: { entryId: entry.id, decision: "REVIEW", reason: "부정행위 의심 검토" } }),
                              )
                            }
                            className="rounded border border-amber-400/40 bg-amber-400/10 px-1.5 py-0.5 text-[9px] text-amber-200 transition hover:bg-amber-400/20 disabled:opacity-60"
                          >
                            검토
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={Boolean(busy)}
                          onClick={() =>
                            run(`entry-${entry.id}`, () =>
                              adminDecideEntry({ data: { entryId: entry.id, decision: "REJECTED", reason: "심사 반려" } }),
                            )
                          }
                          className="rounded border border-rose-400/40 bg-rose-500/10 px-1.5 py-0.5 text-[9px] text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-60"
                        >
                          반려
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(busy)}
                          onClick={() =>
                            run(`entry-${entry.id}`, () =>
                              adminDecideEntry({ data: { entryId: entry.id, decision: "DISQUALIFIED", reason: "규정 위반 실격" } }),
                            )
                          }
                          className="rounded border border-white/15 px-1.5 py-0.5 text-[9px] text-slate-300 transition hover:bg-white/5 disabled:opacity-60"
                        >
                          실격
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <p className="flex items-center gap-1.5 font-display text-[9px] uppercase tracking-[0.18em] text-slate-500">
                <CalendarClock className="h-3 w-3" /> 예약 관리
              </p>
              <div className="mt-2 space-y-1.5">
                {["QUALIFIER", "TOP100"].map((key) => {
                  const stage = data.stages.find((row) => row.key === key);
                  if (!stage) return null;
                  const count = reservations.filter((row) => row.stage_key === key).length;
                  const auto = reservations.filter((row) => row.stage_key === key && row.auto_assigned).length;
                  return (
                    <div key={key} className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/15 px-2 py-1.5">
                      <span className="text-[11px] text-slate-200">
                        {STAGE_META[key].ko} · 예약 {count}명 (자동 {auto})
                      </span>
                      <button
                        type="button"
                        disabled={Boolean(busy) || stage.locked}
                        onClick={() =>
                          run(`assign-${key}`, () =>
                            adminAutoAssign({ data: { tournamentId: data.tournament.id, stageKey: key } }),
                          )
                        }
                        className="rounded border border-cyan-400/40 bg-cyan-400/10 px-2 py-0.5 text-[9px] text-cyan-200 transition hover:bg-cyan-400/20 disabled:opacity-50"
                      >
                        강제 배정
                      </button>
                    </div>
                  );
                })}
                <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/15 px-2 py-1.5">
                  <input
                    value={notice}
                    onChange={(event) => setNotice(event.target.value)}
                    placeholder="공지/알림 재발송 문구"
                    className="min-w-0 flex-1 bg-transparent text-[11px] text-slate-200 outline-none placeholder:text-slate-600"
                  />
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() =>
                      run("notice", async () => {
                        await adminResendNotice({ data: { tournamentId: data.tournament.id, message: notice } });
                        setNotice("");
                      })
                    }
                    className="inline-flex shrink-0 items-center gap-1 rounded border border-white/15 px-2 py-0.5 text-[9px] text-slate-200 transition hover:bg-white/5 disabled:opacity-60"
                  >
                    <Send className="h-2.5 w-2.5" /> 발송
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-cyan-400/25 bg-cyan-400/[0.04] p-3">
            <AdminLiveBoard tournamentId={data.tournament.id} />
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 font-display text-[9px] uppercase tracking-[0.18em] text-slate-500">
                <Trophy className="h-3 w-3" /> 브래킷 · 선수별 점수 입력
              </p>
              {matches.length === 0 && firstBracket && !firstBracket.locked && (
                <button
                  type="button"
                  disabled={busy === "bracket"}
                  onClick={() => run("bracket", () => adminStartBracket({ data: { tournamentId: data.tournament.id } }))}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 font-display text-[10px] font-semibold text-[#1a1204] transition hover:bg-amber-300 disabled:opacity-60"
                >
                  {busy === "bracket" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />} 브래킷 생성
                </button>
              )}
              <button
                type="button"
                disabled={busy === "round-now"}
                onClick={() =>
                  run("round-now", async () => {
                    const res = await adminStartRoundNow({ data: { tournamentId: data.tournament.id } });
                    setAutoSummary(res.message || `라운드 동시 시작 · ${res.started}경기 방 개설`);
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 font-display text-[10px] font-semibold text-[#1a1204] transition hover:bg-amber-300 disabled:opacity-60"
              >
                {busy === "round-now" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Zap className="h-3 w-3" />} 방 모두 열기
              </button>
              <button
                type="button"
                disabled={busy === "auto"}
                onClick={() =>
                  run("auto", async () => {
                    const summary = await runTournamentScheduler({ data: { tournamentId: data.tournament.id } });
                    setAutoSummary(
                      `점검 ${summary.checked}경기 · 개설 ${summary.opened} · 부전승 ${summary.noShow} · 무효 ${summary.void}`,
                    );
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-2.5 py-1 font-display text-[10px] text-cyan-200 transition hover:bg-cyan-400/20 disabled:opacity-60"
              >
                {busy === "auto" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Zap className="h-3 w-3" />} 지금 자동 진행 점검
              </button>
              {data.tournament.champion && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[10px] text-amber-200">
                  <ShieldCheck className="h-3 w-3" /> 우승 {data.tournament.champion}
                </span>
              )}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[10px] text-slate-400">
              {data.tournament.pipeline !== "open" && (
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={data.tournament.skip_qualifier === true}
                    disabled={busy === "options" || matches.length > 0}
                    onChange={(event) =>
                      run("options", () =>
                        adminSetTournamentOptions({
                          data: { tournamentId: data.tournament.id, skipQualifier: event.target.checked },
                        }),
                      )
                    }
                    className="h-3.5 w-3.5 accent-cyan-400"
                  />
                  예선 건너뛰기 (시작 시각에 바로 16강)
                </label>
              )}
              {data.tournament.pipeline !== "open" && (
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={data.tournament.third_place === true}
                    disabled={busy === "options" || matches.length > 0}
                    onChange={(event) =>
                      run("options", () =>
                        adminSetTournamentOptions({
                          data: { tournamentId: data.tournament.id, thirdPlace: event.target.checked },
                        }),
                      )
                    }
                    className="h-3.5 w-3.5 accent-cyan-400"
                  />
                  3·4위전 {data.tournament.size > 16 ? "(64강 기본 OFF · 브래킷 생성 전에 설정)" : ""}
                </label>
              )}
              <label className="inline-flex items-center gap-1">
                웨이브당
                <input
                  type="number"
                  min="1"
                  max="32"
                  key={`wave-${data.tournament.wave_size || 8}`}
                  defaultValue={data.tournament.wave_size || 8}
                  disabled={busy === "options"}
                  onBlur={(event) =>
                    run("options", () =>
                      adminSetTournamentOptions({
                        data: { tournamentId: data.tournament.id, waveSize: Number(event.target.value) || 8 },
                      }),
                    )
                  }
                  className="w-14 rounded border border-white/12 bg-black/20 px-1 py-0.5 text-[10px] text-slate-200"
                />
                경기
              </label>
              {matches.length > 0 && (
                <span className="text-slate-500">
                  브래킷 {matches.filter((row) => row.result !== "BYE").length}경기 · 부전승{" "}
                  {matches.filter((row) => row.result === "BYE").length} · 라운드{" "}
                  {new Set(matches.map((row) => row.round)).size}
                </span>
              )}
            </div>
            {autoSummary && <p className="mt-1 text-[10px] text-cyan-200/80">{autoSummary}</p>}
            <div className="mt-2">
              <AdminMatchControl matches={matches} onChanged={load} />
            </div>
          </div>

          <AdminAuditLog tournamentId={data.tournament.id} />
        </div>
      )}
    </section>
  );
}