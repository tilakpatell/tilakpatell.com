// A round planet's land, by its character: eight recipes of FastNoiseLite's
// 3D noise (./fnl.js) of a direction on the unit sphere, so the ground has no
// seam and wraps. A low "shape" noise of the direction alone splits land
// from sea (or, on a dry world, from its basins) at the quantile the planet
// asks for; a layer of its own, sampled in metres on the sphere, makes each
// kind land of its kind: a range of mountains its valleys drain (continents,
// archipelago, ridges), a gorge with benches and side canyons, mesas with
// cliffs and talus, a dune sea blown one way, craters of three sizes, or a
// country of scarps and terraces (plateaus).
//
// A layer answers more than a height: its marks, `rock` (a cliff, a wall, a
// bare crest) and `sed` (a floor that silts), which the ground's paint lays
// over the biomes' tint (./biomeTint.js's paintOf), so a cliff is rock on a
// leaf and from orbit whatever the mesh's slope there says.
//
// Pure: runs in Node and in a worker.
//
//   CHARACTERS → the eight kinds
//   TERRAIN[kind] → { shape, sea: [lo, hi], peaks: [lo, hi] (m), lift (m) }
//   FIB_512 → 512 Fibonacci-sphere directions
//   ROLL[kind] → the share of the field's rolling hills the kind keeps
//   MARK_WIDTH[kind] → metres; markFade(kind, grain) → 0…1, how much of a mark a sampler `grain` metres coarse keeps
//   groundOf({ kind, sea, peaks, wet, scale }, seed, radius) → (dir) → { h: metres, land: 0…1, rock: 0…1, sed: 0…1 }
//     (scale: how much wider the kind's shapes stand than its own metres say, 1 when left out)
//     (wet: a world with water drops its sea floor steeply; dry, its basins as gently as it lifts)

import { cells3For, noise3For } from './fnl.js';
import { seeded } from '../../seeded.js';
import { TERRAIN } from '../../space/worldTables.js';

export const CHARACTERS = ['continents', 'archipelago', 'canyons', 'mesas', 'dunes', 'craters', 'ridges', 'plateaus'];

// (the characters' ranges moved to lib/space/worldTables.js, which the universe's looks read too)
export { TERRAIN };

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
export const FIB_512 = Array.from({ length: 512 }, (_, i) => {
  const y = 1 - ((i + 0.5) / 512) * 2;
  const s = Math.sqrt(1 - y * y);
  return [Math.cos(GOLDEN * i) * s, y, Math.sin(GOLDEN * i) * s];
});

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// a noise of a point in metres, read 0…1
const unitNoise = (seed, opts) => {
  const n = noise3For(seed, opts);
  return (x, y, z) => n(x, y, z) * 0.5 + 0.5;
};

const sat = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// how much of the rolling hills (./sphereField.js's) each kind keeps: a dune sea, a mesa's
// floor and a cratered plain are their own shapes, and 60 m of hills over them is all one reads
export const ROLL = { continents: 0.7, archipelago: 0.6, canyons: 0.25, mesas: 0.2, dunes: 0.12, craters: 0.3, ridges: 0.6, plateaus: 0.3 };

// How wide each kind's marks lie, in metres: a mesa's cliff is a few tens of metres of rock,
// a range's bare crest a few hundred. A sampler coarser than that (a far leaf's vertices, an
// orbit map's texels) would catch a cliff at one point in four and paint the miss beside it
// bare, a speckle; markFade says how much of a mark such a sampler keeps: all of it down to
// the mark's width, none from four widths up.
export const MARK_WIDTH = { continents: 380, archipelago: 220, canyons: 110, mesas: 70, dunes: 70, craters: 180, ridges: 260, plateaus: 60 };
export const markFade = (kind, grain) => {
  const w = MARK_WIDTH[kind] ?? 100;
  return grain <= w ? 1 : sat((w / grain - 0.25) / 0.75);
};

// A valley's cross-section by a noise's value: 0 along the noise's zero line (the valley's
// floor, `flat` wide), 1 from `w` out. A noise's zero lines are closed curves that never
// end, so a valley cut along one runs on until it meets lower ground; half a V and half a
// U, the walls steep at the floor and easing into the shoulder.
const valley = (v, w, flat = 0) => {
  const t = sat((Math.abs(v) - flat) / (w - flat));
  return 0.5 * (t + t * t * (3 - 2 * t));
};
// (a side valley's: rounder, no crease along its floor)
const hollow = (v, w) => {
  const t = sat(Math.abs(v) / w);
  return t * t * (3 - 2 * t);
};

