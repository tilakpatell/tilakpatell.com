// A crew kind's repainted maps: cleaner maps laid over the ones its model
// came with, on every tier, each at the cut its limit holds
// (docs/assets/crew-paint.md: scripts/crew-paint/ bakes them from the model's
// own maps and its mesh, 8192 at Ultra and 4096 at High, and reduces those to
// 1024 for Mid and 512 for Low; no shape, skin or clip is touched). Darth
// Vader is painted whole (docs/assets/vader-paint.md); the other heroes'
// costumes are, and their skin, hair and hands stay the game's own material.
// A painted material is a physical one, with the lacquer's clear coat and the
// wool's sheen where a part has them; crewSurface.js leaves it as it is on
// either renderer.
//
//   PAINT: kind → { dir, parts: { <GLB material>: { set, orm, sizes, coat, look } } }
//     (orm: the set its occlusion, roughness and metal come from, where not its own)
//   cutOf(sizes, most) → the largest of `sizes` a `most`-texel limit holds, or null
//   paintPlan(kind, tier, most) → [{ material, set, orm, cut, coat, look }] (none: [])
//   paintCrew(model, kind, { renderer, tier, most, loadTexture, cache }) → Promise<materials swapped>
//
// A hero's face is mended on every tier (scripts/crew-paint/eyes.py draws the
// maps): the game's heroes share one grey 256 eye map that its shader tints,
// so here each has an iris of its own colour on a shaded white, glossy enough
// to catch a light; an eye that rests rolled under its lid is turned to look
// ahead; Chewbacca's eyes, which come with no texture coordinates, are given
// them; and teeth, a flat white with no map, are ivory.
//   FACES: hero → { iris, aim (radians down, of the eyeball joints), uv (true: the eye mesh has none) }
//   faceOf(kind) → the face of the hero a kind is (an outfit is its hero's: 'hanhoth' → han's), or null
//   facePlan(kind, tier, most) → { iris, cut, aim, uv } | null
//   wearsPaint(kind, tier) → whether paintCrew would change anything

import * as THREE from 'three';
import { withFallback } from '../../../lib/assetBase.js';
import { DETAIL } from '../../../lib/detail.js';
import { ledger } from '../../../lib/cacheLedger';
import { sharpenPack } from './level/levelGltf.js';

const CUT = { 8192: '8k', 4096: '4k', 1024: '1k', 512: '512' };
// (the cuts under High: every part has both, so Mid and Low are painted whole, the one look at their own size)
const SMALL = [1024, 512];
// (the wool's sheen at a third of full: at full a black cape read light grey wherever a lamp struck it at a glancing
// angle, a ship's deck under its panels most of all, where the nap's lobe is at its strongest; black cloth is black)
const WOOL = { sheen: 0.35, sheenRoughness: 0.55, sheenColor: [0.045, 0.045, 0.055] };

// (a part baked from a 2,048 colour map, and one from a 1,024, which has no 8,192 cut)
const BIG = [8192, 4096, ...SMALL];
const MID = [4096, ...SMALL];
const costume = (dir, parts) => ({
  dir: `/models/galaxy/paint/${dir}/`,
  parts: Object.fromEntries(Object.entries(parts).map(([material, [set, sizes]]) => [material, { set, sizes, coat: false, look: {} }])),
});

