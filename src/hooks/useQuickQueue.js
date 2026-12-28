import { useEffect, useState } from "react";
import { rtdbSubscribe } from "@/lib/firebase";
import { serverNow } from "@/lib/serverClock";
import { liveQuickEntries, quickQueuePath } from "@/lib/quickMatch";

// ⚡ 빠른 대전 대기열 구독 — "가벼운 단일 리스너 1개".
// enabled 일 때만 arenaV5/quickmatch/<lang> 하나를 구독하고, 꺼지면 바로 끊는다.
// 항목 신선도(TTL)는 5초마다 다시 계산해 만료된 사람이 배너에 남지 않게 한다.
export function useQuickQueue(language, enabled) {
  const [entries, setEntries] = useState([]);
  const [synced, setSynced] = useState(false);
  const [now, setNow] = useState(() => serverNow());

  useEffect(() => {
    if (!enabled) {
      setEntries([]);
      setSynced(false);
      return undefined;
    }
    setNow(serverNow());
    const stop = rtdbSubscribe(
      quickQueuePath(language),
      (value) => {
        setEntries(liveQuickEntries(value));
        setSynced(true);
      },
      () => setSynced(false),
    );
    const timer = setInterval(() => setNow(serverNow()), 5000);
    return () => {
      stop();
      clearInterval(timer);
    };
  }, [language, enabled]);

  return { entries, synced, now };
}
