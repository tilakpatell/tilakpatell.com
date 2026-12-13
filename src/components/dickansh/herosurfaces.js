// What the party's ground and its gold are made of, close up: the lawn and
// the turf beside the carpet wear the house's grass scan over their own
// colour (the lawn keeps its mown stripes, ./herogrounds.js's picture, and
// takes the blades' grain and relief, so the coloured lights catch it), the
// drive under the carpet the house's sandstone, the carpet the museum's
// velvet nap (public/dickansh/tex/velvet, Poly Haven's, ../../lib/three/core
// wear()'s way: laid over the world, not the box's stretched UVs) so it reads
// as a pile and not a red sheet (its tufts a picture made here), and the gold of the posts, the ropes' heads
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
// dressGround(kit, { detail, carpet: { width, length } }) → Promise (settles when the scans are in); the
//   materials are worn at once on stand-ins, so no shader is made again when
//   the pictures arrive (../../lib/three/core dress's `keep`)
// dressProps(kit, { detail }) → Promise: the same for what's seen close on
//   foot, by the names the party's builders gave their materials (PROPS),
//   called once they're all made and before the kit is baked: the stalls'
//   timber its grain, the trusses', the scaffold's and the brass's metal
//   handling marks, the white plinths' and the pool deck's stone
// dressRoofs(kit, { detail }) → Promise: every roof at the party, the
//   mansion's and the neighbours' (one `roofTile` material in the kit), in
//   Poly Haven's interlocking clay tiles (public/dickansh/tex/rooftile,
//   scripts/party-textures.mjs: Mangalore's kind, 2.5 m a repeat) in place of
//   the tiles painted in code; their 512 copies on low and mid, the relief and
//   the roughness from mid up, on stand-ins until they're in
// lendEnvironment(scene, kit, { detail }) → dispose: the scene's own
//   environment lent to the ground and the gold as their own map, each at its
//   own strength (ENV), from the first frame it has one. three gives every
//   material of a scene its environment at the scene's one strength, a dim
//   room for the party (0.18, ./herostage.js), and ignores a material's own
//   `envMapIntensity` unless the map is the material's: so the lawn was near
//   black from above whatever its grain, and the gold barely metal. The same
//   picture as the scene's, so no shader is made again; no light is added.

import * as THREE from 'three';
import { dress, wear } from '../../lib/three/core';
import { carpetRunner } from './carpetrunner';
import { anisoFor } from './filtering';

const VELVET = '/dickansh/tex/velvet/normal.webp';
const NAP_METRES = 0.45; // (a repeat of the nap: the scan is a hand's breadth of cloth, drawn a little larger for a carpet's coarser pile)

