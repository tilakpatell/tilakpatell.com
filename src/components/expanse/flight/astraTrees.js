// The woodland meshes are Astra's buildTree at its two original detail levels.
// Instancing and placement belong to the flight's existing tree pool. The
// same normalised tree can take the dimensions and colours of several worlds.
import { Color, DoubleSide, Matrix4, MeshStandardMaterial } from 'three';
import { loadGltf } from '../../../lib/three/gltf';
import { loadTexture } from '../../../lib/three/textures';
import { wind as windOn } from '../../../lib/three/foliage';

const wood = '/astra/woodland/';
const conifers = ['black-spruce', 'white-spruce', 'alpine-fir', 'white-pine', 'scots-pine', 'cedar', 'coastal-pine'];
const hardwoods = ['red-oak', 'ash', 'paper-birch', 'aspen', 'maple', 'live-oak'];
const wetConifers = ['swamp-cypress', 'bald-cypress', 'pond-cypress'];
const wetHardwoods = ['willow', 'water-tupelo', 'live-oak'];
const oakLeaves = ['red-oak', 'maple', 'live-oak'];
const naturalLight = new Color(1, 1, 1);

export function treeFormFor(name, spec) {
  const pine = name.includes('Pine');
  const wet = spec.weather?.kind === 'rain' && spec.weather.amount >= .6;
  const candidates = pine ? (wet ? wetConifers : conifers) : (wet ? wetHardwoods : hardwoods);
  const variant = Number(name.split('_')[1]) || 0;
  const tree = candidates[((spec.astra.seed + variant) >>> 0) % candidates.length];
  // The two models on a world share one bark pair even in a mixed stand.
  // Anchor the choice to its climate, never a passing storm.
  const temp = spec.astra.temp;
  const bark = wet ? (temp >= 295 ? 'metasequoia_bark' : 'bark_willow') : temp < 283 ? 'pine_bark' : null;
  return { tree, bark, leaf: pine ? 'pine' : oakLeaves.includes(tree) ? 'oak' : 'ash' };
}

export function astraTreeKit(kit, name, spec, tones, loaders) {
  return woodlandKit(kit, name, treeFormFor(name, spec), tones, loaders);
}

// The mean daylight colour of each of Astra's leaf cutouts in linear light,
// under the shoots' own vertex shading. A far crown is made in these, with
// the quarter of the planet's tint the near leaves take, so a tree keeps its
// colour as its branches give way to its crown.
const LEAVES = { pine: [0.096, 0.176, 0.015], ash: [0.105, 0.23, 0.023], oak: [0.129, 0.245, 0.02] };
export function crownTones(leaf, tones) {
  const rgb = LEAVES[leaf] ?? LEAVES.ash;
  return tones.map((tone) => tone.map((v, i) => rgb[i] * (0.76 + 0.24 * v)));
}

// The maps a tier wears: the 4096 masters on High and Ultra, the 2048 and
// 1024 cuts (scripts/astra-bark.mjs) on Mid and Low.
const CUTS = { ultra: '', high: '', mid: '.2k', low: '.1k' };
export const barkCut = (tier) => CUTS[tier] ?? CUTS.mid;

// Astra wears one bark on every tree, Bark Brown 01's colour and normal
// pair, and the generated planets match Astra first. The other three scans
// and every scan's occlusion and roughness are committed and wired: turn
// this on to give each form its own bark (woodlandRules.js's `bark`).
export const OWN_BARK = false;

// One of the eighteen forms (./woodlandRules.js's TREE_FORMS) at its own
// height and spread, `scale` metres drawn to one of Astra's: Astra's bark in
// the tier's cut, and the wind's sway on `wind.time`. Named by its file, it
// is its own kit: no kit tree stands in for it, so a file that won't load
// rejects and its rows stay with whatever drew them before. Mid and Low
// draw without multisampling, where alpha to coverage keeps a cutout's pale
// fringe as solid pixels: there the leaves are a plain alpha test.
export function astraFormKit(kit, form, tones, { scale = 1, tier = 'high', wind = null, ownBark = OWN_BARK, loaders } = {}) {
  const size = { radius: form.r * scale, height: form.h * scale, trunk: form.trunk * scale, tones };
  return woodlandKit(kit, form.slug, { tree: form.slug, leaf: form.leaf, bark: ownBark ? form.bark : null }, tones, loaders, { size, cut: barkCut(tier), arm: ownBark, wind, coverage: tier === 'high' || tier === 'ultra' });
}

const coverForms = {
  temperate: ['trillium','oxeye','lupine','coneflower'],
  wetland: ['iris','oxeye','trillium'],
  desert: ['poppy','golden','aloe','agave'],
  rainforest: ['bromeliad','maranta','heliconia'],
  ice: ['campion','lupine'],
  ocean: ['oxeye','golden','poppy'],
  grass: ['brush','bloom'],
};

