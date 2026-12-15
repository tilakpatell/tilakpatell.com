// Speed feedback shared by the universe, its pockets, the galaxy and the Curve.
// Travel (including drift) drives the sound, optional edge blur and the short
// lines at super speed. Only forward or reverse speed moves the chase camera,
// over a small range. Pressing a key never moves the lens or flashes the scene.
//
// `rush` runs from cruise to boost. Above boost each doubling counts alike on
// either drive, with `warp` reaching one at that map’s top speed. Both follow
// speed in and out so the picture settles promptly when the pilot brakes.
export const FEEL = {
  rate: 7,
  pace: { rate: 6 },
  blur: { rush: 0.1, warp: 0.12 },
  lines: { stretch: 0.15, speed: 48 },
};

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function levelsAt({ speed = 0, cruise = 1, boost = 2, top = boost * 2 } = {}) {
  const v = Math.max(0, speed);
  const rush = clamp01((v - cruise) / Math.max(1e-6, boost - cruise));
  const warp = v > boost && top > boost ? clamp01(Math.log(v / boost) / Math.log(top / boost)) : 0;
  return { rush, warp };
}

// Leave the scene’s flare and shake to impacts.
export function feltBy(look, st) {
  st.streak = look.rush;
  st.boosting = look.boosting;
  return st;
}

const hold = (lv, v) => {
  lv.m = v;
  lv.v = v;
  return v;
};

// Two exponential eases in series start from rest (Boost.lean’s follow_within
// and follow_sets_off_still). Snap a spent tail to zero to let the scene idle.
const follow = (lv, to, k) => {
  lv.m += (to - lv.m) * k;
  lv.v += (lv.m - lv.v) * k;
  return !to && Math.max(lv.m, lv.v) < 1e-4 ? hold(lv, 0) : lv.v;
};

export function createSpeedFeel() {
  const look = { cruise: undefined, boost: undefined, rush: 0, warp: 0, pace: 0, blur: 0, lines: { stretch: 0, speed: 0 }, boosting: false, lit: false };
  const rushL = { m: 0, v: 0 };
  const warpL = { m: 0, v: 0 };
  const paceL = { m: 0, v: 0 };
  let fresh = true;

  const draw = () => {
    const { rush, warp } = look;
    look.blur = FEEL.blur.rush * rush + FEEL.blur.warp * warp;
    look.lines.stretch = FEEL.lines.stretch * warp ** 1.5;
    look.lines.speed = FEEL.lines.speed * warp;
    return look;
  };

  return {
    look,
    step({ speed = 0, along = speed, cruise = 1, boost = 2, top = boost * 2, pressing = false, dt = 0, reduced = false } = {}) {
      look.cruise = cruise;
      look.boost = boost;
      // Ignition is still an event for the engine and crew, even with reduced motion.
      const boosting = pressing && speed > cruise * 0.7;
      look.lit = boosting && !look.boosting;
      look.boosting = boosting;
      if (reduced) {
        look.rush = hold(rushL, 0);
        look.warp = hold(warpL, 0);
        look.pace = hold(paceL, 0);
      } else {
        const want = levelsAt({ speed, cruise, boost, top });
        const step = Math.max(0, Math.min(dt, 0.1));
        const k = 1 - Math.exp(-FEEL.rate * step);
        look.rush = follow(rushL, want.rush, k);
        look.warp = follow(warpL, want.warp, k);
        // Ease a share of this hull's boost. A pickup or different engine
        // setting can change that speed mid-flight without moving the camera in a single frame.
        const pace = clamp01(Math.abs(along) / Math.max(boost, 1e-6));
        look.pace = boost * (fresh ? hold(paceL, pace) : follow(paceL, pace, 1 - Math.exp(-FEEL.pace.rate * step)));
      }
      fresh = false;
      return draw();
    },
    // The galaxy’s dive holds the boost level.
    atLeast(rush) {
      const r = clamp01(rush);
      rushL.m = Math.max(rushL.m, r);
      look.rush = rushL.v = Math.max(rushL.v, r);
      draw();
    },
    reset() {
      look.rush = hold(rushL, 0);
      look.warp = hold(warpL, 0);
      look.pace = hold(paceL, 0);
      look.cruise = look.boost = undefined;
      fresh = true;
      look.lit = look.boosting = false;
      draw();
    },
  };
}
