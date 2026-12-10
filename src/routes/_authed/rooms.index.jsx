import { createFileRoute } from "@tanstack/react-router";
import RoomsBoard from "@/components/rooms/RoomsBoard";

export const Route = createFileRoute("/_authed/rooms/")({
  head: () => ({
    meta: [
      { title: "매치룸 · BATTLE LINGO" },
      { name: "description", content: "1v1, 2v2, 3v3 매치룸을 만들거나 방 코드로 입장하세요." },
    ],
  }),
  component: RoomsPage,
});

function RoomsPage() {
  return (
    <div className="space-y-6 pb-16">
      <header>
        <p className="eyebrow">Match Rooms</p>
        <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">매치룸</h1>
        <p className="mt-2 max-w-xl text-sm text-slate-400">
          한국어·영어 매치룸을 한 곳에서 확인합니다. 방을 만들면 6자리 코드가 발급되고, 코드를 공유해 팀원을 모을 수 있습니다.
        </p>
      </header>

      <RoomsBoard language="all" />
    </div>
  );
}