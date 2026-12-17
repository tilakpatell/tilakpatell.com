// The biomes a world's climate places (climatefield.js), and the life on the
// land they drive, as numbers a ground, a forest or a meadow is drawn from.
// Ecotones, not borders: each biome is a weight, and the weights blend across
// a few degrees and a few hundred millimetres, so a forest thins to parkland
// and grass before it ends. Pure, and deterministic as climatefield.js is:
// only + − × ÷ and sqrt, and integer hashes.
//
//   biomeAt(c, {slope, h}, out) → out: id (the heaviest) and its index in BIOMES, w (a weight a biome, summing to 1),
//     canopy (crown cover, 0…1), stems (trees a hectare), treeHeight (m), grass, grassHeight (m),
//     shrub (cover 0…1), treeline (m above sea where the warmest month falls to 10 °C), ai (aridity)
//     c: a climate sample (field.at(x, y, z, {}, h)); slope in degrees
//   standAt(x, y, z, radiusKm, seed, canopy) → {cover, edge}: the stand here, with clearings and edges,
//     whose share of the ground is the canopy asked (cover 0…1, edge 1 at a forest's edge)
//
// Rules, each from the literature:
// - The treeline is where the warmest month's mean falls to about 10 °C (Köppen;
//   Körner 2012, a growing season's mean of 6.4 °C, which comes to the same).
// - Aridity is precipitation over potential evapotranspiration (UNEP's index):
//   under 0.2 desert, 0.2 to 0.5 steppe and savanna, over 0.65 humid enough for closed forest.
// - Tropical (coldest month over 18 °C): rainforest with fewer than three dry months, savanna with more.
// - Boreal where the year's mean is below about 3 °C; temperate above it.
// - Cover, stems and heights are a biome's typical values (FAO Global Forest Resources
//   Assessment; Whittaker 1975; the savanna's tree cover after Sankaran et al., Nature 2005).
// https://www.fao.org/forest-resources-assessments
// https://doi.org/10.1007/978-3-0348-0396-0

import { smooth, valueNoise } from './climatefield.js';

const { abs, max, min, sqrt } = Math;

export const BIOMES = ['ice', 'tundra', 'alpine', 'boreal', 'temperate', 'grassland', 'savanna', 'desert', 'rainforest', 'wetland'];

// What each biome's ground carries at its fullest: crown cover, stems a hectare, tree
// height, grass cover and height, shrub cover.
export const LIFE = {
  ice: [0, 0, 0, 0, 0, 0],
  tundra: [0, 0, 0, 0.6, 0.12, 0.3],
  alpine: [0, 0, 0, 0.5, 0.15, 0.22],
  boreal: [0.62, 1100, 18, 0.25, 0.25, 0.25],
  temperate: [0.82, 450, 26, 0.3, 0.35, 0.2],
  grassland: [0.03, 5, 9, 0.9, 0.6, 0.1],
  savanna: [0.18, 40, 10, 0.8, 1.0, 0.2],
  desert: [0, 0, 0, 0.08, 0.25, 0.12],
  rainforest: [0.95, 600, 36, 0.08, 0.4, 0.3],
  wetland: [0.3, 250, 14, 0.8, 1.2, 0.25],
};

// Potential evapotranspiration, mm a year, from the year's mean and its warmest month
// (a two-term fit of Thornthwaite's to the tropics' 1,500, the temperate 700, the boreal 400).
export const evaporation = (tMean, tWarm) => 200 + 45 * max(0, tMean) + 12 * max(0, tWarm);

