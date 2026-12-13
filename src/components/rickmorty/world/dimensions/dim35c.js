// Dimension 35-C (the pilot): the forest of Mega Trees, trunks as wide as
// houses going up out of sight, roots like walls, an amber dusk with two
// moons, stands of violet foliage overhead, the seeds
// themselves pink and warm. Rick waits by the biggest tree and the
// Federation's patrols walk the forest (./destinations.js).

import { BALL } from '../interiors/shell';
import { specks, stage } from './stage';

const LIGHT = { sun: [0xffdfac, 1.65], hemi: [0xc4d6ef, 0x394e62, 1.05], fog: [0xe8ba99, 52, 235] };

export async function buildDim35c(kit) {
  const S = stage(kit, 'dim35c', { ground: specks('#469a94', ['#40918b', '#58aaa3', '#357e7f'], 53, 2000, 2), groundTile: 6 });
  const { R, P } = S;

  // The trunks fill the existing collision circles around the seed clearings.
  const trees = [
    [0, -24, 3.2],
    [-14, -16, 2.6],
    [16, -18, 2.8],
    [-22, 12, 2.4],
    [24, 14, 2.6],
    [26, -6, 2.2],
    [-30, -4, 2.0],
    [8, 26, 2.4],
  ];
  for (const [i, [dx, dz, r]] of trees.entries()) {
    const tall = i % 2 === 0;
    // The authored root flare follows the collision circle at each seed tree.
    S.plant(tall ? 'TallThick_5' : 'TallThick_2', dx, dz, r * (tall ? 12.9 : 10.7), i * 1.37);
  }
  // the seeds, pink and warm, where the data's spots are
  for (const [dx, dz, y] of [
    [-12, -14.4, 1.0],
    [14, -16.4, 0.4],
    [-20, 10, 0.3],
  ]) R.frame(...P(dx, dz), 0).glow(BALL, 0xff9ad8, 1.4, 0, y, 0, 0, 0.42, 0.5, 0.42).ball(0xd86ab8, 0, y, 0, 0.36, 1.2);
  // more seeds high up, out of reach, and ferns about the roots
  for (const [i, [dx, dz]] of trees.entries()) for (let k = 0; k < 3; k++) R.frame(...P(dx, dz), 0, { list: 'fixed' }).glow(BALL, 0xff9ad8, 1.2, Math.cos(k * 2 + i) * 2.4, 8 + k * 5, Math.sin(k * 2 + i) * 2.4, 0, 0.5);
  for (let k = 0; k < 30; k++) {
    S.plant('Fern_2', -32 + (k * 17) % 64, -20 + ((k * 13) % 40), 0.65 + (k % 4) * 0.16, k);
  }
  S.people();
  return S.done(LIGHT, () => {});
}
