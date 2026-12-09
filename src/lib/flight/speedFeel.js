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
// The boost's look is the owner's pick of the six tried (2026-12-09): no
// streaks; the Edge rush (the post pours the picture's edges back toward
// where the ship is going), the Engine burn (the engines roar: the ship
// surges away from the camera as the boost lights, and the camera rumbles
// while it burns) and the Starlight shift (the sky's light bunched ahead,
// bluer there and redder round the rim, as at a share of light's speed).
//
// Pure: no three.js. The scenes draw it: lib/three/speedFx.js (super
// speed's lines), the post's rush, aberration and grain, the lens, the chase
// camera and the sky (lib/three/starlight.js).
//
// levelsAt({ speed, cruise, boost, top }) → { rush, warp }, unease
// createSpeedFeel() → { step(input) → look, look, reset(), atLeast(rush) }
//   input: { speed, cruise, boost, top, pressing (the boost held with the
//     throttle on), dt, reduced }
//   look (one object, the same each frame):
//     rush, warp   the eased levels
//     blur         the post's rush, 0…1 (and its aberration's and grain's)
//     fov          degrees the lens widens by (the scene adds its kick)
//     lines        { stretch, speed }: super speed's streaks
//     beta         the Starlight shift: the share of light's speed the
//                  sky's light is bent ahead for (0 at cruise)
//     surge        how far the ship pulls from the chase camera (the
//                  scene's CHASE.surge): nothing as the boost lights, all of
//                  it a fifth of a second on, then dying away
//     rumble       how hard the camera rumbles while the boost burns (a
//                  trauma, as the scene's shake takes it): more as it lights
//     boosting     the boost held with the throttle on, and moving (as the
//                  scenes' own `boosting` always was)
//     lit, into, out   this frame's moments: the boost lighting (said under
//                  reduced motion too, for the scene's sound and crew), into
//                  super speed, dropping out of it
//     flash, kick, jolt   what this frame's moment asks of the scene's bloom
//                  flare, the lens's kick and the shake (0: nothing)
// feltBy(look, st) → st: those taken into a scene's own { flare, kick,
//   shake } (the shake the rumble's or the moment's jolt), the larger of each
//   (a hit or a crash may be asking more), and its { streak, surge,
//   boosting }: the boost's level, its surge and whether it's held

export const FEEL = {
  // how quickly each level eases toward where the speed is: a share a second
  // (an exponential ease), up and down; slower down, so slowing shows
  rise: { rush: 4, warp: 2.5 },
  fall: { rush: 2, warp: 1.6 },
  // into super speed once the eased warp is past `into`; out once the speed
  // itself is back under `out` of it (while the eased level still shows it),
  // and in again only once the look has let go to `out` too
  into: 0.35,
  out: 0.15,
  // the drop-out's lurch: the lens pulled in by `dip` degrees at most, over 1/brake s
  brake: 1.2,
  // the lens, at the full of each level: wide enough that the boost is felt in
  // the picture's edges and the ship needn't shrink away from the camera to say
  // it (less than the 11.5 it was with the streaks: the bent sky widens it too)
  fov: { rush: 8, warp: 6, dip: 4 },
  // the post's rush at the full of each: the boost alone 0.6, all of it at the top
  blur: { rush: 0.6, warp: 0.4 },
  // a moment's flare of the bloom (times its strength), kick of the lens and
  // shake (the boost lighting is the engines' ignition: the brightest)
  flash: { lit: 2.2, into: 1.3, out: 1.25 },
  kick: { lit: 1, into: 0.5 },
  jolt: { out: 0.3 },
  // the lines' at the full of super speed
  lines: { stretch: 0.28, speed: 90 },
  // the Starlight shift's share of light's speed at the full of each level,
  // never past `most` (past it, the whole sky is a point ahead)
  beta: { rush: 0.5, warp: 0.25, most: 0.75 },
  // the surge's dying away (a share a second), and the rumble: the boost's
  // own, and more as it lights (with the surge). A trauma, and the shake goes
  // with its square: the boost's own a hum at the chase's distance (at 0.12 it
  // didn't show), its lighting a kick under a crash's 0.9
  surge: 3.5,
  rumble: { rush: 0.25, surge: 0.3 },
};

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function levelsAt({ speed = 0, cruise = 1, boost = 2, top = boost * 2 } = {}) {
  const v = Math.max(0, speed);
  const rush = clamp01((v - cruise) / Math.max(1e-6, boost - cruise));
  const warp = v > boost && top > boost ? clamp01(Math.log(v / boost) / Math.log(top / boost)) : 0;
  return { rush, warp };
}

