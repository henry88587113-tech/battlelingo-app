import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Megaphone, Pin } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { CalendarAlertButton } from "@/components/tournaments/MatchBoard";
import PushToggle from "@/components/layout/PushToggle";
import { useAnnouncements } from "@/hooks/useAnnouncements";
import { tournamentCalendarFor } from "@/lib/matchSchedule";
import { formatKst } from "@/lib/tournament";
import { localeOf } from "@/lib/utils";

export const Route = createFileRoute("/_authed/announcements/")({
  head: () => ({
    meta: [
      { title: "공지사항 · BATTLE LINGO" },
      { name: "description", content: "대회·업데이트·안내 공지를 확인하세요." },
    ],
  }),
  component: AnnouncementsPage,
});

const CATEGORIES = [
  { id: "all", ko: "전체", tone: "border-cyan-400/50 bg-cyan-400/10 text-cyan-100" },
  { id: "tournament", ko: "대회", tone: "border-amber-400/50 bg-amber-400/10 text-amber-100" },
  { id: "update", ko: "업데이트", tone: "border-violet-400/50 bg-violet-500/10 text-violet-100" },
  { id: "notice", ko: "안내", tone: "border-cyan-400/50 bg-cyan-400/10 text-cyan-100" },
];

const CATEGORY_MAP = {
  tournament: { ko: "대회", tone: "border-amber-400/30 bg-amber-400/10 text-amber-200" },
  update: { ko: "업데이트", tone: "border-violet-400/30 bg-violet-500/10 text-violet-200" },
  notice: { ko: "안내", tone: "border-cyan-400/30 bg-cyan-400/10 text-cyan-200" },
};

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString(localeOf(), { timeZone: "Asia/Seoul" });
}

function AnnouncementsPage() {
  const { items, readIds, loading, unread } = useAnnouncements();
  const [category, setCategory] = useState("all");
  const [upcoming, setUpcoming] = useState([]);

  // 공지 상단에 붙일 다가오는 대회 일정(📅 1시간 전 알림 버튼 포함).
  useEffect(() => {
    let alive = true;
    base44.entities.Tournament.list({ sort: "-created_date", limit: 30 })
      .then((page) => {
        if (!alive) return;
        const now = Date.now();
        setUpcoming(
          (page?.items || [])
            .filter((item) => item.scope !== "rental" && item.starts_at && Date.parse(item.starts_at) > now && item.status !== "finished")
            .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
            .slice(0, 3),
        );
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const list = items.filter((item) => category === "all" || item.category === category);

  return (
    <div className="space-y-5 pb-16">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Notice</p>
          <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">공지사항</h1>
          <p className="mt-2 text-sm text-slate-400">대회 일정과 업데이트, 아레나 운영 안내를 전합니다.</p>
        </div>
        {unread > 0 && (
          <span className="rounded-full border border-rose-400/30 bg-rose-500/10 px-3 py-1 font-display text-[10px] tracking-[0.14em] text-rose-200">
            읽지 않음 {unread}
          </span>
        )}
      </header>

      {/* 2026-12-22: 웹 푸시 스위치를 공지 화면에도 바로 보이게 — push.js 와 연결된 실제 토글 */}
      <section className="panel overflow-hidden rounded-2xl" data-testid="announcements-push-toggle">
        <PushToggle />
      </section>

      {upcoming.length > 0 && (
        <section className="panel p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="eyebrow">Upcoming Schedule</p>
              <h2 className="mt-1 text-sm font-semibold text-white">다가오는 대회 일정</h2>
            </div>
            <span className="text-[10px] text-slate-500">📅 버튼으로 캘린더에 1시간 전 알림을 저장하세요</span>
          </div>
          <div className="mt-2 grid gap-1.5">
            {upcoming.map((item) => {
              const calendar = tournamentCalendarFor(item);
              return (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2"
                >
                  <Link
                    to="/tournaments/$tournamentId"
                    params={{ tournamentId: item.id }}
                    className="min-w-0 flex-1"
                  >
                    <span className="block truncate text-[11.5px] text-slate-200">{item.name}</span>
                    <span className="text-[10px] text-slate-500">
                      {formatKst(item.starts_at)} 시작 · {item.size}팀 · {item.mode}
                    </span>
                  </Link>
                  {calendar && (
                    <CalendarAlertButton
                      calendar={calendar}
                      language={calendar.language}
                      label="📅 대회 일정 알림"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <div className="flex flex-wrap gap-1.5">
        {CATEGORIES.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setCategory(item.id)}
            className={`rounded-lg border px-3 py-1.5 text-[11px] transition ${
              category === item.id ? item.tone : "border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25"
            }`}
          >
            {item.ko}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="panel px-5 py-12 text-center text-sm text-slate-500">공지를 불러오는 중…</div>
      ) : list.length === 0 ? (
        <div className="panel flex flex-col items-center gap-2 px-5 py-12 text-center">
          <Megaphone className="h-6 w-6 text-slate-600" />
          <p className="text-sm text-slate-400">이 분류의 공지가 없습니다.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {list.map((item) => {
            const meta = CATEGORY_MAP[item.category] || CATEGORY_MAP.notice;
            const unreadItem = !readIds.has(item.id);
            return (
              <Link
                key={item.id}
                to="/announcements/$announcementId"
                params={{ announcementId: item.id }}
                className={`panel panel-hover block p-4 ${item.pinned ? "border-amber-400/30" : ""}`}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  {item.pinned && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-400/15 px-1.5 py-0.5 text-[9px] text-amber-200">
                      <Pin className="h-2.5 w-2.5" /> 고정
                    </span>
                  )}
                  <span className={`rounded-md border px-1.5 py-0.5 text-[9px] ${meta.tone}`}>{meta.ko}</span>
                  {unreadItem && (
                    <span className="rounded-md bg-rose-500 px-1.5 py-0.5 font-display text-[9px] font-bold text-white">
                      NEW
                    </span>
                  )}
                  <span className="ml-auto font-display text-[10px] tabular-nums text-slate-500">
                    {formatDate(item.published_at || item.created_date)}
                  </span>
                </div>
                <h2 className="mt-2 text-sm font-semibold text-white">{item.title}</h2>
                <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-slate-400">{item.body}</p>
                <p className="mt-2 text-[10px] text-slate-600">{item.author || "BATTLE LINGO"}</p>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}