export const PAINT = {
  vader: {
    dir: '/models/galaxy/paint/vader/',
    parts: {
      mat_helmet: { set: 'helmet', sizes: BIG, coat: true, look: { clearcoat: 1, clearcoatRoughness: 0.06 } },
      mat_body: { set: 'body', sizes: BIG, coat: true, look: { clearcoat: 0.5, clearcoatRoughness: 0.18 } },
      // (the belt, its boxes and its lamps are on the suit's sheet, with their own metal and their own glow)
      mat_beltEmGreen: { set: 'body', orm: 'belt', sizes: BIG, coat: false, look: {} },
      mat_glove: { set: 'glove', sizes: MID, coat: false, look: {} },
      mat_cape: { set: 'cape', sizes: BIG, coat: false, look: WOOL },
      mat_innercape: { set: 'innercape', sizes: MID, coat: false, look: WOOL },
      // (the lighter cut of his body, Mid's and Low's, names its cape's material after the robe's: the loader numbers the
      // second of a name, so this is the cape there. The fuller cuts have no such material)
      mat_innercape1: { set: 'cape', sizes: BIG, coat: false, look: WOOL },
    },
  },
  // the heroes' costumes, by the GLB's material (scripts/crew-paint/heroes.json names the same parts)
  han: costume('han', { mat_body: ['body', BIG] }),
  luke: costume('luke', { mat_body: ['body', BIG], m_vest: ['vest', BIG] }),
  leia: costume('leia', { Leia_body_m: ['body', BIG] }),
  chewie: costume('chewie', { M_Bag: ['bag', MID] }),
  bobafett: costume('bobafett', { mat_body: ['body', BIG], mat_backpack: ['backpack', MID] }),
  obiwan: costume('obiwan', { M_body: ['body', BIG] }),
  lando: costume('lando', { mat_body: ['body', BIG], Cape_mat: ['cape', MID] }),
  maul: costume('maul', { m_body: ['body', BIG] }),
  palpatine: costume('palpatine', { geo_robe_sim_Quads6_blinn: ['robe', BIG] }),
  anakin: costume('anakin', { M_body: ['body', BIG], M_Glove: ['glove', BIG] }),
  bossk: costume('bossk', { M_body: ['body', BIG] }),
  dooku: costume('dooku', { mat_body: ['body', BIG], mat_cape: ['cape', BIG] }),
};

export const FACES = {
  han: { iris: 'hazel' },
  luke: { iris: 'blue' },
  leia: { iris: 'brown', aim: 0.14 },
  lando: { iris: 'dark', aim: 0.42 },
  obiwan: { iris: 'steel' },
  anakin: { iris: 'blue' },
  palpatine: { iris: 'sith', aim: 0.42 },
  dooku: { iris: 'brown' },
  chewie: { iris: 'blue', uv: true },
};
const EYES_DIR = '/models/galaxy/paint/eyes/';
const EYE_CUTS = { 1024: '1k', 512: '512' };
const EYE = /^(mat|m)_eyes$/;
const TEETH = /^(mat|m)_teeth$/;
const IVORY = [0.56, 0.5, 0.4];
const HEROES_BY_LENGTH = Object.keys(FACES).sort((a, b) => b.length - a.length);
export const faceOf = (kind) => {
  const hero = HEROES_BY_LENGTH.find((h) => typeof kind === 'string' && kind.startsWith(h));
  return hero ? FACES[hero] : null;
};

export const cutOf = (sizes, most) => sizes.filter((s) => s <= most).sort((a, b) => b - a)[0] ?? null;

// (every tier has a cut: Low's limit holds the 512, Mid's the 1024. A limit under the smallest, a card that
// cannot hold 512 texels, keeps the model's own maps)
export function paintPlan(kind, tier, most = DETAIL[tier]?.texMax ?? 0) {
  const paint = PAINT[kind];
  if (!paint) return [];
  return Object.entries(paint.parts)
    .map(([material, p]) => ({ material, set: p.set, orm: p.orm ?? p.set, cut: cutOf(p.sizes, most), coat: p.coat, look: p.look }))
    .filter((p) => p.cut);
}

export function facePlan(kind, tier, most = DETAIL[tier]?.texMax ?? 0) {
  const face = faceOf(kind);
  const cut = face && cutOf([1024, 512], most);
  return cut ? { iris: face.iris, cut, aim: face.aim ?? 0, uv: !!face.uv } : null;
}
export const wearsPaint = (kind, tier) => paintPlan(kind, tier).length > 0 || !!facePlan(kind, tier);

