// The Great Hall’s pictures and armour (the owner’s “more pictures”: the
// hall’s ends were bare stone): two great tapestries either side of the doors
// over the hourglasses and two flanking the high window behind the dais;
// portraits of old heads of the school up between the windows, two to each
// bay, either side of its shaft; the stretch of each long wall by the dais,
// over the fireplaces, hung close; a suit of armour either side of the doors.
// All into the hall’s kit and its one gallery (paintings/hung.js).
//
//   hallPictures(kit, { W, L, tier })

import { pictureSpot, hangWall } from './paintings/hung';
import { armour } from './dressing/armour';

const TRUSSES = [-25, -18.6, -12.2, -5.8, 0.6, 7, 13.4, 19.8];

export function hallPictures(kit, { W, L, tier = 'high' }) {
  // (low only gets cheaper: the hall there is as it was)
  if (tier === 'low') return;
  // the ends: tapestries hung from rods
  for (const x of [-6.7, 6.7]) pictureSpot(kit, { at: [x, 8.9, L - 0.09], ry: Math.PI, w: 3.8, h: 5.2, kinds: ['tapestry'], frame: 'rod', fine: false });
  for (const x of [-7.3, 7.3]) pictureSpot(kit, { at: [x, 7.0, -L + 0.09], ry: 0, w: 3.0, h: 4.6, kinds: ['tapestry'], frame: 'rod', fine: false });
  armour(kit, { at: [-4.3, 0, L - 1.0], ry: Math.PI });
  armour(kit, { at: [4.3, 0, L - 1.0], ry: Math.PI });
  for (const side of [-1, 1]) {
    const x = side * (W - 0.07);
    const ry = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    // between the windows, either side of each bay’s shaft, high
    for (const z of TRUSSES.slice(3)) for (const d of [-1, 1]) pictureSpot(kit, { at: [x, 7.4, z + d * 0.98], ry, w: 1.05, h: 1.45, kinds: ['portrait'], frame: 'gilt', fine: false });
    // by the dais: the wall from the end to the first window, clear of the shafts and the fireplace’s hood
    const zOf = (u) => (side < 0 ? -u : u);
    const avoid = [...TRUSSES.slice(0, 3).map((z) => [zOf(z) - 0.5, zOf(z) + 0.5].sort((a, b) => a - b).concat([0, 20])), [Math.min(zOf(-21.2), zOf(-18)), Math.max(zOf(-21.2), zOf(-18)), 0, 7.2]];
    const [u0, u1] = side < 0 ? [10.6, 27.4] : [-27.4, -10.6];
    hangWall(kit, { id: `hall:${side}`, at: [x, 0, 0], ry, u0, u1, v0: 4.4, v1: 11.6, avoid, seed: 41 + side, min: 0.8, max: 2.2, gap: 0.4, kinds: ['portrait', 'portrait', 'landscape', 'hunt', 'feast'], fine: false });
  }
}
