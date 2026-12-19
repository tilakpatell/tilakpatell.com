// The Home station, the concourse, as a module of the owner’s runner (his
// stations/home.js, the contract his home/README.md gives): its rooms as
// zones, what it builds and in what order, where its sun’s shadow reaches and
// which rooms keep moving while you are outside. ../stage.js stages it. The
// hangar is ./plan.js’s, built for a ship its true size, so its cube is taken
// over its middle and the sun’s shadow reaches over the larger bay, its wings
// and the halo hung over it.
//
//   default: { id, hub, zoneOrder, farZones, scans, sun: { center, bounds, outside }, zones(createZone), build(ctx, step) }

import { S } from '../../../../../../lib/three/built/kit';
import { buildSky } from '../worldSky';
import { AB, CB, GB, HB, LB, OB, SB } from './plan';
import { surfaces } from './surfaces';
import { buildHangar, buildLobby } from './hangar';
import { buildAtrium } from './atrium';
import { buildCantina } from './cantina';
import { buildGarden } from './garden';
import { buildGallery, buildScreen } from './gallery';
import { buildExterior } from './exterior';

const LIFT = HB.h - 14; // metres his bay’s roof went up (./exterior.js hangs the halo that much higher)

export default Object.freeze({
  id: 'home',
  hub: 'hangar',
  zoneOrder: Object.freeze(['lobby', 'atrium', 'cantina', 'garden', 'gallery', 'screen', 'hangar']),
  farZones: Object.freeze(['hangar', 'garden', 'gallery', 'atrium']),
  // (the scanned surfaces each room wears, fetched as the room is neared: lib/three/built/scanned.js, ../stage.js)
  scans: Object.freeze({ atrium: Object.freeze(['sWalnut']) }),
  // (his [[-46, 46], [-4, 27], [-31, 51]]. Inside, every room the sun can reach through the mouth and the glass, and
  // nothing more: the cantina’s and the garden’s outer walls, the floor to the bay’s roof, the mouth to the gallery’s
  // back wall; a shadow’s texel is about half the area it was over the hull’s box, 3.2 by 1.9 cm at High’s 4096.
  // Outside, the larger bay, its wings and the halo)
  sun: Object.freeze({
    center: [0, 6, (HB.z0 + SB.z1) / 2],
    bounds: [[CB.x0 - 0.8, GB.x1 + 0.8], [-2, HB.h + 2], [HB.z0 - 3, SB.z1 + 1]],
    outside: [[HB.x0 - 34, HB.x1 + 34], [-4, 27 + LIFT], [HB.z0 - 3, 51]],
  }),
  zones(createZone) {
    const Z = {},
      z = (k, B, probe, o) => {
        Z[k] = createZone(k, [B.x0, 0, B.z0], [B.x1, B.h, B.z1], probe, o);
      };
    // (the hangar’s cube is taken over its middle, as high up it as his was: his [0, 6, −12] in a bay 28 deep and 14 tall)
    z('hangar', HB, [0, HB.h * (6 / 14), (HB.z0 + HB.z1) / 2], { exposure: 1.0 });
    z('lobby', LB, [0, 2.6, 5.2], { exposure: 1.0 });
    z('atrium', AB, [-4, 3.6, 15], { exposure: 1.0 });
    z('cantina', CB, [-33, 2.6, 17.4], { exposure: 1.4 });
    z('garden', GB, [31, 4.6, 14], { exposure: 1.0 });
    z('gallery', OB, [16, 3.4, 32], { exposure: 1.3 });
    z('screen', SB, [0, 4.2, 32], { exposure: 1.25 });
    Z.ext = createZone('ext', [-600, -600, -600], [600, 600, 600], [0, 70, -110], { exposure: 0.8, envIntensity: 2.4 });
    Z.ext.contains = () => false;
    Z.atrium.sunDyn = false;
    return Z;
  },
  async build(ctx, step) {
    const M = surfaces(ctx),
      Z = ctx.zones,
      tick = () => new Promise((r) => setTimeout(r, 0));
    await step(0.38, 'Assembling the bay');
    buildSky(ctx, { planetDir: [0.55, -0.5, 0.67] });
    buildHangar(ctx, M);
    buildLobby(ctx, M);
    await step(0.42, 'Raising the dome and hanging the orrery');
    buildAtrium(ctx, M);
    await tick();
    await step(0.46, 'Stocking the cantina');
    buildCantina(ctx, M);
    await tick();
    await step(0.5, 'Planting the garden');
    await buildGarden(ctx, M);
    await tick();
    await step(0.54, 'Glazing the gallery and hanging the screen');
    buildGallery(ctx, M);
    buildScreen(ctx, M);
    await tick();
    await step(0.58, 'Plating the hull');
    buildExterior(ctx, M);
    // (his visiting ship and its “inspect” are the dock’s: it lands whoever flies in)
    S.markers(ctx);
    Z.ext.rig = { spots: [Z.hangar.rig.spots[0], Z.garden.rig.spots[0], Z.atrium.rig.spots[0], Z.gallery.rig.spots[0]], points: [Z.hangar.rig.points[3], Z.garden.rig.points[0], Z.gallery.rig.points[0], Z.atrium.rig.points[0]] };
  },
});
