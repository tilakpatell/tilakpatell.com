// How fast feels, wherever a ship flies: the galaxy's systems and the
// universe map read their speed into the picture here, so a boost, super
// speed and the drop back out look the same on both. Each map hands in its
// own drive (its cruise, its boost and the most super speed reaches there),
// so the same share of either map's drive is the same picture.
//
// Two levels: `rush`, the boost (the cruise to the boost: what the scenes'
// `streak` always was), and `warp`, super speed past it (the boost to the
// top, by the log of the speed, so each doubling counts alike on a map
// whose top is 360 and one whose top is 900). The streak alone stopped at
// the boost, so the pulse drive and super speed looked no different from
// it, and dropping out of them showed nothing until the boost let go and
// everything went at once. Both levels ease (quicker taking hold than
// letting go, so a slow-down reads as one), and three moments mark the
// way: the boost lighting, going into super speed and dropping out of it,
// which pulls the lens in a moment past where it settles, as a ship
// lurches dropping out of a jump.
//
// Every part of it sets off from still and settles onto where it's going
// (the owner, 2026-12-09, asked for the speeding up and the slowing down to
// be smoother). A level is two eases one after the other, so it comes in
// and lets go on an S where one ease alone set off at its whole rate the
// frame the speed turned; a moment's flare, the lens's swell (the scene's
// kick was 2° in a frame) and the surge come and go on one curve, `bump`,
// still at both ends; and the chase camera reads the speed eased the same
// way (`pace`), not the ship's, which turns a corner as the boost lights,
// and again as it gets there.
//
// The boost's look is the owner's pick of the six tried (2026-12-09): no
// streaks; the Edge rush (the post pours the picture's edges back toward
// where the ship is going) and the Engine burn (the engines roar: the ship
// surges away from the camera as the boost lights, and the camera rumbles
// while it burns). The sky stays as it is: the Starlight shift, picked with
// them, bent and tinted it, and the owner took it out the same day (“it
// changes the background color and the objects move in the sky”).
//
// Pure: no three.js. The scenes draw it: lib/three/speedFx.js (super
// speed's lines), the post's rush, aberration and grain, the lens and the
// chase camera.
//
// levelsAt({ speed, cruise, boost, top }) → { rush, warp }, unease
// createSpeedFeel() → { step(input) → look, look, reset(), atLeast(rush) }
//   input: { speed, along (the chase camera's: the speed, if not given),
//     cruise, boost, top, pressing (the boost held with the throttle on), dt,
//     reduced }
//   look (one object, the same each frame):
//     rush, warp   the eased levels
//     pace         the speed the chase camera reads (`along`: the ship's own
//                  along its nose, where `speed` is its drift's too), eased as
//                  a level is and held to FEEL.pace.most boosts; taken as it
//                  is under reduced motion and on the first step after a reset
//     blur         the post's rush, 0…1 (and its aberration's and grain's)
//     fov          degrees the lens widens by, with each moment's swell
//     lines        { stretch, speed }: super speed's streaks
//     surge        how far the ship pulls from the chase camera (the
//                  scene's CHASE.surge): `bump`'s, from still as the boost
//                  lights, all of it a quarter of a second on, then dying away
//     rumble       how hard the camera rumbles while the boost burns (a
//                  trauma, as the scene's shake takes it): more as it surges
//     boosting     the boost held with the throttle on, and moving (as the
//                  scenes' own `boosting` always was)
//     lit, into, out   this frame's moments: the boost lighting (said under
//                  reduced motion too, for the scene's sound and crew), into
//                  super speed, dropping out of it
//     flash, jolt  what the moments ask of the scene's bloom flare and its
//                  shake this frame, swelling and dying away (0: nothing)
// bump(s) → 0…1: a moment's curve, `s` 1 as it starts and dying away
// feltBy(look, st) → st: those taken into a scene's own { flare, shake }
//   (the shake the rumble's or the moment's jolt), the larger of each (a hit
//   or a crash may be asking more), and its { streak, surge, boosting }: the
//   boost's level, its surge and whether it's held

