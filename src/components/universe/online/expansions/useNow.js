import { useEffect, useState } from 'react';

// The link's clock (performance.now(), as client.js counts), read again
// every `ms`: for a panel that shows time running out. A pack's view says
// when something ends on that clock; nothing in the link ticks for the page.
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const t = setInterval(() => setNow(performance.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

// what's left till `at`, as seconds (never under none), and as "m:ss"
export const secondsTo = (at, now) => Math.max(0, Math.ceil((at - now) / 1000));
export const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
