import { createFileRoute, Outlet } from "@tanstack/react-router";
import BattleTabs from "@/components/battle/BattleTabs";

export const Route = createFileRoute("/_authed/english-battle")({
  head: () => ({
    meta: [
      { title: "영어 배틀 · BATTLE LINGO" },
      {
        name: "description",
        content: "8종 영어 게임 192문항, 영어 전용 매치룸, 영어 배틀 대회를 한 곳에서.",
      },
    ],
  }),
  component: EnglishBattleLayout,
});

function EnglishBattleLayout() {
  return (
    <div className="space-y-6 pb-16">
      <header>
        <p className="eyebrow text-violet-300/80">English Battle</p>
        <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">영어 배틀</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-400">
          타자·문장 배열·빈칸·동사 활용·듣기·받아쓰기·이미지·티키타카 8종을 영어 문항으로 겨룹니다. 듣기와 받아쓰기는
          en-US 음성으로 출제됩니다.
        </p>
      </header>

      <BattleTabs
        tabs={[
          { to: "/english-battle", label: "English Practice", en: "Practice", exact: true },
          { to: "/english-battle/preliminary", label: "Preliminary", en: "5 Rounds" },
          { to: "/english-battle/rooms", label: "Match Rooms", en: "Rooms" },
          { to: "/english-battle/tournament", label: "Tournament", en: "Cup" },
        ]}
      />

      <Outlet />
    </div>
  );
}