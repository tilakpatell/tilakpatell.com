// The first Death Star's look, its numbers (the station is the model on the
// site, public/models/universe/death-star*.glb; scripts/deathstar-hd.mjs
// made its cuts). Pure, tested; deathStarTrench.js draws from them.
//
// DS_TRENCH: the equatorial trench his hull mesh models, measured off
//   death-star.hq.glb (the hull a sphere of radius 1 in its own space, its
//   poles its z): the rims at latitude ±0.364° (radius 0.99935), the floor
//   at radius 0.99205, so 0.0127 wide and 0.0073 deep, 0.43 and 0.25 units
//   on the galaxy's station of 34. Walls are quads of their own, flat
//   shaded, their colour-map rows v 0.4902 to 0.4926 (the south, rim to
//   floor) and 0.4965 to 0.4989 (the north, floor to rim); the floor's rows
//   0.4926 to 0.4965 carry the lit windows his emissive map paints. `floorR`
//   is where Ultra puts the floor: as deep as the trench run's own model is
//   for its width (trench.glb: 7.1 deep, 6.6 wide).
// deepenTrench(positions, trench) → how many vertices moved: the floor's
//   vertices (and the walls' feet with them) taken down to `floorR` along
//   their own radius, in place (positions: xyz floats, the hull's own space).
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

const DEG = Math.PI / 180;
const RIM_LAT = 0.364;
const RIM_R = 0.99935;
const WIDTH = 2 * RIM_LAT * DEG * RIM_R;

export const DS_TRENCH = Object.freeze({
  rimLat: RIM_LAT,
  rimR: RIM_R,
  modelFloorR: 0.99205,
  width: WIDTH,
  floorR: RIM_R - (7.1 / 6.6) * WIDTH,
  south: Object.freeze([0.4902, 0.4926]), // (rows: rim, floor)
  north: Object.freeze([0.4989, 0.4965]),
  windows: Object.freeze([1009 / 2048, 1017 / 2048]), // (his lit windows' rows in the emissive map: the floor's)
  around: 7200, // (windows round the station on each wall: about 0.03 units apart at a radius of 34)
});

export function deepenTrench(positions, trench = DS_TRENCH) {
  const cut = (trench.rimR + trench.modelFloorR) / 2;
  const lat = Math.sin((trench.rimLat + 0.1) * DEG);
  let moved = 0;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i];
    const y = positions[i + 1];
    const z = positions[i + 2];
    const r = Math.hypot(x, y, z);
    if (r >= cut || Math.abs(z / r) > lat) continue;
    const k = trench.floorR / r;
    positions[i] = x * k;
    positions[i + 1] = y * k;
    positions[i + 2] = z * k;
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
