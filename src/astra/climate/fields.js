// The climate and the life on the land as the new planet engine's per-vertex
// fields: the engine's chunk workers call `fieldsFn(dir, footprint, out)` for
// every vertex (src/astra/planet/, its design's section 7), and the ground's
// look and the plants read the numbers by name. Every level gets the same life:
// a coarse footprint gets the same stands averaged over its cell (their mean
// is the canopy), never a different forest.
//
//   lifeFields(world, heightFn, {face}) → {field, fieldsFn, names}
//     heightFn(dir, footprint) → metres above sea level, as the engine's
//   fieldsFn(dir, footprint, out = {}, h, slope) → out, the names below
//     dir: [x, y, z] (unit); footprint: metres between vertices; h: the vertex's height
//     when the engine has it (else asked of heightFn); slope: degrees, when known (else 0)
//   LIFE_FIELDS: canopy (crown cover here, with clearings), canopyMean (the stand's share),
//     edge (1 at a forest's edge), stems (a hectare), treeHeight (m), grass, grassHeight (m),
//     shrub, wet (the soil's water, 0 dry…1 waterlogged), frost (share of the year below 0 °C),
//     tMean (°C), precip (mm a year), biome (index into BIOMES), then w_<biome> for each.

import { climateField, smooth } from './climatefield.js';
import { BIOMES, biomeAt, standAt } from './biomefield.js';

// The biome weights' names, made once: a vertex is asked for in the tens of thousands a block.
export const W_KEYS = Object.freeze(BIOMES.map((b) => `w_${b}`));
export const LIFE_FIELDS = Object.freeze(['canopy', 'canopyMean', 'edge', 'stems', 'treeHeight', 'grass', 'grassHeight', 'shrub',
  'wet', 'frost', 'tMean', 'precip', 'biome', ...W_KEYS]);

// Where the clearings' finer octave (110 m) and coarser one (450 m) stop being
// resolved: past 400 m between vertices a vertex carries the stand's mean.
const CLEAR_FROM = 60, CLEAR_TO = 400;

export function lifeFields(world, heightFn, { face = 64 } = {}) {
  const field = climateField(world, (x, y, z) => heightFn([x, y, z], 0), { face });
  const c = {}, b = {}, site = { slope: 0, h: 0 };
  const seed = world.seed | 0, R = world.radiusKm;
  function fieldsFn(dir, footprint, out = {}, h, slope = 0) {
    const x = dir[0], y = dir[1], z = dir[2];
    if (h === undefined) h = heightFn(dir, footprint);
    field.at(x, y, z, c, h);
    site.slope = slope; site.h = h;
    biomeAt(c, site, b);
    const sea = h <= 0;
    const mean = sea ? 0 : b.canopy;
    // Forests grow in stands with clearings; open woodland (a savanna, a parkland) has its
    // trees one by one across the grass, so below 30 % cover the stands fade out.
    const clumped = smooth(0.2, 0.4, mean), fine = 1 - smooth(CLEAR_FROM, CLEAR_TO, footprint);
    const st = standAt(x, y, z, R, seed, mean), k = 1 - fine * clumped;
    out.canopy = st.cover + (mean - st.cover) * k;
    out.canopyMean = mean;
    out.edge = st.edge * (1 - k);
    out.stems = sea ? 0 : b.stems;
    out.treeHeight = sea ? 0 : b.treeHeight;
    // Grass and shrubs fill what the crowns leave open, so a clearing is a meadow.
    const open = 1 - out.canopy;
    out.grass = sea ? 0 : Math.min(1, b.grass * (0.4 + 0.6 * open) / (0.4 + 0.6 * (1 - mean)));
    out.grassHeight = b.grassHeight;
    out.shrub = sea ? 0 : b.shrub * (0.6 + 0.4 * out.edge);
    out.wet = sea ? 1 : smooth(0.25, 1.6, b.ai);
    out.frost = c.tWarm <= 0 ? 1 : c.tCold >= 0 ? 0 : -c.tCold / (c.tWarm - c.tCold);
    out.tMean = c.tMean;
    out.precip = c.precip;
    out.biome = b.index;
    for (let k = 0; k < BIOMES.length; k++) out[W_KEYS[k]] = b.w[BIOMES[k]];
    return out;
  }
  return { field, fieldsFn, names: LIFE_FIELDS };
}
