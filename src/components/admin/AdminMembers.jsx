import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Link } from "@tanstack/react-router";
import { BarChart3, Gamepad2, Loader2, Search, Swords, Trophy, UserPlus, Users } from "lucide-react";
import AdminOnlyNotice from "@/components/admin/AdminOnlyNotice";
import MemberDrawer from "@/components/admin/MemberDrawer";
import { CountryFlag } from "@/components/profile/CountryFlag";
import { useAuth } from "@/lib/AuthContext";
import { countryOf } from "@/lib/countries";
import { getMemberInsights } from "@/lib/server-fns";
import { localeOf } from "@/lib/utils";

const SORTS = [
  { id: "winRate", label: "승률 높은 순" },
  { id: "score", label: "누적 점수 높은 순" },
  { id: "games", label: "경기 많은 순" },
];

const DAYS = 14;
const KST_OFFSET = 9 * 60 * 60 * 1000;
const pad = (value) => String(value).padStart(2, "0");

const kstDay = (iso) => {
  const time = Date.parse(iso || "");
  return Number.isFinite(time) ? new Date(time + KST_OFFSET).toISOString().slice(0, 10) : "";
};

const fmtDate = (iso) => {
  const time = Date.parse(iso || "");
  if (!Number.isFinite(time)) return "-";
  return new Date(time).toLocaleDateString(localeOf(), {
    timeZone: "Asia/Seoul",
    year: "2-digit",
    month: "2-digit",
    day: "2-digit",
  });
};

