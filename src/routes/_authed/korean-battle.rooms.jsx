import { createFileRoute } from "@tanstack/react-router";
import RoomsBoard from "@/components/rooms/RoomsBoard";

export const Route = createFileRoute("/_authed/korean-battle/rooms")({
  head: () => ({
    meta: [
      { title: "매치룸 · 한국어 배틀" },
      { name: "description", content: "1v1, 2v2, 3v3 한국어 매치룸을 만들거나 방 코드로 입장하세요." },
    ],
  }),
  component: KoreanRooms,
});

function KoreanRooms() {
  return <RoomsBoard language="ko" />;
}