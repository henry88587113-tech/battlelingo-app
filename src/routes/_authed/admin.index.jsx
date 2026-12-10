import { createFileRoute } from "@tanstack/react-router";
import AdminTournaments from "@/components/admin/AdminTournaments";

export const Route = createFileRoute("/_authed/admin/")({
  head: () => ({ meta: [{ title: "대회 관리 · 관리자 모드" }] }),
  component: AdminTournaments,
});