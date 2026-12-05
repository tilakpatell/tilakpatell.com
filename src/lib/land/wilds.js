// The far land: what lies past a world's ring of mountains, where the free
// roam walks on (galaxy/surface/roam.js). Each world's is of a kind: a
// prairie's long downs and river valleys, a sand sea with buttes stood in
// it, canyon country, a mire of pools and hummocks, fire country with lakes
// of lava in its calderas, glacier troughs, hill country under trees, karst
// towers, a sea of islets, a cratered waste. A kind is a few layers
// (layers.js) laid only past the ring (`beyond`), and how the ring itself
// breaks into ranges, so the land a world was built on is what it was.
//
// Pure: no three.js, no DOM.
//
//   WILDS: { <kind>: { ranges?, lowland?, layers(wind) → [layer…] } }
//   wildsOf({ biome, detail, water, layers }) → the kind a world's ground
//     comes to, from what it is made of (a caller may name one instead)
//   ringOf(ground, reach) → { from, to }: its mountain ring, or one stood in
//     for it just past its reach where it has none
//   wildGround(ground, kind, { reach }) → the ground with its far land:
//     its rings opened into ranges with passes through them, the kind's
//     layers past them

const prairie = () => [
  // (long downs, and a river's valley winding through them)
  { type: 'hills', scale: 820, height: 34, gain: 0.42, octaves: 4 },
  { type: 'valleys', scale: 2400, depth: 26, width: 0.1, floor: 0.025 },
];
const highland = (wind) => [
  // (long steep ridges, as a fold range's foothills, and deep valleys between)
  { type: 'ridges', scale: 520, height: 80, wind, octaves: 4 },
  { type: 'valleys', scale: 2000, depth: 38, width: 0.09, floor: 0.02 },
];

export const WILDS = {
  prairie: { ranges: 5200, lowland: 0.1, layers: prairie },
  // (a prairie with stone spires stood about it, as Lothal's)
  spires: { ranges: 5200, lowland: 0.1, layers: () => [...prairie(), { type: 'mounds', shape: 'cone', cell: 380, cover: 0.45, r: [22, 60], height: [30, 95], pow: 1.2, ragged: 0.2 }] },
  // (dune fields along the wind, dry pans between them, a butte here and there)
  dunesea: {
    ranges: 6400,
    lowland: 0.2,
    layers: (wind) => [
      { type: 'dunes', scale: 170, height: 20, wind },
      { type: 'valleys', scale: 3600, depth: 12, width: 0.2, floor: 0.1 },
      { type: 'mounds', shape: 'butte', cell: 900, cover: 0.3, r: [70, 190], height: [40, 110] },
    ],
  },
  // (tablelands cut by deep narrow canyons, buttes stood off their edges)
  canyons: {
    ranges: 5600,
    lowland: 0.1,
    layers: () => [
      { type: 'mesas', scale: 1500, height: 70, cover: 0.05, cliff: 0.05 },
      { type: 'valleys', scale: 1900, depth: 55, width: 0.05, floor: 0.012 },
      { type: 'mounds', shape: 'butte', cell: 520, cover: 0.35, r: [40, 110], height: [35, 90] },
    ],
  },
  // (pools and hummocks, long low rises between: no ranges at all)
  mire: {
    layers: () => [
      // (the pools no deeper than you wade, on the whole)
      { type: 'basins', scale: 260, depth: 2, cover: 0.15, edge: 0.25 },
      { type: 'swell', scale: 1400, height: 1.5 },
      { type: 'level', height: 1.6 },
      { type: 'mounds', shape: 'dome', cell: 210, cover: 0.5, r: [35, 95], height: [4, 16] },
    ],
  },
  // (calderas with a lake in each where the world has lava, long sharp ridges, wide flows)
  calderas: {
    ranges: 3800,
    layers: (wind) => [
      { type: 'mounds', shape: 'crater', cell: 1100, cover: 0.4, r: [180, 420], height: [50, 150], bowl: 30, rim: 0.6 },
      { type: 'ridges', scale: 420, height: 46, wind, octaves: 4 },
      { type: 'valleys', scale: 1700, depth: 16, width: 0.07, floor: 0.03 },
    ],
  },
  // (glacier troughs, drifts along the wind, peaks stood up through the ice)
  glacier: {
    ranges: 4600,
    layers: (wind) => [
      { type: 'valleys', scale: 3000, depth: 70, width: 0.2, floor: 0.08 },
      { type: 'dunes', scale: 240, height: 7, wind },
      { type: 'mounds', shape: 'cone', cell: 700, cover: 0.3, r: [60, 150], height: [50, 140], pow: 1.1 },
    ],
  },
  highland: { ranges: 4200, layers: highland },
  // (hill country with limestone towers stood in its valleys)
  karst: { ranges: 4200, layers: (wind) => [...highland(wind), { type: 'mounds', shape: 'butte', cell: 300, cover: 0.45, r: [35, 80], height: [40, 120], top: 0.5 }] },
  // (shoals and lagoons no deeper than you wade, islets, a sea stack now and then)
  isles: {
    layers: () => [
      { type: 'basins', scale: 700, depth: 1.2, cover: -0.1 },
      { type: 'mounds', shape: 'dome', cell: 520, cover: 0.5, r: [80, 230], height: [5, 26], ragged: 0.4 },
      { type: 'mounds', shape: 'butte', cell: 340, cover: 0.2, r: [14, 34], height: [12, 40] },
    ],
  },
  // (an airless waste: small craters over great ones)
  craters: {
    ranges: 3600,
    layers: () => [
      { type: 'mounds', shape: 'crater', cell: 1400, cover: 0.4, r: [300, 600], height: [40, 80], bowl: 40 },
      { type: 'mounds', shape: 'crater', cell: 420, cover: 0.6, r: [50, 190], height: [8, 30], bowl: 14 },
    ],
  },
};

