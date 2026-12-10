import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, Globe2, Loader2, MousePointerClick, Radio, Trophy, Users } from "lucide-react";
import AdminOnlyNotice from "@/components/admin/AdminOnlyNotice";
import { useTournaments } from "@/hooks/useArenaData";
import { useAuth } from "@/lib/AuthContext";
import { ANALYTICS_ROOT } from "@/lib/analytics";
import { GAMES, gameTitleOf } from "@/lib/games";
import { rtdbSubscribe } from "@/lib/firebase";
import { getMemberInsights } from "@/lib/server-fns";
import { VISITS_ROOT, sourceColor, sourceLabel } from "@/lib/visit-source";
import { localeOf } from "@/lib/utils";

const DONUT_COLORS = ["#22d3ee", "#fbbf24", "#a78bfa", "#34d399", "#fb7185", "#60a5fa", "#f472b6", "#94a3b8"];
const DAYS = 14;

const pad = (value) => String(value).padStart(2, "0");

// 관리자 화면은 어디서 열든 한국 시간(KST) 기준 날짜로 맞춘다(서버 집계와 같은 기준).
const KST_DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const kstDayOf = (date) => KST_DAY.format(date);

const dayKeys = (count = DAYS) => {
  const today = new Date();
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (count - 1 - index));
    return kstDayOf(date);
  });
};

const fmtDate = (iso) => {
  const time = Date.parse(iso || "");
  if (!Number.isFinite(time)) return "-";
  return new Date(time).toLocaleDateString(localeOf(), { timeZone: "Asia/Seoul", year: "2-digit", month: "2-digit", day: "2-digit" });
};