// The owner, 2026-12-15: “the boost animation and bloom and photorealism is so bad”. Retuned toward a camera on
// a real ship: a slower S in and a longer one out (the burn builds over about half a second and
// lets go over a second: rise 5, fall 2.8), a sharper lens punch as it lights (swell 2.6°, the lens 9° held) and less of the post's
// smear (blur 0.35: the dust streaming past says the speed, not a blur over the frame); the bloom's flare at
// ignition 1.3 times, not 2.2, so a boost lights the engines and doesn't wash the frame in a halo; the rumble a
// hum (0.18) with the surge's kick on top. Till then rise 7, fall 3.5, lens 8 and swell 2, blur 0.6, flash 2.2.
export const FEEL = {
  // how quickly each level eases toward where the speed is: a share a second,
  // up and down; slower down, so slowing shows. Each is two exponential eases
  // one after the other (`follow`), each a little under twice as quick as
  // the one ease it was (4 and 2.5 up, 2 and 1.6 down), so it gets as far in
  // about the time it did, from still
  rise: { rush: 5, warp: 4 },
  fall: { rush: 2.8, warp: 2.4 },
  // into super speed once the eased warp is past `into`; out once the speed
  // itself is back under `out` of it (while the eased level still shows it),
  // and in again only once the look has let go to `out` too
  into: 0.35,
  out: 0.15,
  // the drop-out's lurch: the lens pulled in by `dip` degrees at most, over
  // 1/brake s, in and back out on sin² (still at both ends: sin set off at its
  // fastest), and the moment's flash and jolt with it
  brake: 1.2,
  // the lens, at the full of each level: wide enough that the boost is felt in
  // the picture's edges and the ship needn't shrink away from the camera to say
  // it (less than the 11.5 it was with the streaks: the edges rush now, and the
  // sky is not to swim)
  fov: { rush: 9, warp: 6, dip: 4 },
  // the post's rush at the full of each: the boost alone 0.6, all of it at the top
  blur: { rush: 0.35, warp: 0.3 },
  // a moment's flare of the bloom (times its strength), swell of the lens
  // (degrees) and shake (the boost lighting is the engines' ignition: the
  // brightest), at their most a quarter of a second in (`bump`). The swell
  // was the scene's kick (4k(1 − k/2)°: 2 as a boost lit, 1.5 into super
  // speed, there in a frame)
  flash: { lit: 1.3, into: 1.15, out: 1.1 },
  swell: { lit: 2.6, into: 1.5 },
  jolt: { out: 0.3 },
  // the lines' at the full of super speed
  lines: { stretch: 0.28, speed: 90 },
  // the surge's dying away (a share a second: its `bump` at its most ln 2 /
  // 2.5, 0.28 s, in; 3.5 had it there in 0.2 s, setting off at once), and the
  // rumble: the boost's own, and more as it surges. A trauma, and the shake
  // goes with its square: the boost's own a hum at the chase's distance (at
  // 0.12 it didn't show), its surge under a crash's 0.9. The moment going
  // into super speed dies away at the same rate
  surge: 2.5,
  rumble: { rush: 0.18, surge: 0.32 },
  // the speed the chase camera reads, eased as a level is (`rate` both ways),
  // and held to `most` boosts, as far as either map's chase reads (the
  // universe's 1.5, the galaxy's 30 of its 12), so dropping out of super
  // speed it isn't still coming down from 900
  pace: { rate: 6, most: 2.5 },
};

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function levelsAt({ speed = 0, cruise = 1, boost = 2, top = boost * 2 } = {}) {
  const v = Math.max(0, speed);
  const rush = clamp01((v - cruise) / Math.max(1e-6, boost - cruise));
  const warp = v > boost && top > boost ? clamp01(Math.log(v / boost) / Math.log(top / boost)) : 0;
  return { rush, warp };
}

// a moment's curve: (4s(1 − s))², `s` 1 as it starts and dying away. Nothing
// at the start and still there, all of it at s = ½, and gone again, still
// (4s(1 − s)) alone set off at its fastest: proofs/Proofs/Boost.lean
export const bump = (s) => {
  const b = 4 * s * (1 - s);
  return b * b;
};

export function feltBy(look, st) {
  const shake = Math.max(look.jolt, look.rumble ?? 0);
  if (look.flash > st.flare) st.flare = look.flash;
  if (shake > st.shake) st.shake = shake;
  st.streak = look.rush;
  st.surge = look.surge ?? 0;
  st.boosting = look.boosting;
  return st;
}

// (an exponential ease toward `to`, at `up` a second rising and `down` falling)
const ease = (from, to, up, down, dt) => from + (to - from) * (1 - Math.exp(-(to > from ? up : down) * dt));
// (two, one after the other: `m` eases toward `to` and the level `v` toward
// `m`, so from still it sets off with no speed and settles onto it, an S)
const follow = (lv, to, up, down, dt) => {
  lv.m = ease(lv.m, to, up, down, dt);
  lv.v = ease(lv.v, lv.m, up, down, dt);
  return lv.v;
};
const hold = (lv, v) => {
  lv.m = v;
  lv.v = v;
  return v;
};
// (a moment's flare of the bloom: `peak` times its strength at the curve's
// most, and nothing asked once it's under a thousandth of it)
const flareOf = (peak, k) => (k > 1e-3 ? 1 + (peak - 1) * k : 0);