export default function AdminMembers() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [country, setCountry] = useState("all");
  const [sort, setSort] = useState("winRate");
  const [picked, setPicked] = useState(null);
  const [page, setPage] = useState(1);
  const { user, isLoadingAuth } = useAuth();
  const isAdmin = user?.role === "admin";

  useEffect(() => {
    if (isLoadingAuth || !isAdmin) return undefined;
    let alive = true;
    setLoading(true);
    getMemberInsights()
      .then((result) => {
        if (alive) setData(result);
      })
      .catch((err) => {
        if (alive) setError(err?.message || "회원 정보를 불러오지 못했습니다.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [isAdmin, isLoadingAuth]);

  // 검색·필터·정렬이 바뀌면 첫 페이지로 돌아간다.
  useEffect(() => {
    setPage(1);
  }, [query, country, sort]);

  const members = useMemo(() => {
    const list = (data?.members || []).filter((row) => {
      if (country !== "all" && row.country !== country) return false;
      const needle = query.trim().toLowerCase();
      if (!needle) return true;
      return [row.name, row.nickname, row.email].some((value) =>
        String(value || "").toLowerCase().includes(needle),
      );
    });
    const sorted = [...list].sort((a, b) => b[sort] - a[sort]);
    return sorted;
  }, [data, country, query, sort]);

  const kpis = data?.kpis;

  // 20명씩 페이지 나눔(검색·필터 결과 기준).
  const PAGE_SIZE = 20;
  const pageCount = Math.max(1, Math.ceil(members.length / PAGE_SIZE));
  const currentPage = Math.min(Math.max(1, page), pageCount);
  const pageMembers = members.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  // 최근 14일(KST) 일별 신규 가입.
  const joinSeries = useMemo(() => {
    const kst = new Date(Date.now() + KST_OFFSET);
    const base = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate());
    const counts = {};
    (data?.members || []).forEach((row) => {
      const day = kstDay(row.joinedAt);
      if (day) counts[day] = (counts[day] || 0) + 1;
    });
    return Array.from({ length: DAYS }, (_, index) => {
      const key = new Date(base - (DAYS - 1 - index) * 86400000).toISOString().slice(0, 10);
      return { date: key.slice(5), count: counts[key] || 0 };
    });
  }, [data]);

  // 누적 점수 상위 5명(가로 막대).
  const topScores = useMemo(
    () =>
      [...(data?.members || [])]
        .filter((row) => row.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 5)
        .map((row) => {
          const full = row.nickname || row.name || row.email || "?";
          return { name: full.length > 8 ? `${full.slice(0, 8)}…` : full, full, score: row.score };
        }),
    [data],
  );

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
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="eyebrow">Members</p>
          <h2 className="mt-1.5 text-lg font-semibold text-white">회원관리</h2>
          <p className="mt-1 text-xs text-slate-500">
            가입자 전원의 프로필·전적·누적 점수를 확인합니다. 테스트 봇은 집계에서 제외됩니다.
          </p>
        </div>
        <Link
          to="/admin/member-history"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-[11.5px] text-cyan-100 transition hover:border-cyan-300/60"
        >
          <Gamepad2 className="h-3.5 w-3.5" /> 회원별 게임 이력
        </Link>
      </div>

      {error && (
        <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">{error}</p>
      )}

      <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
        <Kpi icon={Users} label="전체 회원" value={kpis ? kpis.members.toLocaleString("en-US") : "-"} />
        <Kpi icon={Trophy} label="국가 수" value={kpis ? `${kpis.countries}개국` : "-"} />
        <Kpi icon={Swords} label="누적 경기" value={kpis ? kpis.matches.toLocaleString("en-US") : "-"} />
        <Kpi
          icon={UserPlus}
          label="오늘 신규 / 활성"
          value={kpis ? `${kpis.newToday} / ${kpis.activeToday}` : "-"}
        />
      </div>

      <div className="panel flex flex-wrap items-center gap-2 p-3">
        <label className="flex min-w-[200px] flex-1 items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
          <Search className="h-3.5 w-3.5 text-slate-500" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="이름 · 닉네임 · 이메일 검색"
            className="w-full bg-transparent text-xs text-slate-200 outline-none placeholder:text-slate-600"
          />
        </label>
        <select
          value={country}
          onChange={(event) => setCountry(event.target.value)}
          className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-slate-300 outline-none"
        >
          <option value="all">전체 국가</option>
          {(data?.countries || []).map((item) => (
            <option key={item.code} value={item.code}>
              {item.name} ({item.count})
            </option>
          ))}
        </select>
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

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="panel p-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-200">
            <BarChart3 className="h-4 w-4 text-cyan-300" /> 최근 {DAYS}일 일별 신규 가입
          </h3>
          <div className="mt-3 h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={joinSeries} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: "#64748b", fontSize: 10 }} stroke="#1e293b" />
                <YAxis tick={{ fill: "#64748b", fontSize: 10 }} stroke="#1e293b" allowDecimals={false} />
                <Tooltip
                  contentStyle={{ background: "#0b1224", border: "1px solid #1e293b", borderRadius: 10, fontSize: 11 }}
                  labelStyle={{ color: "#e2e8f0" }}
                />
                <Bar dataKey="count" name="신규 가입" fill="#22d3ee" radius={[4, 4, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel p-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-200">
            <Trophy className="h-4 w-4 text-amber-300" /> 누적 점수 상위 5명
          </h3>
          {topScores.length === 0 ? (
            <p className="mt-6 text-center text-xs text-slate-500">아직 점수 기록이 없습니다.</p>
          ) : (
            <div className="mt-3 h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topScores} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" tick={{ fill: "#64748b", fontSize: 10 }} stroke="#1e293b" allowDecimals={false} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={82}
                    tick={{ fill: "#94a3b8", fontSize: 10 }}
                    stroke="#1e293b"
                  />
                  <Tooltip
                    contentStyle={{ background: "#0b1224", border: "1px solid #1e293b", borderRadius: 10, fontSize: 11 }}
                    labelStyle={{ color: "#e2e8f0" }}
                    labelFormatter={(label, payload) => payload?.[0]?.payload?.full || label}
                    formatter={(value) => [Number(value).toLocaleString("en-US"), "누적 점수"]}
                  />
                  <Bar dataKey="score" name="누적 점수" fill="#fbbf24" radius={[0, 4, 4, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {!loading && (
        <p className="px-1 text-[11.5px] text-slate-500">
          전체 <span className="font-display tabular-nums text-slate-300">{members.length.toLocaleString("en-US")}</span>명
        </p>
      )}

      {loading ? (
        <div className="panel flex items-center justify-center gap-2 px-5 py-12 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> 회원 정보를 집계하는 중…
        </div>
      ) : members.length === 0 ? (
        <div className="panel px-5 py-12 text-center text-sm text-slate-500">조건에 맞는 회원이 없습니다.</div>
      ) : (
        <div className="panel overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-[11.5px]">
            <thead className="bg-white/[0.04] text-[10px] uppercase tracking-[0.12em] text-slate-500">
              <tr>
                <th className="px-4 py-2.5">선수</th>
                <th className="px-4 py-2.5">이메일</th>
                <th className="px-4 py-2.5">국가</th>
                <th className="px-4 py-2.5 text-right">승 / 패 / 무</th>
                <th className="px-4 py-2.5 text-right">승률</th>
                <th className="px-4 py-2.5 text-right">누적 점수</th>
                <th className="px-4 py-2.5 text-right">경기</th>
                <th className="px-4 py-2.5 text-right">최근 활동</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {pageMembers.map((row) => (
                <tr
                  key={row.email}
                  onClick={() => setPicked(row)}
                  className="cursor-pointer text-slate-300 transition hover:bg-white/[0.04]"
                >
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      {row.avatar ? (
                        <img src={row.avatar} alt="" className="h-6 w-6 rounded-full object-cover" />
                      ) : (
                        <span className="grid h-6 w-6 place-items-center rounded-full bg-white/10 font-display text-[10px] text-slate-300">
                          {(row.nickname || row.name || "?").slice(0, 1)}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-[12px] font-medium text-white">{row.nickname || row.name}</p>
                        {row.nickname && row.name && row.name !== row.nickname && (
                          <p className="truncate text-[10px] text-slate-500">{row.name}</p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-slate-400">{row.email}</td>
                  <td className="px-4 py-2.5">
                    <span className="inline-flex items-center gap-1.5">
                      <CountryFlag code={row.country} className="h-3.5 w-5" />
                      <span className="text-slate-400">{countryOf(row.country).ko}</span>
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {row.wins} / {row.losses} / {row.draws}
                  </td>
                  <td className="px-4 py-2.5 text-right font-display tabular-nums text-cyan-200">
                    {row.games ? `${row.winRate}%` : "—"}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-amber-200">
                    {row.score.toLocaleString("en-US")}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-slate-400">{row.games}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-slate-500">{fmtDate(row.lastActive)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && members.length > 0 && (
        <div className="panel flex items-center justify-between gap-2 px-4 py-2.5 text-[11.5px]">
          <span className="text-slate-500">20명씩 보기</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage(currentPage - 1)}
              disabled={currentPage <= 1}
              className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-slate-300 transition hover:border-cyan-400/40 disabled:opacity-40"
            >
              이전
            </button>
            <span className="font-display tabular-nums text-slate-300">
              {currentPage} / {pageCount}
            </span>
            <button
              type="button"
              onClick={() => setPage(currentPage + 1)}
              disabled={currentPage >= pageCount}
              className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-slate-300 transition hover:border-cyan-400/40 disabled:opacity-40"
            >
              다음
            </button>
          </div>
        </div>
      )}

      <MemberDrawer member={picked} onClose={() => setPicked(null)} />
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