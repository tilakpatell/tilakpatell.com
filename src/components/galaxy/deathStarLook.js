// The first Death Star's look, its numbers (the station is the model on the
// site, public/models/universe/death-star*.glb; scripts/deathstar-hd.mjs
// made its cuts). Pure, tested; deathStarTrench.js draws from them.
//
// DS_TRENCH: the equatorial trench his hull mesh models, measured off
//   death-star.hq.glb (the hull a sphere of radius 1 in its own space, its
//   poles its z; the other cuts are the same mesh): the rims at latitude
//   ±0.364° (radius 0.99935), the floor at radius 0.99205, so 0.43 units
//   wide and 0.25 deep on the galaxy's station of 34. Walls are quads of
//   their own, flat shaded, their colour-map rows v 0.4902 to 0.4926 (the
//   south, rim to floor) and 0.4965 to 0.4989 (the north, floor to rim); the
//   floor's rows 0.4926 to 0.4965 carry the lit windows his emissive map
//   paints.
// DS_SEGMENTS: the trench run's sections round the galaxy's station.
// trenchShape(segments) → { halfLat (radians), rimR, floorR }: where his
//   trench is cut to on every level: the trench the ship flies (universe/
//   deep.js's trenchOf, the trench run's model laid `segments` sections
//   round, 1.68 units wide and 2.47 deep on a station of 34) with SLACK more
//   of each, so up close the trench run's model covers his walls and floor,
//   and from further off, where it is not drawn, his own are the same trench.
// reshapeTrench(positions, shape) → how many vertices moved: his trench's
//   rims, walls and floor moved to the shape (each keeps its longitude; the
//   floor and the walls' feet go down their radius), in place (positions:
//   xyz floats, the hull's own space).
// wallAt(v, trench) → { wall: -1 south | 1 north | 0 not a wall, k }: which
//   wall a colour-map row is on, and how far down it (0 the rim, 1 the floor).
//
// DS_SURFACE: the station's side of the shared layered material for very
//   large spheres (the structures lane's, to come in src/lib): the macro look
//   is his own colour, normal and emissive maps, from the file the level
//   loads; the tiled 4K panel detail laid over it is the space hull's
//   plating (lib/three/hull/materials.js, docs/assets/space-hull.md), in two
//   octaves, each faded by the camera's distance from the hull in station
//   radii. High and Ultra only: Mid and Low keep the file as it is.
// detailWeights(level, distance) → { fine, coarse }: each octave's strength
//   at a camera `distance` station radii from the hull (0 … 1; both 0 on a
//   level without detail).
// polarFade(v) → 0 … 1: the detail laid on at a texture row v (the
//   colour map's equirect squeezes u toward the poles: the panels would).

import { trenchOf } from '../universe/shared/space';

const DEG = Math.PI / 180;

export const DS_TRENCH = Object.freeze({
  rimLat: 0.364,
  rimR: 0.99935,
  modelFloorR: 0.99205,
  south: Object.freeze([0.4902, 0.4926]), // (rows: rim, floor)
  north: Object.freeze([0.4989, 0.4965]),
  windows: Object.freeze([1009 / 2048, 1017 / 2048]), // (his lit windows' rows in the emissive map: the floor's)
  around: 7200, // (windows round the station on each wall: about 0.03 units apart at a radius of 34)
});
export const SLACK = Object.freeze({ width: 1.02, depth: 1.03 });
export const DS_SEGMENTS = 34; // (the trench run's sections round the galaxy's Death Star: galaxy/world.js's station)

export function trenchShape(segments, trench = DS_TRENCH) {
  const t = trenchOf({ at: [1, 0, 0], r: trench.rimR, trench: { segments } });
  return { halfLat: (t.width * SLACK.width) / 2 / trench.rimR, rimR: trench.rimR, floorR: trench.rimR - t.depth * SLACK.depth };
}

export function reshapeTrench(positions, shape, trench = DS_TRENCH) {
  const cut = (trench.rimR + trench.modelFloorR) / 2;
  const near = Math.sin((trench.rimLat + 0.1) * DEG);
  const c = Math.cos(shape.halfLat);
  const sn = Math.sin(shape.halfLat);
  let moved = 0;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i];
    const y = positions[i + 1];
    const z = positions[i + 2];
    const r = Math.hypot(x, y, z);
    if (Math.abs(z / r) > near) continue;
    const to = r < cut ? shape.floorR : r;
    const flat = Math.hypot(x, y) || 1;
    positions[i] = (x / flat) * c * to;
    positions[i + 1] = (y / flat) * c * to;
    positions[i + 2] = Math.sign(z) * sn * to;
    moved++;
  }
  return moved;
}

export function wallAt(v, trench = DS_TRENCH) {
  for (const [wall, [rim, floor]] of [[-1, trench.south], [1, trench.north]]) {
    const k = (v - rim) / (floor - rim);
    if (k >= 0 && k <= 1) return { wall, k };
  }
  return { wall: 0, k: 0 };
}

const smooth = (a, b, x) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

// The plating's two octaves, as repeats round the colour map (whole numbers,
// so the seam at u 0 closes): the fine one a tile about a 34th of the
// radius (a unit on the galaxy's station, which a 4,096 map draws finer
// than a 3,840 × 2,160 screen's pixel from the chase camera at the hull,
// 1.1 units back), the coarse one 7.3 times it, so the two never line up.
export const DS_SURFACE = Object.freeze({
  macro: Object.freeze({ roles: Object.freeze(['color', 'normal', 'emissive']), from: 'the file the level loads (death-star.hq.glb on Ultra, death-star.glb on High)' }),
  detail: Object.freeze({
    set: 'plating',
    roles: Object.freeze(['color', 'normal', 'arm']),
    repeat: Object.freeze({ fine: Object.freeze([214, 107]), coarse: Object.freeze([29, 15]) }),
    poles: Object.freeze([0.11, 0.2]), // (of v from either pole: none, then all of it)
  }),
  levels: Object.freeze({
    ultra: Object.freeze({ size: '4k', fine: Object.freeze([0.12, 0.7]), coarse: Object.freeze([0.9, 4.4]), normal: 1, albedo: 0.35 }),
    high: Object.freeze({ size: '4k', fine: Object.freeze([0.1, 0.5]), coarse: Object.freeze([0.7, 3.2]), normal: 1, albedo: 0.35 }),
    mid: null,
    low: null,
  }),
});

const fadeOut = ([near, far], x) => 1 - smooth(near, far, x);

export function detailWeights(level, distance, surface = DS_SURFACE) {
  const l = surface.levels[level];
  if (!l) return { fine: 0, coarse: 0 };
  return { fine: fadeOut(l.fine, distance), coarse: fadeOut(l.coarse, distance) };
}

export function polarFade(v, surface = DS_SURFACE) {
  const [a, b] = surface.detail.poles;
  return smooth(a, b, Math.min(v, 1 - v));
}
