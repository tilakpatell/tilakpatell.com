// How lib/stage3d steps its own quality when frames run long, and climbs
// back when they don't: the rule alone, no three.js, so it is tested here
// and its sums proved (proofs/Proofs/Ladder.lean).
//
// The rungs, dearest first. What costs more than sharpness goes before it
// does, where the scene has it: ambient occlusion, then bloom (the
// multisampling stays: a picture shed of its glow keeps its edges); then a
// first step down in sharpness of 0.85, not straight to one pixel a point;
// then shadows; then 0.7; then multisampling, swapped for SMAA where that is
// allowed (High and Ultra), never for nothing there; then 0.5 and the floor.
// A rung that changes nothing for this scene (no occlusion asked for, no
// shadows, a ratio already at the floor) is left out, so each step is felt.
// With `steady` (a device that keeps its sharpness, lib/device's holdsSharp:
// High and Ultra) no rung lowers the ratio: the ladder sheds in lib/shed's
// order (occlusion, the multisampling, bloom), the shadows last since this
// ladder can only turn them off, and at its last rung the scene loses frames
// at the sharpness it started with. A rung here turns a thing off where
// lib/shed's row would halve it: a lighter step for each is owed.
//
// The watchdog. The first `warm` ms of frames are not judged (shaders
// compile, the scene loads in: one slow window there cost a scene its
// sharpness for the visit). Then a window of `window` frames or two
// seconds, whichever comes first, its `trim` slowest left out (a hitch is a
// hitch, not a pace), is judged by its mean: `slow` ms or over steps one
// rung down; under `room` ms counts as clean, and after `wait` ms of clean
// windows it climbs back one. A step down within `settle` ms of a climb
// means the climb was too much: the next one waits twice as long, never
// more than `longest` (lib/three/pace's way, so it settles rather than
// see-saws). A frame over a second is a pause, a tab in the background: the
// window is begun again. At the last rung and still slow it says 'floor',
// once a window, for the scene's own `onSlow`.
//
// stageRungs({ full, occlusion, bloom, shadows, samples, smaa, floor, steady }) → [{ name, ratio, occlusion, bloom, shadows, samples, smaa }]
// createLadder({ rungs, warm, window, slow, room, trim, wait, longest, settle }) →
//   { frame(ms) → 'down' | 'up' | 'floor' | null, level, rung, wait, mean (the last window's), hold(level) }
// `hold(level)` puts it at that rung at least, and it never climbs above it
// (a scene, or a soft stage, that asks for less).

import { shedOrder } from '../shed.js';

export const RATIO_FLOOR = 0.75;

// The ratio at a sharpness rung: `k` of the start, never under the floor
// (nor, where the start is under the floor, under the start).
export const rungRatio = (full, k, floor = RATIO_FLOOR) => Math.max(Math.min(full, floor), full * k);

const KEYS = ['ratio', 'occlusion', 'bloom', 'shadows', 'samples', 'smaa'];

export function stageRungs({ full = 1, occlusion = false, bloom = true, shadows = false, samples = 0, smaa = false, floor = RATIO_FLOOR, steady = false } = {}) {
  let at = { name: 'full', ratio: full, occlusion: !!occlusion, bloom: !!bloom, shadows: !!shadows, samples, smaa: !!smaa && samples === 0 };
  const out = [at];
  const step = (name, change) => {
    const next = { ...at, ...change, name };
    next.ratio = steady ? full : Math.min(at.ratio, next.ratio);
    if (KEYS.every((k) => next[k] === at[k])) return;
    out.push(next);
    at = next;
  };
  if (steady) {
    // (lib/shed's rows this ladder has, in its order; then the shadows)
    const change = { occlusion: { occlusion: false }, bloom: { bloom: false }, msaa: { samples: 0, smaa: !!smaa } };
    for (const r of shedOrder(change)) step(r.key === 'msaa' ? 'smaa' : r.key, change[r.key]);
    step('shadows', { shadows: false });
    return out;
  }
  step('occlusion', { occlusion: false });
  step('bloom', { bloom: false });
  step('ratio', { ratio: rungRatio(full, 0.85, floor) });
  step('shadows', { shadows: false });
  step('softer', { ratio: rungRatio(full, 0.7, floor) });
  step('smaa', { samples: 0, smaa: !!smaa });
  step('soft', { ratio: rungRatio(full, 0.5, floor) });
  step('low', { ratio: Math.min(full, floor) });
  return out;
}

// The next climb's wait after a climb that was too much: twice, never past `longest`.
export const nextWait = (wait, longest) => Math.min(wait * 2, longest);

export function createLadder({ rungs, warm = 3000, window = 120, span = 2000, slow = 24, room = 18, trim = 3, wait = 4000, longest = 60000, settle = 6000 }) {
  const last = rungs.length - 1;
  let level = 0;
  let floor = 0; // the sharpest it may climb to (hold)
  let warmed = 0;
  let hold = wait;
  let clean = 0; // ms of clean windows since the last change
  let sinceUp = Infinity; // ms since the last climb
  const times = [];
  let sum = 0;
  let mean = 0; // the last window's

  const judge = () => {
    const kept = times.length > trim * 4 ? [...times].sort((a, b) => a - b).slice(0, times.length - trim) : times;
    mean = kept.reduce((a, b) => a + b, 0) / kept.length;
    const ms = sum;
    times.length = 0;
    sum = 0;
    if (mean >= slow) {
      clean = 0;
      if (level >= last) return 'floor';
      if (sinceUp <= settle) hold = nextWait(hold, longest);
      level += 1;
      return 'down';
    }
    if (mean < room) {
      clean += ms;
      if (level > floor && clean >= hold) {
        level -= 1;
        clean = 0;
        sinceUp = 0;
        return 'up';
      }
      return null;
    }
    clean = 0;
    return null;
  };

  return {
    get level() {
      return level;
    },
    get rung() {
      return rungs[level];
    },
    get wait() {
      return hold;
    },
    get mean() {
      return mean;
    },
    hold(l) {
      floor = Math.max(floor, Math.min(last, l | 0));
      level = Math.max(level, floor);
    },
    frame(ms) {
      if (!(ms > 0)) return null;
      if (ms > 1000) {
        // a pause: nothing to judge, and the window begun again
        times.length = 0;
        sum = 0;
        return null;
      }
      const t = Math.min(ms, 250);
      if (warmed < warm) {
        warmed += t;
        return null;
      }
      sinceUp += t;
      times.push(t);
      sum += t;
      if (times.length < window && sum < span) return null;
      return judge();
    },
  };
}
