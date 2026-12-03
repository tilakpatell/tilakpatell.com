// Where the parts fitted in the hangar (modules.js) go on each ship, and
// what they're made of: the hardpoints, read off the real models (their hull
// sampled with rays: the shipyard's fit probe), not the stand-ins, which are
// built bigger than the models that take their place; and each ship's skin,
// so a part wears the hull's own panels, grime and paint rather than a
// plastic grey. modules.js's seat pass (moduleSeat.js) then settles each
// part flush on the hull the ship has, so a number a little off still sits.
//
// As measured (MEASURED: on the flying model, inside the pivot that sizes it,
// LENGTH / BUILT of the ship's own frame: so MOUNTS is it at BUILT's size,
// the angles as they are), nose −z, one side's (+x; the other is its mirror):
//   u: the ship's part size (a barrel's thickness, a fin's height go by it)
//   pod: [x, y, z, length, radius, yaw] a booster's middle; podSeat: how it
//     holds on ('up': slung under a wing or the hull on a pylon; 'in': strapped
//     to a side; 'down': on top); yaw: turned to follow a curved hull;
//     podSink: how far into the hull the pod's holding side settles (the
//     Falcon's are half sunk into its rim, a nacelle of its own; a tank's strapped on)
//   corner: [[x, y, z], …] the thruster blocks, on top
//   pipe: [[x, y, z], [x, y, z]] where a racing exhaust leaves the hull, and its end
//   gun: [x, y, z] a twin barrel's root, under the hull; gunLen: the barrels' length
//   belly: [x, y, z] the slung cannon's; rack: ordnance's; second: the secondary pod's
//   plate: [x, y, z, length] armour on a flat side, or belt: [radius, y, height,
//     middle, half] a round ship's, round its rim
//   emitter: [x, y, z] a shield node (and the scanner's mast)
//   badge: [x, y, z, radius, tip] Cap's shield, lying on its back
//   fin: [x, y, z] a fin's root, on top; finSize, finCant: how big (a share of
//     the fighter's) and how far canted out (radians); canard: [x, y, z] a winglet's, on a side
//   engines: [[x, y, z], …] the engines' ends (afterburner collars, vanes); ring: their radius
//
// mountsFor(kind, given) → the mounts a ship's parts go by: a garage build's
// own (shipyard/parts.js), filled in where it hasn't a key, or the ship's here.
// SKINS[kind]: { base, trim, seed, cols, rows, grime, mid, toon } (hulls.js's
// panelMaps', and toon: flat paint and the show's ink, for a ship drawn so).

const MEASURED = {
  xwing: {
    u: 0.0085,
    // (a booster slung under each lower wing, a drop tank's place)
    pod: [0.084, -0.036, 0.066, 0.074, 0.0068, 0],
    podSeat: 'up',
    corner: [
      [0.104, 0.031, 0.064],
      [0.104, 0.031, 0.094],
    ],
    pipe: [
      [0.013, -0.008, 0.07],
      [0.02, -0.012, 0.126],
    ],
    gun: [0.0055, -0.014, -0.05],
    gunLen: 0.07,
    belly: [0, -0.02, 0.0],
    rack: [0, -0.02, 0.03],
    second: [0.034, -0.03, 0.03],
    plate: [0.0145, 0.0, -0.012, 0.064],
    emitter: [0.008, 0.026, 0.034],
    badge: [0, 0.026, 0.07, 0.013, 0.12],
    fin: [0.006, 0.018, 0.094],
    canard: [0.009, 0.0, -0.08],
    engines: [-1, 1].flatMap((sy) => [-1, 1].map((sx) => [sx * 0.038, sy * 0.024, 0.122])),
    ring: 0.0115,
  },
  falcon: {
    u: 0.0078,
    // (a pod half sunk into the aft rim either side, turned with it)
    pod: [0.084, 0.0, 0.036, 0.058, 0.0072, -0.37],
    podSeat: 'in',
    podSink: 0.007,
    corner: [
      [0.07, 0.012, -0.036],
      [0.07, 0.012, 0.04],
    ],
    pipe: [
      [0.036, -0.004, 0.078],
      [0.044, -0.006, 0.108],
    ],
    gun: [0.018, -0.018, -0.05],
    gunLen: 0.062,
    belly: [0, -0.022, -0.03],
    rack: [0, -0.024, 0.032],
    second: [0.048, -0.016, -0.028],
    belt: [0.0955, 0, 0.012, Math.PI / 2, 0.42],
    emitter: [0.046, 0.017, 0.03],
    badge: [0, 0.019, 0.05, 0.017, 0.1],
    fin: [0.052, 0.01, 0.07],
    finSize: 0.7,
    finCant: 0.55,
    canard: [0.046, 0.0, -0.112],
    engines: [-0.42, 0, 0.42].map((a) => [Math.sin(a) * 0.091, 0, Math.cos(a) * 0.091]),
    ring: 0.0085,
  },
  rv: {
    u: 0.0092,
    // (a tank strapped to either flat side, and the stacks up the back)
    pod: [0.044, -0.012, 0.036, 0.068, 0.0085, 0],
    podSeat: 'in',
    corner: [
      [0.026, 0.05, -0.04],
      [0.026, 0.045, 0.07],
    ],
    pipe: [
      [0.028, -0.028, 0.083],
      [0.031, 0.064, 0.09],
    ],
    gun: [0.012, -0.04, -0.06],
    gunLen: 0.055,
    belly: [0, -0.044, 0.0],
    rack: [0, -0.044, 0.04],
    second: [0.074, -0.036, -0.03],
    plate: [0.0355, 0.004, 0.03, 0.09],
    emitter: [0.018, 0.05, 0.02],
    badge: [0, 0.05, -0.012, 0.019, 0],
    fin: [0.022, 0.043, 0.07],
    finSize: 0.85,
    canard: [0.033, 0.0, -0.07],
    // (the jets under its wings, where its model's glow is: shipModelsCore's POD, measured)
    engines: [
      [-0.0708, -0.0365, -0.021],
      [0.0708, -0.0365, -0.021],
    ],
    ring: 0.011,
  },
  cruiser: {
    u: 0.011,
    // (a pod slung under the saucer either side, on a pylon: under its overhang one looks loose)
    pod: [0.068, -0.072, 0.004, 0.078, 0.0092, 0],
    podSeat: 'up',
    corner: [
      [0.068, 0.0, -0.032],
      [0.09, 0.024, 0.084],
    ],
    pipe: [
      [0.03, -0.03, 0.11],
      [0.04, -0.036, 0.142],
    ],
    gun: [0.028, -0.05, -0.068],
    gunLen: 0.07,
    belly: [0, -0.084, -0.012],
    rack: [0, -0.084, 0.03],
    second: [0.07, -0.052, -0.048],
    belt: [0.117, -0.02, 0.016, Math.PI / 2, 0.5],
    emitter: [0.05, 0.05, 0.03],
    badge: [0, -0.004, 0.106, 0.022, 1.1],
    fin: [0.09, 0.023, 0.088],
    canard: [0.092, -0.02, -0.058],
    engines: [
      [-0.095, 0.008, 0.112],
      [0.095, 0.008, 0.112],
    ],
    ring: 0.016,
  },
};

