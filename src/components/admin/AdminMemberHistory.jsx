import { useEffect, useMemo, useState } from "react";
import { Gamepad2, History, Loader2, Search, Trophy, UserCheck, UserPlus, Users } from "lucide-react";
import AdminOnlyNotice from "@/components/admin/AdminOnlyNotice";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useAuth } from "@/lib/AuthContext";
import { gameTitleOf } from "@/lib/games";
import { getMemberGameDetail, getMemberGameHistory } from "@/lib/server-fns";
import { localeOf } from "@/lib/utils";

const SORTS = [
  { id: "recent", label: "최근 플레이순" },
  { id: "plays", label: "플레이 많은순" },
  { id: "joined", label: "가입일순" },
];

const MODE_LABEL = { solo: "솔로", room: "매치", match: "매치", tournament: "대회", bot: "AI 대결" };
const LANG_LABEL = { ko: "한국어", en: "영어" };
const DIFF_LABEL = { beginner: "초보자", intermediate: "중급", advanced: "고급" };

const timeOf = (iso) => {
  const parsed = Date.parse(iso || "");
  return Number.isFinite(parsed) ? parsed : 0;
};

const fmtDate = (iso) => {
  const time = timeOf(iso);
  if (!time) return "-";
  return new Date(time).toLocaleDateString(localeOf(), {
    timeZone: "Asia/Seoul",
    year: "2-digit",
    month: "2-digit",
    day: "2-digit",
  });
};

