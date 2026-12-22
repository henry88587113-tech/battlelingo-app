/**
 * useNotifyEngine — 공지·대회 시작 알림을 실제로 울리는 엔진.
 *
 * AppShell(모든 화면)에서 한 번만 돈다. 하는 일:
 *   ① 새 공지: Firestore `Announcement` 실시간 구독(+1분 폴링) → 처음 보는 공지면 OS 알림.
 *      같은 기기에서 두 번 울리지 않도록 본 공지 id 를 localStorage 에 남긴다(`knownNotices`).
 *   ② 관리자 발송: `PushBroadcast` 를 구독 → 새 발송이 생기면 연결된 기기에 즉시 OS 알림.
 *   ③ 대회 시작: `Tournament.starts_at` 을 20초마다 확인 → 고른 시점(30/10/0분 전)이 되면 OS 알림.
 *      이미 울린 (대회, 시점)은 `markFired` 로 남겨 새로고침해도 다시 울리지 않는다.
 *
 * 앱을 완전히 닫은 기기는 ④ 원격 웹 푸시(VAPID · 0원 발송 서버 younggo-voice-api /api/push)가 맡는다.
 * 여기(①②③)는 "앱/탭을 열어 둔 기기"에 확실히 울리는 것까지 책임진다.
 */
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import {
  announcementNotification,
  broadcastNotification,
  getNotifyPrefs,
  logNotification,
  markFired,
  permissionState,
  showOsNotification,
  subscribeNotifyPrefs,
  syncRemotePushRegistration,
  tournamentNotification,
  updateNotifyPrefs,
  wasFired,
} from "@/lib/push";
import { LEAD_LABEL } from "@/lib/push";

const TOURNAMENT_TICK_MS = 20000;
const LATE_GRACE_MS = 3 * 60 * 1000; // 트리거 시각을 최대 3분까지 놓쳐도 한 번은 울린다
const BROADCAST_FRESH_MS = 15 * 60 * 1000;

// StrictMode(개발) 이중 마운트나 탭 여러 개가 같은 알림을 두 번 띄우지 않게 하는 세션 가드.
const sessionShown = new Set();

const announcementAt = (item) => {
  const at = Date.parse(item?.published_at || item?.created_date || "");
  return Number.isFinite(at) ? at : 0;
};

