// The capital ships' light. A Star Destroyer is a mile of grey plating, and
// lit as a fighter is, far from any star (the key at its floor, lighting.js)
// it was a dark shape on the dark, its dagger lost against the sky. So its
// hull takes the light as your own ship's does (livery.js's rim and fill),
// and more of both: the fill whole and then some on its shade side (a hero
// ship's takes 0.6 of it), and a stronger line of light on its edges, half
// the fill's colour and half the key's complement, so its outline reads
// whatever lights the rest. No paint: its texture as it is. The fill comes
// to it all but grey (`grey`, livery.js's uFillGrey): the map's cool fill is
// blue and from below, and taken whole and then some it laid the map's blue
// over a grey hull's underside, where the films saw it; its strength stays.
//
// Its model's materials are taught once, as the model comes (glbFleet.js's
// `dress`, before its shaders are made): every copy of it shares them, so a
// capital ship dropping in doesn't stall a frame. The built stand-in, flown
// while the model hasn't come, is taught the same as it's built (the scene
// builds every ship through `standIn`), so the one that drops in before its
// model has is no dark slab either: in place, its materials being its own
// (trafficKit.js's, one kit a ship), so nothing's copied however many are.
//
// CAPITAL_LIGHT = { key, fill, rim, grey }: how a capital ship's hull takes the light
// createCapitalLight({ make }) → { dress(kind, holder), standIn(kind, model), rim({ colour, dir, key, back }), dispose() }
//   make: the livery to teach with (livery.js's createLivery, the default)
//   dress: the fleet's hook, a capital ship's model (capitalRules.js's LENGTH) only
//   standIn: a built one (trafficModels.js's), handed back; taught if it's a capital ship's stand-in
//     (one with a model it flies till that's come, glbFleet.js's GLB), else as it was built
//   rim: the scene's light each frame, as your ship's livery has it
//
// And each capital ship's materials are taught its own light probe as they're dressed (lib/three/light/ownProbe.js:
// the near worlds' light seen from its own centre, not the flown ship's), so their programs are made with it once;
// the space light (./spaceLight.js) sets each copy's own nine numbers as it's drawn.

import { LENGTH } from './capitalRules';
import { GLB } from './glbFleet';
import { createLivery } from './livery';
import { teachOwnProbe } from '../../lib/three/light/ownProbe';

export const CAPITAL_LIGHT = Object.freeze({ key: 1, fill: 1.8, rim: 0.9, grey: 0.8 });
// (the paint stays off, so the fit only has to be one: a plain panel's)
const FIT = Object.freeze({ mid: 0.5, marks: [0.5, 0.6], keep: 0 });

// (every lit material of a capital ship's, once each)
const ownProbe = (root) => root?.traverse?.((o) => o.isMesh && [].concat(o.material).forEach((m) => teachOwnProbe(m)));

export function createCapitalLight({ make = createLivery } = {}) {
  const livery = make({ light: CAPITAL_LIGHT });
  return {
    dress(kind, holder) {
      if (!(kind in LENGTH)) return;
      livery.apply(holder, FIT, { clone: true });
      ownProbe(holder);
    },
    standIn(kind, model) {
      // (whether it flies till its model comes or, an Imperial one, only when its file never does: glbFleet.js)
      if (kind in LENGTH && GLB[kind]) {
        livery.apply(model.group, FIT);
        ownProbe(model.group);
      }
      return model;
    },
    rim: (light) => livery.rim(light),
    dispose: () => livery.dispose(),
  };
}