export function biomeAt(c, { slope = 0, h = c.h ?? 0 } = {}, out = {}) {
  const ai = c.precip / evaporation(c.tMean, c.tWarm);
  const ice = smooth(1, -1, c.tWarm);
  const trees = smooth(8.5, 11.5, c.tWarm);                    // warm enough a summer for trees
  const woody = trees * smooth(0.32, 0.72, ai) * (1 - ice);
  const tropic = smooth(14, 18, c.tCold);
  const seasonal = smooth(1.5, 4, c.dry);
  const boreal = smooth(5, 0, c.tMean);
  const highCold = smooth(1200, 2200, h);
  const w = out.w || (out.w = {});
  w.ice = ice;
  const treeless = (1 - ice) * (1 - trees) * smooth(0.06, 0.18, ai);
  w.alpine = treeless * highCold;
  w.tundra = treeless * (1 - highCold);
  w.rainforest = woody * tropic * (1 - seasonal);
  // Tropical and not rainforest: a dry season, or too little water for closed forest.
  w.savanna = (1 - ice) * trees * tropic * smooth(0.12, 0.3, ai) * max(seasonal, 1 - smooth(0.32, 0.72, ai));
  w.boreal = woody * (1 - tropic) * boreal;
  w.temperate = woody * (1 - tropic) * (1 - boreal);
  w.grassland = (1 - ice) * trees * (1 - tropic) * smooth(0.12, 0.25, ai) * smooth(0.75, 0.38, ai);
  w.desert = (1 - ice) * smooth(0.22, 0.09, ai);
  w.wetland = (1 - ice) * trees * smooth(1.15, 1.7, ai) * smooth(4, 1, slope) * smooth(350, 60, h) * 0.8;
  let sum = 0, id = 'desert', best = -1, index = BIOMES.indexOf('desert');
  for (let k = 0; k < BIOMES.length; k++) { const b = BIOMES[k]; sum += w[b]; if (w[b] > best) { best = w[b]; id = b; index = k; } }
  if (sum < 1e-9) { for (const b of BIOMES) w[b] = 0; w.desert = 1; sum = 1; }
  for (const b of BIOMES) w[b] /= sum;
  out.id = id;
  out.index = index;
  // A stand thins and shortens toward its treeline (krummholz), and on slopes past 30°.
  const lapse = c.lapse || 6.5;
  const nearLine = smooth(9, 13, c.tWarm), steep = smooth(45, 30, slope);
  let canopy = 0, stems = 0, tall = 0, grass = 0, grassH = 0, shrub = 0;
  for (let i = 0; i < BIOMES.length; i++) {
    const row = LIFE[BIOMES[i]], k = w[BIOMES[i]];
    if (k === 0) continue;
    canopy += k * row[0]; stems += k * row[1]; tall += k * row[2]; grass += k * row[3]; grassH += k * row[4]; shrub += k * row[5];
  }
  out.canopy = canopy * nearLine * steep;
  out.stems = stems * (0.5 + 0.5 * nearLine) * steep;
  out.treeHeight = tall * (0.25 + 0.75 * nearLine);
  out.grass = grass * (1 - 0.6 * out.canopy) * smooth(55, 35, slope);
  out.grassHeight = grassH;
  out.shrub = min(1, shrub + 0.25 * (1 - nearLine) * trees) * smooth(50, 32, slope);
  out.treeline = h + (c.tWarm - 10) / lapse * 1000;
  out.ai = ai;
  return out;
}

// The stand at a place: a crown cover whose share of the land is the canopy asked,
// in stands and clearings a few hundred metres across with smaller gaps inside,
// their edges soft over tens of metres. Two octaves of value noise on the planet's
// surface in kilometres, so a clearing is the same size on every world.
// The two octaves' quantiles at every 5 %, measured over 200,000 places (biomefield.test.js holds it).
const QUANTILE = [0.0475, 0.2719, 0.3183, 0.3512, 0.3786, 0.4022, 0.4237, 0.4438, 0.4632, 0.4820, 0.5002, 0.5188, 0.5373, 0.5570, 0.5772, 0.5985, 0.6223, 0.6488, 0.6822, 0.7286, 0.9733];

export function standAt(x, y, z, radiusKm, seed, canopy) {
  if (canopy <= 0) return { cover: 0, edge: 0 };
  if (canopy >= 1) return { cover: 1, edge: 0 };
  const l = sqrt(x * x + y * y + z * z), k1 = radiusKm / 0.45 / l, k2 = radiusKm / 0.11 / l;
  const n = 0.5 + 0.5 * (0.68 * valueNoise(x * k1, y * k1, z * k1, seed ^ 0x51ed) + 0.32 * valueNoise(x * k2, y * k2, z * k2, seed ^ 0x2f3a));
  // The noise's quantile at 1 − canopy, so the share of ground under crowns is the canopy.
  const q = (1 - canopy) * 20, i = Math.floor(q), thr = QUANTILE[i] + (QUANTILE[min(20, i + 1)] - QUANTILE[i]) * (q - i);
  const cover = smooth(thr - 0.035, thr + 0.035, n);
  return { cover, edge: 1 - abs(2 * cover - 1) };
}
