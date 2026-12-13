import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { WAY, WAY_COLOUR, crossing, endWay, glideFrom, hostWays, liftAt, onViewWay, setWayPhase, takeWay, viewWay } from '../lib/viewWay';
import { prefersReducedMotion } from '../lib/hooks';
import { handheld } from '../lib/handheld';
import { setScreenCover, setScreenOpaque } from '../lib/screenCover';

// Plays the way between the two views (lib/viewWay.js says what it is and
// why). Mounted once by the shell, inside the router, outside the pages. A
// way is taken by the view switch (ViewSwitch.jsx's switchTo, ⌘K's rows) or
// here, by a link pressed from one view into the other (the home page's “fly
// through it”, the flight menu's pages): its press is caught before the
// router's, which then leaves it alone, so every way across plays the same.
//
// The veil is over the page and under the nav, so the switch you pressed is
// still there as the page goes. The router is told only once the veil is
// whole (WAY.cover): the next page's code is fetched as it comes (`warm`), and
// a page already here comes up unseen, under it. Its frames there go unjudged
// by the world runtime's pace (lib/screenCover), so a map made under it isn't
// drawn softer for the work. Not on a phone (its universe is a card), and not
// for less motion: there the page just changes.

// Once whole (its fade in ended) it hides the page: a world under it draws at
// a slower beat (lib/screenCover's opaque), till OPAQUE_LEAD before it lifts,
// so the picture it lifts off is a fresh one.
const OPAQUE_LEAD = 100; // ms

// where each view's switch sits: the map's on the HUD's top row, the pages' in the nav
const SWITCH = { universe: '.view-switch[data-size="hud"]', classic: '.site-nav .view-switch' };
const NOTE = { universe: 'Opening the universe', classic: 'Opening the classic site' };
// ms between looks for the new view's switch, and how long it's looked for (the map's top row comes with its first state)
const LOOK_MS = 50;
const LOOK_FOR = 600;
const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)'; // (--ease-out, src/index.css)

// (laid out, seen or not: coming back to the pages, the nav is still hidden by the map's flight
// as the page is first laid out, and its switch sets off then, to be seen mid-way as the nav fades in)
const switchIn = (view) => [...document.querySelectorAll(SWITCH[view])].find((el) => el.getClientRects().length > 0) ?? null;
const box = (el) => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
};
const may = () => !handheld() && !prefersReducedMotion();

// One host, so its timers and the press it heard are the module's: a way's
// own steps read nothing a render changes.
let timers = [];
const later = (fn, ms) => timers.push(setTimeout(fn, Math.max(0, ms)));
const stopAll = () => {
  for (const t of timers) clearTimeout(t);
  timers = [];
};
let pressed = null; // { id, rect, focus }: the switch the way was taken from, as it was then

// (the lift and, OPAQUE_LEAD before it, the page no longer hidden whole)
let leading = null; // the way whose lift is under OPAQUE_LEAD away: not whole again
function liftIn(id, ms) {
  later(() => {
    leading = id;
    setScreenOpaque(ViewWay, false);
  }, ms - OPAQUE_LEAD);
  later(() => lift(id), ms);
}

function lift(id) {
  if (viewWay()?.id !== id || viewWay().phase === 'lift') return;
  setWayPhase('lift');
  setScreenCover(ViewWay, false);
  setScreenOpaque(ViewWay, false);
  later(() => viewWay()?.id === id && endWay(), WAY.lift);
}

// The switch glides from where it was pressed to its place in the new view
// (a transform, on the compositor), from the page's first frame: the nav's
// comes back over the veil, the map's top row is under it till it lifts.
// The map's row may come a state or two after the page: looked for a while.
function glide(w) {
  const from = pressed?.id === w.id ? pressed : null;
  if (!from) return;
  let waited = 0;
  const look = () => {
    if (viewWay()?.id !== w.id) return;
    const el = switchIn(w.view);
    if (!el) {
      waited += LOOK_MS;
      if (waited < LOOK_FOR) later(look, LOOK_MS);
      return;
    }
    const d = glideFrom(from.rect, box(el), { width: window.innerWidth, height: window.innerHeight });
    if (d) el.animate([{ transform: `translate(${d.x}px, ${d.y}px)` }, { transform: 'none' }], { duration: WAY.glide, easing: EASE });
    // (a keyboard's press keeps its place: on the face it pressed, in the new view)
    if (from.focus) el.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  };
  look();
}

