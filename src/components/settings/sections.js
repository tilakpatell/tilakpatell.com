// The settings panel's shape (docs/superpowers/specs/2026-12-05-one-shell-design.md,
// section 3), pure: its sections in order, where the body is scrolled to,
// where the universe's picture is shown open, and what "Open the site in"
// offers.
//
//   SECTIONS: [{ id, label }], each under a heading #settings-<id>
//   sectionAt(tops, { top, height, full }) → the id the section list marks
//   pictureShown(pathname) → 'open' | 'folded'
//   startRow({ start, phone }) → { shown, value, options, hint }

import { flownAt } from '../worlds/worlds.js';
import { WORDS } from '../../lib/words.js';

export const SECTIONS = [
  { id: 'general', label: 'General' },
  { id: 'graphics', label: 'Graphics' },
  { id: 'picture', label: 'The universe’s picture' },
  { id: 'sound', label: 'Sound' },
  { id: 'controls', label: 'Controls' },
  { id: 'data', label: 'Data' },
  { id: 'device', label: 'About this device' },
];
export const labelOf = (id) => SECTIONS.find((s) => s.id === id)?.label ?? null;

// a heading counts as reached a little before it touches the top: a jump to
// it stops with the heading's scroll margin (16px, settings.css) above it
const REACH = 24;

// `tops` is [[id, offsetTop]] in order; the body shows `height` of `full`
// from `top`. At the very end the last section is marked, since a short last
// section never reaches the top.
export function sectionAt(tops, { top = 0, height = 0, full = 0 } = {}) {
  if (!tops.length) return null;
  if (full > height && top + height >= full - 1) return tops.at(-1)[0];
  let at = tops[0][0];
  for (const [id, y] of tops) if (y <= top + REACH) at = id;
  return at;
}

// The picture's controls (Video.jsx) matter where the universe is drawn: the
// map and the worlds. A reader of the classic site gets them under one
// disclosure, shut.
export const pictureShown = (pathname) => (flownAt(pathname ?? '') ? 'open' : 'folded');

// The kept pick of view (lib/view's readStart), as the panel's row. A phone
// is always on the classic site (components/handheld), so it has no pick to
// make and is told why.
export function startRow({ start = null, phone = false } = {}) {
  const options = [['universe', WORDS.universeSwitch], ['home', WORDS.classicSite]];
  if (phone) return { shown: false, value: null, options, hint: 'A phone opens the classic site: the universe needs a bigger screen.' };
  const value = start === 'universe' || start === 'home' ? start : null;
  return { shown: true, value, options, hint: value ? 'Where the front door takes you on your next visit. Changing it here doesn’t move you now.' : 'Not picked yet, so the front door asks. Picking here doesn’t move you now.' };
}

// Next enabled radio index for Arrow/Home/End navigation inside Segmented.
export function nextRadioIndex(options, currentIndex, key, disabled = false) {
  const enabled = options.reduce((acc, [, , off = false], i) => {
    if (!(disabled || off)) acc.push(i);
    return acc;
  }, []);
  if (!enabled.length) return -1;
  const pos = enabled.indexOf(currentIndex);
  if (key === 'ArrowRight' || key === 'ArrowDown') return pos >= 0 ? enabled[(pos + 1) % enabled.length] : enabled[0];
  if (key === 'ArrowLeft' || key === 'ArrowUp') return pos >= 0 ? enabled[(pos - 1 + enabled.length) % enabled.length] : enabled[enabled.length - 1];
  if (key === 'Home') return enabled[0];
  if (key === 'End') return enabled[enabled.length - 1];
  return -1;
}