// A crater's profile by the distance to its cell's point over its radius: a bowl with a
// floor, its wall rising to a sharp rim at 1, the ejecta falling away outside; continuous
// at the rim, so the rim is a crest. `peak` (0…1) stands a central peak on a big one's floor.
const RIM = 0.32;
const bowl = (u, peak = 0) => {
  if (u >= 1) return RIM * Math.exp(-(u - 1) / 0.24);
  const wall = (1 + RIM) * u ** 2.6 - 1;
  return Math.max(-0.8, wall) + peak * 0.3 * Math.exp(-((u / 0.16) ** 2));
};
// (the wall's share of a crater: its rock, from the floor's edge to just past the rim)
const wallOf = (u) => smoothstep(0.55, 0.85, u) * (1 - smoothstep(1.0, 1.25, u));

// A range of mountains, `amount` metres tall where it stands. Its body is a ridged noise,
// crests with spurs between; through it run the through valleys, cut along a noise's zero
// lines down to FLOOR of the range's height, so a valley's floor falls only as the range
// itself does, toward its edge and the sea: it drains. Side valleys off a finer noise
// notch the flanks by a share of the flank's own height, so each falls to the valley it
// meets; gullies off a third score what is left.
const FLOOR = 0.07;
function rangeOf(seed, scale) {
  const push = scale * 0.2;
  const warp = [1, 2, 3].map((k) => noise3For(seed + k, { frequency: 1 / (scale * 2.6), octaves: 1 }));
  const v1 = noise3For(seed + 4, { frequency: 1 / (scale * 2.3), octaves: 2 });
  const v2 = noise3For(seed + 5, { frequency: 1 / (scale * 0.8), octaves: 2 });
  const v3 = noise3For(seed + 6, { frequency: 1 / (scale * 0.21), octaves: 1 });
  const crest = unitNoise(seed, { frequency: 1 / scale, octaves: 4, gain: 0.4, fractal: 'ridged' });
  return (x, y, z, amount, out) => {
    if (!(amount > 0)) return 0;
    const ax = x + warp[0](x, y, z) * push, ay = y + warp[1](x, y, z) * push, az = z + warp[2](x, y, z) * push;
    const k1 = valley(v1(ax, ay, az), 0.3, 0.012);
    const k2 = hollow(v2(ax, ay, az), 0.36);
    const k3 = hollow(v3(x, y, z), 0.5);
    const c = crest(ax, ay, az);
    const body = (0.22 + 0.9 * c) * (1 - 0.3 * (1 - k2)) * (1 - 0.08 * (1 - k3));
    // (bare rock on the crests and the upper flanks of what stands tall; the through valleys' floors silt)
    out.rock = sat((c - 0.5) * 2.6) * k1 * sat(amount / 260);
    out.sed = (1 - smoothstep(0, 0.4, k1)) * sat(amount / 150);
    return amount * (FLOOR + k1 * (body - FLOOR));
  };
}