export function feltBy(look, st) {
  const shake = Math.max(look.jolt, look.rumble ?? 0);
  if (look.flash > st.flare) st.flare = look.flash;
  if (look.kick > st.kick) st.kick = look.kick;
  if (shake > st.shake) st.shake = shake;
  st.streak = look.rush;
  st.surge = look.surge ?? 0;
  st.boosting = look.boosting;
  return st;
}

// (an exponential ease toward `to`, at `up` a second rising and `down` falling)
const ease = (from, to, up, down, dt) => from + (to - from) * (1 - Math.exp(-(to > from ? up : down) * dt));

export function createSpeedFeel() {
  const look = { rush: 0, warp: 0, blur: 0, fov: 0, lines: { stretch: 0, speed: 0 }, beta: 0, surge: 0, rumble: 0, boosting: false, lit: false, into: false, out: false, flash: 0, kick: 0, jolt: 0 };
  let pressed = false; // (the boost lit and held)
  let inside = false; // (gone into super speed, not yet dropped out)
  let armed = true; // (and able to go in again: only once the look's let go of the last time)
  let brake = 0; // the drop-out's lurch, 1 as it starts, gone at 0
  let surge = 0; // the boost's surge, 1 as it lights and dying away (the look's swells from nothing: 4s(1 − s))

  const draw = (reduced) => {
    const { rush, warp } = look;
    const still = reduced ? 0 : 1;
    // the lurch: in and back out again over its time
    const dip = brake > 0 ? FEEL.fov.dip * Math.sin(Math.PI * (1 - brake)) : 0;
    look.fov = still * (FEEL.fov.rush * rush ** 1.4 + FEEL.fov.warp * warp ** 1.5 - dip);
    look.blur = still * clamp01(FEEL.blur.rush * rush + FEEL.blur.warp * warp);
    look.beta = still * Math.min(FEEL.beta.most, FEEL.beta.rush * rush + FEEL.beta.warp * warp);
    look.surge = still * 4 * surge * (1 - surge);
    look.rumble = still * rush * (FEEL.rumble.rush + FEEL.rumble.surge * surge);
    look.lines.stretch = still * FEEL.lines.stretch * warp ** 1.5;
    look.lines.speed = still * FEEL.lines.speed * warp;
    return look;
  };

  return {
    look,
    step({ speed = 0, cruise = 1, boost = 2, top = boost * 2, pressing = false, dt = 0, reduced = false } = {}) {
      const want = levelsAt({ speed, cruise, boost, top });
      const step = Math.max(0, Math.min(dt, 0.1));
      look.rush = ease(look.rush, want.rush, FEEL.rise.rush, FEEL.fall.rush, step);
      look.warp = ease(look.warp, want.warp, FEEL.rise.warp, FEEL.fall.warp, step);
      if (look.rush < 1e-4 && want.rush === 0) look.rush = 0;
      if (look.warp < 1e-4 && want.warp === 0) look.warp = 0;
      // the moments
      look.boosting = pressing && speed > cruise * 0.7;
      look.lit = look.boosting && !pressed;
      pressed = look.boosting;
      surge = look.lit ? 1 : surge * Math.exp(-FEEL.surge * step);
      if (!armed && look.warp < FEEL.out) armed = true;
      look.into = armed && !inside && look.warp > FEEL.into;
      look.out = inside && want.warp < FEEL.out;
      if (look.into) {
        inside = true;
        armed = false;
      }
      if (look.out) {
        inside = false;
        brake = 1;
      } else if (brake > 0) brake = Math.max(0, brake - FEEL.brake * step);
      const moved = !reduced;
      look.flash = moved ? Math.max(look.lit ? FEEL.flash.lit : 0, look.into ? FEEL.flash.into : 0, look.out ? FEEL.flash.out : 0) : 0;
      look.kick = moved ? Math.max(look.lit ? FEEL.kick.lit : 0, look.into ? FEEL.kick.into : 0) : 0;
      look.jolt = moved && look.out ? FEEL.jolt.out : 0;
      if (reduced) {
        // (under reduced motion the levels go at once, as they always did)
        look.rush = 0;
        look.warp = 0;
        brake = 0;
        surge = 0;
      }
      return draw(reduced);
    },
    // the levels held at least so high (the galaxy's dive holds the boost's look)
    atLeast(rush) {
      look.rush = Math.max(look.rush, clamp01(rush));
      draw(false);
    },
    reset() {
      look.rush = 0;
      look.warp = 0;
      pressed = false;
      look.boosting = false;
      inside = false;
      armed = true;
      brake = 0;
      surge = 0;
      look.lit = look.into = look.out = false;
      look.flash = look.kick = look.jolt = 0;
      draw(false);
    },
  };
}
