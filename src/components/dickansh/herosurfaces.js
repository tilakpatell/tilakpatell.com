// What the party's ground and its gold are made of, close up: the lawn and
// the turf beside the carpet wear the house's grass scan over their own
// colour (the lawn keeps its mown stripes, ./herogrounds.js's picture, and
// takes the blades' grain and relief, so the coloured lights catch it), the
// drive under the carpet the house's sandstone, the carpet the museum's
// velvet nap (public/dickansh/tex/velvet, Poly Haven's, ../../lib/three/core
// wear()'s way: laid over the world, not the box's stretched UVs) so it reads
// as a pile and not a red sheet, and the gold of the posts, the ropes' heads
// and the arches handling marks from the house's metal plate, with the
// night's reflections turned up so it reads as metal.
//
// No file is added for the lawn, the turf, the drive or the gold: they are the
// house kit's scans (public/cc0/galaxy), the sandstone already loaded for the
// mansion's stone; the grass (740 KB) and the metal plate (250 KB) are new to
// the party's download unless the island's stations had them already. The
// velvet's relief is 512 a side, 9 KB. None of it on low: there
// the ground stays its flat colours, as it was (the cheap path).
//
// dressGround(kit, { detail }) → Promise (settles when the scans are in); the
//   materials are worn at once on stand-ins, so no shader is made again when
//   the pictures arrive (../../lib/three/core dress's `keep`)

import * as THREE from 'three';
import { dress, wear } from '../../lib/three/core';
import { anisoFor } from './filtering';

const VELVET = '/dickansh/tex/velvet/normal.webp';
const NAP_METRES = 0.45; // (a repeat of the nap: the scan is a hand's breadth of cloth, drawn a little larger for a carpet's coarser pile)

// (a picture at one brightness, so the wear's colour part does nothing: only the nap's relief)
function flat(v) {
  const t = new THREE.DataTexture(Uint8Array.from([v, v, v, 255]), 1, 1);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

export function dressGround(kit, { detail = 'high' } = {}) {
  if (detail === 'low') return Promise.resolve();
  const lawn = kit.mat('lawn');
  const turf = kit.mat('turf');
  const paving = kit.mat('paving');
  const carpet = kit.mat('carpet');
  const gold = kit.mat('gold');
  // (grass is never quite dull: wet at night, a light sweeping over it leaves a sheen)
  lawn.roughness = 0.86;
  turf.roughness = 0.84;
  carpet.roughness = 0.82;
  // (the room the world lights its metal with is a dim one at the party: the gold wants more of it)
  gold.envMapIntensity = 3;
  gold.roughness = 0.3;
  const jobs = [
    dress({ lawn, turf }, { lawn: 'grass', turf: 'grass' }, { keep: true, strength: 0.6, normal: 1 }),
    dress({ paving }, { paving: 'stone' }, { keep: true, strength: 0.6, normal: 0.8 }),
    dress({ gold }, { gold: 'metal' }, { keep: true, strength: 0.25, normal: 0.35 }),
  ];
  // the carpet's nap: worn now on a flat relief, the velvet's put in when it's here
  const standIn = { map: kit.keep(flat(204)), normalMap: kit.keep(flat(0)) };
  standIn.normalMap.image.data.set([128, 128, 255, 255]);
  wear(carpet, standIn, { metres: NAP_METRES, strength: 0, normal: 0.9, mean: 0.8 });
  jobs.push(
    new THREE.TextureLoader()
      .loadAsync(VELVET)
      .then((t) => {
        kit.keep(t);
        t.colorSpace = THREE.NoColorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = anisoFor('ground');
        const u = carpet.userData.core;
        if (u) u.uCoreNormal.value = t;
      })
      .catch(() => {}),
  );
  return Promise.all(jobs).catch(() => {});
}