const GREEN = new Set(['temperate', 'conifer']);
const SAND = new Set(['sand', 'redsoil']);

export function wildsOf({ biome = null, detail = null, water = null, layers = [] } = {}) {
  if (water === 'swamp') return 'mire';
  if (water === 'lava' || biome === 'ash') return 'calderas';
  if (water === 'sea') return 'isles';
  if (layers.some((l) => l.type === 'mesas')) return 'canyons';
  if (biome === 'tundra' || detail === 'snow') return 'glacier';
  if (SAND.has(detail) || biome === 'dry') return 'dunesea';
  if (biome === 'jungle') return 'karst';
  if (GREEN.has(biome)) return 'highland';
  if (biome === 'plains' || detail === 'grass') return 'prairie';
  return 'highland';
}

const ringed = (l) => l.type === 'mountains' && l.to !== undefined;
const PAST = 60; // metres past a world's reach a stood-in ring begins
const WIDE = 2000; // and how wide it is
const OPEN = 0.3; // of the way up a ring its passes begin
const FAR = [100, 1200]; // metres past a ring's foot the far land begins, and is all there by

export function ringOf(ground, reach = 590) {
  const ring = (ground.layers ?? []).find(ringed);
  return ring ? { from: ring.from, to: ring.to } : { from: reach + PAST, to: reach + PAST + WIDE };
}

export function wildGround(ground, kind, { reach = 590 } = {}) {
  const wild = WILDS[kind];
  if (!wild) return ground;
  // (never inside the world's reach, where a ring's foot may be: the land you landed on is what it was)
  const edge = reach + PAST;
  const foot = Math.max(ringOf(ground, reach).from, edge);
  const layers = (ground.layers ?? []).map((l) => (ringed(l) && wild.ranges ? { ...l, ranges: wild.ranges, lowland: wild.lowland ?? 0, open: Math.max(l.from + (l.to - l.from) * OPEN, edge) } : l));
  const far = wild.layers(ground.wind ?? 0).map((of) => ({ type: 'beyond', from: foot + FAR[0], to: foot + FAR[1], of }));
  return { ...ground, layers: [...layers, ...far] };
}