// (shipModelsCore's pivot: LENGTH / BUILT, 0.26 / 0.36)
const PIVOT = 0.26 / 0.36;
// the angles in the hardpoints, kept as they are: a pod's yaw, a belt's middle and half, a badge's tip
const ANGLES = { pod: [5], belt: [3, 4], badge: [4] };
const AS_THEY_ARE = new Set(['finSize', 'finCant']); // (a share, an angle: not a length)
const grow = (v, f) => (typeof v === 'number' ? +(v * f).toFixed(5) : Array.isArray(v) ? v.map((w) => grow(w, f)) : v);
export const MOUNTS = Object.fromEntries(
  Object.entries(MEASURED).map(([kind, at]) => [
    kind,
    Object.fromEntries(Object.entries(at).map(([key, v]) => [key, AS_THEY_ARE.has(key) ? v : ANGLES[key] ? v.map((w, i) => (ANGLES[key].includes(i) ? w : grow(w, 1 / PIVOT))) : grow(v, 1 / PIVOT)])),
  ]),
);

// each ship's skin: the stand-ins' own base (hulls.js), the hull's tone where
// it has no stand-in skin, its markings' colour for the parts' bands, how
// weathered it is (the Falcon's old, the X-wing's kept), and a plain panel's
// linear luminance (a little under the base's: the plates vary, the seams
// are dark), which is where livery.js puts a paint job's hull colour
export const SKINS = {
  xwing: { base: '#d9d6cf', trim: '#a8322d', seed: 31, cols: 4, rows: 8, grime: 0.22, mid: 0.62 },
  falcon: { base: '#cbc8bf', trim: '#8c877c', seed: 37, cols: 6, rows: 9, grime: 0.45, mid: 0.53 },
  rv: { base: '#e1d5c2', trim: '#7d5537', seed: 41, cols: 3, rows: 6, grime: 0.38, mid: 0.62 },
  // (Rick's is drawn as the show draws it: flat paint, its orange stripes, the ink line round it)
  cruiser: { base: '#d3d8de', trim: '#f0a92e', seed: 43, cols: 4, rows: 7, grime: 0.3, mid: 0.6, toon: true },
  build: { base: '#c4c8ce', trim: '#b3261e', seed: 11, cols: 5, rows: 9, grime: 0.18, mid: 0.5 },
};

// a garage build's mounts (shipyard/parts.js) bring the keys the parts had
// before this file: the newer ones are made from them
export function mountsFor(kind, given = null) {
  const at = given ?? MOUNTS[kind] ?? MOUNTS.falcon;
  if (!given) return at;
  const [gx, gy, gz] = at.gun;
  const [bx, by, bz] = at.belly;
  return {
    u: 0.01,
    podSeat: 'up',
    gunLen: 0.08,
    rack: [bx, by - 0.006, bz + 0.05],
    second: [gx * 1.6, gy - 0.006, gz + 0.03],
    canard: [gx * 1.2, gy + 0.02, gz - 0.02],
    ...at,
    pod: at.pod.length > 5 ? at.pod : [...at.pod, 0],
  };
}
