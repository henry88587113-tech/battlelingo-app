import { createFileRoute } from "@tanstack/react-router";
import CommunityRoomPage from "@/components/community-global/CommunityRoomPage";

export const Route = createFileRoute("/_authed/community/rooms/$roomId")({
  head: () => ({
    meta: [{ title: "커뮤니티 방 · BATTLE LINGO" }],
  }),
  component: CommunityRoomRoute,
});

function CommunityRoomRoute() {
  const { roomId } = Route.useParams();
  return <CommunityRoomPage roomId={roomId} />;
}