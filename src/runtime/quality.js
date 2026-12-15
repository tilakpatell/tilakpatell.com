// One quality level for the runtime: the device's tier and its budget
// (lib/device), the pace that softens the picture when frames come late
// (lib/three/pace), and a floor under it: when the pace has been at its
// last step for `floorAfter` ms of frames and the frames are still late
// there (the pace's `stuck`), the level goes one past the steps, once, so a
// module can shed its own effects (what a scene's `onSlow` meant). Each
// world starts afresh (the runtime calls reset() and hold() as it starts it):
// back at the sharpest, and its first few seconds of frames let go by
// unjudged (`hold(ms)`, from the first frame after it), since an arrival's
// hitches (models arriving, shaders linking, the page's HUD going up) say
// nothing of how the world will run. The pixel ratio to draw at is
// the screen's own (`dpr`), or the budget's least where that's more
// (`minRatio`: a 1× screen draws at 1.25 on the high tier, 1.5 with a
// strong card, as lib/device's pixelRatio has it for every renderer),
// never past the budget's most, under a module's cap where it has one
// (`ratioUnder`), × scale; the runtime sets it on the renderer, and
// nothing else does. The visitor's sharpness (the settings panel,
// lib/device's `sharpness()`) scales the screen's ratio instead, still
// under the budget's: a sharpness they picked is taken as given, so the
// least applies only to the one picked for them; a quality level picked
// while a world is up swaps the budget (`retune`); one Auto came to hold
// while a world was up is taken before the next world is made (`follow()`,
// the runtime's build: the world that is up keeps the budget it was made with).
//
// The budget row is the level's (lib/device's detail: an ultra desktop
// starts on the ultra row, more samples and a bigger shadow map), the tier
// still the tier.
//
// createQuality({ tier, detail, pace, floorAfter, dpr, minRatio, sharp }) → { tier, detail,
//   budget, level, scale, ratio, ratioUnder(cap, { unscaled, screen, ultra4k, viewport }), on(fn) → undo,
//   frame(now) → the new level or null, reset(), hold(ms), retune(level),
//   setSharpness(k), setLevel(step), tune(pace), follow() }
// (`tune`: the pace's own settings for the world that follows, a module's
// `pace` (lib/three/pace's tune: a frame time to hold, and climbing back),
// or null for the ones it was made with)
// (`setLevel`: a calibrated step of the pace, held as its ceiling:
// lib/three/calibrate)
//
// headroomAt(level, { tier }) → { scale, shed } (fidelity lane U):
// what a lit post chain (lib/three/light/post.js's `headroom`) draws at a
// pace level, for a module that softens through its own chain. On Low and
// Mid the first steps lower the internal resolution (RESOLUTION_STEPS,
// upscaled back to the screen by FSR1 or TAAU) before any pass is shed;
// past the last resolution step each level sheds one more of post.js's SHED
// groups. A level that keeps its sharpness (lib/device's holdsSharp: High
// and Ultra) has one step, the screen's own (HELD_STEPS), at any size of
// drawing buffer, so every level past 0 there sheds a pass and none draws
// under the screen: lane U's start under a 4K buffer (0.77 on Ultra, 0.67
// on High) went with the owner's rule of 2026-12-14
// (docs/decisions/2026-12-14-high-and-ultra-draw-every-pixel.md).
//
// The source (GPU-first lane N2): on a `'nodes'` world drawn on WebGPU
// with lane G1's GPU clock (lib/three/gpuTime: `{ frame(), last, median,
// p95, available }`), `source: 'gpu'` steps the level by the chip's own
// time through dynres.js (Unreal's controller) instead of the pace's frame
// times; the canvas's scale stays 1 (the output size never changes) and
// `internal` is the chain's scale. With no clock, or one that says it is
// not available, it is the pace, silently (`source` reads 'cpu'); and so it
// is on a level that keeps its sharpness, which has no scale for the
// controller to move. The
// runtime sets it as it starts each world (`setSource(source, { gpuTime,
// fps, tier })`: 'gpu', 'cpu' for a node world on the pace, 'classic' for the
// classic renderer), and with each level the internal scale the mip bias
// every game material samples at follows (lib/three/mipBias: log2(scale) −
// 1 under the screen, −0.5 at native under TRAA, which webgpu.js reports
// as it builds a chain; 0 on the classic renderer). `fps: 30` (a visitor
// who pins 30) budgets the controller 33.3 ms.

import { BUDGETS, device, holdsSharp, rowOf, sharpness } from '../lib/device';
import { setMipState } from '../lib/three/mipBias';
import { STEPS, createPace } from '../lib/three/pace';
import { ultra4kRatio, ultraRatio } from '../lib/resolution';
import { handheld } from '../lib/handheld';
import { createDynres, dynresFor } from './dynres';

