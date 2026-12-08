import { viewOf } from './view';

// The way between the two views of the site, the classic pages and the
// universe map. It was a cut: the light page held while the map's code came
// (nothing said the press was taken), then the dark map in one frame, the
// nav gone and a smaller switch in the corner where nothing had been. Now a
// veil in the colour of the view you're going to covers the page under the
// nav, the page changes under it, and it lifts as the switch glides from
// where you pressed it to where it sits in the new view
// (components/ViewWay.jsx plays it; the switch, a link across and ⌘K take it).
//
//   crossing(from, to) → the view a move goes to when it crosses, else null
//   liftAt({ started, arrived }) → when the veil lifts (ms, the same clock)
//   glideFrom(from, to, screen) → { x, y } the switch starts off by, or null
//   hostWays(can | null): the shell's host, and whether a way may play now
//   takeWay({ view, to, from, now }) → true if taken (one at a time)
//   setWayPhase('cover' | 'hold' | 'lift'), endWay()
//   viewWay() → { id, view, to, from, started, phase } | null; wayView() → its view | null
//   onViewWay(fn) → off(); afterWay(fn): fn once the way has gone (at once with none)

export const WAY = Object.freeze({
  cover: 240, // ms the veil takes to cover the page: long enough to read as a change of place, short enough to feel the press
  settle: 120, // ms the next page is up under it before it lifts (its first frames: the map's loading card, a page's fade)
  lift: 360, // ms it takes to lift
  glide: 480, // ms the switch glides to its new place (on to the end of the lift: it is seen moving as the veil goes)
  most: 10000, // ms at most from the press, whatever happens to the next page (it carries a line of its own from 0.7 s)
});

// the colour each view is laid on: the map's space (universe.css's .universe-page), the pages' own backdrop
export const WAY_COLOUR = Object.freeze({ universe: '#03040a', classic: 'var(--bg)' });

const pathOf = (to) => String(to ?? '').split(/[?#]/)[0] || '/';

// The view a move goes to when it crosses from one view to the other, or
// null. A world is in neither, and has its own ways in and out; the front
// door ('/') opens on the visitor's pick, the launch's way in or the pages'
// home, so it is left to itself.
export function crossing(from, to) {
  const a = pathOf(from);
  const b = pathOf(to);
  if (a === '/' || b === '/') return null;
  const va = viewOf(a);
  const vb = viewOf(b);
  return va !== vb && va !== 'world' && vb !== 'world' ? vb : null;
}

// When the veil lifts: once it has covered the page and the next page has
// been up WAY.settle under it, and never past WAY.most (a page that failed,
// or never came).
export function liftAt({ started, arrived = null }) {
  const most = started + WAY.most;
  if (arrived == null) return most;
  return Math.min(most, Math.max(started + WAY.cover, arrived + WAY.settle));
}

// How far off its new place the switch starts, so it is seen to come from
// where it was pressed: lined up by the left edge (its first face, the
// universe, is where the eye was) and the middle. Nothing to do where either
// end isn't on the screen (the nav put away for reading) or it lands where it was.
export function glideFrom(from, to, { width = Infinity, height = Infinity } = {}) {
  const on = (r) => r && r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < height && r.left < width;
  if (!on(from) || !on(to)) return null;
  const x = from.left - to.left;
  const y = from.top + from.height / 2 - (to.top + to.height / 2);
  if (Math.abs(x) < 1 && Math.abs(y) < 1) return null;
  return { x: Math.round(x), y: Math.round(y) };
}

let way = null;
let ids = 0;
let can = null; // the host's say, or null with no host
const fns = new Set();
let after = [];
const tell = () => {
  for (const fn of fns) fn();
};

export const viewWay = () => way;
export const wayView = () => way?.view ?? null;

export function onViewWay(fn) {
  fns.add(fn);
  return () => fns.delete(fn);
}

export function hostWays(say) {
  can = typeof say === 'function' ? say : null;
  if (!can) endWay();
}

export function takeWay({ view, to, from, now }) {
  if (way || !can?.()) return false;
  way = { id: ++ids, view, to, from, started: now, phase: 'cover' };
  tell();
  return true;
}

export function setWayPhase(phase) {
  if (!way || way.phase === phase) return;
  way = { ...way, phase };
  tell();
}

export function endWay() {
  if (!way) return;
  way = null;
  tell();
  const waiting = after;
  after = [];
  for (const fn of waiting) fn();
}

export function afterWay(fn) {
  if (way) after.push(fn);
  else fn();
}