const textures = new Map();
ledger.register('crew-paint', (url) => textures.delete(url));
const loadTextureFor = (renderer, tier) => (url, srgb) => {
  ledger.note('crew-paint', url);
  if (!textures.has(url))
    textures.set(
      url,
      withFallback((u) => new THREE.TextureLoader().loadAsync(u))(url)
        .then((t) => {
          t.flipY = false; // (a GLB's maps read from the top)
          t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          return sharpenPack(t, tier, renderer);
        })
        .catch(() => null),
    );
  return textures.get(url);
};

const shared = new Map(); // tier → WeakMap(GLB material → Promise<painted material>)

async function painted(old, plan, dir, { tier, loadTexture }) {
  const file = (map, set = plan.set) => `${dir}${set}-${map}.${CUT[plan.cut]}.webp`;
  const coated = plan.coat && DETAIL[tier]?.clearcoat !== 0;
  const [map, normalMap, orm, coat] = await Promise.all([loadTexture(file('color'), true), loadTexture(file('normal'), false), loadTexture(file('orm', plan.orm), false), coated ? loadTexture(file('coat'), false) : null]);
  // (a map that did not come: the model keeps what it had)
  if (!map || !normalMap || !orm) return null;
  const { sheenColor, clearcoat, clearcoatRoughness, ...look } = plan.look;
  const m = new THREE.MeshPhysicalMaterial({ name: old.name, side: old.side, map, normalMap, aoMap: orm, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, ...look });
  if (sheenColor) m.sheenColor.setRGB(...sheenColor);
  if (coated && coat) Object.assign(m, { clearcoat, clearcoatRoughness, clearcoatMap: coat });
  if (old.emissiveMap) Object.assign(m, { emissiveMap: old.emissiveMap, emissiveIntensity: old.emissiveIntensity });
  if (old.emissive) m.emissive.copy(old.emissive);
  m.userData.painted = true;
  return m;
}

// An eye mesh without texture coordinates (Chewbacca's): each eyeball's front
// laid on the map as the other heroes' is, a disc about the way it looks
// (from its eyeball joint to its pupil joint, as the skin was bound).
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _m = new THREE.Matrix4();
const bindPoint = (mesh, name, out) => {
  const i = mesh.skeleton?.bones.findIndex((b) => b.name === name) ?? -1;
  if (i < 0) return null;
  // (the joint as the skin was bound, in the geometry's own frame)
  _m.copy(mesh.skeleton.boneInverses[i]).invert().premultiply(mesh.bindMatrixInverse);
  return out.setFromMatrixPosition(_m);
};
export function eyeUv(mesh) {
  const g = mesh.geometry;
  if (g.userData.eyeUv || !g.attributes.position) return false;
  const L = bindPoint(mesh, 'FACIAL_LOD1_L_Eyeball', new THREE.Vector3());
  const R = bindPoint(mesh, 'FACIAL_LOD1_R_Eyeball', new THREE.Vector3());
  const pupil = bindPoint(mesh, 'FACIAL_LOD1_L_Pupil', new THREE.Vector3());
  if (!L || !R || !pupil) return false;
  const across = R.clone().sub(L);
  const middle = L.clone().add(R).multiplyScalar(0.5);
  const ahead = pupil.sub(L);
  ahead.addScaledVector(across, -ahead.dot(across) / across.lengthSq()).normalize();
  across.normalize();
  const up = new THREE.Vector3().crossVectors(ahead, across);
  const p = g.attributes.position;
  // (each eyeball's own middle and radius, from its half of the mesh)
  const box = [new THREE.Box3(), new THREE.Box3()];
  const side = (i) => (_a.fromBufferAttribute(p, i).sub(middle).dot(across) < 0 ? 0 : 1);
  for (let i = 0; i < p.count; i++) box[side(i)].expandByPoint(_a.fromBufferAttribute(p, i));
  const centre = box.map((b) => b.getCenter(new THREE.Vector3()));
  const radius = box.map((b) => Math.max(...b.getSize(_b).toArray()) / 2 || 1);
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const s = side(i);
    _a.fromBufferAttribute(p, i).sub(centre[s]).divideScalar(radius[s]);
    uv[i * 2] = 0.5 + 0.46 * _a.dot(across);
    uv[i * 2 + 1] = 0.5 + 0.46 * _a.dot(up);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.userData.eyeUv = true;
  return true;
}

