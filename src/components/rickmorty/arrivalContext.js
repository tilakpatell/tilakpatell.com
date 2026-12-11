// The route keeps the arrival shot on screen while its lazy child mounts.
import { createContext, useContext, useEffect } from 'react';

export const GroundArrival = createContext(null);

export function useGroundArrival(status) {
  const arrival = useContext(GroundArrival);
  const report = arrival?.report;
  useEffect(() => {
    if (report) report(status);
  }, [report, status]);
  return arrival;
}

// Render the player's actual camera once under the touchdown shot. Resume the
// usual frame loop and hand input back when the route uncovers the world.
export function useGroundFrame(frame, tick, rt, live, arriving) {
  const report = useContext(GroundArrival)?.report;
  useEffect(() => {
    if (!live && !arriving) return undefined;
    frame.current = (ms, now) => {
      tick.current(arriving ? 0 : ms, now);
      if (arriving) {
        frame.current = null;
        report?.('live');
      }
    };
    rt?.invalidate();
    return () => { frame.current = null; };
  }, [frame, tick, rt, live, arriving, report]);
}
