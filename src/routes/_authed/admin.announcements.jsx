import { createFileRoute } from "@tanstack/react-router";
import AdminAnnouncements from "@/components/admin/AdminAnnouncements";

export const Route = createFileRoute("/_authed/admin/announcements")({
  head: () => ({ meta: [{ title: "공지사항 관리 · 관리자 모드" }] }),
  component: AdminAnnouncements,
});