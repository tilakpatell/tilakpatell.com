import { useEffect, useState } from 'react';
import { keptWants, wantsKey, wantsNear } from '../market/wanted';

// The nearest area wanting each good, from where the ship is (market/wanted.js's
// wantsNear), for a menu's cards: never worked out in a render or a frame. A
// sector already worked out is read at once (keptWants); a new one is asked
// for at idle time, and the cards say it when it's ready.
//
// useWantsNear(from) → { [good]: { id, name, sector, d } } | null (null till it's ready,
//   and from a pocket or with no sector)

const idle = (fn) => (typeof requestIdleCallback === 'function' ? { idle: requestIdleCallback(fn, { timeout: 500 }) } : { t: setTimeout(fn, 0) });
const cancel = (h) => (h.idle !== undefined ? cancelIdleCallback(h.idle) : clearTimeout(h.t));

export function useWantsNear(from) {
  const key = wantsKey(from);
  const [, ready] = useState(null);
  const now = key ? keptWants(from) : null;
  useEffect(() => {
    // (the sector again from its key, which says all of `from` that matters)
    const at = key ? { sector: key.split(',').map(Number), pocket: null } : null;
    if (!at || keptWants(at)) return undefined;
    const h = idle(() => ready(wantsNear(at)));
    return () => cancel(h);
  }, [key]);
  return now;
}
