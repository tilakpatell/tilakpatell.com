// The Experience station, the hall of roles, as a module of the owner’s runner
// (his stations/experience.js, the contract his home/README.md gives): its
// rooms as zones, what it builds and in what order, where its sun’s shadow
// reaches and which rooms keep moving while you are outside. ../stage.js
// stages it. The hangar is ./plan.js’s, built for a ship its true size, so
// its cube is taken over its middle and the sun’s shadow reaches over the
// larger bay.
//
//   default: { id, hub, zoneOrder, farZones, sun: { center, bounds }, walkMask, zones(createZone), build(ctx, step) }

import { S } from '../../../../../../lib/three/built/kit';
import { buildSky } from '../worldSky';
import { HB, LB, NB, RB, IB, SB, RDOME, walkMask } from './plan';
import { surfaces } from './surfaces';
import { buildHangar, buildLobby } from './hangar';
import { buildNave } from './nave';
import { buildRotunda, buildInstruments, buildScreen } from './wings';
import { buildExterior } from './exterior';

export default Object.freeze({
  id: 'experience',
  hub: 'hangar',
  zoneOrder: Object.freeze(['lobby', 'nave', 'rotunda', 'instr', 'screen', 'hangar']),
  farZones: Object.freeze(['hangar', 'nave', 'rotunda']),
  // (his [[-36, 42], [-6, 32], [-31, 59]], over the larger bay)
  sun: Object.freeze({
    center: [2, 6, (HB.z0 + 59) / 2],
    bounds: [
      [HB.x0 - 6, HB.x1 + 6],
      [-6, 32 + (HB.h - 14)],
      [HB.z0 - 3, 59],
    ],
  }),
  walkMask,
  zones(createZone) {
    const Z = {},
      z = (k, B, probe, o, h) => {
        Z[k] = createZone(k, [B.x0, 0, B.z0], [B.x1, h || B.h, B.z1], probe, o);
      };
    // (the hangar’s cube is taken over its middle, as high up it as his was: his [0, 6, −12] in a bay 28 deep and 14 tall)
    z('hangar', HB, [0, HB.h * (6 / 14), (HB.z0 + HB.z1) / 2], { exposure: 1.12 });
    z('lobby', LB, [0, 2.6, 5.2], { exposure: 1.15 });
    z('nave', NB, [0, 4.4, 26.4], { exposure: 1.3, envIntensity: 1.5 }, 13);
    z('rotunda', RB, [RDOME.x - 3.5, 4.4, RDOME.z + 3], { exposure: 1.3 }, 14);
    z('instr', IB, [-22, 3, 40.6], { exposure: 1.3 });
    z('screen', SB, [0, 4.2, 48], { exposure: 1.25 });
    Z.ext = createZone('ext', [-600, -600, -600], [600, 600, 600], [0, 70, -110], { exposure: 0.8, envIntensity: 2.4 });
    Z.ext.contains = () => false;
    return Z;
  },
  async build(ctx, step) {
    const M = surfaces(ctx),
      tick = () => new Promise((r) => setTimeout(r, 0));
    await step(0.38, 'Assembling the bay');
    buildSky(ctx, { planetDir: [-0.62, -0.42, 0.66] });
    buildHangar(ctx, M);
    buildLobby(ctx, M);
    await step(0.42, 'Raising the nave and setting the six alcoves');
    await buildNave(ctx, M);
    await tick();
    await step(0.48, 'Winding the timeline up in the rotunda');
    buildRotunda(ctx, M);
    await tick();
    await step(0.52, 'Hanging the armillary');
    buildInstruments(ctx, M);
    await tick();
    await step(0.55, 'Hanging the screen');
    buildScreen(ctx, M);
    await tick();
    await step(0.58, 'Plating the hull');
    buildExterior(ctx, M);
    // (his visiting ship and its “inspect” are the dock’s: it lands whoever flies in)
    S.markers(ctx);
  },
});