// the carpet's pile, seen from above: a mid grey speckled with tufts a little lighter and darker,
// each a short stroke the way the pile lies, so the red reads as cloth and not a painted sheet
// (made here, 256 a side; it tiles, every tuft drawn again across the edge it crosses)
const PILE = 256;
function pileTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = PILE;
  const g = c.getContext('2d');
  g.fillStyle = 'rgb(128,128,128)';
  g.fillRect(0, 0, PILE, PILE);
  let r = 7;
  const rand = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (let k = 0; k < PILE * PILE * 0.45; k++) {
    const [x, y, l] = [rand() * PILE, rand() * PILE, 1.5 + rand() * 2.5];
    const v = rand() < 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${v},${v},${v},${0.05 + rand() * 0.12})`;
    for (const oy of [-PILE, 0, PILE]) g.fillRect(x, y + oy, 1, l);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = anisoFor('ground');
  return t;
}

// (a picture at one brightness: a flat relief until the velvet's is here)
function flat(v) {
  const t = new THREE.DataTexture(Uint8Array.from([v, v, v, 255]), 1, 1);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

// the carpet as a runner (./carpetrunner.js): its border, its worn middle and its brushed pile laid
// by its UVs, a tile a width square down its length; on low the picture alone, small
function layRunner(carpet, keep, { detail, width, length }) {
  const low = detail === 'low';
  const { map, normalMap, roughnessMap } = carpetRunner({ width, size: low ? 256 : 512 });
  const maps = low ? { map } : { map, normalMap, roughnessMap };
  for (const t of Object.values(maps)) t.repeat.set(1, length / width);
  for (const t of [map, normalMap, roughnessMap]) keep(t);
  Object.assign(carpet, maps);
  carpet.color.set(0xffffff);
  if (!low) carpet.normalScale.set(0.9, 0.9);
  carpet.needsUpdate = true;
}

export function dressGround(kit, { detail = 'high', carpet: runner } = {}) {
  if (runner) layRunner(kit.mat('carpet'), kit.keep, { detail, ...runner });
  if (detail === 'low') return Promise.resolve();
  const lawn = kit.mat('lawn');
  const turf = kit.mat('turf');
  const paving = kit.mat('paving');
  const carpet = kit.mat('carpet');
  const gold = kit.mat('gold');
  // (grass is never quite dull: wet at night, a light sweeping over it leaves a sheen)
  lawn.roughness = 0.78;
  turf.roughness = 0.84;
  carpet.roughness = runner ? 1 : 0.82; // (with the runner its roughness is its map's)
  gold.roughness = 0.3; // (and the night's room lent it, lendEnvironment: below)
  const jobs = [
    // (the blades' grain full strength: the lawn is dark at night, and a weaker grain was lost in it)
    dress({ lawn, turf }, { lawn: 'grass', turf: 'grass' }, { keep: true, strength: 1, normal: 1.3 }),
    dress({ paving }, { paving: 'stone' }, { keep: true, strength: 0.6, normal: 0.8 }),
    dress({ gold }, { gold: 'metal' }, { keep: true, strength: 0.25, normal: 0.35 }),
  ];
  // the carpet's nap: its pile now, on a flat relief, the velvet's relief put in when it's here
  const standIn = { map: kit.keep(pileTexture()), normalMap: kit.keep(flat(0)) };
  standIn.normalMap.image.data.set([128, 128, 255, 255]);
  wear(carpet, standIn, { metres: NAP_METRES, strength: runner ? 0.35 : 0.8, normal: 1, mean: 128 / 255 });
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

// a prop's material by its name in the kit → [the house kit's scan, how much of its colour, its relief]
export const PROPS = {
  stallWood: ['wood', 0.7, 0.9],
  truss: ['metal', 0.35, 0.5],
  raveTruss: ['metal', 0.35, 0.5],
  scaffold: ['metal', 0.4, 0.5],
  steel: ['metal', 0.25, 0.4],
  brass: ['metal', 0.22, 0.35],
  plinthWhite: ['concrete', 0.35, 0.5],
  deck: ['stone', 0.45, 0.6],
  copper: ['metal', 0.3, 0.4],
  stageWhite: ['concrete', 0.5, 0.7], // (the plinths' scan, already loaded: the floor tiles' were 350 KB for this alone)
  counter: ['wood', 0.35, 0.6],
};

export function dressProps(kit, { detail = 'high' } = {}) {
  if (detail === 'low') return Promise.resolve();
  const jobs = Object.entries(PROPS).map(([name, [role, strength, normal]]) => dress({ [name]: kit.mat(name) }, { [name]: role }, { keep: true, strength, normal }));
  return Promise.all(jobs).catch(() => {});
}

// how much of the night's room each takes, over the scene's own strength
export const ENV = {
  lawn: 2,
  turf: 1.4,
  paving: 2,
  carpet: 1.5,
  gold: 5,
  brass: 4,
  steel: 3,
  copper: 4,
  nightGlass: 5,
  // the houses' render and stone, the mansion's and the neighbours' (./granbyhorizon.js's tints), and
  // the roofs: lit by the moon and the party's glow alone they read as flat boxes from the lawn
  render: 2.5,
  stone: 2.5,
  roofTile: 2.5,
  compoundWall: 2,
  ...Object.fromEntries([1, 2, 3, 4, 5].map((i) => [`nbrWall${i}`, 2.5])),
};

export function lendEnvironment(scene, kit, { detail = 'high' } = {}) {
  if (detail === 'low') return () => {};
  const before = scene.onBeforeRender;
  const lent = Object.entries(ENV).map(([name, k]) => [kit.mat(name), k]);
  let done = false;
  function lend(...a) {
    before.apply(this, a);
    if (done || !scene.environment) return;
    done = true;
    for (const [m, k] of lent) {
      m.envMap = scene.environment;
      m.envMapIntensity = k * scene.environmentIntensity;
    }
  }
  scene.onBeforeRender = lend;
  return () => {
    if (scene.onBeforeRender === lend) scene.onBeforeRender = before;
  };
}

const ROOF = '/dickansh/tex/rooftile/';
const ROOF_METRES = 2.5; // the scan's repeat (./housekit.js's hipRoof lays its UVs in metres)

export function dressRoofs(kit, { detail = 'high' } = {}) {
  const roof = kit.mat('roofTile');
  const low = detail === 'low';
  const small = low || detail === 'mid';
  // (a roughness map from the start, at what the material's roughness was, so the scan's goes in
  // with no shader made again: three reads its green)
  if (!low) {
    const r = kit.keep(flat(Math.round(255 * roof.roughness)));
    roof.roughnessMap = r;
    roof.roughness = 1;
    roof.needsUpdate = true;
  }
  const loader = new THREE.TextureLoader();
  const get = (name, srgb) =>
    loader.loadAsync(`${ROOF}${name}${small ? '-sm' : ''}.webp`).then((t) => {
      kit.keep(t);
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.setScalar(1 / ROOF_METRES);
      t.anisotropy = anisoFor('ground');
      return t;
    });
  return Promise.all([get('color', true), low ? null : get('normal', false), low ? null : get('arm', false)])
    .then(([map, normalMap, arm]) => {
      roof.map = map;
      roof.color.set(0xffffff);
      if (normalMap && roof.normalMap) roof.normalMap = normalMap;
      if (arm && roof.roughnessMap) roof.roughnessMap = arm;
    })
    .catch(() => {});
}
