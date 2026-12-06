// The King's throne, in the middle of the dance floor: his dais
// raised on a step all round (each rise a stride's, so a walker steps up it),
// ivory marble in gold rims; behind him and his backup dancers a temple
// tower in gold, tier on tier like a gopuram, his name lit across its foot
// in Telugu and English; and a brass lamp either side of the dais, burning.
// Nothing here is a person: he and his dancers are ./heroset.js's.
//
// THRONE: the numbers, kept with the walk's (./partywalk.js): the dais's
//   top and reach, the step's, the tower's place and size
// buildThrone(kit, scene, { dais: [rimMat, topMat], fx, detail }) → { flames, update(dt, t) }
//   (on low detail the lamps' flames light nothing: no point light)
//   (`fx(o)` is heroset's: it keeps a spark draw and adds it to the scene)

import * as THREE from 'three';
import { neonSign } from './herokit';
import { makeFx } from './herofx';
import { THRONE } from './partywalk';
import { nameOf, upper } from './names';

export { THRONE };

// the tower's tiers, bottom up: [width, height] as parts of the whole
const TIERS = [
  [1, 0.3],
  [0.82, 0.2],
  [0.66, 0.17],
  [0.5, 0.14],
  [0.36, 0.11],
];

export function buildThrone(kit, scene, { dais, fx, detail = 'high' }) {
  const { x, z, top, r, step, stepR, tower } = THRONE;
  const [rim, marble] = dais;
  // the step, then the dais on it, each a gold rim under its marble
  kit.add('cyl', rim, { p: [x, step / 2, z], s: [stepR * 2, step, stepR * 2] });
  kit.add('cyl', marble, { p: [x, step + 0.005, z], s: [stepR * 2 - 0.2, 0.01, stepR * 2 - 0.2] });
  kit.add('cyl', rim, { p: [x, (step + top) / 2, z], s: [r * 2, top - step, r * 2] });
  kit.add('cyl', marble, { p: [x, top + 0.005, z], s: [r * 2 - 0.25, 0.01, r * 2 - 0.25] });

  // the tower: tiers of gold, a dark band and a finial on each, a kalasam on top
  const gold = kit.mat('throneGold', { color: 0xffc94a, metalness: 0.85, roughness: 0.22, emissive: 0x6a3a00, emissiveIntensity: 0.6 });
  const band = kit.mat('throneBand', { color: 0x5a0a14, roughness: 0.55 });
  let y = 0;
  const bulbs = [];
  TIERS.forEach(([w, h], i) => {
    const W = tower.w * w;
    const H = tower.h * h;
    // (bulbs along each tier's top edge and up its corners, as a pandal's are strung)
    const front = tower.z + (tower.d - i * 0.08) / 2 + 0.04;
    for (let k = 0; k <= Math.round(W / 0.45); k++) bulbs.push(new THREE.Vector3(x - W / 2 + (k * W) / Math.round(W / 0.45), y + H, front));
    for (const s of [-1, 1]) for (let k = 1; k < Math.round(H / 0.45); k++) bulbs.push(new THREE.Vector3(x + s * W / 2, y + (k * H) / Math.round(H / 0.45), front));
    kit.add('box', gold, { p: [x, y + H / 2, tower.z], s: [W, H, tower.d - i * 0.08] });
    kit.add('box', band, { p: [x, y + H - 0.12, tower.z + 0.02], s: [W + 0.12, 0.16, tower.d - i * 0.08 + 0.1] });
    for (const s of [-1, 1]) kit.add('cone', gold, { p: [x + s * (W / 2 - 0.2), y + H + 0.25, tower.z], s: [0.18, 0.5, 0.18] });
    y += H;
  });
  scene.add(kit.beads(bulbs, [0xfff1c4, 0xffb13a, 0xff4fa8], 0.07, 3));
  kit.add('sphere', gold, { p: [x, y + 0.35, tower.z], s: [0.7, 0.8, 0.7] });
  kit.add('cone', gold, { p: [x, y + 1.0, tower.z], s: [0.22, 0.7, 0.22] });

  // his name across the tower's foot, lit
  const name = neonSign(kit, [{ text: nameOf('kingTe'), color: '#ffd23a', size: 130 }, { text: upper('king'), color: '#ff4fa8', size: 140 }], { w: tower.w * 0.9, h: 2.3, frame: '#ffd23a', k: 2.4 });
  // (high on the tower's foot, over his dancers' heads)
  name.position.set(x, tower.h * TIERS[0][1] + 0.9, tower.z + tower.d / 2 + 0.06);
  scene.add(name);

  // a brass lamp either side of the dais, in front of him, its flame a fountain of glow
  const brass = kit.mat('brass', { color: 0xc8902e, metalness: 1, roughness: 0.28 });
  const lamps = [-1, 1].map((s) => [x + s * (stepR + 0.9), z + 1.2]);
  for (const [lx, lz] of lamps) {
    kit.add('cyl', brass, { p: [lx, 0.6, lz], s: [0.5, 1.2, 0.5] });
    kit.add('sphere', brass, { p: [lx, 1.3, lz], s: [0.7, 0.3, 0.7] });
    kit.add('cyl', brass, { p: [lx, 1.48, lz], s: [0.9, 0.12, 0.9] });
  }
  const flames = fx(
    makeFx({ count: 2 * 180, kind: 'fountain', shape: 'glow', size: 0.32, from: (i) => [lamps[i % 2][0], 1.55, lamps[i % 2][1]], color: (i) => (i % 3 ? 0xff8a1e : 0xffd060), additive: true, life: 0.55, rate: 3.2, glow: 2.4, seed: 31 }),
  );
  const glow = new THREE.PointLight(0xffa040, 18, 9, 1.6);
  glow.position.set(x, 2.2, z + 1.4);
  if (detail !== 'low') scene.add(glow);

  return {
    flames,
    update(dt, t) {
      glow.intensity = 16 + Math.sin(t * 17) * 2 + Math.sin(t * 7.3) * 2;
    },
  };
}
