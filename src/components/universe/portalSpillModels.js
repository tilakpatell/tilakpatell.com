// The Curve Rift's other junk: nine finished models (public/models/gen3d/rift-*,
// the owner's own, credited in public/games/credits.json), thrown out of the
// portal with the things of portalSpillProps.js and beside them, never in
// their place. This is the list, as numbers (tested in Node);
// portalSpillModelLoad.js loads one, portalSpill.js throws it.
//
// MODEL_THINGS[kind]: { file, metres, glow }. `file` the model's name in
//   public/models/gen3d (its four cuts by detail level, lib/three/gen3d.js);
//   `metres` its longest side, as big as the real thing; `glow` where it is lit
//   from inside: the colour of the parts that shine, picked out of its own
//   base colour by hue (0 … 1 round the wheel), how far from that hue still
//   counts (`width`), and how grey a part may be and still shine (`sat`).
// MODEL_KINDS: the nine, in order.
// COUCH_METRES: how long the couch of portalSpillProps.js stands for (its
//   geometry is about one unit across): the measure the nine are sized against,
//   so a palm-sized thing comes out palm-sized beside it.
// modelScale(kind, couch) → the scale a model a unit long (portalSpillModelLoad.js
//   fits each so) is drawn at, beside a couch drawn `couch` long: its real size.

const glow = (deg, width, gain, sat = 0.3) => Object.freeze({ hue: deg / 360, width: width / 360, sat, gain });

export const MODEL_THINGS = Object.freeze({
  battery: Object.freeze({ file: 'rift-microverse-battery', metres: 0.34, glow: glow(188, 24, 2.6) }),
  butterbot: Object.freeze({ file: 'rift-butter-robot', metres: 0.2, glow: null }),
  cablebox: Object.freeze({ file: 'rift-interdimensional-cable-box', metres: 0.42, glow: glow(192, 22, 2.4) }),
  fuelcell: Object.freeze({ file: 'rift-dark-matter-fuel-cell', metres: 0.46, glow: glow(268, 30, 2.8, 0.25) }),
  crystal: Object.freeze({ file: 'rift-death-crystal', metres: 0.09, glow: glow(305, 40, 2.2, 0.2) }),
  dogcap: Object.freeze({ file: 'rift-dog-intelligence-helmet', metres: 0.24, glow: null }),
  seeds: Object.freeze({ file: 'rift-mega-seeds', metres: 0.11, glow: null }),
  freezeray: Object.freeze({ file: 'rift-freeze-ray', metres: 0.38, glow: glow(198, 22, 2.4) }),
  saucetub: Object.freeze({ file: 'rift-szechuan-sauce-tub', metres: 0.06, glow: null }),
});
export const MODEL_KINDS = Object.freeze(Object.keys(MODEL_THINGS));
export const isModelThing = (kind) => Object.hasOwn(MODEL_THINGS, kind);

export const COUCH_METRES = 2.1;

export const modelScale = (kind, couch) => (couch * MODEL_THINGS[kind].metres) / COUCH_METRES;

// How much a colour (linear rgb, 0 … 1) shines under a `glow`: 1 at its hue, saturated and not black, 0 away
// from it. The same sum the shader does (portalSpillModelLoad.js), here to be tested.
export function glowMask([r, g, b], { hue, width, sat }) {
  const most = Math.max(r, g, b);
  const least = Math.min(r, g, b);
  const s = most > 0 ? (most - least) / most : 0;
  const d = most - least;
  let h = 0;
  if (d > 0) {
    if (most === r) h = ((g - b) / d + 6) % 6;
    else if (most === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  const off = Math.abs((((h - hue + 0.5) % 1) + 1) % 1 - 0.5);
  const step = (a, b2, x) => {
    const k = Math.max(0, Math.min(1, (x - a) / (b2 - a)));
    return k * k * (3 - 2 * k);
  };
  return (1 - step(width * 0.6, width, off)) * step(sat, sat + 0.15, s) * step(0.04, 0.16, most);
}
