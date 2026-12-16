// The Experience station, the hall of roles, as a module of the owner’s runner
// (his stations/experience.js, the contract his home/README.md gives): its
// rooms as zones, what it builds and in what order, where its sun’s shadow
// reaches. ../stage.js stages it. The hangar is ./plan.js’s, built for a ship
// its true size, so its cube is taken over its middle. Built so far: the sky,
// the hangar and the lobby (the nave, its alcoves, the wings and the hull are
// still his alone: docs/superpowers/left/home-insides/experience-on-the-module-stage.md).
//
//   default: { id, hub, zoneOrder, farZones, sun: { center, bounds }, walkMask, zones(createZone), build(ctx, step) }

import { S } from '../../../../../../lib/three/built/kit';
import { buildSky } from '../worldSky';
import { HB, LB, walkMask } from './plan';
import { surfaces } from './surfaces';
import { buildHangar, buildLobby } from './hangar';

export default Object.freeze({
  id: 'experience',
  hub: 'hangar',
  zoneOrder: Object.freeze(['lobby', 'hangar']),
  farZones: Object.freeze(['hangar']),
  // (his [[-36, 42], [-6, 32], [-31, 59]], over the larger bay)
  sun: Object.freeze({ center: [2, 6, (HB.z0 + 59) / 2], bounds: [[HB.x0 - 6, HB.x1 + 6], [-6, 32 + (HB.h - 14)], [HB.z0 - 3, 59]] }),
  walkMask,
  zones(createZone) {
    const Z = {},
      z = (k, B, probe, o) => {
        Z[k] = createZone(k, [B.x0, 0, B.z0], [B.x1, B.h, B.z1], probe, o);
      };
    // (the hangar’s cube is taken over its middle, as high up it as his was: his [0, 6, −12] in a bay 28 deep and 14 tall)
    z('hangar', HB, [0, HB.h * (6 / 14), (HB.z0 + HB.z1) / 2], { exposure: 1.12 });
    z('lobby', LB, [0, 2.6, 5.2], { exposure: 1.15 });
    Z.ext = createZone('ext', [-600, -600, -600], [600, 600, 600], [0, 70, -110], { exposure: 0.8, envIntensity: 2.4 });
    Z.ext.contains = () => false;
    return Z;
  },
  async build(ctx, step) {
    const M = surfaces(ctx),
      Z = ctx.zones;
    await step(0.38, 'Assembling the bay');
    buildSky(ctx, { planetDir: [-0.62, -0.42, 0.66] });
    buildHangar(ctx, M);
    buildLobby(ctx, M);
    // (his visiting ship and its “inspect” are the dock’s: it lands whoever flies in)
    S.markers(ctx);
    Z.ext.rig = { spots: [Z.hangar.rig.spots[0]], points: [Z.hangar.rig.points[3]] };
  },
});
