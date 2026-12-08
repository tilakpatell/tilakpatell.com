import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';
import { liftNow, liftWay, onWayCover, wayCover } from './wayCover';

// The colour a page left in, over the change to the next page until that
// page's world has drawn (wayCover.js says why and when it goes). Mounted
// once, by the shell, outside the pages: a page that goes takes it with it.
// It's shown from the render that brings the next page up, not from its
// taking: the router holds the page leaving up while the next one's code
// comes (a transition, the old path read till then), and that page's own
// fade goes on to its colour meanwhile; shown at the taking, it cut that fade
// short wherever a frame came slow. So it comes up at once, with the next
// page, onto the same colour, and goes as a fade, onto the world.

// a world on the page that hasn't drawn its first frame: useWorld and
// useScene mark their box data-gl="loading" till then, and the runtime marks
// a fresh mount's data-fresh
const DRAWING = 'main [data-gl="loading"], main [data-fresh]';
// ms the last colour stays in the page after the cover goes: its fade (the CSS's)
const GONE_MS = 600;
// ms between looks at whether it can go (a timer, not a frame loop: the
// frames are the runtime's, and a look is one query of the page)
const LOOK_MS = 50;

export default function WayCover() {
  const held = useSyncExternalStore(onWayCover, wayCover, () => null);
  const { pathname } = useLocation();
  const [colour, setColour] = useState(null);
  const from = useRef(null); // { id, pathname, arrived }: the page each cover was taken on
  if (held && from.current?.id !== held.id) from.current = { id: held.id, pathname, arrived: null };

  // the last colour, kept for the fade out, then dropped
  useEffect(() => {
    if (held) {
      setColour(held.colour);
      return undefined;
    }
    const t = setTimeout(() => setColour(null), GONE_MS);
    return () => clearTimeout(t);
  }, [held]);

  // the next page up under it: from here its world has its time to draw
  useEffect(() => {
    const f = from.current;
    if (held && f?.id === held.id && f.arrived === null && pathname !== f.pathname) f.arrived = performance.now();
  }, [held, pathname]);

  // a look now and then while it's held: whether it can go yet
  useEffect(() => {
    if (!held) return undefined;
    let timer = 0;
    const look = () => {
      const f = from.current;
      const drawing = f?.arrived != null && Boolean(document.querySelector(DRAWING));
      if (liftNow({ now: performance.now(), taken: held.taken, arrived: f?.arrived ?? null, drawing })) {
        liftWay();
        return;
      }
      timer = setTimeout(look, LOOK_MS);
    };
    timer = setTimeout(look, LOOK_MS);
    return () => clearTimeout(timer);
  }, [held]);

  // (held, its own colour from the first render, and on from the render the next page is up in: the
  // page under it changes in the same commit)
  const shown = held?.colour ?? colour;
  if (!shown) return null;
  const on = Boolean(held) && pathname !== from.current?.pathname;
  return <div className="way-cover" aria-hidden="true" data-on={on ? '' : undefined} style={{ background: shown }} />;
}
