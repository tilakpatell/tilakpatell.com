// The sparks off a ship skidding on a bay's deck, or clipping its doors on
// the way out (bayEntry.js's touch and scrapeAt), as plain numbers: tested
// in Node, drawn by bayFx.js as line segments. Pure (no React, DOM or
// three.js).
//
// The scene's own hits (crash.js) are a laser's and a crash's: a flash, a
// fireball, plates of hull, each at least a third of a map unit across,
// where a ship is under a third. Thrown under a skidding ship every
// sixteenth of a second they read as a row of explosions, and they stood
// where they were thrown while the bay went on round the sun under them.
// These are a grinder's: thin streaks off the point of contact, thrown the
// way the ship is going and up, fanned a little, falling back to the deck
// and skipping off it, a quarter to half a second each, sized by the ship,
// in the bay's own frame (shift carries them on with it).
//
//   SKID = { life, carry, fan, up, fall, skip, slide, blur, tail, most }: a spark's seconds [least, most]; the
//     share of the ship's speed it leaves with [least, most]; how fast it is fanned sideways and thrown up, in
//     ship sizes a second [least, most] each; how fast it falls (sizes a second²); what it keeps off the deck
//     (skip, of its speed into it; slide, of its speed along it); the seconds of flight its streak is; its
//     tail's light against its head's; and the most a spark is thrown at, in sizes a second
//   skidCount(speed, dt, k) → how many a skid throws in dt seconds: more the faster it goes (k: how hard, 0 … 1)
//   createSkidSparks(n, { rand }) → { emit({ at, dir, speed, size, count, floor }), step(dt) → live, shift(d),
//     clear(), live(), positions, colours }
//     at: the point of contact [x, y, z]; dir: the way the ship goes (a unit vector); speed: map units a second;
//     size: the ship's radius, map units; floor: the deck's height (a spark falls back to it; none: at's own)
//     positions, colours: Float32Array(n × 6), a head and a tail a spark (a dead one: both at its last place, dark)

export const SKID = Object.freeze({
  life: Object.freeze([0.22, 0.55]),
  carry: Object.freeze([0.2, 0.75]),
  fan: Object.freeze([0, 5]),
  up: Object.freeze([2, 9]),
  fall: 34,
  skip: 0.35,
  slide: 0.6,
  blur: 1 / 26,
  tail: 0.2,
  most: 40,
});
// (sparks a second at a walking pace, and at a crash's)
const RATE = Object.freeze({ slow: 40, fast: 150, at: 10 });

export function skidCount(speed, dt, k = 1) {
  const v = Math.min(1, Math.abs(speed || 0) / RATE.at);
  return Math.max(0, Math.round((RATE.slow + (RATE.fast - RATE.slow) * v) * Math.max(0, Math.min(1, k)) * Math.max(0, dt)));
}

export function createSkidSparks(n = 96, { rand = Math.random } = {}) {
  const positions = new Float32Array(n * 6);
  const colours = new Float32Array(n * 6);
  const sparks = Array.from({ length: n }, () => ({ p: [0, 0, 0], v: [0, 0, 0], age: 0, max: 0, heat: 0, floor: 0, fall: 0 }));
  let next = 0;
  let alive = 0;
  const between = ([a, b]) => a + rand() * (b - a);

  const emit = ({ at, dir, speed = 0, size = 0.15, count = 1, floor = at[1] }) => {
    const l = Math.hypot(dir[0], dir[2]) || 1;
    const side = [-dir[2] / l, 0, dir[0] / l]; // (across the way it goes, level)
    for (let i = 0; i < count; i++) {
      const sp = sparks[next];
      next = (next + 1) % n;
      const go = Math.min(SKID.most * size, Math.abs(speed) * between(SKID.carry));
      const fan = between(SKID.fan) * size * (rand() < 0.5 ? -1 : 1);
      sp.p = [at[0], at[1], at[2]];
      sp.v = [dir[0] * go + side[0] * fan, dir[1] * go + between(SKID.up) * size, dir[2] * go + side[2] * fan];
      sp.age = 0;
      sp.max = between(SKID.life);
      sp.heat = 0.6 + rand() * 0.8;
      sp.floor = floor;
      sp.fall = SKID.fall * size;
    }
  };

  const step = (dt) => {
    alive = 0;
    for (let i = 0; i < n; i++) {
      const sp = sparks[i];
      const o = i * 6;
      if (!(sp.age < sp.max)) {
        for (let j = 0; j < 6; j++) colours[o + j] = 0;
        continue;
      }
      sp.age += dt;
      const k = Math.max(0, 1 - sp.age / sp.max);
      if (k > 0) alive++;
      sp.v[1] -= sp.fall * dt;
      for (let j = 0; j < 3; j++) sp.p[j] += sp.v[j] * dt;
      // (back onto the deck: off it again, most of its speed into it lost and some of it along it)
      if (sp.p[1] < sp.floor && sp.v[1] < 0) {
        sp.p[1] = sp.floor;
        sp.v = [sp.v[0] * SKID.slide, -sp.v[1] * SKID.skip, sp.v[2] * SKID.slide];
      }
      for (let j = 0; j < 3; j++) {
        positions[o + j] = sp.p[j];
        positions[o + 3 + j] = sp.p[j] - sp.v[j] * SKID.blur;
      }
      // (white hot as it is thrown, through orange to a red ember: its head, and its tail dimmer)
      const h = k * k * sp.heat;
      const rgb = [5 * h, 2.6 * h * k, 0.8 * h * k * k];
      for (let j = 0; j < 3; j++) {
        colours[o + j] = rgb[j];
        colours[o + 3 + j] = rgb[j] * SKID.tail;
      }
    }
    return alive;
  };

  return {
    emit,
    step,
    shift(d) {
      for (const sp of sparks) {
        if (!(sp.age < sp.max)) continue;
        for (let j = 0; j < 3; j++) sp.p[j] += d[j];
        sp.floor += d[1];
      }
    },
    clear() {
      for (const sp of sparks) sp.max = 0;
      colours.fill(0);
      alive = 0;
    },
    live: () => alive,
    positions,
    colours,
  };
}
