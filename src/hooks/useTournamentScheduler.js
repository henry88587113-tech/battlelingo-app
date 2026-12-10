import { useEffect, useRef } from "react";
import { runTournamentScheduler } from "@/lib/tournament-fns";

// Drives the server-side tournament scheduler while a tournament screen is open:
// rooms open 10 minutes before their slot and no-shows are ruled automatically.
export function useTournamentScheduler(tournamentId, onRun) {
  const busy = useRef(false);
  const callback = useRef(onRun);
  callback.current = onRun;

  useEffect(() => {
    let alive = true;

    const tick = async () => {
      if (busy.current) return;
      busy.current = true;
      try {
        const summary = await runTournamentScheduler({ data: tournamentId ? { tournamentId } : {} });
        if (alive && summary && (summary.opened || summary.noShow || summary.void)) {
          callback.current?.(summary);
        }
      } catch {
        // A scheduler tick never breaks the screen.
      } finally {
        busy.current = false;
      }
    };

    tick();
    const timer = setInterval(tick, 15000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [tournamentId]);
}