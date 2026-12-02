// The arrival's giant: one supergiant placed by hand in the core of the
// shared universe, the backdrop a first visit arrives to (lane 4c), and the
// line of sight to it from home, which the core's lists and appended
// systems keep clear; main's lattice, kept whole there, keeps off neither
// the giant nor its sight (below). Pure (no three.js).
//
// Why one, and why in the core: every new pilot starts in the Core, at the
// home system's edge facing the stations (the neighbourhoods design), and
// spec C holds a sector to one gargantuan at most. The core never holds a
// generated one, so lane 4a keeps its list for this one row (ARRIVAL_MAX,
// read from ARRIVAL_GARGANTUANS in the shared universe's core alone).
//
// Why there: past 20,000 from home (lane 4a's GARGANTUAN.home), whole inside
// the core's cube, and past its mesh's reach (scene/giants.js's giantK: built
// only within 1.2 × GIANT.near of its edge) from the whole home system. So
// every core pose and every park sees it as the far layer's discs, at its
// true size on the sky, and none builds its mesh.
//
// Why the sight: the giant is the frame's backdrop, and anything generated
// between a park and it would stand on its disc. The home keep-out (8,000)
// holds the rest; from just inside it, a chain of spheres along the line to
// the giant's middle, each as wide as the giant's disc seen from home plus
// `widen` and `pad`, which the lists keep off (space.js's fullSector, its
// `clearings`), a comet by its path, and the appended systems as below.
//
// Why main's lattice doesn't: it was made before the giant came, and live
// links name its slots, so the shared core keeps it whole (space.js's
// latticeKeeps). 21 of its things stand in the sight, none drawn on the
// disc from a park (each that stands on it is further off than the far
// layer draws a thing: arrival/parks.test.js), and four in the giant's
// solid part, E:0,0:w2644, w2645, w2665 and w3045, the second and the
// last in its body (gargantuans.test.js). A link or a trip to one parks
// beside the giant (universe/places/park.js). A core that isn't main's,
// given the giant and its sight, keeps its lattice off both.
//
// Why the appended systems keep off them less the pad: the core's systems
// are darted from one rng, so a dart turned away moves every system after
// it, and a shared link to one would open another. The pad turned one away;
// the cone itself (the disc plus `widen`) turns none away and still keeps
// every system off the disc. So the core's systems, and the stations and
// lists that follow them, are where they were before the giant came.
//
// ARRIVAL_GIANT: lane 4a's giant form, frozen: { kind: 'giant', gargantuan: true, name: 'Tempest',
//   at, size, body, axis, light, colors: [amber bands, a red storm], seed }
// ARRIVAL_SIGHT = { from, widen, pad }: the first sphere `from` × HOME_KEEP out; the cone's
//   half-angle the giant's own (asin(size / D)) plus `widen` (radians); `pad` added to every radius
// arrivalClearings() → [{ id: 'arrival:sight', at, r, bare }], made once and frozen: from home ([0, 0, 0],
//   the sun's middle) towards the giant, the sphere `s` out of radius s × tan(θ) + pad (bare: s × tan(θ),
//   without the pad), the next half that radius further, while s is short of the giant's middle

import { hexOf } from './catalogue';
import { HOME_KEEP } from './keepOuts';
import { UNIVERSE, hash64 } from './seed';
import { tint } from '../../universe/shared/space';

const unit = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]);
  return Object.freeze(v.map((x) => x / l));
};

export const ARRIVAL_GIANT = Object.freeze({
  kind: 'giant',
  gargantuan: true,
  name: 'Tempest',
  // (53,965 from home, west of it and a little below the disc; 500 to spare inside the core's cube)
  at: Object.freeze([-50000, -3500, -20000]),
  size: 5500, // (101.8 planets across)
  body: 5500,
  axis: unit([0.2, 1, 0.15]),
  light: unit([0.798, 0.301, -0.522]),
  colors: Object.freeze([hexOf(tint('sun', 0.1)), hexOf(tint('shot', 0.3))]),
  seed: hash64(UNIVERSE, 'arrival'),
});

export const ARRIVAL_SIGHT = Object.freeze({ from: 0.8, widen: 0.01745, pad: 600 });

const SIGHT = (() => {
  const { at, size } = ARRIVAL_GIANT;
  const D = Math.hypot(at[0], at[1], at[2]);
  const u = at.map((v) => v / D);
  const tan = Math.tan(Math.asin(size / D) + ARRIVAL_SIGHT.widen);
  const out = [];
  for (let s = ARRIVAL_SIGHT.from * HOME_KEEP; s < D; ) {
    const bare = s * tan;
    const r = bare + ARRIVAL_SIGHT.pad;
    out.push(Object.freeze({ id: 'arrival:sight', at: Object.freeze(u.map((v) => v * s)), r, bare }));
    s += r / 2;
  }
  return Object.freeze(out);
})();

export const arrivalClearings = () => SIGHT;
