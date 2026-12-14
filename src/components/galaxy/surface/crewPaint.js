// A crew kind's repainted maps: cleaner maps laid over the ones its model
// came with, on every tier, each at the cut its limit holds. Darth Vader is
// the first (docs/assets/vader-paint.md: scripts/vader/ bakes them from his
// own maps and his mesh, 8192 at Ultra and 4096 at High, and reduces those
// to 1024 for Mid and 512 for Low; his shape is not touched).
// A painted material is a physical one with the lacquer's clear coat and the
// wool's sheen; crewSurface.js leaves it as it is on either renderer.
//
//   PAINT: kind → { dir, parts: { <GLB material>: { set, orm, sizes, coat, look } } }
//     (orm: the set its occlusion, roughness and metal come from, where not its own)
//   cutOf(sizes, most) → the largest of `sizes` a `most`-texel limit holds, or null
//   paintPlan(kind, tier, most) → [{ material, set, orm, cut, coat, look }] (none: [])
//   paintCrew(model, kind, { renderer, tier, most, loadTexture, cache }) → Promise<materials swapped>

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

export const PAINT = {
  vader: {
    dir: '/models/galaxy/paint/vader/',
    parts: {
      mat_helmet: { set: 'helmet', sizes: [8192, 4096, ...SMALL], coat: true, look: { clearcoat: 1, clearcoatRoughness: 0.06 } },
      mat_body: { set: 'body', sizes: [8192, 4096, ...SMALL], coat: true, look: { clearcoat: 0.5, clearcoatRoughness: 0.18 } },
      // (the belt, its boxes and its lamps are on the suit's sheet, with their own metal and their own glow)
      mat_beltEmGreen: { set: 'body', orm: 'belt', sizes: [8192, 4096, ...SMALL], coat: false, look: {} },
      mat_glove: { set: 'glove', sizes: [4096, ...SMALL], coat: false, look: {} },
      mat_cape: { set: 'cape', sizes: [8192, 4096, ...SMALL], coat: false, look: WOOL },
      mat_innercape: { set: 'innercape', sizes: [4096, ...SMALL], coat: false, look: WOOL },
      // (the lighter cut of his body, Mid's and Low's, names its cape's material after the robe's: the loader numbers the
      // second of a name, so this is the cape there. The fuller cuts have no such material)
      mat_innercape1: { set: 'cape', sizes: [8192, 4096, ...SMALL], coat: false, look: WOOL },
    },
  },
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

export async function paintCrew(model, kind, { renderer = null, tier, most, loadTexture = loadTextureFor(renderer, tier), cache = null }) {
  const plan = new Map(paintPlan(kind, tier, most).map((p) => [p.material, p]));
  if (!plan.size) return 0;
  if (!cache) {
    if (!shared.has(tier)) shared.set(tier, new WeakMap());
    cache = shared.get(tier);
  }
  const meshes = [];
  model.traverse((o) => {
    if (o.isMesh && !Array.isArray(o.material) && !o.material?.userData?.painted && plan.has(o.material?.name)) meshes.push(o);
  });
  let swapped = 0;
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
