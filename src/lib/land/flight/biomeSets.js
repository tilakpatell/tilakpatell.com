// A generated planet's own biomes: drawn per planet from its family's pool
// rather than one galaxy world's set a family, so two ice worlds hold
// different country, laid differently over their climate, each biome leaning
// its ground toward its own colour. The pools take their ids from the galaxy's
// worlds of the family (Hoth's plains, Tatooine's dune sea, Yavin's jungle,
// Kamino's shoals …), so a life or an occurrence row that keeps to a biome by
// its id finds it, and add a few of their own.
//
// A biome is the round ground's shape (./sphereField.js: `at` in the climate,
// `reach`, `base` metres and `rough`, the hills it wears) and a `lean`: the
// palette's slot it leans toward, how far, and that slot's colour turned
// round the wheel and lightened or darkened by the planet's own draw, so a
// world's colours spread across its biomes without leaving its palette's
// family of hues (./biomeTint.js reads it). The first biome is the world's
// ground, where the others fade out (./biomes.js's weightsAt).
//
// The planet's climate is its own too: the size its biome patches sweep the
// globe at, how far they stretch, and a patchwork a few kilometres across
// that breaks them up where you land (sphereField's `patch`).
//
// Pure: runs in Node and in a worker; a set is plain data.
//
//   BIOME_POOLS[family] → { grounds: [row…], others: [row…] }, a row [id, [t, m], base, rough, slot, k, turn°]
//   biomeSetOf(family, seed) → { biomes: [{ id, at, reach, base, rough, relief: [], lean: [slot, k, dh, dl] }…],
//     climate: { frequency, octaves, stretch, patch: { size, amount } } } | null (a family with no pool)
//   leanColour(palette, lean) → '#rrggbb' | null: the colour a biome leans toward, from the palette it wears
//   LEAN_GAP, settleLeans(biomes, palette) → the biomes, each lean pushed until its ground stands
//     LEAN_GAP bytes from the first biome's (the palette known only once the ground's look is made)

import { seeded } from '../../seeded.js';

const row = (id, at, base, rough, slot, k, turn = 0) => [id, at, base, rough, slot, k, turn];

