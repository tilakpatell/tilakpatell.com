// Which of Astra's eighteen trees stands where on a generated forest: the
// species rule from Astra's woodland.js (woodlandSpecies and marshForm, kept
// line for line), fed from the flight's own ground. Astra reads a latitude,
// an altitude in kilometres and a map's biome; the flight has a chart round
// its landing spot, so the place's warmth and moisture (sphereField's
// climateAt), its biome's id, its height in the planet's own relief and its
// height over the sea stand in for them. Pure: no three, no loading.
//
//   TREE_FORMS → the eighteen, in Astra's order: { slug (its file), conifer, leaf (its cutout),
//     bark (its scan), r, h (its crown's reach and its height, metres, as Astra builds it), base (where
//     its crown starts), trunk (its stem's radius) }
//   FORM_HEIGHT → their mean height: a stand's scale is the planet's tree height over this
//   woodlandSpecies(biome, pine, moisture, alpine, patch, select, mix) → a form's index (Astra's)
//   marshForm(type, elevation, patch, pick, density) → { species, stretch } | null (Astra's)
//   standOf(spec, { sample, scale }) → { scale, pick(x, z, y) → a form's index, forms() → every
//     index the planet's rule can give round its landing spot }
//     sample(x, z) → { biome (its id), warm, moist } | null: the place's climate, 0 to 1
//     scale: metres drawn to one of Astra's (the flight's trees stand four times life)

const clamp01 = (v) => Math.min(1, Math.max(0, v));

// name, crown reach, height, crown start, stem radius (metres, measured off
// Astra's buildTree: the wider and taller of its two detail levels, as
// scripts/astra-woodland.mjs fits them), leaf cutout, bark scan
const ROWS = [
  ['black-spruce', 3.867, 17.861, 1.22, 0.221, 'pine', 'pine_bark'],
  ['white-spruce', 4.367, 15.736, 2.08, 0.28, 'pine', 'pine_bark'],
  ['red-oak', 7.122, 16.053, 3.62, 0.41, 'oak', null],
  ['ash', 5.622, 14.839, 2.5, 0.29, 'ash', null],
  ['alpine-fir', 4.537, 10.744, 0, 0.246, 'pine', 'pine_bark'],
  ['white-pine', 5.803, 22.806, 8.81, 0.43, 'pine', 'pine_bark'],
  ['scots-pine', 5.997, 16.165, 6.72, 0.356, 'pine', 'pine_bark'],
  ['paper-birch', 6.084, 14.954, 2.54, 0.168, 'ash', 'bark_willow'],
  ['aspen', 4.255, 17.874, 6.16, 0.203, 'ash', 'bark_willow'],
  ['maple', 6.94, 14.732, 1.7, 0.33, 'oak', null],
  ['willow', 7.711, 10.095, 0.61, 0.33, 'ash', 'bark_willow'],
  ['swamp-cypress', 4.985, 18.783, 4.46, 0.47, 'pine', 'metasequoia_bark'],
  ['coastal-pine', 7.3, 11.072, 1.25, 0.28, 'pine', 'pine_bark'],
  ['cedar', 5.569, 23.801, 2.45, 0.61, 'pine', 'metasequoia_bark'],
  ['bald-cypress', 5.572, 23.023, 9.26, 0.55, 'pine', 'metasequoia_bark'],
  ['pond-cypress', 3.513, 8.647, 1, 0.253, 'pine', 'metasequoia_bark'],
  ['water-tupelo', 6.154, 17.07, 2.77, 0.47, 'ash', null],
  ['live-oak', 8.383, 14.604, 2.27, 0.53, 'oak', null],
];
export const TREE_FORMS = ROWS.map(([slug, r, h, base, trunk, leaf, bark]) => ({ slug, r, h, base, trunk, leaf, bark, conifer: leaf === 'pine' }));
export const FORM_HEIGHT = TREE_FORMS.reduce((sum, f) => sum + f.h, 0) / TREE_FORMS.length;

