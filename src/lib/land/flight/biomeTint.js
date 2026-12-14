// A biome's tint: the colour of the planet's own palette its ground leans
// toward there, and how far. One rule that the flight's ground (its leaves'
// vertices, ./leafMesh.js) and the orbit map's texels (./orbitMap.js) both
// read, so a forest's redwoods show darker from orbit just where you walk
// under them. Only a round planet (a generated one, `spec.round`) has it:
// the fifty fly their plane ground as it always was, untinted.
//
// The palette is the one the ground wears (`spec.ground.palette`, else
// `spec.palette`, as the flight's ground shader reads it,
// lib/three/groundLook.js): an ocean's accent there is its land's, not its
// sea's, and a lava world's its ash's, not its glow's. A slot the palette
// lacks is the colour the shader takes in its place (deep, rock and high
// are the low; the accent is the high), still pulling as far.
//
// Between biomes the tints blend by the biomes' own weights (./biomes.js
// weightsAt over the sphere's climate), colour and pull alike, the colour
// in linear light, so the land shades from one into the next with no seam.
// The pull is held to a byte (k × 255 whole), so the ground's vertex bytes
// and the bake's texels lean by the same amount.
//
// Pure: runs in Node and in a worker.
//
//   BIOME_TINT[family][biomeId] → [slot, k]: the palette's slot it leans toward, and how far (0…1),
//     for a biome with no `lean` of its own (a generated planet's carry one: ./biomeSets.js)
//   biomeTints(spec) → [[r, g, b, k] …] one a biome (sRGB bytes, k 0…1) | null without round ground
//   tintAt(spec, dir) → [r, g, b, k] at a direction on the unit sphere ([0, 0, 0, 0] on a plane planet)
//   tintOf(spec, w) → [r, g, b, k] for the biomes' weights w there (sphereField's groundAt hands them
//     with the height, so a leaf's vertex reads the climate once)
//   MARK_PULL, paintOf(spec, w, rock, sed) → [r, g, b, k]: the tint with the character's marks over it,
//     what a leaf's vertex and an orbit texel wear; paintAt(spec, dir, grain = 0) → the same, at a direction, as a sampler `grain` metres coarse sees it

import { LINEAR, byteOf, linearOf, luma } from '../../colour.js';
import { coverWeight, tuftRow } from './growth.js';
import { bladeColour } from './floraLook.js';
import { leanColour } from './biomeSets.js';
import { weightsAt } from './biomes.js';
import { sphereField } from './sphereField.js';

// (a forest's range leans toward the palette's high, the open ground above the trees, as its
// redwoods lean toward the deep: the two commonest biomes of a forest world read apart by 12
// bytes or more that way. It leaned 0.9 toward the rock until the land marked its own rock
// (./characters.js, paintOf below): with the crests painted over it, a whole range was scorched
// earth, on foot and from the air. A range is its world's own ground now, rock where the marks put it.)
export const BIOME_TINT = {
  ice: { plains: ['high', 0], shelf: ['deep', 0.35], range: ['rock', 0.25], glacier: ['accent', 0.3], valley: ['low', 0.3] },
  desert: { jundland: ['rock', 0.3], dunesea: ['high', 0.3], plateau: ['accent', 0.3], chott: ['deep', 0.35], wastes: ['low', 0.2] },
  forest: { redwoods: ['deep', 0.4], savannah: ['accent', 0.35], range: ['high', 0.3], lakes: ['low', 0.3], desert: ['high', 0.4] },
  lava: { fields: ['low', 0], volcanoes: ['rock', 0.3], ash: ['deep', 0.4], glass: ['accent', 0.35] },
  ocean: { islands: ['high', 0.2], volcano: ['rock', 0.35], reef: ['accent', 0.4], deep: ['deep', 0.3] },
  rock: { plains: ['low', 0], mesas: ['accent', 0.3], badlands: ['rock', 0.35], craters: ['deep', 0.3] },
};

const NONE = [0, 0, 0, 0];

