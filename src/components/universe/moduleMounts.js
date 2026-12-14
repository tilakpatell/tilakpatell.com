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
//     podSink: the pod's embed in the seat pass (moduleSeat.js's: a bigger one
//     stops its holding side further out from where the rays meet the hull;
//     the Falcon's are half sunk into its rim, a nacelle of its own; a tank's strapped on)
//   corner: [[x, y, z], …] the thruster blocks, on top
//   pipe: [[x, y, z], [x, y, z]] where a racing exhaust leaves the hull, and its end
//   gun: [x, y, z] a twin barrel's root, under the hull; gunLen: the barrels' length
//   belly: [x, y, z] the belly's middle; rack: ordnance's; second: the secondary pods'
//   (under the wing roots, inboard of the boosters)
//   cannon: [x, y, z] the slung cannon's, made here from the belly and the rack:
//     forward of the longest launcher, so a cannon and a rack go on together
//   plate: [x, y, z, length] armour on a flat side, or belt: [radius, y, height,
//     middle, half] a round ship's, round its rim
//   emitter: [x, y, z] a shield node; scan: [x, y, z] the scanner's mast, a place of its own
//   cargo: [x, y, z, length, radius] the hold's pods; cargoSeat: 'up' (slung) or 'down' (on top)
//   badge: [x, y, z, radius, tip] Cap's shield, lying on its back
//   fin: [x, y, z] a fin's root, on top; finSize, finCant: how big (a share of
//     the fighter's) and how far canted out (radians); canard: [x, y, z] a winglet's, on a side
//   engines: [[x, y, z], …] the engines' ends (afterburner collars, vanes); ring: their radius
//
// Each slot has a station of its own on each ship, so two parts fitted
// together never take one spot (the fit probe tries every pair on every
// real hull: modules.test.js holds the stations apart). Where two parts do
// belong together, one makes room for the other the way a yard would fit
// them (chain): a vectored-thrust vane hinges off an afterburner's collar
// rather than through it, and a tank strapped to a side goes on over the
// plating there.
//
// mountsFor(kind, given) → the mounts a ship's parts go by: a garage build's
// own (shipyard/parts.js), filled in where it hasn't a key, or the ship's here.
// chain(at, looks) → those mounts, made room in for what else is fitted
//   (looks: { slot: the look fitted }, modules.js's); adds vanes ({ lift,
//   back }: a vane's hinge, out from its nozzle and behind its mouth, as
//   shares of the ring) and plateFloor (the lowest a side's plating comes,
//   above the tanks strapped to that side; null where there are none)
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
    // (inboard of the lower engines, clear of an afterburner's collar)
    pipe: [
      [0.011, -0.009, 0.07],
      [0.013, -0.015, 0.122],
    ],
    gun: [0.0055, -0.014, -0.05],
    gunLen: 0.07,
    belly: [0, -0.02, 0.0],
    rack: [0, -0.02, 0.03],
    second: [0.034, -0.03, 0.03],
    // (the hold's pods between the secondaries and the boosters, a wing's middle station)
    cargo: [0.058, -0.03, 0.068, 0.036, 0.0062],
    // (the plates aft of the guns' mounts, ahead of the rack)
    plate: [0.0145, 0.002, -0.008, 0.04],
    emitter: [0.008, 0.026, 0.034],
    // (forward of the fins' roots)
    badge: [0, 0.026, 0.05, 0.013, 0.12],
    fin: [0.006, 0.018, 0.094],
    finSize: 0.85,
    canard: [0.009, 0.0, -0.08],
    // (on the starboard upper engine's cowling)
    scan: [0.038, 0.032, 0.05],
    engines: [-1, 1].flatMap((sy) => [-1, 1].map((sx) => [sx * 0.038, sy * 0.024, 0.122])),
    ring: 0.0115,
  },
  falcon: {
    u: 0.0078,
    // (a pod half sunk into the aft rim either side, turned with it)
    pod: [0.084, 0.0, 0.036, 0.058, 0.0072, -0.37],
    podSeat: 'in',
    podSink: 0.007,
    // (the aft pair inboard of the pods)
    corner: [
      [0.07, 0.012, -0.036],
      [0.054, 0.014, 0.03],
    ],
    // (under the belly and out under the rim, below the engines)
    pipe: [
      [0.026, -0.016, 0.06],
      [0.026, -0.02, 0.1],
    ],
    gun: [0.018, -0.018, -0.05],
    gunLen: 0.062,
    belly: [0, -0.022, -0.03],
    rack: [0, -0.024, 0.032],
    second: [0.048, -0.016, -0.028],
    cargo: [0.05, -0.024, 0.04, 0.04, 0.007],
    // (the belt round the forward rim, ahead of the pods)
    belt: [0.0955, 0, 0.012, Math.PI / 2 + 0.36, 0.42],
    emitter: [0.034, 0.018, 0.05],
    scan: [0.036, 0.02, -0.07],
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
    // (the aft pair ahead of the fins)
    corner: [
      [0.026, 0.05, -0.04],
      [0.026, 0.045, 0.015],
    ],
    pipe: [
      [0.028, -0.028, 0.083],
      [0.031, 0.064, 0.09],
    ],
    gun: [0.012, -0.04, -0.06],
    gunLen: 0.055,
    belly: [0, -0.044, 0.0],
    rack: [0, -0.044, 0.05],
    // (under the wings, outboard of the jets)
    second: [0.098, -0.03, -0.03],
    // (a crate strapped on top of either wing, as luggage goes on a camper: as long as the wing's chord)
    cargo: [0.085, -0.02, -0.0325, 0.014, 0.009],
    cargoSeat: 'down',
    plate: [0.0355, 0.004, 0.03, 0.09],
    emitter: [0.014, 0.05, -0.02],
    badge: [0, 0.05, -0.012, 0.019, 0],
    fin: [0.022, 0.043, 0.058],
    scan: [0, 0.052, 0.045],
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
    // (on the saucer's top, the aft pair ahead of the engines)
    corner: [
      [0.068, 0.0, -0.032],
      [0.08, 0.008, 0.035],
    ],
    pipe: [
      [0.03, -0.03, 0.11],
      [0.04, -0.036, 0.142],
    ],
    gun: [0.028, -0.05, -0.068],
    gunLen: 0.07,
    belly: [0, -0.084, -0.012],
    rack: [0, -0.084, 0.03],
    // (inboard of the pods and ahead of them)
    second: [0.05, -0.06, -0.075],
    cargo: [0.042, -0.08, 0.062, 0.045, 0.0085],
    belt: [0.117, -0.02, 0.016, Math.PI / 2, 0.5],
    // (on the saucer, clear of the dome)
    emitter: [0.084, 0.005, 0.0],
    badge: [0, -0.004, 0.106, 0.022, 1.1],
    // (on the saucer's top, inboard of the engines)
    fin: [0.055, 0.01, 0.075],
    canard: [0.08, -0.022, -0.088],
    scan: [0, -0.002, -0.088],
    // (its cans' back rims, read off the mounted model by the rim's extent,
    // not its vertices' mean, which the hose's joint pulls in and up: the
    // collar goes round a can, just clear of it, centred on its axis)
    engines: [
      [-0.08804, 0.00679, 0.10537],
      [0.08804, 0.00679, 0.10537],
    ],
    ring: 0.01914,
  },
};