export const BIOME_POOLS = {
  ice: {
    grounds: [row('plains', [0.2, 0.4], 0, 0.7, 'high', 0.1, 12), row('tundra', [0.55, 0.3], 0, 0.9, 'rock', 0.3, 30), row('flats', [0.3, 0.6], 0, 0.3, 'low', 0.2, 18)],
    others: [
      row('shelf', [0.1, 0.8], -6, 0.3, 'deep', 0.35, 20),
      row('range', [0.7, 0.3], 60, 2.2, 'rock', 0.25, 25),
      row('glacier', [0.4, 0.85], 30, 0.8, 'accent', 0.3, 25),
      row('valley', [0.85, 0.75], -20, 0.6, 'low', 0.3, 20),
      row('craters', [0.3, 0.15], -10, 1.2, 'deep', 0.3, 30),
      row('seracs', [0.6, 0.6], 40, 1.8, 'accent', 0.45, 35),
      row('frost', [0.9, 0.35], 4, 0.4, 'high', 0.35, 40),
    ],
  },
  desert: {
    grounds: [row('wastes', [0.2, 0.85], 10, 0.9, 'low', 0.2, 15), row('drifts', [0.9, 0.1], 4, 0.6, 'high', 0.25, 15), row('plains', [0.8, 0.2], 0, 0.6, 'low', 0.15, 20)],
    others: [
      row('jundland', [0.5, 0.3], 0, 1.2, 'rock', 0.3, 20),
      row('dunesea', [0.8, 0.1], 0, 0.8, 'high', 0.3, 15),
      row('plateau', [0.3, 0.5], 50, 0.6, 'accent', 0.3, 25),
      row('chott', [0.6, 0.7], -8, 0.25, 'deep', 0.35, 30),
      row('mesas', [0.6, 0.3], 20, 1.2, 'accent', 0.35, 30),
      row('badlands', [0.9, 0.4], 10, 1.6, 'rock', 0.4, 35),
      row('glass', [0.75, 0.55], 0, 0.3, 'deep', 0.3, 45),
      row('basin', [0.5, 0.6], -20, 0.5, 'deep', 0.25, 25),
      row('whitesands', [0.35, 0.2], 4, 0.5, 'high', 0.45, 10),
    ],
  },
  forest: {
    grounds: [row('woods', [0.4, 0.7], 0, 1, 'deep', 0.3, 20), row('savannah', [0.7, 0.3], 10, 0.6, 'accent', 0.35, 25), row('plains', [0.5, 0.4], 10, 0.7, 'high', 0.25, 20)],
    others: [
      row('redwoods', [0.5, 0.7], 0, 1, 'deep', 0.4, 20),
      row('range', [0.3, 0.5], 80, 2.2, 'high', 0.3, 20),
      row('lakes', [0.4, 0.9], -10, 0.4, 'low', 0.3, 25),
      row('desert', [0.9, 0.1], 5, 0.7, 'high', 0.4, 30),
      row('jungle', [0.8, 0.8], 0, 1.1, 'deep', 0.45, 30),
      row('rivers', [0.7, 0.9], -4, 0.5, 'low', 0.3, 25),
      row('highlands', [0.4, 0.6], 60, 1.6, 'rock', 0.3, 30),
      row('clearings', [0.6, 0.5], 6, 0.6, 'accent', 0.4, 35),
      row('swamp', [0.6, 0.95], -3, 0.3, 'deep', 0.35, 40),
      row('meadow', [0.55, 0.35], 4, 0.5, 'accent', 0.3, 45),
      row('shadow', [0.3, 0.9], -30, 0.8, 'deep', 0.5, 35),
    ],
  },
  lava: {
    grounds: [row('fields', [0.9, 0.3], 0, 1, 'low', 0, 10), row('flats', [0.7, 0.2], -6, 0.4, 'low', 0.15, 15)],
    others: [
      row('volcanoes', [0.95, 0.6], 40, 2, 'rock', 0.3, 20),
      row('ash', [0.7, 0.2], 10, 0.6, 'deep', 0.4, 20),
      row('glass', [0.8, 0.5], -4, 0.3, 'accent', 0.35, 25),
      row('hills', [0.6, 0.4], 20, 1.3, 'rock', 0.3, 25),
      row('sands', [0.8, 0.1], 4, 0.5, 'high', 0.3, 20),
      row('cinder', [0.5, 0.7], 8, 0.9, 'deep', 0.45, 30),
    ],
  },
  ocean: {
    grounds: [row('islands', [0.8, 0.8], 0, 1, 'high', 0.2, 15), row('coast', [0.7, 0.6], 0, 0.7, 'low', 0.2, 15)],
    others: [
      row('volcano', [0.7, 0.6], -10, 1.6, 'rock', 0.35, 20),
      row('reef', [0.9, 0.9], -14, 0.3, 'accent', 0.4, 25),
      row('deep', [0.5, 0.5], -40, 0.5, 'deep', 0.3, 20),
      row('shoals', [0.3, 0.3], -20, 0.4, 'deep', 0.25, 25),
      row('peaks', [0.4, 0.2], 30, 1.8, 'rock', 0.3, 25),
      row('dunes', [0.85, 0.3], 2, 0.5, 'high', 0.35, 20),
      row('jungle', [0.6, 0.9], 0, 1, 'deep', 0.35, 40),
    ],
  },
  rock: {
    grounds: [row('plains', [0.8, 0.2], 0, 0.6, 'low', 0, 10), row('broken', [0.6, 0.4], 30, 1.2, 'low', 0.15, 20)],
    others: [
      row('mesas', [0.6, 0.3], 20, 1.2, 'accent', 0.3, 25),
      row('badlands', [0.9, 0.4], 10, 1.6, 'rock', 0.35, 30),
      row('craters', [0.7, 0.6], 15, 1, 'deep', 0.3, 25),
      row('basin', [0.5, 0.6], -20, 0.5, 'deep', 0.35, 30),
      row('scarred', [0.8, 0.4], 2, 0.8, 'rock', 0.4, 40),
      row('maria', [0.3, 0.5], -10, 0.3, 'deep', 0.45, 35),
      row('highlands', [0.2, 0.3], 40, 1.4, 'high', 0.3, 30),
    ],
  },
};

const between = (rnd, a, b) => a + rnd() * (b - a);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const r2 = (v) => Math.round(v * 100) / 100 + 0; // (+0: never a −0, which a worker's JSON would not keep)

// the planet's own climate: biome patches 1.1 to 3.2 times round the globe, stretched 1.2 to
// 1.9, and broken up by a patchwork 900 m to 3 km across
const CLIMATE = { frequency: [1.1, 3.2], stretch: [1.2, 1.9], patchSize: [900, 3000], patchAmount: [0.12, 0.26] };

// A biome's lean: the world's ground barely (it is the palette's own colour), every other
// biome at least LEAN_MIN of the way, its colour turned a third of its turn or more either way
// and lightened or darkened, so the two a world shows most read apart on foot and from orbit
const LEAN_MIN = 0.3;
const LEAN_OWN = 0.45;
function leanOf(rnd, slot, k, turn, ground) {
  const sign = () => (rnd() < 0.5 ? -1 : 1);
  if (ground) return [slot, r2(clamp01(k * between(rnd, 0.4, 0.9))), Math.round(between(rnd, -turn, turn) / 2) + 0, 0];
  // (the low and the high are the ground's own band: a lean toward them pulls further, turned
  // further, or it is the ground again)
  const own = slot === 'low' || slot === 'high';
  const pull = r2(Math.max(own ? LEAN_OWN : LEAN_MIN, clamp01(k + between(rnd, -0.05, 0.15))));
  return [slot, pull, Math.round(sign() * between(rnd, turn * (own ? 0.6 : 0.35), turn)) + 0, r2(sign() * between(rnd, own ? 0.06 : 0.03, own ? 0.11 : 0.08))];
}