export function useNotifyEngine() {
  const activeRef = useRef(true);

  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
    };
  }, []);

  // 설정이 바뀌면 엔진도 즉시 새 값을 쓴다(getNotifyPrefs 는 항상 최신 캐시를 돌려준다).
  useEffect(() => subscribeNotifyPrefs(() => {}), []);

  // ④ 원격 웹 푸시 구독 최신화 — 이미 알림을 켠 기기가 앱을 열면 구독(키·토픽)을 Firestore
  //    `fcm_tokens` 에 다시 맞춰 둔다(예전 Firebase 콘솔 키 구독도 0원 발송 서버 키로 자동 교체).
  useEffect(() => {
    let alive = true;
    const sync = () => {
      if (!alive) return;
      syncRemotePushRegistration().catch(() => {});
    };
    sync();
    const timer = setInterval(sync, 6 * 60 * 60 * 1000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  /* ① 새 공지사항 ------------------------------------------------ */
  useEffect(() => {
    let alive = true;
    let stop = () => {};

    const check = async () => {
      const page = await base44.entities.Announcement.list({ sort: "-published_at", limit: 40 }).catch(() => null);
      if (!page || !alive) return;
      const items = (page.items || []).filter((item) => item?.id);
      if (!items.length) return;

      const prefs = getNotifyPrefs();
      const known = new Set(prefs.knownNotices || []);
      const baselineDone = (prefs.knownNotices || []).length > 0;
      const fresh = items
        .filter((item) => !known.has(item.id) && !sessionShown.has(`notice:${item.id}`))
        .sort((a, b) => announcementAt(b) - announcementAt(a));

      if (baselineDone && fresh.length && prefs.notice) {
        const target = fresh[0];
        sessionShown.add(`notice:${target.id}`);
        const payload = announcementNotification(target);
        logNotification({ kind: "notice", title: payload.title, body: payload.body, url: payload.url });
        if (permissionState() === "granted") {
          showOsNotification(payload).then((shown) => {
            if (shown) toast.success(payload.title, { description: payload.body });
          });
        }
      }

      const ids = items.map((item) => item.id);
      const same = ids.length === (prefs.knownNotices || []).length && ids.every((id, index) => id === prefs.knownNotices[index]);
      if (!same) updateNotifyPrefs({ knownNotices: ids });
    };

    check();
    try {
      stop = base44.entities.Announcement.subscribe(() => {
        check().catch(() => {});
      });
    } catch {
      stop = () => {};
    }
    const timer = setInterval(() => check().catch(() => {}), 60000);
    const onFocus = () => check().catch(() => {});
    window.addEventListener("focus", onFocus);

    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      try {
        stop?.();
      } catch {
        /* 구독 해제 실패는 알림과 무관하다 */
      }
    };
  }, []);

  /* ② 관리자 푸시 발송 ------------------------------------------- */
  useEffect(() => {
    let alive = true;
    let stop = () => {};

    const check = async () => {
      const page = await base44.entities.PushBroadcast.list({ sort: "-sent_at", limit: 10 }).catch(() => null);
      if (!page || !alive) return;
      const items = (page.items || []).filter((item) => item?.id);
      const prefs = getNotifyPrefs();
      const latest = items[0];
      const baselineAt = Number(prefs.broadcastBaselineAt) || 0;
      if (!baselineAt) {
        // 첫 실행: 지난 발송을 모두 새 알림으로 띄우지 않도록 지금 시점을 기준선으로 저장한다.
        updateNotifyPrefs({ lastBroadcastId: latest?.id || "", broadcastBaselineAt: Date.now() });
        return;
      }

      const fresh = items
        .filter((item) => item.id !== prefs.lastBroadcastId && !sessionShown.has(`broadcast:${item.id}`))
        .filter((item) => Date.parse(item.sent_at || item.created_date || 0) > baselineAt)
        .sort((a, b) => Date.parse(b.sent_at || b.created_date || 0) - Date.parse(a.sent_at || a.created_date || 0));

      const usable = fresh.filter(
        (item) =>
          !item.announcement_id && // 공지로도 게시된 발송은 ① 공지 엔진이 알린다(중복 방지)
          Date.now() - Date.parse(item.sent_at || item.created_date || 0) < BROADCAST_FRESH_MS,
      );
      const enabled = prefs.notice || prefs.tournament;
      if (usable.length && enabled) {
        const target = usable[0];
        sessionShown.add(`broadcast:${target.id}`);
        const payload = broadcastNotification(target);
        logNotification({ kind: "broadcast", title: payload.title, body: payload.body, url: payload.url });
        if (permissionState() === "granted") {
          showOsNotification(payload).then((shown) => {
            if (shown) toast(payload.title, { description: payload.body, duration: 10000 });
          });
        } else {
          // 브라우저 권한이 없어도 앱을 열어 둔 사람에게는 화면 안 알림으로 전한다.
          toast(payload.title, { description: payload.body, duration: 10000 });
        }
      }
      if (latest && latest.id !== prefs.lastBroadcastId) updateNotifyPrefs({ lastBroadcastId: latest.id });
    };

    check();
    try {
      stop = base44.entities.PushBroadcast.subscribe(() => {
        check().catch(() => {});
      });
    } catch {
      stop = () => {};
    }
    const timer = setInterval(() => check().catch(() => {}), 60000);
    return () => {
      alive = false;
      clearInterval(timer);
      try {
        stop?.();
      } catch {
        /* noop */
      }
    };
  }, []);

  /* ③ 대회 시작 시간 --------------------------------------------- */
  useEffect(() => {
    let alive = true;

    const tick = async () => {
      if (!alive) return;
      const prefs = getNotifyPrefs();
      if (!prefs.tournament) return;

      // list({sort, limit}) 는 { items } 페이지를 돌려준다(어댑터 공통).
      const page = await base44.entities.Tournament.list({ sort: "starts_at", limit: 40 }).catch(() => null);
      const rows = page?.items || [];
      if (!rows.length || !alive) return;
      const now = Date.now();
      const leads = (prefs.leads?.length ? prefs.leads : [10]).map(Number).sort((a, b) => b - a);

      for (const tournament of rows) {
        if (!tournament?.id) continue;
        if (tournament.pipeline === "sim" || tournament.scope === "rental" || tournament.status === "finished") continue;
        const startAt = Date.parse(
          tournament.starts_at || tournament.scheduled_start || tournament.start_time || tournament.stageRows?.[0]?.open_at || "",
        );
        if (!Number.isFinite(startAt)) continue;

        for (const lead of leads) {
          const triggerAt = startAt - lead * 60000;
          const late = now - triggerAt;
          if (late < 0 || late > LATE_GRACE_MS) continue;
          const key = `tour:${tournament.id}:${lead}`;
          if (wasFired(key) || sessionShown.has(key)) continue;
          sessionShown.add(key);
          markFired(key);
          const payload = tournamentNotification(tournament, lead);
          logNotification({
            kind: "tournament",
            title: payload.title,
            body: `${tournament.name || "대회"} · ${LEAD_LABEL(lead)}`,
            url: payload.url,
          });
          const shown = await showOsNotification(payload);
          // OS 알림이 막힌 환경이어도 앱을 열어 둔 사람에게는 화면 안 알림으로 알린다.
          if (shown || permissionState() !== "granted") {
            toast.success(payload.title, {
              description: `${tournament.name || "대회"} · ${LEAD_LABEL(lead)}`,
              duration: 10000,
            });
          }
          break; // 같은 대회에서 한 번에 하나만
        }
      }
    };

    const start = setTimeout(() => tick().catch(() => {}), 5000);
    const timer = setInterval(() => tick().catch(() => {}), TOURNAMENT_TICK_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") tick().catch(() => {});
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      clearTimeout(start);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
}
