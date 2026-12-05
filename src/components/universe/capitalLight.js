// The capital ships' light. A Star Destroyer is a mile of grey plating, and
// lit as a fighter is, far from any star (the key at its floor, lighting.js)
// it was a dark shape on the dark, its dagger lost against the sky. So its
// hull takes the light as your own ship's does (livery.js's rim and fill),
// and more of both: the fill whole and then some on its shade side (a hero
// ship's takes 0.6 of it), and a stronger line of light on its edges, half
// the fill's colour and half the key's complement, so its outline reads
// whatever lights the rest. No paint: its texture as it is.
//
// Its model's materials are taught once, as the model comes (glbFleet.js's
// `dress`, before its shaders are made): every copy of it shares them, so a
// capital ship dropping in doesn't stall a frame. The built stand-in, flown
// only while the model hasn't come, is lit as it always was.
//
// CAPITAL_LIGHT = { key, fill, rim }: how a capital ship's hull takes the light
// createCapitalLight({ make }) → { dress(kind, holder), rim({ colour, dir, key }), dispose() }
//   make: the livery to teach with (livery.js's createLivery, the default)
//   dress: the fleet's hook, a capital ship's model (capitalRules.js's LENGTH) only
//   rim: the scene's light each frame, as your ship's livery has it

import { LENGTH } from './capitalRules';
import { createLivery } from './livery';

export const CAPITAL_LIGHT = Object.freeze({ key: 1, fill: 1.8, rim: 0.9 });
// (the paint stays off, so the fit only has to be one: a plain panel's)
const FIT = Object.freeze({ mid: 0.5, marks: [0.5, 0.6], keep: 0 });

export function createCapitalLight({ make = createLivery } = {}) {
  const livery = make({ light: CAPITAL_LIGHT });
  return {
    dress(kind, holder) {
      if (kind in LENGTH) livery.apply(holder, FIT, { clone: true });
    },
    rim: (light) => livery.rim(light),
    dispose: () => livery.dispose(),
  };
}
