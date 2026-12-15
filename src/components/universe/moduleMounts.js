// Where the core systems that show (modules.js: the hold's cargo pods and
// the scanner's dish, from Mk III) go on each ship, and what they're made
// of: the stations, read off the real models (their hull sampled with rays),
// not the stand-ins, which are built bigger than the models that take their
// place; and each ship's skin, so a pod wears the hull's own panels, grime
// and paint rather than a plastic grey. modules.js's seat pass
// (moduleSeat.js) then settles each one flush on the hull the ship has, so a
// number a little off still sits.
//
// As measured (on the flying model, inside the pivot that sizes it, LENGTH /
// BUILT of the ship's own frame: so MOUNTS is it at BUILT's size), nose −z,
// one side's (+x; the other is its mirror):
//   u: the ship's part size (a mast's thickness, a dish's size go by it)
//   scan: [x, y, z] the scanner's mast, a place of its own
//   cargo: [x, y, z, length, radius] the hold's pods; cargoSeat: 'up' (slung) or 'down' (on top)
//
// SKINS[kind]: { base, trim, seed, cols, rows, grime, mid, toon } (hulls.js's
// panelMaps', and toon: flat paint and the show's ink, for a ship drawn so).

const MEASURED = {
  xwing: {
    u: 0.0085,
    cargo: [0.058, -0.03, 0.068, 0.036, 0.0062],
    scan: [0.038, 0.032, 0.05],
  },
  falcon: {
    u: 0.0078,
    cargo: [0.05, -0.024, 0.04, 0.04, 0.007],
    scan: [0.036, 0.02, -0.07],
  },
  rv: {
    u: 0.0092,
    cargo: [0.085, -0.02, -0.0325, 0.014, 0.009],
    cargoSeat: 'down',
    scan: [0, 0.052, 0.045],
  },
  cruiser: {
    u: 0.011,
    cargo: [0.042, -0.08, 0.062, 0.045, 0.0085],
    scan: [0, -0.002, -0.088],
  },
};

// (shipModelsCore's pivot for a fighter: LENGTH / BUILT, 0.26 / 0.36)
const PIVOT = 0.26 / 0.36;
const grow = (v, f) => (typeof v === 'number' ? +(v * f).toFixed(5) : Array.isArray(v) ? v.map((w) => grow(w, f)) : v);
const AS_THEY_ARE = new Set(['cargoSeat']); // (a way: not a length)
// The Star Destroyer's, set out at BUILT's size straight from its model's box
// (shipModelsCore.js's DESTROYER, the fleet's hull), not through the fit
// probe: the seat pass settles each look on the hull it finds. Its hold goes
// under the wedge beside the keel, its dish on the upper plates.
const SET_OUT = {
  destroyer: {
    u: 0.006,
    cargo: [0.044, -0.038, 0.062, 0.04, 0.007],
    scan: [0.05, -0.006, 0.06],
  },
};
export const MOUNTS = Object.fromEntries([
  ...Object.entries(MEASURED).map(([kind, at]) => [kind, Object.fromEntries(Object.entries(at).map(([key, v]) => [key, AS_THEY_ARE.has(key) ? v : grow(v, 1 / PIVOT)]))]),
  ...Object.entries(SET_OUT),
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
};
