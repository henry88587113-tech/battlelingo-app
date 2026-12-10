import { createFileRoute, Outlet } from "@tanstack/react-router";
import BattleTabs from "@/components/battle/BattleTabs";

export const Route = createFileRoute("/_authed/korean-battle")({
  head: () => ({
    meta: [
      { title: "한국어 배틀 · BATTLE LINGO" },
      {
        name: "description",
        content: "8종 한국어 게임 연습, 예선 5종 연속 진행, 1:1·2:2·3:3 매치룸을 한 곳에서.",
      },
    ],
  }),
  component: KoreanBattleLayout,
});

function KoreanBattleLayout() {
  return (
    <div className="space-y-6 pb-16">
      <header>
        <p className="eyebrow">Korean Battle</p>
        <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">한국어 배틀</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-400">
          듣기·읽기·쓰기·말하기 4개 영역, 8개 종목. 솔로 연습부터 예선 5종 연속, 1:1·2:2·3:3 매치룸까지 이어집니다.
        </p>
      </header>

      <BattleTabs
        tabs={[
          { to: "/korean-battle", label: "8종 게임", en: "Practice", exact: true },
          { to: "/korean-battle/preliminary", label: "예선 5종 연속", en: "Preliminary" },
          { to: "/korean-battle/rooms", label: "매치룸", en: "Rooms" },
        ]}
      />

      <Outlet />
    </div>
  );
}