// ── sRGB bytes and linear light (lib/colour.js's LINEAR and byteOf) ──
const hexBytes = (hex) => (typeof hex === 'string' && /^#[0-9a-f]{6}$/i.test(hex) ? [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) : null);

// each slot as the ground shader fills it when the palette lacks it (groundLook.js's uniforms)
const SLOT = {
  low: (p) => p.low,
  high: (p) => p.high ?? p.low,
  rock: (p) => p.rock ?? p.low,
  accent: (p) => p.accent ?? p.high ?? p.low,
  deep: (p) => p.deep ?? p.low,
};

function tintsOf(spec) {
  const palette = (spec.ground ?? { palette: spec.palette }).palette ?? {};
  const table = BIOME_TINT[spec.type] ?? {};
  return (spec.biomes ?? []).map((b) => {
    // (a generated planet's biome carries its own lean, ./biomeSets.js; else its family's table)
    if (b.lean) {
      const rgb = hexBytes(leanColour(palette, b.lean));
      return rgb ? [...rgb, b.lean[1]] : [...NONE];
    }
    const [slot, k] = table[b.id] ?? ['low', 0];
    const rgb = hexBytes(SLOT[slot]?.(palette));
    // (no colour at all, a hand-made spec's: no pull)
    return rgb ? [...rgb, k] : [...NONE];
  });
}

// Separate bare minerals from the palette used by plants, skies and water.
// Preserve each slot's brightness. Ochre replaces yellow-green sand and
// olive stone, while a forest has loam beneath its leaf litter.
function mineral(rgb, forest) {
  const [r, g, b] = rgb;
  if (g <= .65 * r + .35 * b && r >= b) return rgb;
  if (!forest && g <= b) return rgb;
  const light = luma(rgb);
  const warmth = forest ? .39 : Math.min(.36, (g - b) / Math.max(.01, light) * .38);
  return [light*(1+warmth), light*(1-.23*warmth), light*(1-1.3*warmth)];
}

export function soilPalette(spec, palette) {
  if (!spec.round || !spec.astra || !['forest', 'ocean', 'desert', 'rock'].includes(spec.type)) return palette;
  const p = { ...palette };
  for (const slot of Object.keys(SLOT)) {
    if (!hexBytes(p[slot])) continue;
    const rgb = mineral(linearOf(p[slot]), spec.type === 'forest');
    p[slot] = '#' + rgb.map((v) => byteOf(v).toString(16).padStart(2, '0')).join('');
  }
  return p;
}

// At distance the blades and crowns share a pixel with the soil. Only
// eligible biomes pick up their colour. Exposed rock and silt go on last.
function distantPaint(spec, linear) {
  const row = tuftRow(spec);
  const blades = row && bladeColour(spec);
  const leaf = blades && linearOf(blades);
  const trees = spec.clutter?.find((c) => c.kind === 'trunk');
  const density = Math.min(1, spec.flora?.density ?? 0);
  return linear.map(([r, g, b, k], i) => {
    const id = spec.biomes[i].id;
    const rgb = [r, g, b];
    const soil = mineral(rgb, spec.type === 'forest');
    const growth = leaf && density * coverWeight(row, id);
    if (!growth) return [...soil, k];
    const shade = trees?.where?.[id] ?? (trees ? 1 : 0);
    const cover = leaf.map((v, c) => (.62*v + .38*rgb[c]) * (1 - .42*shade));
    // The biome's usual pull against bare earth, plus foliage over it.
    const weight = .78 * growth;
    const pull = k * (1 - weight) + weight;
    return [...soil.map((v, c) => v + (cover[c] - v) * weight / pull), pull];
  });
}

// one table a spec, not one a call: a leaf asks a thousand vertices (the field is sphereField's, cached too)
const tables = new WeakMap();
function tableOf(spec) {
  let t = tables.get(spec);
  if (!t) {
    const tints = tintsOf(spec);
    // A 4K pass can paint over eight million texels from this palette.
    const raw = (spec.ground ?? { palette: spec.palette }).palette ?? {};
    const palette = soilPalette(spec, raw);
    const rockC = hexBytes(SLOT.rock(palette));
    const sedC = hexBytes(palette.deep);
    const linear = tints.map(([r, g, b, k]) => [LINEAR[r], LINEAR[g], LINEAR[b], k]);
    t = { tints, rockC, sedC, linear, paint: palette === raw ? linear : distantPaint(spec, linear) };
    tables.set(spec, t);
  }
  return t;
}

export const biomeTints = (spec) => (spec?.round ? tableOf(spec).tints : null);

export function tintAt(spec, dir) {
  if (!spec?.round || !spec.biomes?.length) return [...NONE];
  return tintOf(spec, weightsAt(spec.biomes, ...sphereField(spec).climateAt(dir)));
}

// How far a mark pulls: bare rock nearly all the way to the palette's rock, a silted floor
// part of the way to its deep (its low where it has none: no pull then, the low is the land's own)
export const MARK_PULL = { rock: 0.85, sed: 0.3 };

// The ground's paint at a point: the biomes' tint, and over it the character's marks
// (./characters.js: `rock` where the land is a cliff, a wall or a bare crest, `sed` where a
// floor silts). One colour and one pull, as the tint is, so the leaf's four bytes and the
// orbit map's texel carry it as they carried the tint. A cliff is rock from orbit and at the
// horizon, where the mesh is too coarse for its slope to say so.
export function paintOf(spec, w, rock = 0, sed = 0) {
  if (!spec?.round || !spec.biomes?.length) return [...NONE];
  const { rockC, sedC, paint } = tableOf(spec);
  const base = blend(paint, w);
  if (!(rock > 0) && !(sed > 0)) return base;
  let k = base[3];
  const c = [LINEAR[base[0]] * k, LINEAR[base[1]] * k, LINEAR[base[2]] * k];
  // (each layer laid over what is under it: the colour premultiplied by its pull)
  const over = (rgb, a) => {
    if (!rgb || !(a > 0)) return;
    for (let i = 0; i < 3; i++) c[i] = c[i] * (1 - a) + LINEAR[rgb[i]] * a;
    k = 1 - (1 - k) * (1 - a);
  };
  over(sedC, Math.min(1, sed) * MARK_PULL.sed);
  over(rockC, Math.min(1, rock) * MARK_PULL.rock);
  if (!(k > 0)) return [...NONE];
  return [byteOf(c[0] / k), byteOf(c[1] / k), byteOf(c[2] / k), Math.round(Math.min(1, k) * 255) / 255];
}

// (the paint at a direction, read alone: the field's groundAt hands a leaf its height with it)
export function paintAt(spec, dir, grain = 0) {
  if (!spec?.round || !spec.biomes?.length) return [...NONE];
  const g = sphereField(spec).groundAt(dir, grain);
  return paintOf(spec, g.w, g.rock, g.sed);
}

export function tintOf(spec, w) {
  if (!spec?.round || !spec.biomes?.length) return [...NONE];
  return blend(tableOf(spec).linear, w);
}

function blend(linear, w) {
  let sum = 0;
  for (const v of w) sum += v;
  if (!(sum > 0)) return [...NONE];
  const c = [0, 0, 0, 0];
  for (let i = 0; i < w.length; i++) {
    if (!(w[i] > 0)) continue;
    const s = w[i] / sum;
    for (let k = 0; k < 4; k++) c[k] += s * linear[i][k];
  }
  return [byteOf(c[0]), byteOf(c[1]), byteOf(c[2]), Math.round(Math.min(1, Math.max(0, c[3])) * 255) / 255];
}
