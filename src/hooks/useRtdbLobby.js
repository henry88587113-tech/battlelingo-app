import { useEffect, useState } from "react";
import { rtdbSubscribe } from "@/lib/firebase";
import { LOBBY_ROOT } from "@/lib/rtdbArena";

export function useRtdbLobby() {
  const [entries, setEntries] = useState([]);
  const [synced, setSynced] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(
    () =>
      rtdbSubscribe(
        LOBBY_ROOT,
        (value) => {
          const list = value && typeof value === "object"
            ? Object.entries(value).map(([code, entry]) => ({ ...entry, code: entry?.code || code }))
            : [];
          setEntries(list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)));
          setSynced(true);
          setFailed(false);
        },
        () => {
          setSynced(false);
          setFailed(true);
        },
      ),
    [],
  );
  return { entries, synced, failed };
}