// An eye that rests rolled under its lid: both eyeball joints turned down
// about the line between them, once a figure.
const _q = new THREE.Quaternion();
const _w = new THREE.Quaternion();
const _p = new THREE.Quaternion();
export function aimEyes(model, down) {
  if (!down) return false;
  const L = model.getObjectByName('FACIAL_LOD1_L_Eyeball');
  const R = model.getObjectByName('FACIAL_LOD1_R_Eyeball');
  if (!L || !R || L.userData.aimed) return false;
  model.updateWorldMatrix(true, true);
  const axis = L.getWorldPosition(new THREE.Vector3()).sub(R.getWorldPosition(_a)).normalize();
  _q.setFromAxisAngle(axis, down);
  for (const bone of [L, R]) {
    bone.getWorldQuaternion(_w).premultiply(_q);
    bone.parent.getWorldQuaternion(_p).invert();
    bone.quaternion.copy(_p.multiply(_w));
    bone.userData.aimed = true;
  }
  return true;
}

async function face(model, plan, { loadTexture, cache }) {
  const eyes = [];
  const teeth = [];
  model.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material) || o.material?.userData?.painted) return;
    if (EYE.test(o.material?.name)) eyes.push(o);
    else if (TEETH.test(o.material?.name)) teeth.push(o);
  });
  let swapped = 0;
  for (const mesh of teeth) {
    const old = mesh.material;
    if (!cache.has(old)) {
      const m = old.clone();
      m.color.setRGB(...IVORY);
      m.roughness = 0.35;
      m.userData.painted = true;
      cache.set(old, Promise.resolve(m));
    }
    mesh.material = await cache.get(old);
    swapped++;
  }
  if (!eyes.length) return swapped;
  const map = await loadTexture(`${EYES_DIR}${plan.iris}.${EYE_CUTS[plan.cut]}.webp`, true);
  // (the map that did not come: the eyes stay as they were, and are not turned)
  if (!map) return swapped;
  for (const mesh of eyes) {
    const old = mesh.material;
    if (plan.uv && mesh.isSkinnedMesh) eyeUv(mesh);
    if (!cache.has(old)) {
      const m = new THREE.MeshStandardMaterial({ name: old.name, side: old.side, map, roughness: 0.06, metalness: 0, envMapIntensity: 0.7 });
      m.userData.painted = true;
      cache.set(old, Promise.resolve(m));
    }
    const next = await cache.get(old);
    if (mesh.material === old) {
      mesh.material = next;
      swapped++;
    }
  }
  aimEyes(model, plan.aim);
  return swapped;
}

export async function paintCrew(model, kind, { renderer = null, tier, most, loadTexture = loadTextureFor(renderer, tier), cache = null }) {
  const plan = new Map(paintPlan(kind, tier, most).map((p) => [p.material, p]));
  const looks = facePlan(kind, tier, most);
  if (!plan.size && !looks) return 0;
  if (!cache) {
    if (!shared.has(tier)) shared.set(tier, new WeakMap());
    cache = shared.get(tier);
  }
  const meshes = [];
  model.traverse((o) => {
    if (o.isMesh && !Array.isArray(o.material) && !o.material?.userData?.painted && plan.has(o.material?.name)) meshes.push(o);
  });
  let swapped = looks ? await face(model, looks, { loadTexture, cache }) : 0;
  await Promise.all(
    meshes.map(async (mesh) => {
      const old = mesh.material;
      if (!cache.has(old)) cache.set(old, painted(old, plan.get(old.name), PAINT[kind].dir, { tier, loadTexture }).catch(() => null));
      const next = await cache.get(old);
      if (next && mesh.material === old) {
        mesh.material = next;
        swapped++;
      }
    }),
  );
  return swapped;
}
