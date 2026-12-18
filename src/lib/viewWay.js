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
//   liftAt({ started, drawn, making }) → when the veil lifts (ms, the same clock)
//   wayLine(mapState) → { value, percent, step, waiting } | null: the veil's line while the map is made
//   keepScroll({ path, y, top }), scrollFor(path, topNow) → y | null: the classic page's scroll, kept across the map
//   mayFetchMap({ phone, three, ask, view }) → whether the map's code is fetched ahead on a classic page
//   glideFrom(from, to, screen) → { x, y } the switch starts off by, or null
//   hostWays(can | null): the shell's host, and whether a way may play now
//   takeWay({ view, to, from, now }) → true if taken (one at a time)
//   goAcross(navigate, to, options, { from, at }): a move in code (the tour's), under the veil when it crosses
//   setWayPhase('cover' | 'hold' | 'lift'), endWay()
//   viewWay() → { id, view, to, from, started, phase } | null; wayView() → its view | null
//   onViewWay(fn) → off(); afterWay(fn): fn once the way has gone (at once with none)

export const WAY = Object.freeze({
  cover: 240, // ms the veil takes to cover the page: long enough to read as a change of place, short enough to feel the press
  settle: 48, // ms after the next view's drawn frame before it lifts (a few frames more: it lifts on a picture, not a wait)
  lift: 360, // ms it takes to lift
  glide: 480, // ms the switch glides to its new place (on to the end of the lift: it is seen moving as the veil goes)
  most: 10000, // ms at most from the press, whatever happens to the next page (it carries a line of its own from 0.7 s)
  making: 90000, // ms at most while the map is being made under it: it stays, and says how far along (wayLine)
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

// When the veil lifts: on a drawn frame. Once it has covered the page and
// the next view has drawn (`drawn`: the map drawing, a kept one on its next
// frame; a classic page laid out and painted), WAY.settle later. A view that
// never draws is waited on WAY.most; a map still being made (`making`) keeps
// the veil up to WAY.making, saying how far along it is, so its loading page
// is never what the veil lifts on.
export function liftAt({ started, drawn = null, making = false }) {
  const most = started + (making ? WAY.making : WAY.most);
  if (drawn == null) return most;
  return Math.min(most, Math.max(started + WAY.cover, drawn + WAY.settle));
}

// The veil's line while the map is made under it (lib/mapReady's state): how
// far along, or that it waits (no number yet: the code still coming, or a
// device that sends nothing ahead). Null with nothing to wait for.
export function wayLine(map) {
  if (!map || (map.state !== 'loading' && map.state !== 'ready')) return null;
  const value = Math.min(1, Math.max(0, map.value || 0));
  return { value, percent: Math.round(value * 100), step: map.step, waiting: map.state === 'loading' && value === 0 };
}

// The classic page's scroll, kept as it is left for the map and given back,
// once, to the same page: across and back is a glance, not a journey. In the
// feed a page is kept from its own top (`top`: where its section began as it
// was left), since the feed begins at that page on the way back (`topNow`).
let kept = null;
export function keepScroll({ path, y, top = 0 }) {
  kept = y - top > 0 ? { path, by: y - top } : null;
}
export function scrollFor(path, topNow = 0) {
  const k = kept;
  kept = null;
  return k && k.path === path ? topNow + k.by : null;
}

// Whether the map's code is fetched ahead while a classic page is read: on a
// device that may have the map and would not be asked first. Never a phone
// (it has no map: docs/decisions/2026-12-05-phones-stay-on-the-classic-site.md).
export const mayProbeMap = (phone, view) => !phone && view === 'classic';
export const mayFetchMap = ({ phone, three, ask, view }) => mayProbeMap(phone, view) && Boolean(three) && !ask;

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
  if ((way && way.phase !== 'lift') || !can?.()) return false;
  if (way?.phase === 'lift') endWay();
  way = { id: ++ids, view, to, from, started: now, phase: 'cover' };
  tell();
  return true;
}

// A move made in code, not by a press (the tour's steps and its places):
// across the views it takes the way, as a link pressed there would, and the
// way's host tells the router once the veil is whole; inside one view, or
// where no way may play (a phone, less motion), the router is told now. A
// move across while another way plays is let go, as a second press is.
// (`from`: the page it goes from, the address's by default.)
const hashPath = () => (typeof window === 'undefined' ? '/' : pathOf(window.location.hash.replace(/^#/, '')));
const now = () => (typeof performance === 'undefined' ? Date.now() : performance.now());
export function goAcross(navigate, to, options, { from = hashPath(), at = now() } = {}) {
  const target = typeof to === 'string' ? to : `${to?.pathname ?? '/'}${to?.search ?? ''}${to?.hash ?? ''}`;
  const view = crossing(from, target);
  if (view && (way || takeWay({ view, to: target, from: pathOf(from), now: at }))) return true;
  navigate(to, options);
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