export function coverFormFor(name, spec) {
  if (name.startsWith('Fern')) return 'fern';
  let habitat = spec.type;
  if (name.startsWith('Grass')) habitat = 'grass';
  else if (spec.type === 'forest' && spec.weather?.kind === 'rain' && spec.weather.amount >= .6) {
    habitat = spec.astra.temp >= 295 ? 'rainforest' : 'wetland';
  }
  const choices = coverForms[habitat] ?? coverForms.temperate;
  return choices[(spec.astra.seed >>> 0) % choices.length];
}

export function astraCoverKit(kit, name, spec, loaders) {
  return woodlandKit(kit, name, { tree: coverFormFor(name, spec) }, null, loaders);
}

// A crown's sway in a mesh that is one unit tall and one wide: the top goes
// a fortieth of the crown's reach, a bough's flutter a tenth of that.
const SWAY = { height: 1, strength: 0.026, trunkHz: 0.31, leafHz: 1.9, leaf: 0.0032 };

function woodlandKit(kit, name, { tree, leaf, bark: scan }, tones, { file = loadGltf, image = loadTexture } = {}, { size: own = null, cut = '', arm = false, wind = null, coverage = true } = {}) {
  let ready, tuftScale, gone = false;
  const materials = [];

  async function load() {
    // (the 4096 Bark Brown 01 pair lives with the woodland; every other file is the scan's own)
    const slug = scan ?? 'bark_brown_01';
    const base = '/astra/bark/' + slug;
    const master = !cut && !scan;
    const [model, map, normalMap, leaves, armMap] = await Promise.all([
      file(wood + tree + '.glb'),
      ...(leaf ? [image(master ? wood + 'bark.webp' : `${base}_diff${cut}.webp`, { color: true, wrap: true }),
        image(master ? wood + 'barknormal.webp' : `${base}_nor_gl${cut}.webp`, { color: false, wrap: true }),
        image(wood + leaf + '.webp', { color: true }),
        ...(arm ? [image(`${base}_arm${cut}.webp`, { color: false, wrap: true })] : [])] : []),
    ]);
    if (gone || !model?.scene || (leaf && (!map || !normalMap || !leaves || (arm && !armMap)))) return null;
    const levels = { near: [], mid: [] };
    const size = own ?? kit.info(name);
    if (!leaf && model.scene.userData.heightMetres > 0) tuftScale = model.scene.userData.heightMetres / size.height;
    const fit = new Matrix4().makeScale(size.radius, size.height, size.radius);
    model.scene.updateMatrixWorld(true);
    const surfaces = new Map();
    model.scene.traverse(mesh => {
      if (!mesh.isMesh) return;
      const [level, part] = mesh.name.split('_');
      if (!levels[level]) return;
      if (!surfaces.has(part)) {
        const bark = part === 'bark';
        const mat = new MeshStandardMaterial({
          vertexColors: true, roughness: bark ? .94 : .85, side: DoubleSide,
          map: bark ? map : part === leaf ? leaves : null,
          normalMap: bark ? normalMap : null, alphaTest: part === leaf ? .34 : 0,
          alphaToCoverage: part === leaf && coverage,
        });
        mat.name = 'Astra ' + tree + ' ' + part;
        if (part === leaf) mat.color.fromArray(tones[1]).lerp(naturalLight, .76);
        // (the scan's own occlusion in red and roughness in green, as three reads them)
        if (bark && armMap) {
          mat.aoMap = mat.roughnessMap = armMap;
          mat.roughness = 1;
        }
        // (bark and leaves bend as one, by their height up the tree)
        if (wind) windOn(mat, { ...SWAY, time: wind.time, ...(wind.dir ? { dir: wind.dir } : {}), strength: SWAY.strength * (wind.strength ?? 1) });
        surfaces.set(part, mat);
        materials.push(mat);
      }
      levels[level].push({ geometry: mesh.geometry, material: surfaces.get(part), local: new Matrix4().multiplyMatrices(fit, mesh.matrixWorld) });
    });
    const required = leaf ? 2 : 1;
    return levels.near.length >= required && levels.mid.length >= required ? levels : null;
  }

  // A failed optional model or scan uses the original kit through its normal
  // entry points. An abandoned flight never creates new materials or asks
  // for a fallback. The site's loaders own the shared geometry and textures.
  const levels = () => gone ? null : (ready ??= load().catch(() => null));
  const missing = () => { throw new Error(`${tree} did not load`); };
  return {
    pack: kit.pack, manifest: kit.manifest, info: own ? () => own : kit.info,
    get tuftScale() { return tuftScale; },
    async model() {
      const data = await levels();
      if (gone) return { parts: [] };
      return data ? { parts: data.near } : own ? missing() : kit.model(name);
    },
    async lod1() {
      const data = await levels();
      if (gone) return [];
      return data ? data.mid : own ? missing() : kit.lod1(name);
    },
    dispose() {
      gone = true;
      for (const material of materials) material.dispose();
      materials.length = 0;
    },
  };
}