// the internal resolutions the pace steps down through before shedding passes
export const RESOLUTION_STEPS = [1, 0.77, 0.67, 0.5];
// the one step of a level that keeps its sharpness: the screen's own
export const HELD_STEPS = [1];

// (the steps of a level, sharpest first: what headroomAt's levels index, and
// the GPU clock's controller with them, so a level is one scale. `tier` is
// the quality level, or the device's tier, whose 'high' is High and Ultra)
export function stepsAt({ tier = null } = {}) {
  return holdsSharp({ detail: tier }) ? HELD_STEPS : RESOLUTION_STEPS;
}

export function headroomAt(level = 0, { tier = null } = {}) {
  const steps = stepsAt({ tier });
  const l = Math.max(0, Math.floor(level));
  if (l < steps.length) return { scale: steps[l], shed: 0 };
  return { scale: steps.at(-1), shed: l - steps.length + 1 };
}

// the tier a quality level is drawn on (lib/device's rows: ultra is the
// high tier with a strong card)
const tierOf = (level) => (level === 'ultra' || !BUDGETS[level] ? 'high' : level);

export function createQuality({ tier, detail, pace = createPace(), floorAfter = 2500, dpr = Infinity, minRatio = null, sharp = sharpness(), source: asked = 'cpu', gpuTime = null, fps = null, follow: level_ = null, size = null, chip = null } = {}) {
  // (a tier given alone is its own level: the tests, a forced tier; a
  // level given alone, or the device's, is its own tier, ultra being the
  // high tier: a laptop Auto holds at Low is drawn on the low tier)
  detail ??= tier ?? device().detail;
  tier ??= tierOf(detail);
  // (the level's row as this device draws it, lib/device's rowOf: Low on a software renderer has no multisampling)
  let budget = rowOf(detail) ?? rowOf(tier) ?? BUDGETS.high;
  let k = sharp;
  // the screen's ratio, or the budget row's least where that's more (its
  // own row's unless given); a sharpness the visitor set scales the
  // screen's alone
  // (Ultra's least and most are Astra's rule where that is more than the
  // row's: lib/resolution, from the window's size, `size()` → { w, h } in
  // CSS pixels, and the card's name, `chip()`. Without a size it is the row's)
  const ultra = () => {
    const s = size?.() ?? null;
    return ultraRatio({ w: s?.w, h: s?.h, dpr, renderer: chip?.() ?? '', row: budget });
  };
  const phone = handheld();
  const onUltra = () => detail === 'ultra' && minRatio == null && Number.isFinite(dpr);
  const most = () => (onUltra() ? Math.max(budget.ratio, ultra()) : budget.ratio);
  const least = () => minRatio ?? (onUltra() ? ultra() : (budget.minRatio ?? 0));
  const screen = () => (k === 1 ? Math.max(dpr, least()) : dpr * k);
  const sharpest = (cap) => Math.min(cap ?? Infinity, most(), screen());
  // (the pace's own steps: the runtime's softest is 0.67, lib/three/pace's RUNTIME_STEPS)
  const steps = pace.steps ?? STEPS;
  const last = steps.length - 1;
  const listeners = new Set();
  let level = 0;
  let scale = 1;
  let atLastSince = null; // when the pace reached its last step
  let floored = false;
  let holdFor = 0; // ms of frames to let go by unjudged (hold)
  let heldTill = null; // till when: from the first frame after the hold was asked for
  let seenAt = 0; // the last frame's time (a hold's end against another's)
  // the GPU clock's controller (lane N2), made for the world that asks for it
  let clock = null;
  let dyn = null;
  let picture = 'cpu'; // 'gpu' | 'cpu' | 'classic', as asked
  // (a level that keeps its sharpness has no scale to move: the pace judges)
  const held = () => holdsSharp({ detail });
  const onGpu = () => Boolean(dyn && clock?.available && !held());
  const internal = () => (onGpu() ? dyn.scale : headroomAt(level, { tier: detail }).scale);
  const bias = () => setMipState({ scale: internal(), classic: picture === 'classic' });
  let seen = null; // the clock's last reading fed to the controller
  const setSource = (want = 'cpu', { gpuTime: g = null, fps: f = null, tier: t = null } = {}) => {
    picture = want;
    clock = want === 'gpu' ? g : null;
    seen = null;
    // (`tier`: lane G1's renderer tier, T0…T2, when the runtime has one; else
    // the device's. The steps are headroomAt's, so a level is the same scale
    // to the controller and to the world's chain)
    dyn = clock?.available && !held() ? createDynres({ ...dynresFor({ tier: t ?? tier, fps: f }), steps: stepsAt({ tier: detail }) }) : null;
    bias();
  };
  const tell = (l) => {
    for (const fn of listeners) fn(l);
    bias();
  };
  setSource(asked, { gpuTime, fps });
  const retune = (level) => {
    budget = rowOf(level) ?? BUDGETS.high;
    // (the level stepsAt reads, and whether it keeps its sharpness; and the
    // tier a world built from here reads for its chain, its cut and its boot)
    detail = level;
    tier = tierOf(level);
  };
  return {
    get tier() {
      return tier;
    },
    get budget() {
      return budget;
    },
    // (the quality level its budget is: the one made with, or the last retuned to)
    // (a level with no row of its own reads as its tier: the flight asks this for Ultra's longer view)
    get detail() {
      return BUDGETS[detail] ? detail : tier;
    },
    get level() {
      return level;
    },
    get scale() {
      return scale;
    },
    get ratio() {
      return sharpest() * scale;
    },
    get source() {
      return onGpu() ? 'gpu' : 'cpu';
    },
    // (nothing left to lower: the GPU controller at its floor, or the pace
    // at its last step: runtime/cadence.js's createCadence reads it)
    get floored() {
      return onGpu() ? Boolean(dyn.floored) : floored || level >= last;
    },
    // (the post chain's internal scale: the controller's on the GPU clock, else headroomAt's)
    get internal() {
      return internal();
    },
    setSource,
    // (`unscaled`: the level's ratio without the pace's scale, for a module
    // that softens through its own post chain and keeps its canvas as it is;
    // `screen`: the screen's own pixels under the caps, neither the least nor
    // the visitor's sharpness, for one that draws those inside its passes and
    // so wants no canvas bigger than the screen, module.js's `canvas: 'screen'`)
    ratioUnder(cap = Infinity, { unscaled = false, screen: own = false, ultra4k = false, viewport = null } = {}) {
      const r = own ? Math.min(budget.ratio, dpr) : sharpest();
      // On Ultra the map's output and its internal passes both need the
      // target. Its render resolution control still scales the passes only.
      const target = ultra4k && onUltra() && (own || k >= 1) && !phone
        ? ultra4kRatio(viewport ?? size?.()) : 0;
      return Math.min(cap ?? Infinity, Math.max(r, target)) * (unscaled ? 1 : scale);
    },
    retune,
    setSharpness(next) {
      k = Number.isFinite(next) ? Math.min(2, Math.max(0.5, next)) : 1;
    },
    on(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    frame(now) {
      seenAt = now;
      if (holdFor) {
        heldTill ??= now + holdFor;
        // (none of it goes to the pace: its first frame after this starts its count)
        if (now < heldTill) return null;
        holdFor = 0;
        heldTill = null;
      }
      if (onGpu()) {
        clock.frame();
        // (G1's clock resolves one frame at a time and `last` stays until the
        // next lands: a reading is fed once, or one late frame would panic it)
        const ms = clock.last === seen ? null : clock.last;
        seen = clock.last;
        if (dyn.frame(ms) === null || dyn.level === level) return null;
        level = dyn.level;
        tell(level);
        return level;
      }
      const changed = pace.frame(now);
      if (changed !== null && !floored) {
        scale = held() ? 1 : pace.scale;
        if (pace.level !== level) {
          level = pace.level;
          atLastSince = level === last ? now : null;
          tell(level);
          return level;
        }
      } else if (floored) {
        scale = held() ? 1 : steps[last];
      }
      // (only with frames still late at the last step: it used to floor on
      // the clock alone, even once frames there had caught up)
      if (!floored && level === last) {
        if (atLastSince === null) atLastSince = now;
        else if (now - atLastSince >= floorAfter && pace.stuck > 0) {
          floored = true;
          level = steps.length;
          tell(level);
          return level;
        }
      }
      return null;
    },
    setLevel(l) {
      // (the GPU clock measures the chip itself: a calibrated step is the pace's)
      if (onGpu()) return;
      pace.set?.(l);
      level = pace.level ?? l;
      scale = held() ? 1 : (pace.scale ?? steps[level]);
      atLastSince = null;
      tell(level);
    },
    // (the device's level now, asked as the runtime is about to make a world:
    // one Auto came to hold while a world was up, lib/device's holdMeasured,
    // is the next world's, never the budget of the one that was built before it)
    follow() {
      const now = level_?.();
      if (BUDGETS[now] && now !== detail) retune(now);
    },
    reset() {
      pace.reset();
      dyn?.reset();
      level = 0;
      scale = 1;
      atLastSince = null;
      floored = false;
      bias();
    },
    hold(ms) {
      // (a hold asked for while a longer one is going keeps the longer: a
      // frame under a cover over the page asks for a short one, which never
      // cuts a new world's warm-up short)
      if (holdFor && (heldTill === null ? holdFor >= ms : heldTill >= seenAt + ms)) return;
      holdFor = ms;
      heldTill = null;
    },
    tune(opts) {
      pace.tune?.(opts ?? null);
    },
  };
}
