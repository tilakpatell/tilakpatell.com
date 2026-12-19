// The tour as the map's lift holds it (./tourPool.js): useScene's answer ({ wrap, view, status }) for a
// tour kept for the visit, taken when the lift's Interior mounts and parked when it unmounts, not
// made and thrown away each time. The pool's stage (the canvas, the crew's HUD) goes into `wrap`;
// the box's size is followed; the page's callbacks are handed to the tour on every render, as
// useScene's update would hand it the page's props.
//
//   usePooledTour(load, { enabled, props }) → { wrap, view, status }

import { useEffect, useRef, useState } from 'react';
import { use3D } from '../../lib/gpu';
import { useReducedMotion } from '../../lib/hooks';
import { acquirePooledTour } from './tourPool';

export function usePooledTour(load, { enabled = true, props } = {}) {
  const wrap = useRef(null);
  const view = useRef(null);
  const three = use3D();
  const reduced = useReducedMotion();
  const [status, setStatus] = useState('idle'); // idle | loading | ready | on | failed | lost
  const propsRef = useRef(props);
  propsRef.current = props;
  const on = enabled && three.on;

  useEffect(() => {
    const host = wrap.current;
    if (!on || !host) return undefined;
    let gone = false;
    const lease = acquirePooledTour({ load, host, props: propsRef.current, reduced, onStatus: (s) => !gone && setStatus(s) });
    const take = (v) => {
      if (gone || !v) return;
      view.current = v;
      setStatus((s) => (s === 'on' ? s : 'ready'));
    };
    take(lease.view);
    lease.ready.then(take);
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(([e]) => lease.resize(e.contentRect.width, e.contentRect.height))
        : null;
    ro?.observe(host);
    return () => {
      gone = true;
      ro?.disconnect();
      view.current = null;
      lease.release();
    };
  }, [on, load, reduced]);

  // (the page's callbacks as they are now: the tour reads them as it calls them)
  useEffect(() => {
    view.current?.rebind?.(propsRef.current);
  });

  return { wrap, view, status };
}
