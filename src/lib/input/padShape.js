// A controller's own settings, as pure functions (the combat UI's design,
// section 9): the layout (the sticks where they are, or swapped), a stick's
// dead zone and response curve, and how far a trigger is pulled before it
// counts. The defaults are what the site does today: games/pad.js's fixed
// dead zone of 0.18, straight past it, and the guns' trigger at half
// (controls.js's padAxes). The wiring (the hands' second pull request) reads
// a raw stick through these in place of games/pad.js's own.
//
//   PAD_DEFAULTS { layout, dead, curve, trigger }; LAYOUTS; LIMITS { dead, curve, trigger }: [least, most]
//   shapeAxis(v, { dead, curve }) → −1 … 1: nought inside the dead zone,
//     past it rescaled so the stick's end is still full, then bent by the
//     curve (1 straight, 2 the square: gentler near the middle); odd,
//     monotone and never outside −1 … 1 (padShape.test.js's properties;
//     proved in proofs/Proofs/PadShape.lean, the dead zone and curve as variables)
//   shapeSticks({ lx, ly, rx, ry }, settings) → the four axes swapped by the layout and shaped
//   triggerOn(value, { trigger }) → whether a trigger pulled to `value` (0 … 1) counts
//   readPadSettings(raw) → settings that can be used: anything unreadable as it comes, numbers held to LIMITS

export const LAYOUTS = Object.freeze(['default', 'swapped']);
export const PAD_DEFAULTS = Object.freeze({ layout: 'default', dead: 0.18, curve: 1, trigger: 0.5 });
export const LIMITS = Object.freeze({ dead: Object.freeze([0, 0.5]), curve: Object.freeze([0.5, 3]), trigger: Object.freeze([0.05, 0.95]) });

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const finite = (v) => (Number.isFinite(v) ? v : 0);

export function shapeAxis(v, { dead = PAD_DEFAULTS.dead, curve = PAD_DEFAULTS.curve } = {}) {
  const x = clamp(finite(v), -1, 1);
  const d = clamp(finite(dead), LIMITS.dead[0], LIMITS.dead[1]);
  const k = clamp(Number.isFinite(curve) ? curve : 1, LIMITS.curve[0], LIMITS.curve[1]);
  const m = Math.abs(x);
  if (m < d) return 0;
  // (past the dead zone, 0 … 1 over what is left of the stick, bent, and the sign put back)
  const out = Math.sign(x) * Math.pow((m - d) / (1 - d), k);
  return out === 0 ? 0 : out;
}

export function shapeSticks({ lx = 0, ly = 0, rx = 0, ry = 0 } = {}, settings = PAD_DEFAULTS) {
  const swap = settings.layout === 'swapped';
  return {
    lx: shapeAxis(swap ? rx : lx, settings),
    ly: shapeAxis(swap ? ry : ly, settings),
    rx: shapeAxis(swap ? lx : rx, settings),
    ry: shapeAxis(swap ? ly : ry, settings),
  };
}

export const triggerOn = (value, { trigger = PAD_DEFAULTS.trigger } = {}) => Number.isFinite(value) && value > trigger;

export function readPadSettings(raw) {
  const s = { ...PAD_DEFAULTS };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return s;
  if (LAYOUTS.includes(raw.layout)) s.layout = raw.layout;
  for (const k of ['dead', 'curve', 'trigger']) if (typeof raw[k] === 'number' && Number.isFinite(raw[k])) s[k] = clamp(raw[k], LIMITS[k][0], LIMITS[k][1]);
  return s;
}