// (shipModelsCore's pivot for a fighter: LENGTH / BUILT, 0.26 / 0.36)
const PIVOT = 0.26 / 0.36;
// the angles in the hardpoints, kept as they are: a pod's yaw, a belt's middle and half, a badge's tip
const ANGLES = { pod: [5], belt: [3, 4], badge: [4] };
const grow = (v, f) => (typeof v === 'number' ? +(v * f).toFixed(5) : Array.isArray(v) ? v.map((w) => grow(w, f)) : v);
// the slung cannon (modules.js's fusionAt, CANNON_LONG of the part size from
// its middle to its tail) under the belly, forward of the rack's longest
// launcher (RACK_FRONT, the torpedoes' noses ahead of the rack's middle), so
// the two go on together
export const CANNON_LONG = 5.3;
export const RACK_FRONT = 5.4;
const cannonOf = (at) => [0, at.belly[1], +Math.min(at.belly[2], at.rack[2] - (RACK_FRONT + CANNON_LONG + 0.3) * at.u).toFixed(5)];
const AS_THEY_ARE = new Set(['finSize', 'finCant', 'podSeat', 'cargoSeat']); // (a share, an angle, a way: not a length)
// The Star Destroyer's, set out at BUILT's size straight from its model's box
// (shipModelsCore.js's DESTROYER, the fleet's hull: its plane 0.0232 under the
// box's middle, the wedge 0.109 to a side at its stern, the outer bells at
// 0.164 aft and the middle one at the hull's end, 0.18) and
// not through the fit probe, which nobody has run on it: the seat pass
// settles each part on the hull it finds. The parts are a size smaller than a
// fighter's (`u`), on a hull this broad. Under the wedge either side of the
// keel go the boosters, the guns, the rack and the hold; on its upper plates,
// outboard of the stepped deck, the thrusters, the plating, the emitters and
// the fins; and the collars round its three great bells.
const SET_OUT = {
  destroyer: {
    u: 0.006,
    pod: [0.064, -0.038, 0.1, 0.07, 0.007, 0],
    podSeat: 'up',
    corner: [
      [0.074, -0.012, 0.12],
      [0.056, -0.012, 0.03],
    ],
    pipe: [
      [0.024, -0.04, 0.12],
      [0.024, -0.042, 0.168],
    ],
    gun: [0.02, -0.034, -0.1],
    gunLen: 0.07,
    belly: [0, -0.044, -0.02],
    rack: [0, -0.044, 0.05],
    second: [0.04, -0.038, 0.0],
    cargo: [0.044, -0.038, 0.062, 0.04, 0.007],
    plate: [0.05, -0.014, -0.03, 0.06],
    emitter: [0.03, -0.002, 0.09],
    scan: [0.05, -0.006, 0.06],
    badge: [0, -0.01, -0.06, 0.014, 0.1],
    fin: [0.04, -0.008, 0.14],
    finSize: 0.6,
    canard: [0.03, -0.02, -0.09],
    // (its three great bells: shipModelsCore.js's DESTROYER_ENGINES.big, which modules.test.js holds these to)
    engines: [
      [-0.04747, -0.0232, 0.16447],
      [0, -0.0232, 0.18],
      [0.04747, -0.0232, 0.16447],
    ],
    ring: 0.0116, // (a collar just clear of a bell's mouth, 0.01125)
  },
};
export const MOUNTS = Object.fromEntries([
  ...Object.entries(MEASURED).map(([kind, at]) => {
    const built = Object.fromEntries(Object.entries(at).map(([key, v]) => [key, AS_THEY_ARE.has(key) ? v : ANGLES[key] ? v.map((w, i) => (ANGLES[key].includes(i) ? w : grow(w, 1 / PIVOT))) : grow(v, 1 / PIVOT)]));
    return [kind, { ...built, cannon: cannonOf(built) }];
  }),
  ...Object.entries(SET_OUT).map(([kind, at]) => [kind, { ...at, cannon: cannonOf(at) }]),
]);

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
  // (the Star Destroyer's pale grey plating, kept clean, its trim the darker grey of its trenches)
  destroyer: { base: '#c6cbd1', trim: '#6c747e', seed: 47, cols: 6, rows: 10, grime: 0.16, mid: 0.56 },
  build: { base: '#c4c8ce', trim: '#b3261e', seed: 11, cols: 5, rows: 9, grime: 0.18, mid: 0.5 },
};