export default function ViewWay({ warm }) {
  const way = useSyncExternalStore(onViewWay, viewWay, () => null);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const here = useRef(pathname); // (read by the listeners, made once)
  const arrived = useRef(0); // the way whose next page is up
  const go = useRef(navigate); // (the router's, as it is when the veil is whole)
  go.current = navigate;
  const warmRef = useRef(warm);
  warmRef.current = warm;

  // the host, and the switch as it was at the press (heard as the way is
  // taken, before anything has changed under it)
  useEffect(() => {
    hostWays(may);
    const off = onViewWay(() => {
      const w = viewWay();
      if (!w || pressed?.id === w.id) return;
      const el = switchIn(w.view === 'universe' ? 'classic' : 'universe');
      pressed = { id: w.id, rect: el ? box(el) : null, focus: Boolean(el?.contains(document.activeElement)) };
    });
    return () => {
      off();
      hostWays(null);
      stopAll();
    };
  }, []);

  // a link pressed from one view into the other takes the way (in the capture
  // phase, before the router's own click: it goes on to the link's onClick,
  // which closes a menu, and the router, seeing it handled, doesn't navigate)
  useEffect(() => {
    const onClick = (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      const href = a.getAttribute('href');
      if (!href?.startsWith('#/')) return;
      const to = href.slice(1);
      const view = crossing(here.current, to);
      if (!view) return;
      // (one at a time: a second press while one plays is let go, not a cut across it)
      if (viewWay() || takeWay({ view, to, from: here.current, now: performance.now() })) e.preventDefault();
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  // taken: the veil comes (CSS), the next page's code is fetched, and the
  // router is told once the veil is whole; a page that won't come is let go of at WAY.most
  const id = way?.id;
  useEffect(() => {
    const w = viewWay();
    if (!w || w.phase !== 'cover') return undefined;
    document.documentElement.dataset.way = w.view;
    setScreenCover(ViewWay, true);
    warmRef.current?.(w.view);
    later(() => {
      if (viewWay()?.id !== w.id) return;
      setWayPhase('hold');
      // (unless the page changed meanwhile: a nav link pressed over the veil is the newer word)
      if (here.current === w.from) go.current(w.to);
    }, WAY.cover);
    liftIn(w.id, WAY.most);
    return stopAll;
  }, [id]);

  // gone: the page is the new view's
  useEffect(() => {
    if (way) return;
    delete document.documentElement.dataset.way;
    setScreenCover(ViewWay, false);
    setScreenOpaque(ViewWay, false);
  }, [way]);

  // the next page up (before it's painted): the switch sets off, and the veil
  // lifts once it has covered the page and the page has had its first frames
  useLayoutEffect(() => {
    here.current = pathname;
    const w = viewWay();
    if (!w || arrived.current === w.id || pathname === w.from) return;
    arrived.current = w.id;
    glide(w);
    const now = performance.now();
    liftIn(w.id, liftAt({ started: w.started, arrived: now }) - now);
  }, [pathname]);

  if (!way) return null;
  const lifting = way.phase === 'lift';
  // (whole once its own fade in has ended, not the note's; unless it is lifting by then)
  const whole = (e) => e.animationName === 'view-veil-in' && viewWay()?.id === way.id && viewWay().phase !== 'lift' && leading !== way.id && setScreenOpaque(ViewWay, true);
  return (
    <div
      className="view-veil"
      onAnimationEnd={whole}
      aria-hidden="true"
      data-view={way.view}
      data-lift={lifting ? '' : undefined}
      style={{ background: WAY_COLOUR[way.view], '--way-cover': `${WAY.cover}ms`, '--way-lift': `${WAY.lift}ms` }}
    >
      {!lifting && <p className="view-veil-note">{NOTE[way.view]}</p>}
    </div>
  );
}
