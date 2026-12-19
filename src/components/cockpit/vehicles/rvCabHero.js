// The RV’s cab as it was finished ahead of time in Blender and checked in a
// Cycles render (scripts/blender/rv_cab_master.py), drawn in place of the
// cab built from code: the dash in padded, grained vinyl with its stitched
// welt, the binnacle’s chrome rings round a recessed black backing, the
// burr walnut and its chrome trim, the pillars and the windscreen’s rubber,
// the seats, the doors’ trim, the visors, the mirrors (real reflecting
// glass) and what lies about (the radio and its microphone on its coiled
// cord, a mug, a crumpled map); the wheel; the paper pine on its string.
// Each file is in rv.js’s own frame and metres (the cab at the cab’s
// origin, the wheel at its hub, the pine at its knot), so it goes in where
// the code’s part was and moves as that did. The live parts stay the code’s
// and sit over it: the gauges’ face, needles and lamps inside the chrome
// rings, the radio’s and the heater’s faces, the gear indicator, the
// shifter, the glass and the crew.
//
// Shared by ./rv.js and its node twin (./rvNodes.js); what differs is the
// materials: `material` turns a file’s material into the renderer’s own
// kind (itself for WebGL, its node twin for WebGPU).
//
//   prefetchHero()             the files, into the HTTP cache
//   loadRvSet(name) → Promise<{ color, normal, arm }>: one of the map sets
//       ('vinyl', 'burlwood', 'skin', 'flannel'), each map null where it fails
//   loadHero({ material }) → Promise<{ cab, wheel, pine, mirrors }>: each
//       part a group, one mesh a material, or null where its file failed
//       (the code’s part is drawn instead, as before)
//   mountHero(hero, { inside, spin, tree, cab, wheel, pine, env }): hides
//       the code’s meshes each part stands in for (`cab`, `wheel`, `pine`:
//       lists of objects) and puts the part in their place
//   mirrorLight(mirrors, env, k): a frame; the mirrors give back the place
//       as the cab is lit by it now (the scene’s environment), `k` strong
//   bake(root, skip) → a group of one mesh a material (loadHero’s merge)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { gltfLoader } from '../../../lib/three/gltf';
import { loadTexture } from '../../../lib/three/textures';

const DIR = '/models/cockpit';
export const HERO = { cab: `${DIR}/rv-cab-hero.glb`, wheel: `${DIR}/rv-wheel-hero.glb`, pine: `${DIR}/rv-pine-hero.glb` };
// the 1,024-pixel sets the files were painted with, the driver’s skin and shirt, and
// the windscreen’s dust (R the dust, G its roughness: the wipers’ two arcs
// clean, the corners and the foot dusty; B the tinted band along the top)
export const RV_TEX = `${DIR}/rv-tex`;
export const GRIME_URL = `${RV_TEX}/rv-windshield-grime.webp`;
const SETS = ['vinyl', 'burlwood', 'skin', 'flannel'];
// the sky out of the windscreen: the high desert’s air rendered physically
// in Blender (multiple scattering, the sun 8.17° up, dusty air) at the
// golden hour and at dusk, each a whole panorama, the horizon across its
// middle; `u` is where the sun is across it
export const SKY = { day: '/games/sky/tohajiilee-golden.webp', dusk: '/games/sky/tohajiilee-dusk.webp', u: 0.598, span: 180 };

// the cab file’s coach (its walls, cabinets, galley and table) stands where
// the code’s coach already stands, with the lab on it: the code’s is kept
const COACH = /^(Coach|OverheadCab|GalleyCounter|DinetteTable)/;
const MIRROR = 'RV_MirrorGlass';
const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap'];

export function prefetchHero() {
  const maps = SETS.flatMap((s) => ['color', 'normal', 'arm'].map((k) => `${RV_TEX}/rv-${s}-${k}.webp`));
  for (const url of [...Object.values(HERO), GRIME_URL, SKY.day, SKY.dusk, ...maps]) fetch(url).catch(() => {});
}