// a garage build's mounts (shipyard/parts.js) bring the keys the parts had
// before this file: the newer ones are made from them
export function mountsFor(kind, given = null) {
  const at = given ?? MOUNTS[kind] ?? MOUNTS.falcon;
  if (!given) return at;
  const [gx, gy, gz] = at.gun;
  const [bx, by, bz] = at.belly;
  const [px, py, pz, plen, pr] = at.pod;
  const [ex, ey, ez] = at.emitter;
  const out = {
    u: 0.01,
    podSeat: 'up',
    gunLen: 0.08,
    rack: [bx, by - 0.006, bz + 0.05],
    second: [gx * 1.6, gy - 0.006, gz + 0.03],
    canard: [gx * 1.2, gy + 0.02, gz - 0.02],
    // (the hold's pods inboard of the boosters, the scanner ahead of the emitters)
    cargo: [px * 0.62, py, pz + plen * 0.1, plen * 0.4, pr * 0.62],
    scan: [ex * 0.5, ey, ez - 0.05],
    ...at,
    pod: at.pod.length > 5 ? at.pod : [...at.pod, 0],
  };
  return { ...out, cannon: out.cannon ?? cannonOf(out) };
}

// what's fitted beside a part moves it: the vanes onto an afterburner's
// collar (its lip at 1.16 of the ring, its petals to 0.75 behind the
// mouth: the vanes hinge outside the lip, behind the petals), and a side's
// plating up off the tanks strapped to that side (each seats on the hull on
// its own, so one over the other can't be trusted to stack: the plates stop
// above the straps instead, a little gap between)
const VANES = { lift: 1.0, back: 0.3 };
const VANES_ON_COLLAR = { lift: 1.34, back: 0.82 };
export const SIDE_TANKS = new Set(['srb', 'iondrive', 'portal']); // (the boosters held at the pod's station; the repulsor's discs go under the flank)
export const STRAP_TOP = 1.3; // (the tallest tank's straps' top, of the pod's radius: the portal's, 1.1 of it, strapped at 1.13 of its own)
export function chain(at, looks = {}) {
  const tanks = SIDE_TANKS.has(looks.booster) && at.podSeat === 'in' && Boolean(at.plate);
  return {
    ...at,
    vanes: looks.booster === 'afterburner' ? VANES_ON_COLLAR : VANES,
    plateFloor: tanks ? +(at.pod[1] + at.pod[4] * STRAP_TOP + at.u * 0.3).toFixed(5) : null,
  };
}