const fmtDateTime = (iso) => {
  const time = timeOf(iso);
  if (!time) return "-";
  return new Date(time).toLocaleString(localeOf(), {
    timeZone: "Asia/Seoul",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
};

// 방 언어에 맞춘 종목명: 한국어 방은 한국어 이름, 영어 방은 영어 이름.
const gameName = (id, language) => gameTitleOf(id, language) || id || "-";
const elapsedLabel = (ms) => (ms > 0 ? `${(ms / 1000).toFixed(1)}초` : "-");
const accuracyLabel = (value) => `${Math.round((Number(value) || 0) * 10) / 10}%`;
const numberLabel = (value) => (Number(value) || 0).toLocaleString("en-US");

export default function AdminMemberHistory() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("recent");
  const [realOnly, setRealOnly] = useState(true);
  const [picked, setPicked] = useState(null);
  const { user, isLoadingAuth } = useAuth();
  const isAdmin = user?.role === "admin";

  useEffect(() => {
    if (isLoadingAuth || !isAdmin) return undefined;
    let alive = true;
    setLoading(true);
    setError("");
    getMemberGameHistory()
      .then((result) => {
        if (alive) setData(result);
      })
      .catch((err) => {
        if (alive) setError(err?.message || "회원 게임 이력을 불러오지 못했습니다.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [isAdmin, isLoadingAuth]);

  const members = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = (data?.members || [])
      .filter((row) => (realOnly ? !row.isTest : true))
      .filter((row) => {
        if (!needle) return true;
        return [row.nickname, row.name, row.email, row.team].some((value) =>
          String(value || "").toLowerCase().includes(needle),
        );
      });
    return [...list].sort((a, b) => {
      if (sort === "plays") return b.plays - a.plays || timeOf(b.lastPlayed) - timeOf(a.lastPlayed);
      if (sort === "joined") return timeOf(b.joinedAt) - timeOf(a.joinedAt);
      return timeOf(b.lastPlayed || b.joinedAt) - timeOf(a.lastPlayed || a.joinedAt);
    });
  }, [data, query, realOnly, sort]);

  const kpis = data?.kpis;

  if (!isAdmin) {
    return isLoadingAuth ? (
      <div className="panel flex items-center justify-center gap-2 px-5 py-12 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" /> 확인 중…
      </div>
    ) : (
      <AdminOnlyNotice />
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="eyebrow">Game History</p>
        <h2 className="mt-1.5 text-lg font-semibold text-white">회원별 게임 진행 이력</h2>
        <p className="mt-1 text-xs text-slate-500">
          회원마다 실제로 완료한 게임 기록(점수·정확도·콤보·소요 시간)을 확인합니다. 조회 전용이라 데이터는 바뀌지
          않습니다.
        </p>
      </div>

      {error && (
        <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">{error}</p>
      )}

      <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
        <Kpi icon={Users} label="전체 실제 회원" value={kpis ? `${numberLabel(kpis.members)}명` : "-"} />
        <Kpi icon={UserPlus} label="오늘 신규 가입" value={kpis ? `${numberLabel(kpis.newToday)}명` : "-"} />
        <Kpi
          icon={UserCheck}
          label="게임 기록 있는 회원"
          value={kpis ? `${numberLabel(kpis.playedMembers)}명` : "-"}
        />
        <Kpi icon={Gamepad2} label="총 완료 판수" value={kpis ? `${numberLabel(kpis.totalPlays)}판` : "-"} />
      </div>

      <div className="panel flex flex-wrap items-center gap-2 p-3">
        <div className="flex rounded-lg border border-white/10 bg-white/[0.03] p-0.5">
          <button
            type="button"
            onClick={() => setRealOnly(true)}
            className={`rounded-md px-3 py-1.5 text-xs transition ${
              realOnly ? "bg-cyan-400/15 text-cyan-100" : "text-slate-400 hover:text-slate-200"
            }`}
          >
            실제 회원만
            {kpis ? ` ${numberLabel(kpis.members)}` : ""}
          </button>
          <button
            type="button"
            onClick={() => setRealOnly(false)}
            className={`rounded-md px-3 py-1.5 text-xs transition ${
              !realOnly ? "bg-cyan-400/15 text-cyan-100" : "text-slate-400 hover:text-slate-200"
            }`}
          >
            전체 보기
            {data ? ` ${numberLabel(data.members.length)}` : ""}
          </button>
        </div>

        <label className="flex min-w-[180px] flex-1 items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
          <Search className="h-3.5 w-3.5 text-slate-500" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="닉네임 · 이름 · 이메일 · 소속팀 검색"
            className="w-full bg-transparent text-xs text-slate-200 outline-none placeholder:text-slate-600"
          />
        </label>

        <select
          value={sort}
          onChange={(event) => setSort(event.target.value)}
          className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-slate-300 outline-none"
        >
          {SORTS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </div>

      {data && (
        <p className="px-1 text-[11px] text-slate-500">
          테스트·봇 계정 {numberLabel(data.test.members)}명 · {numberLabel(data.test.plays)}판은{" "}
          {realOnly ? "제외했습니다" : "함께 표시 중입니다"}. 목록 {numberLabel(members.length)}명
        </p>
      )}

      {loading ? (
        <div className="panel flex items-center justify-center gap-2 px-5 py-12 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> 게임 기록을 모으는 중…
        </div>
      ) : members.length === 0 ? (
        <div className="panel px-5 py-12 text-center text-sm text-slate-500">조건에 맞는 회원이 없습니다.</div>
      ) : (
        <>
          {/* 모바일: 카드 목록 */}
          <div className="space-y-2 sm:hidden">
            {members.map((row) => (
              <button
                key={row.email}
                type="button"
                onClick={() => setPicked(row)}
                className="panel w-full px-3.5 py-3 text-left transition active:bg-white/[0.05]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-white">{row.nickname || row.name}</p>
                    <p className="truncate text-[10.5px] text-slate-500">{row.email}</p>
                  </div>
                  <span className="shrink-0 rounded-md border border-cyan-400/25 bg-cyan-400/10 px-2 py-1 font-display text-[10px] tabular-nums text-cyan-100">
                    {row.plays}판
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-slate-400">
                  <span>{row.team || "소속팀 없음"}</span>
                  <span>가입 {fmtDate(row.joinedAt)}</span>
                  <span>
                    평균 <b className="font-display tabular-nums text-slate-200">{row.plays ? numberLabel(row.avgScore) : "—"}</b>
                  </span>
                  <span>
                    최고 <b className="font-display tabular-nums text-amber-200">{row.plays ? numberLabel(row.bestScore) : "—"}</b>
                  </span>
                  <span>
                    정확도 <b className="font-display tabular-nums text-slate-200">{row.plays ? accuracyLabel(row.avgAccuracy) : "—"}</b>
                  </span>
                </div>
                <p className="mt-1.5 text-[10px] text-slate-500">
                  최근 플레이 {row.plays ? fmtDateTime(row.lastPlayed) : "기록 없음"}
                  {row.isTest && <span className="ml-1.5 text-rose-300">테스트</span>}
                </p>
              </button>
            ))}
          </div>

          {/* 데스크톱: 표 */}
          <div className="panel hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[860px] text-left text-[11.5px]">
              <thead className="bg-white/[0.04] text-[10px] uppercase tracking-[0.12em] text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">회원</th>
                  <th className="px-4 py-2.5">이메일</th>
                  <th className="px-4 py-2.5">소속팀</th>
                  <th className="px-4 py-2.5 text-right">가입일</th>
                  <th className="px-4 py-2.5 text-right">플레이</th>
                  <th className="px-4 py-2.5 text-right">평균 점수</th>
                  <th className="px-4 py-2.5 text-right">최고 점수</th>
                  <th className="px-4 py-2.5 text-right">평균 정확도</th>
                  <th className="px-4 py-2.5 text-right">최근 플레이</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {members.map((row) => (
                  <tr
                    key={row.email}
                    onClick={() => setPicked(row)}
                    className="cursor-pointer text-slate-300 transition hover:bg-white/[0.04]"
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="grid h-6 w-6 place-items-center rounded-full bg-white/10 font-display text-[10px] text-slate-300">
                          {(row.nickname || row.name || "?").slice(0, 1)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[12px] font-medium text-white">
                            {row.nickname || row.name}
                            {row.isTest && (
                              <span className="ml-1.5 rounded border border-rose-400/30 bg-rose-500/10 px-1 py-0.5 text-[9px] text-rose-200">
                                테스트
                              </span>
                            )}
                          </p>
                          {row.nickname && row.name && row.name !== row.nickname && (
                            <p className="truncate text-[10px] text-slate-500">{row.name}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-slate-400">{row.email}</td>
                    <td className="px-4 py-2.5 text-slate-400">{row.team || "—"}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-500">{fmtDate(row.joinedAt)}</td>
                    <td className="px-4 py-2.5 text-right font-display tabular-nums text-cyan-200">{row.plays}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-300">
                      {row.plays ? numberLabel(row.avgScore) : "—"}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-amber-200">
                      {row.plays ? numberLabel(row.bestScore) : "—"}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-300">
                      {row.plays ? accuracyLabel(row.avgAccuracy) : "—"}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-500">
                      {row.plays ? fmtDateTime(row.lastPlayed) : "기록 없음"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <MemberGameDrawer member={picked} onClose={() => setPicked(null)} />
    </div>
  );
}

function Kpi({ icon: Icon, label, value }) {
  return (
    <div className="panel px-4 py-3">
      <p className="flex items-center gap-1.5 font-display text-[9px] uppercase tracking-[0.16em] text-slate-500">
        <Icon className="h-3 w-3 text-cyan-300" /> {label}
      </p>
      <p className="mt-1.5 font-display text-xl font-bold tabular-nums text-white">{value}</p>
    </div>
  );
}

function MemberGameDrawer({ member, onClose }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!member?.email) return undefined;
    let alive = true;
    setLoading(true);
    setError("");
    setDetail(null);
    getMemberGameDetail({ data: { email: member.email } })
      .then((result) => {
        if (alive) setDetail(result);
      })
      .catch((err) => {
        if (alive) setError(err?.message || "게임 기록을 불러오지 못했습니다.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [member?.email]);

  return (
    <Sheet open={Boolean(member)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto border-white/10 bg-[#060b1e] p-0 sm:max-w-md lg:max-w-3xl">
        {member && (
          <div className="space-y-4 p-5">
            <SheetHeader className="text-left">
              <SheetTitle className="flex items-center gap-2 text-base text-white">
                <History className="h-4 w-4 text-cyan-300" />
                {member.nickname || member.name}
                {member.isTest && (
                  <span className="rounded border border-rose-400/30 bg-rose-500/10 px-1.5 py-0.5 text-[9px] text-rose-200">
                    테스트 계정
                  </span>
                )}
              </SheetTitle>
              <p className="text-[11px] text-slate-500">
                {member.email} · 가입 {fmtDate(member.joinedAt)}
                {member.team ? ` · 소속팀 ${member.team}` : ""}
              </p>
            </SheetHeader>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="총 플레이" value={`${member.plays}판`} />
              <Stat label="평균 점수" value={numberLabel(member.avgScore)} />
              <Stat label="최고 점수" value={numberLabel(member.bestScore)} />
              <Stat label="평균 정확도" value={member.plays ? accuracyLabel(member.avgAccuracy) : "—"} />
            </div>

            {loading && (
              <p className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> 게임 기록을 불러오는 중…
              </p>
            )}
            {error && <p className="text-xs text-rose-300">{error}</p>}

            {detail && (
              <section>
                <h3 className="mb-2 flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-500">
                  <Trophy className="h-3 w-3" /> 개별 게임 기록 {detail.games.length ? `(${detail.games.length}건)` : ""}
                </h3>
                {detail.games.length === 0 ? (
                  <p className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-6 text-center text-xs text-slate-500">
                    아직 완료한 게임이 없습니다.
                  </p>
                ) : (
                  <>
                    {/* 모바일: 기록 카드 */}
                    <div className="space-y-1.5 sm:hidden">
                      {detail.games.map((game) => (
                        <div key={game.id} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[11px] tabular-nums text-slate-400">{fmtDateTime(game.at)}</p>
                            <span className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[9.5px] text-slate-300">
                              {MODE_LABEL[game.mode] || game.mode}
                            </span>
                          </div>
                          <p className="mt-1 text-[12px] font-medium text-white">{gameName(game.gameType, game.language)}</p>
                          <p className="mt-0.5 text-[10px] text-slate-500">
                            {LANG_LABEL[game.language]} · {DIFF_LABEL[game.difficulty] || game.difficulty || "-"}
                            {game.context ? ` · ${game.context}` : ""}
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[10.5px] text-slate-300">
                            <span>
                              점수 <b className="font-display tabular-nums text-amber-200">{numberLabel(game.score)}</b>
                            </span>
                            <span>정확도 {accuracyLabel(game.accuracy)}</span>
                            <span>콤보 {game.comboMax}</span>
                            <span>소요 {elapsedLabel(game.elapsedMs)}</span>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* 데스크톱: 기록 표 */}
                    <div className="hidden overflow-x-auto rounded-xl border border-white/10 sm:block">
                      <table className="w-full min-w-[720px] text-left text-[11px]">
                        <thead className="bg-white/[0.04] text-[9.5px] uppercase tracking-[0.1em] text-slate-500">
                          <tr>
                            <th className="px-3 py-2">일시</th>
                            <th className="px-3 py-2">모드</th>
                            <th className="px-3 py-2">종목</th>
                            <th className="px-3 py-2">언어</th>
                            <th className="px-3 py-2">난이도</th>
                            <th className="px-3 py-2 text-right">점수</th>
                            <th className="px-3 py-2 text-right">정확도</th>
                            <th className="px-3 py-2 text-right">콤보</th>
                            <th className="px-3 py-2 text-right">소요</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {detail.games.map((game) => (
                            <tr key={game.id} className="text-slate-300">
                              <td className="px-3 py-2 tabular-nums text-slate-400">
                                {fmtDateTime(game.at)}
                                {game.context && (
                                  <span className="block truncate text-[9.5px] text-slate-600">{game.context}</span>
                                )}
                              </td>
                              <td className="px-3 py-2">{MODE_LABEL[game.mode] || game.mode}</td>
                              <td className="px-3 py-2 text-white">{gameName(game.gameType, game.language)}</td>
                              <td className="px-3 py-2">{LANG_LABEL[game.language]}</td>
                              <td className="px-3 py-2">{DIFF_LABEL[game.difficulty] || game.difficulty || "-"}</td>
                              <td className="px-3 py-2 text-right font-display tabular-nums text-amber-200">
                                {numberLabel(game.score)}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">{accuracyLabel(game.accuracy)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{game.comboMax}</td>
                              <td className="px-3 py-2 text-right tabular-nums text-slate-400">
                                {elapsedLabel(game.elapsedMs)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {detail.truncated && (
                      <p className="mt-1.5 text-[10px] text-slate-500">최근 500건까지만 표시합니다.</p>
                    )}
                  </>
                )}
              </section>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
      <p className="font-display text-[9px] uppercase tracking-[0.14em] text-slate-500">{label}</p>
      <p className="mt-1 font-display text-base font-bold tabular-nums text-white">{value}</p>
    </div>
  );
}