export function createSpeedFeel() {
  const look = { rush: 0, warp: 0, pace: 0, blur: 0, fov: 0, lines: { stretch: 0, speed: 0 }, surge: 0, rumble: 0, boosting: false, lit: false, into: false, out: false, flash: 0, jolt: 0 };
  // the levels and the pace, each two eases (`follow`)
  const rushL = { m: 0, v: 0 };
  const warpL = { m: 0, v: 0 };
  const paceL = { m: 0, v: 0 };
  let fresh = true; // (the pace taken as it is on the next step: a new feel, or one reset)
  let pressed = false; // (the boost lit and held)
  let inside = false; // (gone into super speed, not yet dropped out)
  let armed = true; // (and able to go in again: only once the look's let go of the last time)
  let brake = 0; // the drop-out's lurch, 1 as it starts, gone at 0
  let surge = 0; // the boost's surge, 1 as it lights and dying away (the look's is its `bump`)
  let lift = 0; // going into super speed, the same

  const draw = (reduced) => {
    const { rush, warp } = look;
    const still = reduced ? 0 : 1;
    // the lurch: in and back out again over its time, from still and back to it
    const lurch = brake > 0 ? Math.sin(Math.PI * (1 - brake)) ** 2 : 0;
    const lit = bump(surge);
    const into = bump(lift);
    look.fov = still * (FEEL.fov.rush * rush ** 1.4 + FEEL.fov.warp * warp ** 1.5 - FEEL.fov.dip * lurch + FEEL.swell.lit * lit + FEEL.swell.into * into);
    look.blur = still * clamp01(FEEL.blur.rush * rush + FEEL.blur.warp * warp);
    look.surge = still * lit;
    look.rumble = still * rush * (FEEL.rumble.rush + FEEL.rumble.surge * lit);
    look.flash = still * Math.max(flareOf(FEEL.flash.lit, lit), flareOf(FEEL.flash.into, into), flareOf(FEEL.flash.out, lurch));
    look.jolt = still * FEEL.jolt.out * lurch;
    look.lines.stretch = still * FEEL.lines.stretch * warp ** 1.5;
    look.lines.speed = still * FEEL.lines.speed * warp;
    return look;
  };

  return {
    look,
    step({ speed = 0, along = speed, cruise = 1, boost = 2, top = boost * 2, pressing = false, dt = 0, reduced = false } = {}) {
      const want = levelsAt({ speed, cruise, boost, top });
      const step = Math.max(0, Math.min(dt, 0.1));
      look.rush = follow(rushL, want.rush, FEEL.rise.rush, FEEL.fall.rush, step);
      look.warp = follow(warpL, want.warp, FEEL.rise.warp, FEEL.fall.warp, step);
      if (Math.max(rushL.m, rushL.v) < 1e-4 && want.rush === 0) look.rush = hold(rushL, 0);
      if (Math.max(warpL.m, warpL.v) < 1e-4 && want.warp === 0) look.warp = hold(warpL, 0);
      const pace = Math.min(Math.abs(along), boost * FEEL.pace.most);
      look.pace = fresh || reduced ? hold(paceL, pace) : follow(paceL, pace, FEEL.pace.rate, FEEL.pace.rate, step);
      fresh = false;
      // the moments
      look.boosting = pressing && speed > cruise * 0.7;
      look.lit = look.boosting && !pressed;
      pressed = look.boosting;
      const fade = Math.exp(-FEEL.surge * step);
      // (gone once its curve is under a hundred-thousandth: bump(0.001))
      surge = look.lit ? 1 : surge * fade > 1e-3 ? surge * fade : 0;
      lift = lift * fade > 1e-3 ? lift * fade : 0;
      if (!armed && look.warp < FEEL.out) armed = true;
      look.into = armed && !inside && look.warp > FEEL.into;
      look.out = inside && want.warp < FEEL.out;
      if (look.into) {
        inside = true;
        armed = false;
        lift = 1;
      }
      if (look.out) {
        inside = false;
        brake = 1;
      } else if (brake > 0) brake = Math.max(0, brake - FEEL.brake * step);
      if (reduced) {
        // (under reduced motion the levels go at once, as they always did)
        look.rush = hold(rushL, 0);
        look.warp = hold(warpL, 0);
        brake = 0;
        surge = 0;
        lift = 0;
      }
      return draw(reduced);
    },
    // the levels held at least so high (the galaxy's dive holds the boost's look)
    atLeast(rush) {
      const r = clamp01(rush);
      rushL.m = Math.max(rushL.m, r);
      look.rush = rushL.v = Math.max(rushL.v, r);
      draw(false);
    },
    reset() {
      look.rush = hold(rushL, 0);
      look.warp = hold(warpL, 0);
      fresh = true;
      pressed = false;
      look.boosting = false;
      inside = false;
      armed = true;
      brake = 0;
      surge = 0;
      lift = 0;
      look.lit = look.into = look.out = false;
      draw(false);
    },
  };
}
