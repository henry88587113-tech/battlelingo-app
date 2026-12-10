import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { getAnnouncements } from "@/lib/server-fns";
import { useAuth } from "@/lib/AuthContext";

const sortItems = (items) =>
  [...items].sort(
    (a, b) =>
      (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) ||
      new Date(b.published_at || b.created_date || 0).getTime() -
        new Date(a.published_at || a.created_date || 0).getTime(),
  );

export function useAnnouncements() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [reads, setReads] = useState([]);
  const [loading, setLoading] = useState(true);
  // 새 공지가 올라오면 상단에 잠깐 띄우는 알림({ id, title }).
  const [flash, setFlash] = useState(null);
  const knownRef = useRef(null);
  const flashTimerRef = useRef(0);

  const loadReads = useCallback(async () => {
    if (!user?.email) {
      setReads([]);
      return;
    }
    const page = await base44.entities.AnnouncementRead.filter(
      { email: user.email },
      { limit: 200 },
    ).catch(() => null);
    setReads(page?.items || []);
  }, [user?.email]);

  // 목록을 다시 읽고, 처음 본 공지가 있으면 상단 알림을 띄운다.
  const loadItems = useCallback(async (detectNew = true) => {
    const page = await base44.entities.Announcement.list({ sort: "-published_at", limit: 60 }).catch(() => null);
    if (!page) return;
    const next = sortItems(page.items || []);
    if (detectNew && knownRef.current) {
      const fresh = next.find((item) => item?.id && !knownRef.current.has(item.id));
      if (fresh) {
        setFlash({ id: fresh.id, title: fresh.title || "새 공지", at: Date.now() });
        if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
        flashTimerRef.current = setTimeout(() => setFlash(null), 12000);
      }
    }
    knownRef.current = new Set(next.map((item) => item.id));
    setItems(next);
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const list = await getAnnouncements().catch(() => []);
      if (!alive) return;
      const next = sortItems(Array.isArray(list) ? list : []);
      knownRef.current = new Set(next.map((item) => item.id));
      setItems(next);
      await loadReads();
      if (alive) setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [loadReads]);

  // 새 공지를 실시간으로 받는다. 관리자가 올리면 가입자 화면에 바로 배지·배너가 뜬다.
  useEffect(() => {
    let unsubscribe = () => {};
    try {
      unsubscribe = base44.entities.Announcement.subscribe(() => {
        loadItems(true).catch(() => {});
      });
    } catch {
      unsubscribe = () => {};
    }
    // 실시간 구독이 끊겨도 놓치지 않도록 1분마다 한 번 확인한다.
    const timer = setInterval(() => {
      loadItems(true).catch(() => {});
    }, 60000);
    const onFocus = () => {
      loadItems(true).catch(() => {});
      loadReads().catch(() => {});
    };
    window.addEventListener("focus", onFocus);
    return () => {
      try {
        unsubscribe?.();
      } catch {
        /* 구독 해제 실패는 화면과 무관하다 */
      }
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    };
  }, [loadItems, loadReads]);

  // 내 읽음 기록도 실시간으로 맞춘다(상세 화면·다른 탭에서 읽은 공지가 배지에 반영).
  useEffect(() => {
    let unsubscribe = () => {};
    try {
      unsubscribe = base44.entities.AnnouncementRead.subscribe(() => {
        loadReads().catch(() => {});
      });
    } catch {
      unsubscribe = () => {};
    }
    return () => {
      try {
        unsubscribe?.();
      } catch {
        /* 구독 해제 실패는 화면과 무관하다 */
      }
    };
  }, [loadReads]);

  const readIds = useMemo(() => new Set(reads.map((row) => row.announcement_id)), [reads]);

  const unreadItems = useMemo(() => items.filter((item) => !readIds.has(item.id)), [items, readIds]);
  const unread = unreadItems.length;

  const markRead = useCallback(
    async (announcementId) => {
      if (!user?.email || !announcementId) return;
      if (reads.some((row) => row.announcement_id === announcementId)) return;
      const created = await base44.entities.AnnouncementRead.create({
        email: user.email,
        announcement_id: announcementId,
      });
      setReads((prev) => [...prev, created]);
    },
    [user?.email, reads],
  );

  const markAllRead = useCallback(async () => {
    if (!user?.email) return 0;
    const pending = unreadItems.filter((item) => item?.id);
    if (!pending.length) return 0;
    const created = await Promise.all(
      pending.map((item) =>
        base44.entities.AnnouncementRead.create({ email: user.email, announcement_id: item.id }).catch(() => null),
      ),
    );
    setReads((prev) => [...prev, ...created.filter(Boolean)]);
    setFlash(null);
    return created.filter(Boolean).length;
  }, [user?.email, unreadItems]);

  const dismissFlash = useCallback(() => setFlash(null), []);

  return { items, readIds, unread, unreadItems, loading, markRead, markAllRead, flash, dismissFlash };
}