export function biomeSetOf(family, seed) {
  const pool = BIOME_POOLS[family];
  if (!pool) return null;
  const rnd = seeded((seed ^ 0x6b1e5e75) | 0);
  const ground = pool.grounds[Math.floor(rnd() * pool.grounds.length)];
  // (the others shuffled, the first three to six of them taken)
  const others = [...pool.others];
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }
  const n = Math.min(others.length, 3 + Math.floor(rnd() * 4));
  const biomes = [ground, ...others.slice(0, n)].map(([id, at, base, rough, slot, k, turn], i) => ({
    id,
    at: i === 0 ? at : [r2(clamp01(at[0] + between(rnd, -0.12, 0.12))), r2(clamp01(at[1] + between(rnd, -0.12, 0.12)))],
    reach: r2(between(rnd, 0.24, 0.36)),
    base: Math.round(base * between(rnd, 0.6, 1.4)) + 0,
    rough: r2(rough * between(rnd, 0.75, 1.25)),
    relief: [],
    lean: leanOf(rnd, slot, k, turn, i === 0),
  }));
  const climate = {
    frequency: r2(between(rnd, ...CLIMATE.frequency)),
    octaves: 3,
    stretch: r2(between(rnd, ...CLIMATE.stretch)),
    patch: { size: Math.round(between(rnd, ...CLIMATE.patchSize)), amount: r2(between(rnd, ...CLIMATE.patchAmount)) },
  };
  return { biomes, climate };
}

// ── the lean's colour ──
const isHex = (h) => typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h);
function hsl(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}
function hex(h, s, l) {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return `#${[r, g, b].map((v) => Math.round(clamp01(v + m) * 255).toString(16).padStart(2, '0')).join('')}`;
}
// each slot as the ground shader fills it when the palette lacks it (lib/three/groundLook.js)
const SLOT = { low: (p) => p.low, high: (p) => p.high ?? p.low, rock: (p) => p.rock ?? p.low, accent: (p) => p.accent ?? p.high ?? p.low, deep: (p) => p.deep ?? p.low };

export function leanColour(palette, lean) {
  const base = SLOT[lean?.[0]]?.(palette ?? {});
  if (!isHex(base)) return null;
  const [dh = 0, dl = 0] = lean.slice(2);
  if (!dh && !dl) return base.toLowerCase();
  const [h, s, l] = hsl(base);
  // (a turned grey stays grey: no hue to turn; held off black and white so the turn still reads)
  return hex(h + dh, s, Math.min(0.92, Math.max(0.06, l + dl)));
}

// How far apart, in sRGB bytes (the largest channel's gap), every biome's ground stands from the
// world's first biome's, at the middle of the palette's band: a lean that lands nearer is pushed
// on, darker or lighter (away from the band's own end), pulled further and turned further, until it reads
export const LEAN_GAP = 16;
const bytes = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lin = (b) => ((b / 255) <= 0.04045 ? b / 255 / 12.92 : ((b / 255 + 0.055) / 1.055) ** 2.4);
const srgb = (v) => Math.round(clamp01(v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255);
// (the ground under a tint, as the bake draws it flat: the band's middle, pulled k toward the lean)
const tinted = (band, lean, k) => band.map((b, i) => srgb(lin(b) + (lin(lean[i]) - lin(b)) * k));

export function settleLeans(biomes, palette) {
  if (!isHex(palette?.low)) return biomes;
  const lo = bytes(palette.low);
  const hi = bytes(isHex(palette.high) ? palette.high : palette.low);
  const band = lo.map((v, i) => srgb((lin(v) + lin(hi[i])) / 2));
  const first = leanColour(palette, biomes[0]?.lean);
  const home = first ? tinted(band, bytes(first), biomes[0].lean[1]) : band;
  const shade = (0.2126 * home[0] + 0.7152 * home[1] + 0.0722 * home[2]) / 255;
  return biomes.map((b, i) => {
    if (i === 0 || !b.lean) return b;
    let lean = b.lean;
    for (let step = 0; step < 14; step++) {
      const c = leanColour(palette, lean);
      if (!c) break;
      const t = tinted(band, bytes(c), lean[1]);
      if (Math.max(...t.map((v, q) => Math.abs(v - home[q]))) >= LEAN_GAP) break;
      const [slot, k, dh, dl] = lean;
      // (a dark world's lean pushed lighter and a pale one's darker: toward its own end it clamps)
      const way = shade < 0.25 ? 1 : shade > 0.75 ? -1 : dl < 0 ? -1 : 1;
      lean = [slot, r2(Math.min(0.8, k + 0.05)), Math.round(dh + (dh < 0 ? -6 : 6)) + 0, r2(Math.max(-0.3, Math.min(0.3, dl + way * 0.04)))];
    }
    return lean === b.lean ? b : { ...b, lean };
  });
}
