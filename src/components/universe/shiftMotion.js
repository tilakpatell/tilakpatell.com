// The HUD shift's motion (HudShift.jsx plays it): each ship's dress's own
// opening, the one its flight menu opens with (menu/dresses.css's “how each
// opens”), played by the HUD's parts as the skin changes, and Rick's portal
// for the cruiser, the shared face (lib/three/rick-portal.webp, the bake the
// site's CSS portals use: shift.css). Nothing is drawn for it that the site
// didn't have already (the owner, 2026-12-13: “dont make custom portal look
// at the shared portal and theme and stuff same for the other ships”).
// Pure, tested in Node (shiftMotion.test.js holds each to its dress's numbers).
//
//   cruiser  fm-portal: the parts go down into the portal's green light
//            (hue-rotate, brightness) as it swirls open, and come back out of
//            it as it closes to a point
//   xwing    fm-flicker and fm-scan: Artoo's readout cuts out in a flicker,
//            and flickers back on, bright, settling
//   falcon   fm-plates: each piece drops away, and slides back up into its
//            place, a little past and back, one after another
//   rv       fm-flip: each piece turns over like the lab's element tiles,
//            the old face away and the new one in, one after another
//   house    the HUD's glass: a plain dissolve
//
// A frame is { offset, filter, lift?, turn?, easing? }: the filter fades the
// part (to SHIFT's faint and back) in the dress's light; `lift` (px down from
// where it sits) and `turn` (degrees about its level axis) move it, only
// where the part is a piece of the HUD (hudSkin.js's MOVES: the labels
// across the view and the nav map over it only fade). `easing` is the
// segment's to the next frame, as a CSS animation's timing function is.
//
// shiftMotion(dress, way) → { ms, frames, stagger, portal }
//   way: 'out' (down to faint) or 'in' (back up in the new skin); ms: one
//   part's; stagger: ms between one moving piece and the next
// staggerFor(motion, n, total) → the stagger that fits n pieces in total ms
// frameFor(frame, { moves, base }) → the keyframe for element.animate
//   base: the part's own computed translate, which a lift is added to
// lifted(base, dy) → that translate, dy px lower

import { SHIFT } from './hudSkin';

const FAINT = 0.05;
const ease = (frames, easing) => frames.map((f, i) => (i < frames.length - 1 ? { ...f, easing } : f));
const fade = (from, to, fn = (o) => `opacity(${o})`) => [
  { offset: 0, filter: fn(from) },
  { offset: 1, filter: fn(to) },
];

// fm-portal's light: hue-rotate(40deg) brightness(1.6), and back to none
const portalLight = (k, o) => `hue-rotate(${40 * k}deg) brightness(${1 + 0.6 * k}) opacity(${o})`;
// fm-flicker's steps (0 lit as faint), and fm-scan's brightness(2.2) settling to none as it goes (an ease-out)
const FLICKER = [
  [0, FAINT],
  [0.12, 0.8],
  [0.2, 0.15],
  [0.3, 1],
  [0.42, 0.55],
  [0.52, 1],
  [1, 1],
];
const scanLight = (t) => 1 + 1.2 * (1 - t) ** 2;
const flickerOn = FLICKER.map(([offset, o], i) => ({
  offset,
  filter: `brightness(${Number(scanLight(offset).toFixed(3))}) opacity(${o})`,
  ...(i < FLICKER.length - 1 ? { easing: i < FLICKER.length - 2 ? 'steps(1, end)' : 'ease-out' } : {}),
}));
// (cutting out: the same steps the other way, ending faint)
const flickerOff = [
  [0, 1],
  [0.16, 0.45],
  [0.26, 0.95],
  [0.44, 0.2],
  [0.56, 0.6],
  [0.74, FAINT],
  [1, FAINT],
].map(([offset, o], i, all) => ({ offset, filter: `brightness(1) opacity(${o})`, ...(i < all.length - 1 ? { easing: 'steps(1, end)' } : {}) }));

