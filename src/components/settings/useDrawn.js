import { useEffect, useState } from 'react';
import { drawnNow } from './drawn.js';

// What the world that is up draws now (drawn.js's drawnNow), read twice a
// second while the panel is open, so its rows can say it. The runtime only
// if a world has made it, looked for at every read (as DeviceReadout.jsx
// does): the panel never makes one. null with no world up, or one loading.
export function useDrawn() {
  const [drawn, setDrawn] = useState(null);
  useEffect(() => {
    let alive = true;
    let peek = () => null;
    import('../../runtime').then((m) => {
      if (alive) peek = m.peekRuntime;
    });
    const read = () => {
      const rt = peek();
      const next = rt && !rt.loading ? drawnNow(rt, { dpr: window.devicePixelRatio || 1 }) : null;
      setDrawn((was) => (was?.percent === next?.percent && was?.step === next?.step && was?.built === next?.built && was?.world === next?.world ? was : next));
    };
    const poll = setInterval(read, 500);
    return () => {
      alive = false;
      clearInterval(poll);
    };
  }, []);
  return drawn;
}