// Astra's woodland.js, as it stands there.
export function woodlandSpecies(biome, pine, moisture, alpine, patch, select, mix) {
  if (biome === 'wetland') return mix < 0.29 ? 11 : mix < 0.78 ? 10 : 7;
  if (biome === 'coast') return mix < 0.78 ? 12 : 6;
  const needles = Math.min(0.91, Math.max(0.04, pine + 0.27 * (patch - 0.5)));
  if (select < needles) {
    if (alpine > 0.58 && mix < 0.72) return 4;
    if (moisture < 0.51 && mix < 0.49) return 6;
    if (moisture > 0.64 && patch > 0.53 && mix < 0.31) return 13;
    if (biome === 'taiga') return mix < 0.43 ? 0 : mix < 0.75 ? 1 : mix < 0.91 ? 4 : 5;
    return mix < 0.29 ? 5 : mix < 0.49 ? 0 : mix < 0.76 ? 1 : mix < 0.87 ? 6 : 13;
  }
  if (biome === 'taiga') return mix < 0.56 ? 7 : 8;
  if (patch > 0.79) return mix < 0.71 ? 8 : 7;
  if (moisture > 0.74 && mix < 0.14) return 10;
  return mix < 0.23 ? 7 : mix < 0.39 ? 8 : mix < 0.59 ? 3 : mix < 0.77 ? 9 : 2;
}

// The taller cypress strands occupy shallow water. Deeper sloughs open out,
// with stunted pond cypress on their margins; hardwood hammocks keep to
// islands of slightly higher ground. (Astra's woodland.js, as it stands.)
export function marshForm(type, elevation, patch, pick, density) {
  if (!Number.isFinite(elevation)) return null;
  const dry = elevation > 0.16;
  if (type === 'glades') {
    const island = Math.min(1, Math.max(0, (elevation - 0.064) * 2.24));
    const dwarf = elevation > -0.21 && elevation < 0.19 && patch > 0.68;
    if (density > (dwarf ? 0.072 : 0) + island * (0.38 + 0.46 * patch)) return null;
    return dry ? { species: pick < 0.42 ? 17 : pick < 0.72 ? 16 : pick < 0.84 ? 10 : 15, stretch: 0.89 }
      : { species: 15, stretch: 0.72 };
  }
  const strand = Math.min(1, Math.max(0, (0.55 + elevation) * 3.36));
  if (density > strand * (0.35 + 0.54 * patch)) return null;
  if (dry) return { species: pick < 0.32 ? 17 : pick < 0.47 ? 10 : pick < 0.76 ? 16 : 11, stretch: 0.9 };
  const flooded = Math.min(1, Math.max(0, -elevation * 2.12));
  const species = pick < 0.26 * (1 - flooded) ? 15 : pick < 0.49 ? 11 : pick < 0.85 ? 14 : 16;
  return { species, stretch: 0.76 + 0.46 * flooded };
}

