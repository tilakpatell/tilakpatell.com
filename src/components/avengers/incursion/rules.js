// The incursion's rules: how far apart the two Earths stand for the clock's
// separation, the arrival's approach, the midnight showing's stages, what
// the collision does at each depth, and what each graphics tier loads. Pure,
// so the scene (./scene.js) and the tests agree; the maths is proved in
// proofs/Proofs/Incursion.lean.
//
// Lengths are in Earth radii. `gap` is the distance between the two
// surfaces: positive apart, nought touching, negative where the crusts have
// gone into each other.
//
//   gapOf(sep) → gap: 0 … 1 from ../clock/rules.js's separation
//   centresApart(gap) → the distance between the two centres
//   approachGap(t, to) → the gap `t` seconds into the arrival, from FROM to `to`
//   showing(t, from) → { gap, veil, black, burst, phase, done } the midnight showing at `t` seconds
//   effects(gap, burst) → { mood, air, tide, drag, dark, crack, molten, ejecta, fire, trails } each 0 … 1
//
// The look is the research's (docs/research/2026-12-13-the-incursion-seen.md):
// far apart it is the film's, cold and black with a teal cast; as they close
// it becomes the comics', the magenta-crimson of Hickman's incursion sky
// bleeding into the light between them (`mood`). The burning starts as a
// plume on the limb that will touch and grows into a fireball with black
// smoke and rock (`fire`); at middle distances the worlds fire on each other,
// trails and glows across the gap (`trails`); midnight ends as Secret Wars
// #1 does, in white and then black.
//   tierPlan(tier) → { small, seg, cloudSeg, airSeg, rocks, rock, puffs, shots }
//   stillFor(sep) → the picture the masthead shows where 3D cannot run

export const TOUCH = -0.04; // the gap with nothing held: the crusts already grinding
export const FAR = 1.35; // and with every front held
export const FROM = 3.2; // where the arrival starts, further apart than any reading
export const APPROACH = 4.5; // seconds the arrival takes
export const DEEP = -0.62; // how far in the grind of the showing goes
export const BROKEN = -0.95; // and the break-up after it

// the showing's beats, in seconds
export const SHOW = Object.freeze({ in: 2.8, grind: 7.5, burst: 4.4, white: 1.6, hold: 0.6, dark: 1.2, back: 2.4 });
export const SHOW_LENGTH = Object.values(SHOW).reduce((a, b) => a + b, 0);

// how near each effect starts, as a gap (the atmospheres first, the crust last)
export const AIR_MEETS = 0.36; // the two airs' rims cross: twice the shell's height, and the glow past it
export const TIDE_FROM = 1.1;
export const DRAG_FROM = 0.7;
export const DARK_FROM = 0.5;
export const CRACK_FROM = 0.03;
export const EJECTA_FROM = 0.06;
export const FIRE_FROM = 0.75; // the plume on the limb first
export const TRAILS = Object.freeze([1.15, 0.35, 0.3, 0.3]); // the worlds fire on each other: from, span in, gone by, over

export const clamp01 = (v) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
// (smoothstep's curve: no jump at either end)
export const ease = (k) => k * k * (3 - 2 * k);
const easeOut = (k) => 1 - (1 - k) ** 3;
const easeIn = (k) => k * k;
const lerp = (a, b, k) => a + (b - a) * k;

export const gapOf = (sep) => lerp(TOUCH, FAR, ease(clamp01(sep)));

export const centresApart = (gap) => 2 + gap;

export const approachGap = (t, to) => lerp(FROM, to, easeOut(clamp01(t / APPROACH)));

// A ramp that is nought at `from` and whole by `from - span`, closing as the gap does.
export const ramp = (gap, from, span) => clamp01((from - gap) / span);

export function effects(gap, burst = 0) {
  const b = clamp01(burst);
  return {
    air: ramp(gap, AIR_MEETS, 0.5),
    tide: ramp(gap, TIDE_FROM, 1.7),
    drag: ramp(gap, DRAG_FROM, 1.0),
    dark: ramp(gap, DARK_FROM, 0.6),
    crack: Math.max(ramp(gap, CRACK_FROM, 0.7), b),
    molten: Math.max(ramp(gap, 0, 0.55), b),
    ejecta: Math.max(ramp(gap, EJECTA_FROM, 0.5), b),
    mood: ramp(gap, FAR, FAR - TOUCH),
    fire: Math.max(ramp(gap, FIRE_FROM, 0.9), b),
    trails: ramp(gap, TRAILS[0], TRAILS[1]) * (1 - ramp(gap, TRAILS[2], TRAILS[3])) * (1 - b),
  };
}

// The midnight showing, from the gap the clock has now (`from`): in to the
// touch, the long grind, the break-up, the white, held, the white going to
// black, then back to the clock's own reading as the black clears. `veil` is
// how much of the masthead the white or black covers; `black` 0 white … 1 black.
export function showing(t, from) {
  const s = SHOW;
  let at = Math.max(0, Number.isFinite(t) ? t : 0);
  const out = (phase, gap, veil, black, burst) => ({ phase, gap, veil, black, burst, done: false });
  if (at < s.in) return out('in', lerp(from, 0, ease(at / s.in)), 0, 0, 0);
  at -= s.in;
  if (at < s.grind) return out('grind', lerp(0, DEEP, easeIn(at / s.grind)), 0, 0, 0);
  at -= s.grind;
  if (at < s.burst) {
    const k = at / s.burst;
    return out('burst', lerp(DEEP, BROKEN, ease(k)), 0, 0, easeOut(k));
  }
  at -= s.burst;
  if (at < s.white) return out('white', BROKEN, ease(at / s.white), 0, 1);
  at -= s.white;
  if (at < s.hold) return out('hold', BROKEN, 1, 0, 1);
  at -= s.hold;
  if (at < s.dark) return out('dark', BROKEN, 1, ease(at / s.dark), 1);
  at -= s.dark;
  if (at < s.back) return out('back', from, 1 - ease(at / s.back), 1, 0);
  return { phase: 'done', gap: from, veil: 0, black: 0, burst: 0, done: true };
}

// What each graphics tier loads. The day and night maps are the Earth
// world's (public/textures/earth/), the 8K cut on High alone; the rock is the
// universe map's asteroid (the site's own, made with Meshy), its light cut on Low.
export function tierPlan(tier) {
  if (tier === 'high') return { small: false, seg: [512, 256], cloudSeg: [256, 128], airSeg: [160, 80], rocks: 320, rock: 'asteroid', puffs: 140, shots: 14 };
  if (tier === 'mid') return { small: true, seg: [384, 192], cloudSeg: [192, 96], airSeg: [128, 64], rocks: 200, rock: 'asteroid', puffs: 100, shots: 10 };
  return { small: true, seg: [256, 128], cloudSeg: [128, 64], airSeg: [96, 48], rocks: 100, rock: 'asteroidlo', puffs: 50, shots: 6 };
}

export const ROCKS = Object.freeze({
  asteroid: '/models/universe/props/asteroid.glb',
  asteroidlo: '/models/universe/props/asteroidlo.glb',
});

// The stills, rendered from this scene (scripts/incursion-stills.mjs): one
// for every two fronts, and the showing's end.
export const STILLS = Object.freeze([0, 2, 4, 6].map((held) => `/images/avengers/incursion-${held}.webp`));
export const STILL_END = '/images/avengers/incursion-midnight.webp';
export const stillFor = (sep) => STILLS[Math.round(clamp01(sep) * (STILLS.length - 1))];