const fmtClock = (ms) => {
  const time = Number(ms);
  if (!Number.isFinite(time) || !time) return "-";
  return new Date(time).toLocaleTimeString(localeOf(), {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
};

const TOURNAMENT_STATUS = {
  draft: { label: "준비", tone: "border-slate-500/30 bg-slate-500/10 text-slate-300" },
  live: { label: "진행 중", tone: "border-cyan-400/30 bg-cyan-400/10 text-cyan-200" },
  finished: { label: "종료", tone: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200" },
};

// 도넛 조각 안쪽에 비율(%)만 표시한다. 인원·비율 전체 문구는 범례가 담당.
function renderSliceLabel({ cx, cy, midAngle, innerRadius, outerRadius, percent }) {
  if (!percent) return null;
  const radius = innerRadius + (outerRadius - innerRadius) / 2;
  const x = cx + radius * Math.cos((-midAngle * Math.PI) / 180);
  const y = cy + radius * Math.sin((-midAngle * Math.PI) / 180);
  return (
    <text x={x} y={y} fill="#04121c" fontSize={11} fontWeight={700} textAnchor="middle" dominantBaseline="central">
      {Math.round(percent * 100)}%
    </text>
  );
}

function KpiCard({ label, value, sub, tone = "text-cyan-200" }) {
  return (
    <div className="panel p-4">
      <p className="text-[10.5px] uppercase tracking-[0.14em] text-slate-500">{label}</p>
      <p className={`mt-1.5 font-display text-2xl tabular-nums ${tone}`}>{Number(value || 0).toLocaleString("en-US")}</p>
      <p className="mt-1 text-[11px] text-slate-500">{sub}</p>
    </div>
  );
}

export default function AdminStats() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [daily, setDaily] = useState({});
  const [visitDays, setVisitDays] = useState({});
  const { tournaments } = useTournaments();
  const { user, isLoadingAuth } = useAuth();
  const isAdmin = user?.role === "admin";

  useEffect(() => {
    if (isLoadingAuth || !isAdmin) return undefined;
    let alive = true;
    getMemberInsights()
      .then((result) => {
        if (alive) setData(result);
      })
      .catch((err) => {
        if (alive) setError(err?.message || "통계를 불러오지 못했습니다.");
      });
    return () => {
      alive = false;
    };
  }, [isAdmin, isLoadingAuth]);

  useEffect(() => {
    if (!isAdmin) return undefined;
    return rtdbSubscribe(ANALYTICS_ROOT, (value) => setDaily(value || {}), () => {});
  }, [isAdmin]);

  // 방문 기록은 KST 날짜별 노드로 쌓인다. 최근 14일 노드만 구독한다.
  useEffect(() => {
    if (!isAdmin) return undefined;
    const stops = dayKeys().map((day) =>
      rtdbSubscribe(`${VISITS_ROOT}/${day}`, (value) => setVisitDays((prev) => ({ ...prev, [day]: value || {} })), () => {}),
    );
    return () => stops.forEach((stop) => stop && stop());
  }, [isAdmin]);

  const visitRows = useMemo(() => {
    return dayKeys().map((day) => {
      const records = Object.values(visitDays[day] || {}).filter((row) => row && typeof row === "object");
      const uids = new Set();
      const guestUids = new Set();
      const memberUids = new Set();
      let guestPv = 0;
      let memberPv = 0;
      records.forEach((row) => {
        const vid = String(row.vid || "?");
        uids.add(vid);
        if (Number(row.mem)) {
          memberPv += 1;
          memberUids.add(vid);
        } else {
          guestPv += 1;
          guestUids.add(vid);
        }
      });
      const legacy = daily?.[day] || {};
      const legacyPv = Number(legacy.pv) || 0;
      const legacyUv = Object.keys(legacy.uids || {}).length;
      return {
        day,
        label: day.slice(5),
        records,
        tracked: records.length > 0,
        pv: records.length || legacyPv,
        uv: records.length ? uids.size : legacyUv,
        guestPv,
        memberPv,
        guestUv: guestUids.size,
        memberUv: memberUids.size,
      };
    });
  }, [visitDays, daily]);

  const todayRow = visitRows[visitRows.length - 1] || { pv: 0, uv: 0, guestPv: 0, memberPv: 0, guestUv: 0, memberUv: 0 };
  const guestShare = todayRow.pv ? Math.round((todayRow.guestPv / todayRow.pv) * 100) : 0;

  const periodVisits = useMemo(() => {
    const vids = new Set();
    let pv = 0;
    let guestPv = 0;
    let memberPv = 0;
    visitRows.forEach((row) => {
      pv += row.pv;
      guestPv += row.guestPv;
      memberPv += row.memberPv;
      row.records.forEach((record) => vids.add(String(record.vid || "?")));
    });
    return { pv, uv: vids.size, guestPv, memberPv };
  }, [visitRows]);

  // 유입경로(최근 14일): 어디서 들어왔는지 PV·UV·비중.
  const sourceRows = useMemo(() => {
    const map = new Map();
    visitRows.forEach((row) =>
      row.records.forEach((record) => {
        const key = String(record.src || "other");
        const entry = map.get(key) || { key, pv: 0, uids: new Set() };
        entry.pv += 1;
        entry.uids.add(String(record.vid || "?"));
        map.set(key, entry);
      }),
    );
    const total = [...map.values()].reduce((sum, entry) => sum + entry.pv, 0) || 1;
    return [...map.values()]
      .map((entry) => ({
        key: entry.key,
        label: sourceLabel(entry.key),
        color: sourceColor(entry.key),
        pv: entry.pv,
        uv: entry.uids.size,
        share: Math.round((entry.pv / total) * 100),
      }))
      .sort((a, b) => b.pv - a.pv);
  }, [visitRows]);

  const recentVisits = useMemo(
    () =>
      [...(todayRow.records || [])]
        .sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0))
        .slice(0, 8),
    [todayRow],
  );

  const visits = useMemo(() => visitRows.map((row) => ({ date: row.label, pv: row.pv, uv: row.uv })), [visitRows]);

  const firstTrackedDay = useMemo(() => {
    const keys = [
      ...Object.keys(daily || {}).filter((key) => /^\d{4}-\d{2}-\d{2}$/.test(key)),
      ...Object.keys(visitDays || {}).filter((key) => visitDays[key] && Object.keys(visitDays[key]).length),
    ];
    return keys.sort()[0] || "";
  }, [daily, visitDays]);

  const trackedSince = useMemo(() => {
    const keys = Object.keys(visitDays || {})
      .filter((key) => visitDays[key] && Object.keys(visitDays[key]).length)
      .sort();
    return keys[0] || "";
  }, [visitDays]);

  // 국가 라벨은 "대한민국 4명 · 100%" 형태로 인원과 비율을 함께 보여준다.
  const countryData = useMemo(() => {
    const rows = data?.countries || [];
    const total = rows.reduce((sum, item) => sum + item.count, 0) || 1;
    const withLabel = (name, count) => ({
      name: `${name} ${count}명 · ${Math.round((count / total) * 100)}%`,
      value: count,
    });
    if (rows.length <= 8) return rows.map((item) => withLabel(item.name, item.count));
    const head = rows.slice(0, 7).map((item) => withLabel(item.name, item.count));
    const rest = rows.slice(7).reduce((sum, item) => sum + item.count, 0);
    return [...head, withLabel("기타", rest)];
  }, [data]);

  // 8종 전부 표시: 플레이가 0인 종목도 0으로 남긴다.
  const gameData = useMemo(() => {
    const rows = data?.gameStats || [];
    return GAMES.map((game) => {
      const mine = rows.filter((row) => row.gameId === game.id);
      const plays = mine.reduce((sum, row) => sum + row.plays, 0);
      const total = mine.reduce((sum, row) => sum + row.plays * row.avgScore, 0);
      return {
        id: game.id,
        label: game.short,
        ko: rows.find((row) => row.gameId === game.id && row.language === "ko")?.plays || 0,
        en: rows.find((row) => row.gameId === game.id && row.language === "en")?.plays || 0,
        avg: plays ? Math.round(total / plays) : 0,
      };
    });
  }, [data]);

  const languageTotal = (data?.languages?.ko || 0) + (data?.languages?.en || 0);
  const share = (value) => (languageTotal ? Math.round((value / languageTotal) * 100) : 0);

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
        <p className="eyebrow">Analytics</p>
        <h2 className="mt-1.5 text-lg font-semibold text-white">마케팅 · 운영 통계</h2>
        <p className="mt-1 text-xs text-slate-500">방문자 추이, 유입경로, 국가 분포, 게임 플레이, 대회 진행을 한 화면에서 봅니다.</p>
      </div>

      {error && (
        <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">{error}</p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="오늘 페이지뷰 (PV)"
          value={todayRow.pv}
          sub={`순 방문자(UV) ${todayRow.uv.toLocaleString("en-US")}명`}
        />
        <KpiCard
          label="오늘 게스트 방문"
          value={todayRow.guestPv}
          sub={`UV ${todayRow.guestUv} · 전체의 ${guestShare}%`}
          tone="text-amber-200"
        />
        <KpiCard
          label="오늘 로그인 방문"
          value={todayRow.memberPv}
          sub={`UV ${todayRow.memberUv} · 전체의 ${todayRow.pv ? 100 - guestShare : 0}%`}
          tone="text-emerald-200"
        />
        <KpiCard
          label={`최근 ${DAYS}일 방문`}
          value={periodVisits.pv}
          sub={`순 방문자 ${periodVisits.uv.toLocaleString("en-US")}명 · 비로그인 포함`}
          tone="text-slate-100"
        />
      </div>

      <div className="panel p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-200">
            <BarChart3 className="h-4 w-4 text-cyan-300" /> 일별 방문자 추이 · 최근 {DAYS}일
          </h3>
          <p className="text-[10.5px] text-slate-500">
            방문 집계 시작: {firstTrackedDay || "-"} (이전 방문 기록 없음)
            {trackedSince ? ` · 게스트·유입경로 집계: ${trackedSince}부터` : ""}
          </p>
        </div>
        <p className="mt-2 font-display text-[11px] tabular-nums text-slate-400">
          오늘 PV {todayRow.pv.toLocaleString("en-US")} · UV {todayRow.uv.toLocaleString("en-US")}{" "}
          <span className="text-slate-600">/</span> 최근 {DAYS}일 PV {periodVisits.pv.toLocaleString("en-US")} · UV{" "}
          {periodVisits.uv.toLocaleString("en-US")}
        </p>
        <div className="mt-3 h-[220px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={visits} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="date" tick={{ fill: "#64748b", fontSize: 10 }} stroke="#1e293b" />
              <YAxis tick={{ fill: "#64748b", fontSize: 10 }} stroke="#1e293b" allowDecimals={false} />
              <Tooltip
                contentStyle={{ background: "#0b1224", border: "1px solid #1e293b", borderRadius: 10, fontSize: 11 }}
                labelStyle={{ color: "#e2e8f0" }}
              />
              <Legend wrapperStyle={{ fontSize: 11, color: "#94a3b8" }} />
              <Bar dataKey="pv" name="방문 PV" fill="#22d3ee" radius={[4, 4, 0, 0]} maxBarSize={26} />
              <Line type="monotone" dataKey="uv" name="순 방문자 UV" stroke="#fbbf24" strokeWidth={2} dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="panel p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <MousePointerClick className="h-4 w-4 text-cyan-300" /> 유입경로 · 최근 {DAYS}일
            </h3>
            <p className="text-[10.5px] text-slate-500">utm_source · referrer 기준</p>
          </div>
          {sourceRows.length === 0 ? (
            <p className="mt-6 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-6 text-center text-xs text-slate-500">
              아직 집계된 방문이 없습니다. 유입경로는 {trackedSince || "2026-12-07"}부터 기록됩니다.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {sourceRows.map((row) => (
                <div key={row.key}>
                  <div className="flex items-center justify-between gap-3 text-[11.5px]">
                    <span className="flex items-center gap-2 text-slate-300">
                      <span className="h-2 w-2 rounded-full" style={{ background: row.color }} />
                      {row.label}
                    </span>
                    <span className="shrink-0 tabular-nums text-slate-400">
                      PV {row.pv} · UV {row.uv} · {row.share}%
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${Math.max(3, row.share)}%`, background: row.color }}
                    />
                  </div>
                </div>
              ))}
              <p className="pt-1 text-[10.5px] text-slate-500">
                총 {periodVisits.pv.toLocaleString("en-US")} PV 중 유입경로가 기록된 방문 기준
              </p>
            </div>
          )}
        </div>

        <div className="panel p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <Users className="h-4 w-4 text-cyan-300" /> 최근 방문 · 오늘
            </h3>
            <p className="text-[10.5px] text-slate-500">게스트 / 로그인 구분</p>
          </div>
          {recentVisits.length === 0 ? (
            <p className="mt-6 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-6 text-center text-xs text-slate-500">
              오늘 기록된 방문이 아직 없습니다.
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full min-w-[420px] text-left text-[11.5px]">
                <thead className="bg-white/[0.04] text-[10px] uppercase tracking-[0.12em] text-slate-500">
                  <tr>
                    <th className="px-3 py-2">시각</th>
                    <th className="px-3 py-2">페이지</th>
                    <th className="px-3 py-2">유입</th>
                    <th className="px-3 py-2 text-right">구분</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-slate-300">
                  {recentVisits.map((row, index) => (
                    <tr key={`${row.at}-${index}`}>
                      <td className="px-3 py-2 tabular-nums text-slate-400">{fmtClock(row.at)}</td>
                      <td className="px-3 py-2 text-white">{String(row.p || "/").slice(0, 40)}</td>
                      <td className="px-3 py-2">
                        <span style={{ color: sourceColor(String(row.src || "other")) }}>{sourceLabel(String(row.src || "other"))}</span>
                        {row.ref ? <span className="ml-1 text-[10px] text-slate-600">{row.ref}</span> : null}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {Number(row.mem) ? (
                          <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-[10px] text-emerald-200">
                            로그인
                          </span>
                        ) : (
                          <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[10px] text-amber-200">
                            게스트
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="panel p-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-200">
            <Globe2 className="h-4 w-4 text-cyan-300" /> 국가별 회원 분포
          </h3>
          {countryData.length === 0 ? (
            <p className="mt-6 text-center text-xs text-slate-500">회원 국가 데이터가 아직 없습니다.</p>
          ) : (
            <div className="mt-2 h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={countryData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={50}
                    outerRadius={82}
                    paddingAngle={countryData.length > 1 ? 2 : 0}
                    labelLine={false}
                    label={renderSliceLabel}
                  >
                    {countryData.map((entry, index) => (
                      <Cell key={entry.name} fill={DONUT_COLORS[index % DONUT_COLORS.length]} stroke="#060b1e" />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ background: "#0b1224", border: "1px solid #1e293b", borderRadius: 10, fontSize: 11 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 10.5, color: "#94a3b8" }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="panel p-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-200">
            <Radio className="h-4 w-4 text-cyan-300" /> 언어별 플레이 비중
          </h3>
          {languageTotal === 0 ? (
            <p className="mt-6 text-center text-xs text-slate-500">저장된 게임 기록이 없습니다.</p>
          ) : (
            <div className="mt-6 space-y-4">
              {[
                { key: "ko", label: "한국어 배틀", color: "bg-cyan-400" },
                { key: "en", label: "English Battle", color: "bg-amber-400" },
              ].map((row) => {
                const value = data?.languages?.[row.key] || 0;
                return (
                  <div key={row.key}>
                    <div className="flex items-center justify-between text-[11.5px] text-slate-400">
                      <span>{row.label}</span>
                      <span className="font-display tabular-nums text-slate-200">
                        {value.toLocaleString("en-US")} · {share(value)}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10">
                      <div className={`h-full ${row.color}`} style={{ width: `${share(value)}%` }} />
                    </div>
                  </div>
                );
              })}
              <p className="text-[10.5px] text-slate-500">총 {languageTotal.toLocaleString("en-US")}건의 게임 기록 기준</p>
            </div>
          )}
        </div>
      </div>

      <div className="panel p-4">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-200">
          <BarChart3 className="h-4 w-4 text-cyan-300" /> 게임별 플레이 수 · 평균 점수
        </h3>
        {data && data.gameStats.length === 0 ? (
          <p className="mt-6 text-center text-xs text-slate-500">아직 저장된 게임 기록이 없습니다.</p>
        ) : (
          <>
            <div className="mt-3 h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={gameData} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: "#64748b", fontSize: 10 }} stroke="#1e293b" />
                  <YAxis
                    yAxisId="plays"
                    tick={{ fill: "#64748b", fontSize: 10 }}
                    stroke="#1e293b"
                    allowDecimals={false}
                  />
                  <YAxis
                    yAxisId="score"
                    orientation="right"
                    tick={{ fill: "#a78bfa", fontSize: 10 }}
                    stroke="#1e293b"
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{ background: "#0b1224", border: "1px solid #1e293b", borderRadius: 10, fontSize: 11 }}
                    labelStyle={{ color: "#e2e8f0" }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11, color: "#94a3b8" }} />
                  <Bar yAxisId="plays" dataKey="ko" name="한국어 플레이" fill="#22d3ee" radius={[4, 4, 0, 0]} maxBarSize={18} />
                  <Bar yAxisId="plays" dataKey="en" name="English 플레이" fill="#fbbf24" radius={[4, 4, 0, 0]} maxBarSize={18} />
                  <Line
                    yAxisId="score"
                    type="monotone"
                    dataKey="avg"
                    name="평균 점수"
                    stroke="#a78bfa"
                    strokeWidth={2}
                    dot={{ r: 3, fill: "#a78bfa" }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full min-w-[520px] text-left text-[11.5px]">
                <thead className="bg-white/[0.04] text-[10px] uppercase tracking-[0.12em] text-slate-500">
                  <tr>
                    <th className="px-4 py-2">종목</th>
                    <th className="px-4 py-2">언어</th>
                    <th className="px-4 py-2 text-right">플레이</th>
                    <th className="px-4 py-2 text-right">평균 점수</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-slate-300">
                  {(data?.gameStats || []).map((row) => (
                    <tr key={`${row.gameId}-${row.language}`}>
                      <td className="px-4 py-2">{gameTitleOf(row.gameId, row.language)}</td>
                      <td className="px-4 py-2 text-slate-400">{row.language === "en" ? "English" : "한국어"}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{row.plays}</td>
                      <td className="px-4 py-2 text-right tabular-nums text-amber-200">
                        {row.avgScore.toLocaleString("en-US")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <div className="panel p-4">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-200">
          <Trophy className="h-4 w-4 text-amber-300" /> 대회 이력
        </h3>
        {tournaments.length === 0 ? (
          <p className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-6 text-center text-xs text-slate-500">
            아직 생성된 대회가 없습니다.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full min-w-[720px] text-left text-[11.5px]">
              <thead className="bg-white/[0.04] text-[10px] uppercase tracking-[0.12em] text-slate-500">
                <tr>
                  <th className="px-4 py-2">대회</th>
                  <th className="px-4 py-2">상태</th>
                  <th className="px-4 py-2 text-right">참가 인원</th>
                  <th className="px-4 py-2 text-right">라운드</th>
                  <th className="px-4 py-2">우승자</th>
                  <th className="px-4 py-2 text-right">생성일</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-slate-300">
                {tournaments.map((item) => {
                  const status = TOURNAMENT_STATUS[item.status] || TOURNAMENT_STATUS.draft;
                  return (
                    <tr key={item.id}>
                      <td className="px-4 py-2 text-white">{item.name}</td>
                      <td className="px-4 py-2">
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] ${status.tone}`}>{status.label}</span>
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums">
                        {(item.teams || []).length || item.size || 0}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums text-slate-400">
                        {item.current_round ? `${item.current_round}R` : "-"}
                      </td>
                      <td className="px-4 py-2 text-amber-200">{item.champion || "-"}</td>
                      <td className="px-4 py-2 text-right tabular-nums text-slate-500">{fmtDate(item.created_date)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {!data && !error && (
        <p className="flex items-center gap-2 text-xs text-slate-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> 통계를 집계하는 중…
        </p>
      )}
    </div>
  );
}
