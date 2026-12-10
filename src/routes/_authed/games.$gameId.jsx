import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/games/$gameId")({
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/korean-battle/$gameId", params: { gameId: params.gameId } });
  },
  component: () => null,
});