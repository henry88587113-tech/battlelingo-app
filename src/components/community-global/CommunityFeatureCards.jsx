import { Globe2, MessagesSquare, Pin, Plus, ShieldCheck, UserPlus } from "lucide-react";

const FEATURES = [
  {
    icon: MessagesSquare,
    title: "실시간 채팅",
    desc: "방에 들어오면 대화가 바로 이어집니다.",
    tone: "border-cyan-400/30 bg-cyan-400/10 text-cyan-300",
  },
  {
    icon: UserPlus,
    title: "친구 초대",
    desc: "친구를 찾아 요청하고 함께 방에 모이세요.",
    tone: "border-fuchsia-400/30 bg-fuchsia-400/10 text-fuchsia-300",
  },
  {
    icon: Plus,
    title: "방 만들기",
    desc: "주제와 언어를 골라 새 방을 열 수 있습니다.",
    tone: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
  },
  {
    icon: Globe2,
    title: "국가별 방",
    desc: "같은 나라 플레이어와 언어로 만나세요.",
    tone: "border-amber-400/30 bg-amber-400/10 text-amber-300",
  },
  {
    icon: Pin,
    title: "공지 고정",
    desc: "방장이 남긴 공지를 모두가 함께 봅니다.",
    tone: "border-violet-400/30 bg-violet-400/10 text-violet-300",
  },
  {
    icon: ShieldCheck,
    title: "방장 관리",
    desc: "방장이 멤버와 방을 직접 관리합니다.",
    tone: "border-sky-400/30 bg-sky-400/10 text-sky-300",
  },
];

export default function CommunityFeatureCards() {
  return (
    <section className="panel rounded-3xl border border-white/10 bg-card p-4">
      <h2 className="text-sm font-semibold text-white">주요 기능</h2>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {FEATURES.map((feature) => {
          const Icon = feature.icon;
          return (
            <div key={feature.title} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <span className={`grid h-7 w-7 place-items-center rounded-lg border ${feature.tone}`}>
                <Icon className="h-3.5 w-3.5" />
              </span>
              <p className="mt-2 text-[11.5px] font-semibold text-white">{feature.title}</p>
              <p className="mt-0.5 text-[10.5px] leading-relaxed text-slate-500">{feature.desc}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}