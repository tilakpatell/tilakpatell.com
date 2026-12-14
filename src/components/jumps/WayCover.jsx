import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';
import { prefersReducedMotion } from '../../lib/hooks';
import { ARRIVAL, PART_FROM, wispsOf } from './arrival';
import { paintPuff } from './cloudPuff';
import { COVER, DRAWING, carriesOn, liftNow, liftWay, onWayCover, wayCover } from './wayCover';
import './wayCover.css';

// The colour a page left in, over the change to the next page until that
// page's world has drawn (wayCover.js says why and when it goes). Mounted
// once, by the shell, outside the pages: a page that goes takes it with it.
// It's shown from the render that brings the next page up, not from its
// taking: the router holds the page leaving up while the next one's code
// comes (a transition, the old path read till then), and that page's own
// fade goes on to its colour meanwhile; shown at the taking, it cut that fade
// short wherever a frame came slow. So it comes up at once, with the next
// page, onto the same colour, and goes as a fade, onto the world.
//
// With a way in (arrival.js): into a world, the cloud goes on falling by
// under it, the card says who you are there now (the crew's names giving way
// to theirs), and it parts from the middle onto the world; into a page, the
// page flies up to the screen as the colour goes. Through a home station's
// screen ('screen', places/homeDock.js), the page was on the screen filling
// the view: its picture lies over the change, top to the top, as the screen
// had it, and goes as a fade onto the page itself. Less motion: the colour
// and the card, and the fade.

// (a world on the page that hasn't drawn its first frame: wayCover.js's DRAWING)
// ms the last colour stays in the page after the cover goes: its fade (the CSS's)
const GONE_MS = 600;
// ms between looks at whether it can go (a timer, not a frame loop: the
// frames are the runtime's, and a look is one query of the page)
const LOOK_MS = 50;
// ms the carried colour stays once the world's veil is done: its fade (worlds/loadingVeil.css, 0.45 s)
const VEIL_FADE = 500;