// each kind's layer: (x, y, z in metres, land 0…1, shape, s0, range 0…1 (where the ranges
// gather), out) → metres, and into `out` its marks: `rock` (0…1: a cliff, a wall, a bare
// crest, wherever the land is rock whatever the mesh's slope there) and `sed` (0…1: a
// floor that silts: a valley's, a crater's, a canyon's wash, the pan between dunes)
const LAYERS = {
  continents(seed, peaks) {
    const range = rangeOf(seed, 2600);
    return (x, y, z, land, shape, s0, gather, out) => range(x, y, z, peaks * land * land * (0.2 + 0.8 * gather), out);
  },
  archipelago(seed, peaks) {
    const range = rangeOf(seed, 1400);
    return (x, y, z, land, shape, s0, gather, out) => range(x, y, z, peaks * land * land * (0.3 + 0.7 * gather), out);
  },
  // a tableland cut by a gorge along a noise's line: rim, two benches and a wash, the walls
  // rock; side canyons off a finer noise, only near the gorge they run into
  canyons(seed, peaks) {
    const f = unitNoise(seed, { frequency: 1 / 5200, octaves: 2 });
    const g = unitNoise(seed + 1, { frequency: 1 / 1700, octaves: 2 });
    const edge = noise3For(seed + 2, { frequency: 1 / 300, octaves: 2 });
    const down = (a, b, c) => 1 - smoothstep(a, b, c);
    const bump = (s) => 4 * s * (1 - s);
    return (x, y, z, land, shape, s0, gather, out) => {
      if (!(land > 0)) return 0;
      const e = edge(x, y, z);
      const c = Math.abs(2 * f(x, y, z) - 1) + 0.016 * e;
      const s1 = down(0.078, 0.104, c), s2 = down(0.044, 0.064, c), s3 = down(0.014, 0.032, c);
      let depth = 0.42 * s1 + 0.3 * s2 + 0.28 * s3;
      let wall = Math.max(bump(s1), bump(s2), bump(s3));
      const near = down(0.14, 0.36, c);
      if (near > 0) {
        const c2 = Math.abs(2 * g(x, y, z) - 1) + 0.024 * e;
        const t1 = down(0.056, 0.084, c2), t2 = down(0.016, 0.038, c2);
        const side = near * (0.4 * t1 + 0.3 * t2);
        if (side > depth) {
          depth = side;
          wall = Math.max(bump(t1), bump(t2)) * near;
        }
      }
      out.rock = wall * land;
      out.sed = smoothstep(0.9, 1, depth) * land;
      return land * peaks * (0.5 - depth);
    };
  },
  // mesas: a talus apron, a cliff, a cap, and on the widest a second tier; their outline
  // ragged by a fine noise, so alcoves cut in and buttes stand off; dry washes on the floor
  mesas(seed, peaks) {
    const f = unitNoise(seed, { frequency: 1 / 1800, octaves: 4 });
    const edge = noise3For(seed + 1, { frequency: 1 / 240, octaves: 2 });
    const wash = noise3For(seed + 2, { frequency: 1 / 800, octaves: 2 });
    const bump = (s) => 4 * s * (1 - s);
    return (x, y, z, land, shape, s0, gather, out) => {
      if (!(land > 0)) return 0;
      const m = f(x, y, z) + 0.12 * (gather - 0.5) + 0.014 * edge(x, y, z);
      const apron = smoothstep(0.485, 0.556, m);
      const cliff = smoothstep(0.553, 0.565, m);
      const tier = smoothstep(0.632, 0.643, m);
      const floor = 1 - smoothstep(0.4, 0.5, m);
      const cut = floor > 0 ? floor * (1 - valley(wash(x, y, z), 0.07)) : 0;
      out.rock = Math.max(bump(cliff), bump(tier)) * land;
      out.sed = cut * land;
      return land * (peaks * (0.24 * apron * apron + 0.76 * cliff + 0.45 * tier) - 5 * cut);
    };
  },
  // a dune sea: crests across the wind (circles round the wind's axis, bent by a noise so
  // they wander, fork and end), each a long windward back, a short slip face and a flat pan
  // before the next, with smaller dunes riding the backs; ergs gather where a low noise
  // says, bare pans between
  dunes(seed, peaks, radius) {
    const rnd = seeded(seed);
    const a = [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1];
    const al = Math.hypot(a[0], a[1], a[2]) || 1;
    const [ax, ay, az] = [a[0] / al, a[1] / al, a[2] / al];
    const L = 90 + 7 * peaks;
    const bend = noise3For(seed + 1, { frequency: 1 / (L * 4.5), octaves: 2 });
    const tall = unitNoise(seed + 2, { frequency: 1 / (L * 2.2), octaves: 2 });
    const erg = unitNoise(seed + 3, { frequency: 1 / 5200, octaves: 2 });
    // the back's rise over 0.1…0.8 of a wavelength, the slip face over the rest
    const profile = (t) => {
      if (t < 0.1) return 0;
      if (t < 0.8) {
        const r = (t - 0.1) / 0.7;
        return r * r * (1.9 - 0.9 * r);
      }
      const r = (1 - t) / 0.2;
      return r * (0.35 + 0.65 * r * (2 - r));
    };
    return (x, y, z, land, shape, s0, gather, out) => {
      if (!(land > 0)) return 0;
      const d = (x * ax + y * ay + z * az) / radius;
      // (no crests round the axis's own poles, where the circles close to a point)
      const pole = 1 - smoothstep(0.93, 0.985, Math.abs(d));
      const sea = 0.12 + 0.88 * smoothstep(0.32, 0.6, erg(x, y, z));
      const b = bend(x, y, z);
      const along = (radius * Math.asin(Math.max(-1, Math.min(1, d)))) / L;
      const p1 = along + 1.3 * b;
      const big = profile(p1 - Math.floor(p1));
      const p2 = along * 4.3 + 2.1 * b;
      const small = profile(p2 - Math.floor(p2));
      const size = (0.3 + 0.7 * tall(x, y, z)) * sea * pole * land;
      out.rock = 0;
      out.sed = (1 - sat(big * 4)) * sea * pole * land;
      return peaks * size * (big + 0.1 * small * (0.4 + 0.6 * big));
    };
  },
  // three sizes of crater: the great basins with a central peak, craters a few hundred
  // metres across and pits among them, the small ones in fields where a low noise says
  craters(seed, peaks) {
    const big = cells3For(seed, { frequency: 1 / 3500 });
    const mid = cells3For(seed + 1, { frequency: 1 / 1100 });
    const small = cells3For(seed + 2, { frequency: 1 / 300 });
    const fields = unitNoise(seed + 3, { frequency: 1 / 2400, octaves: 2 });
    return (x, y, z, land, shape, s0, gather, out) => {
      if (!(land > 0)) return 0;
      const ub = big(x, y, z) / 0.52, um = mid(x, y, z) / 0.5, us = small(x, y, z) / 0.48;
      const fl = fields(x, y, z);
      const km = 0.4 * (0.35 + 0.65 * smoothstep(0.3, 0.55, fl)), ks = 0.15 * smoothstep(0.42, 0.62, fl);
      out.rock = Math.max(wallOf(ub), wallOf(um) * (km / 0.4), wallOf(us) * (ks / 0.15)) * land;
      out.sed = (1 - smoothstep(0.3, 0.5, ub)) * land;
      return land * peaks * (0.9 * bowl(ub, 1) + km * bowl(um) + ks * bowl(us));
    };
  },
  ridges(seed, peaks) {
    const range = rangeOf(seed, 1600);
    return (x, y, z, land, shape, s0, gather, out) => range(x, y, z, land * peaks * (0.15 + 0.85 * gather), out);
  },
  // the planet's own three great steps, and on each a country of terraces: scarps a third
  // of a step high along a noise's contours, their edges ragged, their treads leaning a little
  plateaus(seed, peaks) {
    const f = unitNoise(seed, { frequency: 1 / 2200, octaves: 3 });
    const edge = noise3For(seed + 1, { frequency: 1 / 280, octaves: 2 });
    const bump = (s) => 4 * s * (1 - s);
    return (x, y, z, land, shape, s0, gather, out) => {
      let h = 0, rock = 0;
      for (let k = 1; k <= 3; k++) {
        const s = smoothstep(s0 + 0.12 * k, s0 + 0.12 * k + 0.03, shape);
        h += s;
        rock = Math.max(rock, bump(s));
      }
      const t = f(x, y, z) * 6 + 0.06 * edge(x, y, z);
      const fr = t - Math.floor(t);
      // (a scarp, the scree under it and the tread's lean make one step between them)
      const scree = smoothstep(0.3, 0.46, fr), scarp = smoothstep(0.45, 0.5, fr), lean = smoothstep(0.5, 1, fr);
      out.rock = Math.max(rock, bump(scarp));
      out.sed = 0;
      return peaks * (h + 0.3 * (Math.floor(t) + 0.16 * scree * scree + 0.74 * scarp + 0.1 * lean));
    };
  },
};

