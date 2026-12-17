// The Projects station as a module of the owner’s runner (his
// stations/projects.js, the contract his home/README.md gives): its rooms as
// zones, what it builds and in what order, where its sun’s shadow reaches and
// which rooms keep moving while you are outside. ../stage.js stages it.
// The hangar is plan.js’s HANGAR, built for a ship its true size, so the sun
// and the hangar’s cube are taken over the larger room.
//
//   default: { id, hub, zoneOrder, farZones, cones, scans, sun: { center, bounds }, zones(createZone), build(ctx, step) }
//     cones: the room the cones round pad 01 tumble in (../cones.js), the hangar’s box

import { BAYS, buildBay, buildDeck, buildHangar, buildPromenade, buildSky } from './world';
import { HANGAR } from './plan';
import { exDeck, exDevspace, exGPU, exGameBoy, exOpenSource } from './exhibits';
import { buildExterior } from './exterior';
import { dressBays, dressDeck, dressPromenade } from './dress';
import { buildHangarControls, buildMarkers } from './interact';

export default Object.freeze({
  id: 'projects',
  hub: 'hangar',
  zoneOrder: Object.freeze(['bayA', 'bayB', 'bayC', 'bayD', 'deck', 'hangar', 'prom']),
  farZones: Object.freeze(['bayA', 'bayB', 'deck', 'hangar']),
  // (the scanned surfaces each room wears, fetched as the room is neared: lib/three/built/scanned.js, ../stage.js)
  scans: Object.freeze({ hangar: Object.freeze(['sDeck', 'sWall']) }),
  cones: Object.freeze({ x0: HANGAR.x0, x1: HANGAR.x1, z0: HANGAR.z0, z1: HANGAR.z1 }),
  // (his [[-58, 103], [-8, 35], [-40, 33]], over the larger hangar)
  sun: Object.freeze({ center: [39, 8, -3], bounds: [[HANGAR.x0 - 36, 103], [-8, HANGAR.h + 19], [-40, HANGAR.z1 + 3]] }),
  zones(createZone) {
    const Z = {};
    // (the hangar’s room is plan.js’s HANGAR: its cube is taken a third of the way up, over pad 01)
    Z.hangar = createZone('hangar', [HANGAR.x0, 0, HANGAR.z0], [HANGAR.x1, HANGAR.h, HANGAR.z1], [HANGAR.pads[0].x, HANGAR.h * 0.42, HANGAR.pads[0].z + 14], { exposure: 1.0 });
    Z.prom = createZone('prom', [23, 0, 8], [74, 5, 16], [48, 2.6, 12], { exposure: 1.0 });
    for (const k of Object.keys(BAYS)) {
      const B = BAYS[k];
      const z0 = B.front ? -6 : 16.6;
      const z1 = B.front ? 7.4 : 30;
      Z[k] = createZone(k, [B.cx - 8, 0, z0], [B.cx + 8, 6.5, z1], [B.cx, 3.2, (z0 + z1) / 2 + (B.front ? 2 : -2)], { exposure: B.front ? 1.0 : 1.12 });
    }
    Z.deck = createZone('deck', [74, 0, -2], [100, 8, 26], [87, 4, 12], { exposure: 1.1 });
    Z.ext = createZone('ext', [-600, -600, -600], [600, 600, 600], [0, 70, -110], { exposure: 0.8, envIntensity: 2.4 });
    Z.ext.contains = () => false;
    Z.bayB.sunDyn = true;
    Z.deck.sunDyn = true;
    return Z;
  },
  async build(ctx, step) {
    const Z = ctx.zones;
    await step(0.38, 'Assembling the hangar');
    buildSky(ctx);
    buildHangar(ctx);
    await step(0.42, 'Building the promenade and bays');
    buildPromenade(ctx);
    for (const k of Object.keys(BAYS)) buildBay(ctx, k);
    buildDeck(ctx);
    await step(0.44, 'Cladding the hull');
    buildExterior(ctx);
    dressPromenade(ctx);
    dressBays(ctx);
    dressDeck(ctx);
    await step(0.5, 'Installing exhibits');
    exGameBoy(ctx);
    exOpenSource(ctx);
    await step(0.52, 'Installing exhibits');
    exGPU(ctx);
    exDevspace(ctx);
    await step(0.54, 'Installing exhibits');
    exDeck(ctx);
    await step(0.58, 'Towing the ship onto pad 01');
    if (ctx.loadShip) await ctx.loadShip().catch(() => {});
    buildHangarControls(ctx);
    buildMarkers(ctx);
    Z.ext.rig = { spots: [Z.hangar.rig.spots[0], Z.bayA.rig.spots[0], Z.bayB.rig.spots[0], Z.deck.rig.spots[0]], points: [Z.deck.rig.points[1], Z.bayA.rig.points[1], Z.bayB.rig.points[1], Z.deck.rig.points[2]] };
  },
});