// fm-plates: translateY(70px) and none, at 70% -5px; its timing, a little past
const PLATES = 'cubic-bezier(0.2, 0.9, 0.3, 1.25)';
// fm-flip: rotateX(90deg) and none, the tabs --i * 70ms apart
const FLIP = 'cubic-bezier(0.3, 0.8, 0.3, 1)';
const AWAY = 'cubic-bezier(0.5, 0, 0.75, 0)'; // (the way down, the dress's own run backwards: eased in)

export const MOTIONS = Object.freeze({
  house: {
    out: { ms: SHIFT.outMs, frames: ease(fade(1, FAINT), 'ease-in'), stagger: 0 },
    in: { ms: SHIFT.inMs, frames: ease(fade(FAINT, 1), 'ease-out'), stagger: 0 },
  },
  cruiser: {
    portal: true,
    out: { ms: SHIFT.outMs, frames: ease([{ offset: 0, filter: portalLight(0, 1) }, { offset: 1, filter: portalLight(1, FAINT) }], 'ease-in'), stagger: 0 },
    in: { ms: SHIFT.inMs, frames: ease([{ offset: 0, filter: portalLight(1, FAINT) }, { offset: 1, filter: portalLight(0, 1) }], FLIP), stagger: 0 },
  },
  xwing: {
    out: { ms: SHIFT.outMs, frames: flickerOff, stagger: 0 },
    in: { ms: SHIFT.inMs, frames: flickerOn, stagger: 0 },
  },
  falcon: {
    out: { ms: 420, frames: ease([{ offset: 0, filter: 'opacity(1)', lift: 0 }, { offset: 1, filter: `opacity(${FAINT})`, lift: 70 }], AWAY), stagger: 40 },
    in: {
      ms: 500,
      frames: ease(
        [
          { offset: 0, filter: `opacity(${FAINT})`, lift: 70 },
          { offset: 0.7, filter: 'opacity(1)', lift: -5 },
          { offset: 1, filter: 'opacity(1)', lift: 0 },
        ],
        PLATES,
      ),
      stagger: 60,
    },
  },
  // (a bridge's displays: off and on at once, no flourish; the house's fade, shorter)
  destroyer: {
    out: { ms: 220, frames: ease(fade(1, FAINT), 'linear'), stagger: 0 },
    in: { ms: 260, frames: ease(fade(FAINT, 1), 'linear'), stagger: 0 },
  },
  rv: {
    out: { ms: 360, frames: ease([{ offset: 0, filter: 'opacity(1)', turn: 0 }, { offset: 1, filter: `opacity(${FAINT})`, turn: -90 }], AWAY), stagger: 40 },
    in: { ms: 420, frames: ease([{ offset: 0, filter: `opacity(${FAINT})`, turn: 90 }, { offset: 1, filter: 'opacity(1)', turn: 0 }], FLIP), stagger: 70 },
  },
});

export function shiftMotion(dress, way) {
  const m = MOTIONS[dress] ?? MOTIONS.house;
  return { ...(way === 'out' ? m.out : m.in), portal: Boolean(m.portal) };
}

// the stagger, cut so the last of n pieces is done within total ms
export function staggerFor({ ms, stagger }, n, total) {
  if (!stagger || n < 2) return 0;
  return Math.max(0, Math.min(stagger, (total - ms) / (n - 1)));
}

// a computed translate's parts, split at the spaces outside brackets (calc(-50% - 12px) is one)
function parts(v) {
  const out = [];
  let depth = 0;
  let at = '';
  for (const ch of v.trim()) {
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    if (/\s/.test(ch) && depth === 0) {
      if (at) out.push(at);
      at = '';
    } else at += ch;
  }
  if (at) out.push(at);
  return out;
}

export function lifted(base, dy) {
  const [x = '0px', y = '0px', z] = !base || base === 'none' ? [] : parts(base);
  return `${x} calc(${y} + ${dy}px)${z ? ` ${z}` : ''}`;
}

export function frameFor(f, { moves = false, base = 'none' } = {}) {
  const k = { offset: f.offset, filter: f.filter };
  if (f.easing) k.easing = f.easing;
  if (moves && f.lift !== undefined) k.translate = lifted(base, f.lift);
  if (moves && f.turn !== undefined) k.rotate = `x ${f.turn}deg`;
  return k;
}