// the shape's value at the asked quantile over the sphere: the measured sea share is the asked one
function thresholdOf(shape, sea) {
  const v = FIB_512.map(([x, y, z]) => shape(x, y, z)).sort((a, b) => a - b);
  if (sea <= 0) return v[0] - 1e-6;
  return v[Math.min(511, Math.floor(sea * 512))];
}

// (the lowest a layer may dig: the land is held to −190 m)
const DEEPEST = -186;

export function groundOf({ kind, sea, peaks, wet = false, scale = 1 }, seed, radius) {
  const t = TERRAIN[kind];
  const shape = noise3For(seed, { frequency: t.shape, octaves: 5 });
  const s0 = thresholdOf(shape, sea);
  // (the layer is read on a sphere `scale` times smaller, so its shapes stand `scale` times wider)
  const k = scale > 0 ? scale : 1;
  const r = radius / k;
  const layer = LAYERS[kind](seed + 17, peaks, r);
  // where the mountains gather: a few ranges a planet, so they read as regions from orbit
  const ranges = noise3For(seed + 29, { frequency: 2.6, octaves: 3 });
  const under = wet ? 420 : t.lift;
  const marks = { rock: 0, sed: 0 };
  return ([x, y, z]) => {
    const s = shape(x, y, z);
    const land = smoothstep(s0, s0 + 0.12, s);
    const lift = (s - s0) * (s >= s0 ? t.lift : under);
    const range = smoothstep(0.38, 0.62, ranges(x, y, z) * 0.5 + 0.5);
    marks.rock = 0;
    marks.sed = 0;
    const h = lift + layer(x * r, y * r, z * r, land, s, s0, range, marks);
    return { h: h < DEEPEST && !wet ? DEEPEST - 4 * Math.tanh((DEEPEST - h) / 4) : h, land, rock: marks.rock, sed: marks.sed };
  };
}
