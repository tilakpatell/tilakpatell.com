// A crew kind's repainted maps: larger, cleaner maps laid over the ones its
// model came with, on the tiers that can hold them (docs/assets/crew-paint.md:
// scripts/crew-paint/ bakes them from the model's own maps and its mesh, 8192
// at Ultra and 4096 at High; no shape, skin or clip is touched). Darth Vader
// is painted whole (docs/assets/vader-paint.md); the other heroes' costumes
// are, and their faces, hair and hands stay the game's own material.
// A painted material is a physical one, with the lacquer's clear coat and the
// wool's sheen where a part has them; crewSurface.js leaves it as it is on
// either renderer.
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

const CUT = { 8192: '8k', 4096: '4k' };
const WOOL = { sheen: 1, sheenRoughness: 0.55, sheenColor: [0.045, 0.045, 0.055] };

// (a costume part baked from a 2,048 colour map, and one from a 1,024)
const BIG = [8192, 4096];
const SMALL = [4096];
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
      mat_glove: { set: 'glove', sizes: SMALL, coat: false, look: {} },
      mat_cape: { set: 'cape', sizes: BIG, coat: false, look: WOOL },
      mat_innercape: { set: 'innercape', sizes: SMALL, coat: false, look: WOOL },
    },
  },
  // the heroes' costumes, by the GLB's material (scripts/crew-paint/heroes.json names the same parts)
  han: costume('han', { mat_body: ['body', BIG] }),
  luke: costume('luke', { mat_body: ['body', BIG], m_vest: ['vest', BIG] }),
  leia: costume('leia', { Leia_body_m: ['body', BIG] }),
  chewie: costume('chewie', { M_Bag: ['bag', SMALL] }),
  bobafett: costume('bobafett', { mat_body: ['body', BIG], mat_backpack: ['backpack', BIG] }),
  obiwan: costume('obiwan', { M_body: ['body', BIG] }),
  lando: costume('lando', { mat_body: ['body', BIG], Cape_mat: ['cape', SMALL] }),
  maul: costume('maul', { m_body: ['body', BIG] }),
  palpatine: costume('palpatine', { geo_robe_sim_Quads6_blinn: ['robe', BIG] }),
  anakin: costume('anakin', { M_body: ['body', BIG], M_Glove: ['glove', BIG] }),
  bossk: costume('bossk', { M_body: ['body', BIG] }),
  dooku: costume('dooku', { mat_body: ['body', BIG], mat_cape: ['cape', BIG] }),
};

export const cutOf = (sizes, most) => sizes.filter((s) => s <= most).sort((a, b) => b - a)[0] ?? null;

// (Low and Mid keep the model's own maps: their limits are under the smallest cut)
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
