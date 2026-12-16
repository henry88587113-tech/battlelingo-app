import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Copy, DoorOpen, Loader2, LogIn, RefreshCw, Trash2, Trophy, Users } from "lucide-react";
import EscapeEventForm from "@/components/escape/EscapeEventForm";
import { useAuth } from "@/lib/AuthContext";
import { OWNER_EMAILS } from "@/config/firebase";
import { formatKst } from "@/lib/tournament";
import {
  createEscapeEventFor,
  deleteEscapeEvent,
  escapePlayerOf,
  listEscapeEvents,
  openEscapeRoomFor,
  removeEscapeRoom,
} from "@/lib/escapeRoomData";

export const Route = createFileRoute("/_authed/escape/manage")({
  head: () => ({
    meta: [
      { title: "방탈출 대회 주최자 · BATTLE LINGO" },
      { name: "description", content: "방탈출 대회·예선 기록전을 만들고 25문항을 고르며, 상위 N명을 선발합니다." },
    ],
  }),
  component: EscapeManagePage,
});

const STATUS_LABEL = {
  open: "참가 접수",
  qualified: "선발 확정",
  closed: "종료",
};

function EscapeManagePage() {
  const { user, isLoadingAuth } = useAuth();
  const navigate = useNavigate();
  const player = useMemo(() => escapePlayerOf(user), [user]);
  const isAdmin = Boolean(user?.email && OWNER_EMAILS.includes(String(user.email).toLowerCase()));

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listEscapeEvents(60);
      const mine = isAdmin ? list : list.filter((event) => event.host_email === String(user?.email || "").toLowerCase());
      setEvents(mine.filter((event) => event?.code));
    } catch {
      setEvents([]);
    } finally {
      setLoading(false);
    }
  }, [isAdmin, user?.email]);

  useEffect(() => {
    if (user?.email) load();
  }, [load, user?.email]);

  const create = async (payload) => {
    setBusy(true);
    setError("");
    try {
      const event = await createEscapeEventFor(payload, player);
      if (payload.mode === "room") {
        // 방 코드 = 대회 코드. 대회 레코드와 대기실이 같은 코드로 이어진다.
        await openEscapeRoomFor({ ...payload, code: event.code, eventId: event.id, host: player });
        navigate({ to: "/escape/room/$code", params: { code: event.code } });
      } else {
        navigate({ to: "/escape/q/$code", params: { code: event.code } });
      }
    } catch (err) {
      setError(err?.message || "대회를 만들지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const copyInvite = async (event) => {
    const path = event.mode === "qualifier" ? `/escape/q/${event.code}` : `/escape/room/${event.code}`;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, "")}${path}`);
      setCopied(event.code);
      setTimeout(() => setCopied(""), 1600);
    } catch {
      setCopied("");
    }
  };

  const remove = async (event) => {
    const ok = window.confirm(`"${event.name}" 대회를 삭제할까요? 기록은 남지만 목록에서 사라집니다.`);
    if (!ok) return;
    setBusy(true);
    try {
      if (event.mode === "room") await removeEscapeRoom(event.code);
      await deleteEscapeEvent(event.id);
      await load();
    } catch (err) {
      setError(err?.message || "삭제하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  if (isLoadingAuth) {
    return (
      <div className="panel grid place-items-center gap-2 p-10 text-slate-400">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  if (!user?.email) {
    return (
      <div className="panel space-y-3 p-6 text-center">
        <LogIn className="mx-auto h-6 w-6 text-cyan-300" />
        <p className="text-sm font-semibold text-white">주최자 화면은 로그인이 필요합니다</p>
        <p className="text-[11px] text-slate-400">로그인하면 방탈출 대회·예선을 만들고 25문항을 고를 수 있습니다. 연습 모드는 로그인 없이 바로 됩니다.</p>
        <div className="flex justify-center gap-2">
          <Link to="/login" className="rounded-xl bg-cyan-400 px-4 py-2 text-xs font-semibold text-[#04101a]">
            로그인
          </Link>
          <Link to="/escape/practice" className="rounded-xl border border-white/15 px-4 py-2 text-xs text-slate-300">
            연습 모드
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <section className="panel space-y-4 p-4 sm:p-5">
        <div>
          <p className="eyebrow">Host · Escape 25</p>
          <h2 className="mt-1 text-base font-semibold text-white">방탈출 대회 만들기</h2>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
            <span className="text-cyan-200">예선 기록전</span>으로 열면 참가자가 각자 1회 도전한 기록(문 25개 + 1/1000초)만 제출합니다. 최대 2,000명까지
            정원을 잡을 수 있고, 순위표에서 상위 8·16·32·100명을 선발해 본선 릴레이 토너먼트로 넘길 수 있습니다.{" "}
            <span className="text-cyan-200">지금 방 열기</span>는 대기실에서 3·2·1 동시 출발하는 실시간 경주입니다.
          </p>
        </div>
        <EscapeEventForm defaultMode="qualifier" busy={busy} error={error} onSubmit={create} />
      </section>

      <section className="panel p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-300" />
            <h3 className="text-sm font-semibold text-white">{isAdmin ? "전체 방탈출 대회" : "내 방탈출 대회"}</h3>
          </div>
          <button type="button" onClick={load} className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> 새로고침
          </button>
        </div>

        {events.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-white/10 px-3 py-6 text-center text-[11px] text-slate-500">
            {loading ? "불러오는 중..." : "아직 만든 대회가 없습니다."}
          </p>
        ) : (
          <div className="mt-3 space-y-1.5">
            {events.map((event) => {
              return (
                <div key={event.id} className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded px-1.5 py-0.5 font-display text-[9px] font-bold uppercase ${
                        event.mode === "qualifier" ? "bg-amber-400/15 text-amber-200" : "bg-cyan-400/15 text-cyan-200"
                      }`}
                    >
                      {event.mode === "qualifier" ? "예선" : "방"}
                    </span>
                    <p data-no-i18n className="min-w-0 flex-1 truncate text-[12px] font-medium text-white">
                      {event.name}
                    </p>
                    <span className="rounded bg-white/5 px-1.5 py-0.5 font-display text-[9px] text-slate-400">
                      {STATUS_LABEL[event.status] || event.status}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[10px] text-slate-500">
                      {event.code} · {event.language === "en" ? "English" : "한국어"} · 정원 {event.capacity}명
                      {event.starts_at ? ` · ${formatKst(event.starts_at)}` : ""}
                      {event.qualified_count ? ` · 선발 ${event.qualified_count}명` : ""}
                    </p>
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => copyInvite(event)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2 py-1 text-[10px] text-slate-400 hover:border-white/30 hover:text-white"
                      >
                        <Copy className="h-3 w-3" /> {copied === event.code ? "복사됨" : "초대 링크"}
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate({ to: event.mode === "qualifier" ? "/escape/q/$code" : "/escape/room/$code", params: { code: event.code } })}
                        className="inline-flex items-center gap-1 rounded-lg bg-cyan-400/15 px-2 py-1 text-[10px] font-medium text-cyan-100 hover:bg-cyan-400/25"
                      >
                        <DoorOpen className="h-3 w-3" /> {event.mode === "qualifier" ? "순위표·선발" : "대기실"}
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(event)}
                        disabled={busy}
                        aria-label="대회 삭제"
                        className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2 py-1 text-[10px] text-slate-500 hover:border-rose-400/40 hover:text-rose-200"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  {event.qualified?.length ? (
                    <p className="mt-1 flex items-center gap-1 text-[10px] text-emerald-300/90">
                      <Users className="h-3 w-3" /> 선발 {event.qualified.length}명 · {event.qualified.slice(0, 5).map((row) => row.name).join(", ")}
                      {event.qualified.length > 5 ? " 외" : ""}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
