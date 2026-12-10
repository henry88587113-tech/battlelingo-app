import { createFileRoute } from "@tanstack/react-router";
import RoomsBoard from "@/components/rooms/RoomsBoard";

export const Route = createFileRoute("/_authed/english-battle/rooms/")({
  head: () => ({
    meta: [
      { title: "Match Rooms · 영어 배틀" },
      { name: "description", content: "영어 전용 1:1 · 2:2 · 3:3 매치룸을 만들고 단판 또는 5게임 릴레이로 겨루세요." },
    ],
  }),
  component: EnglishRooms,
});

function EnglishRooms() {
  return <RoomsBoard language="en" basePath="/english-battle/rooms" />;
}