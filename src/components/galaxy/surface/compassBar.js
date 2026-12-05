// The compass bar's writing (scene.js's compass() places each mark along the
// bar every frame): a mark's words are written only when they change, each
// mark's parts are found once, and a number is rounded as it is read (to a
// metre near by, five further off, a tenth of a kilometre past one), so a
// frame that changes nothing writes nothing and the browser lays nothing
// out again. The marks for what the free roam's ground holds are a pool
// (finds.js's `marks`): a slot's label is its place's short name once found,
// a question mark till then.
//
//   PIN: how far along the bar's half what you're on is held when it is
//     off the bar or behind you (the bar's ends fade from 0.64 of the half out)
//   say(el, text): el's text, if it isn't that already
//   parts(mark) → { b, d }: its label and its distance, found once
//   metres(m) → '42 m', '315 m', '1.2 km'
//   farOf(mark, m) → the same, made again only when its rounding moves (a
//     frame that changes nothing makes no string); '' for a mark with no distance
//   wayMark(mark, way): a pooled mark's label and whether it's found

import { shortOf } from './finds';

export const PIN = 0.6;

const said = new WeakMap();
export function say(el, text) {
  if (!el || said.get(el) === text) return;
  said.set(el, text);
  el.textContent = text;
}

const found = new WeakMap();
export function parts(mark) {
  let p = found.get(mark);
  if (!p) found.set(mark, (p = { b: mark.querySelector('b'), d: mark.querySelector('.d'), was: null, step: -1, far: '' }));
  return p;
}

export const metres = (m) => (m >= 995 ? `${(m / 1000).toFixed(1)} km` : m >= 100 ? `${Math.round(m / 5) * 5} m` : `${Math.max(0, Math.round(m))} m`);

export function farOf(mark, m) {
  const p = parts(mark);
  if (!p.d) return '';
  const step = m >= 995 ? 1e6 + Math.round(m / 100) : m >= 100 ? Math.round(m / 5) * 5 : Math.max(0, Math.round(m));
  if (step !== p.step) {
    p.step = step;
    p.far = metres(m);
  }
  return p.far;
}

export function wayMark(mark, way) {
  const p = parts(mark);
  const key = `${way.kind}|${way.found ? 1 : 0}`;
  if (p.was === key) return;
  p.was = key;
  say(p.b, way.found ? shortOf(way.kind) : '?');
  if (way.found) mark.setAttribute('data-found', '');
  else mark.removeAttribute('data-found');
}
