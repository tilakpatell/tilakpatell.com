// The weather's moving cells, from nothing but a world's address and the
// clock: thunderstorms, regional dust storms and blizzards, eruption plumes.
// Every client that asks about the same place at the same second gets the
// same cells, with no state kept and nothing sent (the spec:
// docs/research/2026-12-15-weather-model.md, "Same sky for everyone").
//
// A kind of cell lives on a jittered 3-D lattice laid over the sphere. Time is
// cut into epochs; each epoch re-deals the lattice (a new offset, new births),
// and two lattices half an epoch apart overlap so births never all start at
// once. A cell is born inside its epoch, lives `life` seconds and drifts with
// the steering wind from its epoch's start, so it is found by searching round
// the point the wind has carried back. Within an epoch (at most days) the
// wind's shear across a cell is too small to tear the lattice.
//
//   seedOf(address) → a 32-bit seed (FNV-1a) for a world's address
//   hash(seed, ...ints) → a 32-bit hash; unit(h) → [0, 1)
//   east/north frame: frame(n) → { east, north } unit vectors at a unit direction
//   steering(world, n, speed) → { east, north } m/s, the bands' wind (trades, westerlies, polar easterlies)
//   KINDS → the cell kinds: scale, lifetime, epoch, core size
//   cellsNear(world, n, t, kind, chance, steer) → the live cells round n, nearest first

const { floor, sin, cos, asin, exp, min, max, abs, hypot } = Math;
const TAU = 2 * Math.PI;