export function loadRvSet(name) {
  const at = (kind, color) => loadTexture(`${RV_TEX}/rv-${name}-${kind}.webp`, { color, wrap: true }).catch(() => null);
  return Promise.all([at('color', true), at('normal', false), at('arm', false)]).then(([color, normal, arm]) => ({ color, normal, arm }));
}

const loadGlb = (url) =>
  gltfLoader()
    .loadAsync(url)
    .then((g) => g.scene)
    .catch(() => null);

// a mirrored node (a negative scale, the cab’s left and right made as one)
// winds its faces the other way once its matrix is baked in: wind them back
function rewind(g) {
  const a = g.index.array;
  for (let i = 0; i < a.length; i += 3) [a[i + 1], a[i + 2]] = [a[i + 2], a[i + 1]];
  g.index.needsUpdate = true;
}

// the file’s textures that are the same picture (each file carries the vinyl
// it was painted with) drawn from one upload: the first file’s source
function share(root, sources) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const key of MAPS) {
      const t = o.material?.[key];
      if (!t?.isTexture || !t.name) continue;
      const was = sources.get(t.name);
      if (!was) sources.set(t.name, t.source);
      else if (was !== t.source) t.source = was;
    }
  });
}

// every mesh of the file, its node’s place baked in, merged by material: one
// draw a material (the cab is 192 parts in 19 finishes); `skip` names nodes left out
export function bake(root, skip) {
  root.updateMatrixWorld(true);
  const lists = new Map();
  const old = new Set();
  root.traverse((o) => {
    if (!o.isMesh || (skip && (skip.test(o.name) || skip.test(o.parent?.name ?? '')))) return;
    const g = o.geometry.index ? o.geometry.clone() : o.geometry.clone().setIndex([...Array(o.geometry.attributes.position.count).keys()]);
    g.applyMatrix4(o.matrixWorld);
    if (o.matrixWorld.determinant() < 0) rewind(g);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!lists.has(o.material)) lists.set(o.material, []);
    lists.get(o.material).push(g);
    old.add(o.geometry);
  });
  const group = new THREE.Group();
  for (const [material, list] of lists) {
    const merged = mergeGeometries(list);
    list.forEach((g) => g.dispose());
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = material.name;
    mesh.castShadow = !material.transparent;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  old.forEach((g) => g.dispose());
  return group;
}

// the finishes the files leave to the renderer: the mirrors real reflecting
// glass, the chrome a little worn
function finish(m) {
  if (m.name === MIRROR) {
    m.metalness = 0.98;
    m.roughness = 0.04;
    return true;
  }
  if (m.name === 'RV_Chrome') m.roughness = Math.max(m.roughness, 0.16);
  return false;
}

export async function loadHero({ material = (m) => m } = {}) {
  const [cab, wheel, pine] = await Promise.all([HERO.cab, HERO.wheel, HERO.pine].map(loadGlb));
  const sources = new Map();
  const mirrors = [];
  const part = (root, skip) => {
    if (!root) return null;
    share(root, sources);
    const group = bake(root, skip);
    group.traverse((o) => {
      if (!o.isMesh) return;
      const mirror = finish(o.material);
      o.material = material(o.material);
      if (mirror) mirrors.push(o.material);
    });
    return group;
  };
  return { cab: part(cab, COACH), wheel: part(wheel), pine: part(pine), mirrors };
}

export function mountHero(hero, { inside, spin, tree, cab = [], wheel = [], pine = [], env = null }) {
  if (!hero) return false;
  const swap = (part, parent, list) => {
    if (!part || !parent) return;
    for (const o of list) if (o) o.visible = false;
    parent.add(part);
  };
  swap(hero.cab, inside, cab);
  swap(hero.wheel, spin, wheel);
  swap(hero.pine, tree, pine);
  // (a mirror with a reflection of its own from the start: the cabin’s box
  // is for the surfaces inside it, and the mirrors look out of it)
  mirrorLight(hero.mirrors, env, 1);
  return Boolean(hero.cab || hero.wheel || hero.pine);
}

export function mirrorLight(mirrors, env, k) {
  if (!env) return;
  for (const m of mirrors) {
    if (m.envMap !== env) {
      m.envMap = env;
      m.needsUpdate = true;
    }
    m.envMapIntensity = 1.4 * k;
  }
}
