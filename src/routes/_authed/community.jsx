import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/community")({
  head: () => ({
    meta: [
      { title: "커뮤니티 · BATTLE LINGO" },
      {
        name: "description",
        content: "자유게시판, 주간 커뮤니티 챌린지, 매치 상대와의 채팅을 한 곳에서.",
      },
    ],
  }),
  component: CommunityLayout,
});

function CommunityLayout() {
  return <Outlet />;
}