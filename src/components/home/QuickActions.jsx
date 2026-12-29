import { Link } from "@tanstack/react-router";
import { Gamepad2, Swords, Trophy, Radio, ArrowRight, FileText, School, Sparkles } from "lucide-react";
import { BotBattleLauncher } from "@/components/rooms/CreateRoomDialog";
import { useAuth } from "@/lib/AuthContext";

const ACTIONS = [
  {
    // 2026-12-29 🐝 배틀링고 한·영 스펠링 비 — 듣고 한 글자씩! 120단어 · 3하트 · 콤보
    to: "/spelling-bee",
    icon: Sparkles,
    ko: "🐝 한·영 스펠링 비",
    en: "Spelling Bee",
    desc: "듣고 한 글자씩! 120단어 · 3하트",
    tone: "from-amber-400/25 text-amber-200 border-amber-400/30",
  },
  {
    to: "/korean-battle/$gameId",
    params: { gameId: "topik" },
    search: { level: "beginner" },
    icon: FileText,
    ko: "📝 TOPIK 실전",
    en: "TOPIK Exam",
    desc: "TOPIK I·II 실제 시험 유형 · 급수 선택",
    tone: "from-violet-500/25 text-violet-200 border-violet-400/30",
  },
  {
    to: "/games",
    icon: Gamepad2,
    ko: "솔로 연습",
    en: "Solo Practice",
    desc: "8개 종목을 바로 플레이",
    tone: "from-cyan-400/20 text-cyan-300 border-cyan-400/25",
  },
  {
    to: "/rooms",
    icon: Swords,
    ko: "매치룸",
    en: "Match Room",
    desc: "1v1 · 2v2 · 3v3 · 5판 릴레이",
    tone: "from-violet-500/20 text-violet-300 border-violet-400/25",
  },
  {
    to: "/tournaments",
    icon: Trophy,
    ko: "토너먼트",
    en: "Bracket",
    desc: "4~32팀 · TOP100 파이프라인",
    tone: "from-amber-400/20 text-amber-300 border-amber-400/25",
  },
  {
    to: "/rental",
    icon: School,
    ko: "대회 대여",
    en: "School Rental",
    desc: "학교·학원 전용 대회 개설",
    tone: "from-emerald-500/20 text-emerald-300 border-emerald-400/25",
  },
  {
    to: "/broadcast",
    icon: Radio,
    ko: "라이브 방송",
    en: "Broadcast",
    desc: "RED vs BLUE 중계 오버레이",
    tone: "from-rose-500/20 text-rose-300 border-rose-400/25",
    adminOnly: true,
  },
];

export default function QuickActions() {
  const { user } = useAuth();
  const actions = ACTIONS.filter((a) => !a.adminOnly || user?.role === "admin");

  return (
    <section>
      <div className="mb-4 flex items-end justify-between">
        <div>
          <p className="eyebrow">Quick Start</p>
          <h2 className="mt-1.5 text-xl font-semibold text-white">빠른 시작</h2>
        </div>
        <span className="hidden text-xs text-slate-500 sm:block">클릭 한 번으로 아레나 입장</span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {actions.map((a) => {
          const Icon = a.icon;
          return (
            <Link
              key={a.to}
              to={a.to}
              params={a.params}
              search={a.search}
              className={`group relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br ${a.tone} to-transparent p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-white/25`}
            >
              <div className="flex items-start justify-between">
                <div className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-black/25">
                  <Icon className="h-5 w-5" />
                </div>
                <ArrowRight className="h-4 w-4 translate-x-0 text-slate-500 opacity-0 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" />
              </div>
              <p className="mt-4 text-sm font-semibold text-white">{a.ko}</p>
              <p className="mt-0.5 font-display text-[10px] uppercase tracking-[0.2em] text-slate-400">{a.en}</p>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-400">{a.desc}</p>
            </Link>
          );
        })}
      </div>

      {/* 혼자서도 실전처럼 — 일반 유저 누구나 AI 봇과 1:1 대결 */}
      <div className="mt-3">
        <BotBattleLauncher language="ko" variant="banner" />
      </div>
    </section>
  );
}