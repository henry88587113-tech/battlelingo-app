import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/games/")({
  beforeLoad: () => {
    throw redirect({ to: "/korean-battle" });
  },
  component: () => null,
});