// A place's own number in [0, 1): the same tree on every visit and tier.
function hash(x, z, seed, salt) {
  let h = Math.imul(Math.floor(x * 23), 0x4bec4725) ^ Math.imul(Math.floor(z * 23), 0x6c8e9cf5) ^ Math.imul(seed | 0, 0x27d4eb2f) ^ Math.imul(salt, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
// Stands of a kind, a couple of hundred metres across: a smooth number
// between the corners of a 173 m lattice, so a species gathers in pockets.
const CELL = 173;
function patchAt(x, z, seed) {
  const u = x / CELL, v = z / CELL;
  const iu = Math.floor(u), iv = Math.floor(v);
  const corner = (i, j) => hash(i / 23, j / 23, seed, 91);
  const smooth = (t) => t * t * (3 - 2 * t);
  const a = smooth(u - iu), b = smooth(v - iv);
  const top = corner(iu, iv) + (corner(iu + 1, iv) - corner(iu, iv)) * a;
  const low = corner(iu, iv + 1) + (corner(iu + 1, iv + 1) - corner(iu, iv + 1)) * a;
  // (bilinear value noise bunches round a half: spread it back over the rule's thresholds)
  return clamp01(0.5 + (top + (low - top) * b - 0.5) * 1.7);
}

// the flight's biome ids that Astra's rule knows by another name
const WET = new Set(['swamp', 'rivers', 'lakes']);
const TALL = new Set(['redwoods']);
const HOT = new Set(['jungle']);
const HIGH = new Set(['highlands', 'range']);

export function standOf(spec, { sample = null, scale = 1 } = {}) {
  const seed = Math.floor((spec.astra?.seed ?? spec.seed ?? 0) * 1024);
  const sea = spec.water?.kind === 'sea' ? spec.water.level : null;
  const palette = spec.ground?.palette ?? spec.palette ?? {};
  const low = Number.isFinite(palette.hLow) ? palette.hLow : 0;
  const high = Number.isFinite(palette.hHigh) && palette.hHigh > low ? palette.hHigh : low + 300;
  const density = clamp01(spec.flora?.density ?? 0.5);
  // (a world's mean temperature, where Astra has a latitude: 291 K a mild one, 261 K a boreal)
  const worldCold = clamp01((291 - (spec.astra?.temp ?? 288)) / 30);
  const rain = spec.weather?.kind === 'rain' ? spec.weather.amount ?? 0 : 0;

  function pick(x, z, y = null) {
    const at = sample?.(x, z) ?? null;
    const id = at?.biome ?? null;
    const cold = at ? clamp01(0.6 * worldCold + (0.5 - at.warm) * 1.6) : worldCold;
    const moisture = clamp01((at ? at.moist : 0.42 + 0.5 * rain) * 0.69 + 0.31 * density);
    const span = high - low;
    const alpine = y == null ? (HIGH.has(id) ? 0.7 : 0) : clamp01((y - low - 0.55 * span) / (0.4 * span) + (HIGH.has(id) ? 0.2 : 0));
    // (its height over the sea in Astra's metres: the coast's band there is 1.1 to 8.6 m)
    const shore = sea == null || y == null ? Infinity : (y - sea) / scale;
    const patch = patchAt(x, z, seed);
    const select = hash(x, z, seed, 3), mix = hash(x, z, seed, 77);
    if (WET.has(id) || (rain >= 0.6 && shore < 9)) {
      if (id === 'swamp' || shore < 2.2) {
        // (a strand: its peat datum a little over the water, as Astra's marsh has it)
        const form = marshForm('strand', shore === Infinity ? 0.3 : (shore - 1.4) / 6, patch, select, 0);
        if (form) return form.species;
      }
      return woodlandSpecies('wetland', 0, moisture, alpine, patch, select, mix);
    }
    if (shore < 8.6 && !HOT.has(id)) return woodlandSpecies('coast', 0, moisture, alpine, patch, select, mix);
    if (HOT.has(id)) {
      // (a hot wet wood's broadleaves, evergreen oak and tupelo over maple, till the palms come)
      return mix < 0.4 ? 17 : mix < 0.68 ? 16 : mix < 0.88 ? 9 : 10;
    }
    const taiga = cold > 0.62;
    const tall = TALL.has(id);
    const pine = clamp01(0.088 + 1.21 * cold * cold + 0.47 * alpine + (taiga ? 0.25 : 0) + (tall ? 0.5 : 0));
    if (tall && select < pine && mix < 0.62) return mix < 0.4 ? 13 : 5; // cedar and white pine, the tallest two
    return woodlandSpecies(taiga ? 'taiga' : 'temperate', pine, tall ? Math.max(moisture, 0.7) : moisture, alpine, patch, select, mix);
  }

  // Every form the rule gives within a few kilometres of the landing spot,
  // at every height and shore: the ones to have in before the first tree.
  function forms() {
    const set = new Set();
    for (let i = 0; i < 28; i++) for (let j = 0; j < 28; j++) {
      const x = (i - 13.5) * 331 + 17, z = (j - 13.5) * 331 - 29;
      set.add(pick(x, z, null));
      for (const t of [0.1, 0.5, 0.95]) set.add(pick(x, z, low + t * (high - low)));
      if (sea != null) for (const m of [1.5, 5]) set.add(pick(x, z, sea + m * scale));
    }
    return [...set].sort((a, b) => a - b);
  }

  return { scale, pick, forms };
}