export function seedOf(address) {
  let h = 2166136261;
  const s = String(address ?? '');
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function hash(seed, a = 0, b = 0, c = 0, d = 0) {
  let h = seed >>> 0;
  for (const v of [a, b, c, d]) {
    h = Math.imul(h ^ (v | 0), 0x27d4eb2d);
    h ^= h >>> 15;
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;
  }
  return h >>> 0;
}
export const unit = (h) => h / 4294967296;

const norm = (v) => {
  const l = hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// Astra's own frame (src/astra/meteorology.js): east = (−z, 0, x), north = east × n.
export function frame(n) {
  let east = [-n[2], 0, n[0]];
  if (hypot(east[0], east[2]) < 1e-9) east = [0, 0, 1];
  east = norm(east);
  const north = norm([
    east[1] * n[2] - east[2] * n[1],
    east[2] * n[0] - east[0] * n[2],
    east[0] * n[1] - east[1] * n[0],
  ]);
  return { east, north };
}

// Move a unit direction by metres east and north on a sphere of radius R m.
export function advect(n, east, north, R) {
  const f = frame(n);
  const s = 1 / R;
  return norm([
    n[0] + (f.east[0] * east + f.north[0] * north) * s,
    n[1] + (f.east[1] * east + f.north[1] * north) * s,
    n[2] + (f.east[2] * east + f.north[2] * north) * s,
  ]);
}

// Metres east and north from `from` to `to`, along the tangent plane at `from`.
export function offset(from, to, R) {
  const f = frame(from);
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const arc = 2 * asin(min(1, hypot(d[0], d[1], d[2]) / 2)) * R;
  const e = dot(d, f.east),
    nn = dot(d, f.north);
  const l = hypot(e, nn) || 1;
  return { east: (e / l) * arc, north: (nn / l) * arc, distance: arc };
}

// The surface steering bands of a rotating world: easterly trades below 30°,
// westerlies to 60° with the jet near 45°, polar easterlies beyond, as the
// three-cell circulation has them (Hadley, Ferrel and polar cells; e.g.
// Wallace and Hobbs, Atmospheric Science, 2nd ed., ch. 7). u ∝ −cos 3φ
// gives all three with zeros at 30° and 60°. A spin the other way turns them
// round. A slow meander of ±25 % in the meridional wind moves cells off the
// parallels. A tidally locked world's flow runs from the substellar point
// outward instead (src/astra/climate.js), kept zonal here as its jet.
export function steering(world, n, speed, t = 0, seed = 0) {
  const lat = asin(max(-1, min(1, n[1])));
  const spin = (world?.spin ?? 1) < 0 ? -1 : 1;
  const u = -cos(3 * lat) * speed * spin;
  const v = 0.25 * speed * sin(TAU * (t / 259200 + unit(hash(seed, 9)))) * cos(lat);
  return { east: u, north: v };
}

// Scales from observation: an ordinary thunderstorm's core is 2–8 km across
// and lives 30–60 minutes (Byers and Braham 1949, the Thunderstorm Project);
// clusters space themselves some tens of km apart. A regional dust storm or
// blizzard is hundreds of km across and lasts one to three days; an eruption
// column, hours to more than a day of vigorous activity.
export const KINDS = Object.freeze({
  thunder: { spacing: 26e3, life: [1800, 4500], epoch: 5400, core: [2500, 7500], name: 'thunder' },
  dust: { spacing: 900e3, life: [0.7 * 86400, 2.6 * 86400], epoch: 3 * 86400, core: [90e3, 320e3], name: 'dust' },
  blizzard: { spacing: 1000e3, life: [0.8 * 86400, 2.2 * 86400], epoch: 2.5 * 86400, core: [140e3, 420e3], name: 'blizzard' },
  plume: { spacing: 420e3, life: [3 * 3600, 30 * 3600], epoch: 36 * 3600, core: [6e3, 22e3], name: 'plume' },
});

// The live cells of a kind round unit direction n at time t (seconds),
// within `reach` metres. chance(0..1) is the share of lattice sites that
// fire this epoch; steer is the drift { east, north } in m/s.
export function cellsNear(world, n, t, kind, chance, steer, reach = 0) {
  const R = (world?.r ?? 6371) * 1000;
  const seed = seedOf(world?.id) ^ hash(0x9e37, kind.spacing | 0);
  const out = [];
  if (!(chance > 0)) return out;
  const scale = R / kind.spacing;
  const search = reach + kind.core[1] * 1.5;
  for (let lane = 0; lane < 2; lane++) {
    const shift = lane * kind.epoch * 0.5;
    const epoch = floor((t + shift) / kind.epoch);
    const start = epoch * kind.epoch - shift;
    const since = t - start;
    // where the wind has carried the lattice's frame since the epoch began
    const back = advect(n, -steer.east * since, -steer.north * since, R);
    const ox = unit(hash(seed, epoch, lane, 1)),
      oy = unit(hash(seed, epoch, lane, 2)),
      oz = unit(hash(seed, epoch, lane, 3));
    const q = [back[0] * scale + ox, back[1] * scale + oy, back[2] * scale + oz];
    const fx = floor(q[0]),
      fy = floor(q[1]),
      fz = floor(q[2]);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (let k = -1; k <= 1; k++) {
          const cx = fx + i,
            cy = fy + j,
            cz = fz + k;
          const h = hash(seed ^ (lane * 0x51ed27), cx, cy, cz, epoch);
          if (unit(h) >= chance) continue;
          const site = norm([
            (cx + unit(hash(h, 1)) - ox) / scale,
            (cy + unit(hash(h, 2)) - oy) / scale,
            (cz + unit(hash(h, 3)) - oz) / scale,
          ]);
          // (a site well off the sphere's shell stands for no cell: keep the shell's)
          if (abs(hypot((cx + 0.5 - ox) / scale, (cy + 0.5 - oy) / scale, (cz + 0.5 - oz) / scale) - 1) > 1.2 / scale)
            continue;
          const life = kind.life[0] + (kind.life[1] - kind.life[0]) * unit(hash(h, 4));
          const born = start + (kind.epoch - life) * unit(hash(h, 5));
          const age = t - born;
          if (age < 0 || age > life) continue;
          const center = advect(site, steer.east * since, steer.north * since, R);
          const off = offset(n, center, R);
          if (off.distance > search) continue;
          const core = kind.core[0] + (kind.core[1] - kind.core[0]) * unit(hash(h, 6));
          out.push({
            id: `${kind.name}:${lane}:${epoch}:${cx}:${cy}:${cz}`,
            hash: h,
            kind: kind.name,
            center,
            east: off.east,
            north: off.north,
            distance: off.distance,
            born,
            age,
            life,
            phase: age / life,
            core,
            vigor: 0.35 + 0.65 * unit(hash(h, 7)) ** 0.7,
            drift: steer,
          });
        }
  }
  out.sort((a, b) => a.distance - b.distance);
  return out;
}

// A cell's life in three stages (Byers and Braham 1949): towering cumulus
// (no rain yet, up to 0.3 of its life), mature (rain, downdraft, lightning,
// to 0.65), dissipating (light rain from the anvil). Returns the weights.
export function stages(phase) {
  const s = (a, b, x) => {
    const v = min(1, max(0, (x - a) / (b - a)));
    return v * v * (3 - 2 * v);
  };
  const growth = s(0, 0.3, phase);
  const mature = s(0.22, 0.36, phase) * (1 - s(0.6, 0.78, phase));
  const decay = s(0.6, 0.78, phase) * (1 - s(0.9, 1, phase));
  return { growth, mature, decay, cloud: growth * (1 - s(0.85, 1, phase)) };
}

// A smooth bell for a cell's core: 1 at the centre, e⁻¹ at `radius`.
export const bell = (distance, radius) => exp(-((distance / radius) ** 2));

// Smooth value noise in time (seconds), the gusts' series: deterministic, in
// [−1, 1], correlated over `period` seconds.
export function timeNoise(seed, t, period) {
  const x = t / period;
  const i = floor(x),
    f = x - i;
  const a = unit(hash(seed, i)) * 2 - 1,
    b = unit(hash(seed, i + 1)) * 2 - 1;
  const w = f * f * (3 - 2 * f);
  return a + (b - a) * w;
}

