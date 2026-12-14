// The woodland meshes are Astra's buildTree at its two original detail levels.
// Instancing and placement belong to the flight's existing tree pool. The
// same normalised tree can take the dimensions and colours of several worlds.
import { Color, DoubleSide, Matrix4, MeshStandardMaterial } from 'three';
import { loadGltf } from '../../../lib/three/gltf';
import { loadTexture } from '../../../lib/three/textures';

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

function woodlandKit(kit, name, { tree, leaf, bark: scan }, tones, { file = loadGltf, image = loadTexture } = {}) {
  let ready, tuftScale, gone = false;
  const materials = [];

  async function load() {
    const base = scan ? '/astra/bark/' + scan : null;
    const [model, map, normalMap, leaves] = await Promise.all([
      file(wood + tree + '.glb'),
      ...(leaf ? [image(base ? base + '_diff.webp' : wood + 'bark.webp', { color: true, wrap: true }),
        image(base ? base + '_nor_gl.webp' : wood + 'barknormal.webp', { color: false, wrap: true }),
        image(wood + leaf + '.webp', { color: true })] : []),
    ]);
    if (gone || !model?.scene || (leaf && (!map || !normalMap || !leaves))) return null;
    const levels = { near: [], mid: [] };
    const size = kit.info(name);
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
          alphaToCoverage: part === leaf,
        });
        mat.name = 'Astra ' + tree + ' ' + part;
        if (part === leaf) mat.color.fromArray(tones[1]).lerp(naturalLight, .76);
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
  return {
    pack: kit.pack, manifest: kit.manifest, info: kit.info,
    get tuftScale() { return tuftScale; },
    async model() {
      const data = await levels();
      if (gone) return { parts: [] };
      return data ? { parts: data.near } : kit.model(name);
    },
    async lod1() {
      const data = await levels();
      if (gone) return [];
      return data ? data.mid : kit.lod1(name);
    },
    dispose() {
      gone = true;
      for (const material of materials) material.dispose();
      materials.length = 0;
    },
  };
}