// The colour carried on into a slow world's own loading veil (wayCover.js's
// carriesOn), set on <html> for wayCover.css, till the first of: that world
// drawn (nothing left DRAWING, and the veil's fade gone), another page, the
// next cover, or COVER.most.
let carried = 0;
const hashPath = () => window.location.hash.replace(/^#/, '').split(/[?#]/)[0] || '/';
function dropCarried() {
  clearTimeout(carried);
  carried = 0;
  const root = document.documentElement;
  delete root.dataset.wayCarried;
  root.style.removeProperty('--way-carried');
}
function carry(colour) {
  dropCarried();
  const root = document.documentElement;
  root.style.setProperty('--way-carried', colour);
  root.dataset.wayCarried = '';
  const page = hashPath();
  const until = performance.now() + COVER.most;
  const look = () => {
    if (hashPath() !== page || performance.now() > until) return dropCarried();
    if (!document.querySelector(DRAWING)) carried = setTimeout(dropCarried, VEIL_FADE);
    else carried = setTimeout(look, LOOK_MS);
  };
  carried = setTimeout(look, LOOK_MS);
}

const WISPS = wispsOf(ARRIVAL.wisps);
let puff = null; // (painted once, the first time a world is come down into)

// The cloud falling by: each wisp a copy of the one puff, falling in the
// browser's own 3D (wayCover.css), never painted again
function Wisps() {
  const box = useRef(null);
  useEffect(() => {
    puff ??= paintPuff();
    for (const c of box.current?.querySelectorAll('canvas') ?? []) {
      c.width = puff.width;
      c.height = puff.height;
      c.getContext('2d')?.drawImage(puff, 0, 0);
    }
  }, []);
  return (
    <div ref={box} className="way-wisps">
      {WISPS.map((w, i) => (
        <canvas
          key={i}
          className="way-wisp"
          style={{ '--wx': `${(w.x * 50).toFixed(2)}vw`, '--wy': `${(w.y * 50).toFixed(2)}vh`, '--ws': `${(w.size * 100).toFixed(1)}vmax`, '--wd': `${w.delay.toFixed(3)}s`, '--wt': `${w.turn}deg`, '--wo': (0.3 + 0.45 * w.light).toFixed(2) }}
        />
      ))}
    </div>
  );
}

export default function WayCover() {
  const held = useSyncExternalStore(onWayCover, wayCover, () => null);
  const { pathname } = useLocation();
  const [kept, setKept] = useState(null); // { colour, arrival }: what's drawn, kept on through its going
  const last = useRef(null); // the way in of the cover last held
  const from = useRef(null); // { id, pathname, arrived }: the page each cover was taken on
  // (taken with the next page up already, an entry cutscene's hand-over: that page counts as arrived now)
  if (held && from.current?.id !== held.id) from.current = held.up ? { id: held.id, pathname: null, arrived: performance.now() } : { id: held.id, pathname, arrived: null };
  const reduced = prefersReducedMotion();

  // what's drawn, kept through its going: a parting for a world, a page's flight, or the fade
  useEffect(() => {
    if (held) {
      dropCarried(); // (a new cover: the last one's colour is done with)
      last.current = held.arrival ?? null;
      setKept({ colour: held.colour, arrival: last.current });
      return undefined;
    }
    const came = from.current?.arrived != null; // (gone with no page up, at its most: just the fade)
    const how = came && !reduced ? (last.current?.how ?? null) : null;
    const root = document.documentElement;
    if (how === 'page') root.dataset.arrive = 'fly';
    const t = setTimeout(() => setKept(null), how === 'world' ? ARRIVAL.part : GONE_MS);
    const u = how === 'page' ? setTimeout(() => delete root.dataset.arrive, ARRIVAL.fly) : 0;
    return () => {
      clearTimeout(t);
      clearTimeout(u);
      if (how === 'page') delete root.dataset.arrive;
    };
  }, [held, reduced]);

  // the next page up under it: from here its world has its time to draw
  useEffect(() => {
    const f = from.current;
    if (held && f?.id === held.id && f.arrived === null && pathname !== f.pathname) f.arrived = performance.now();
  }, [held, pathname]);

  // a look now and then while it's held: whether it can go yet (a card is held up to be read)
  useEffect(() => {
    if (!held) return undefined;
    let timer = 0;
    const hold = held.arrival?.as ? COVER.read : 0;
    const look = () => {
      const f = from.current;
      const drawing = f?.arrived != null && Boolean(document.querySelector(DRAWING));
      const now = performance.now();
      if (liftNow({ now, taken: held.taken, arrived: f?.arrived ?? null, drawing, hold })) {
        // (gone for a slow world: its loading veil keeps the colour; not for less motion, where the page just changes)
        if (!reduced && carriesOn({ now, arrived: f?.arrived ?? null, drawing })) carry(held.colour);
        liftWay();
        return;
      }
      timer = setTimeout(look, LOOK_MS);
    };
    timer = setTimeout(look, LOOK_MS);
    return () => clearTimeout(timer);
  }, [held, reduced]);

  // (the shell's: gone with it)
  useEffect(() => dropCarried, []);

  // (held, its own colour from the first render, and on from the render the next page is up in: the
  // page under it changes in the same commit)
  const shown = held?.colour ?? kept?.colour;
  if (!shown) return null;
  const on = Boolean(held) && pathname !== from.current?.pathname;
  const arrival = held ? (held.arrival ?? null) : (kept?.arrival ?? null);
  const world = arrival?.how === 'world';
  const parting = world && !held && !reduced && from.current?.arrived != null;
  return (
    <div
      className="way-cover"
      aria-hidden="true"
      data-on={on || parting ? '' : undefined}
      data-how={arrival?.how}
      data-part={parting ? '' : undefined}
      style={{ background: shown, '--part-from': PART_FROM, '--arrive-part': `${ARRIVAL.part}ms`, '--arrive-fly': `${ARRIVAL.fly}ms`, '--fall': `${ARRIVAL.fall}s` }}
    >
      {world && !reduced && (on || parting) && <Wisps />}
      {arrival?.how === 'screen' && arrival.picture && <img className="way-screen" src={arrival.picture} alt="" decoding="sync" />}
      {arrival?.as && (on || parting) && (
        <p className="way-card" data-going={parting ? '' : undefined}>
          {arrival.was && <span className="way-card-was">{arrival.was}</span>}
          <span className="way-card-as">{arrival.as}</span>
          <span className="way-card-in">{arrival.world}</span>
        </p>
      )}
    </div>
  );
}
