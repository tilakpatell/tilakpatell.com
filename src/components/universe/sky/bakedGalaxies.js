// The baked galaxy family, as numbers: whether the map draws it, how much of it each level draws, and how the
// bake's meta (scripts/houdini/space/galaxies/galaxy_bake.py) becomes the shader's uniforms. A preview behind
// `?galaxies=baked`, off by default: without it the map draws its galaxies as main does
// (./galaxyField.js, ./galaxyVolume.js), and nothing here is loaded.
//
// Each far galaxy on the sky (./galaxies.js's rows: kind spiral, barred, elliptical or ring) is drawn as one
// member of the family of its type, chosen by its own seed, turned and mirrored by that seed: a simulated
// disc (gas, young clusters, ionised gas and dust laid down face on at 4096 pixels a member) marched through
// its own heights, so it is right from any side, and an analytic spheroid and halo round it
// (./bakedGalaxyShader.js; the decision, docs/decisions/2026-12-17-far-galaxies-are-baked-discs-marched.md).
//
// Pure; tested in Node.
//
//   bakedGalaxyMode(search) → 'off' | 'baked'
//   BAKED_STEPS, bakedSteps({ small, level }) → the march's most steps a ray (every level the same picture, fewer steps)
//   atlasSize({ small, level, maxTexture }) → the atlas's width to load (8192 or 4096: two tiles a side)
//   SKY_KIND_TYPE → the member type each sky kind is drawn as
//   bakedUniformValues(meta) → plain arrays the loader copies into the shader's uniforms (MEMBERS slots)

export const BAKED_MODES = Object.freeze(['off', 'baked']);
export const BAKED_BASE = '/houdini-space/galaxies/';

export function bakedGalaxyMode(search = typeof location === 'undefined' ? '' : location.search) {
  const m = new URLSearchParams(search).get('galaxies');
  return m === 'baked' ? 'baked' : 'off';
}

export const BAKED_STEPS = Object.freeze({ ultra: 160, high: 112, mid: 64, low: 40 });
export const bakedSteps = ({ small = false, level = null } = {}) => (small ? BAKED_STEPS.low : (BAKED_STEPS[level] ?? BAKED_STEPS.mid));

// Ultra and High hold the full 4096-pixel member tiles where the card takes an 8192 texture; Mid, Low and a
// small screen the same atlas at half its size (smaller maps, never another picture)
export function atlasSize({ small = false, level = null, maxTexture = 8192 } = {}) {
  return !small && (level === 'ultra' || level === 'high') && maxTexture >= 8192 ? 8192 : 4096;
}

// the atlas to load of those the bake wrote (meta.json's sizes): the largest no wider than wanted, or else its smallest
// (a quick bake's 2048 and 1024 load as they are)
export function pickAtlas(sizes, want) {
  const have = [...(sizes ?? [])].filter((s) => Number.isFinite(s) && s > 0).sort((a, b) => b - a);
  if (!have.length) return want;
  return have.find((s) => s <= want) ?? have[have.length - 1];
}

// a sky galaxy's kind (src/lib/space/galaxies.js's GALAXY_KINDS) → the member type it is drawn as; a ring galaxy is
// an early-type disc with its gas and dust gathered in a ring at a resonance (M104, NGC 5866, NGC 7217)
export const SKY_KIND_TYPE = Object.freeze({ spiral: 'spiral', barred: 'barred', elliptical: 'elliptical', ring: 'lenticular' });
// the order of ./galaxyField.js's KIND (the shader's vShape.x)
const SKY_KINDS = ['spiral', 'barred', 'elliptical', 'ring'];
export const MEMBERS = 4; // slots in the shader's arrays this round

export function bakedUniformValues(meta) {
  const members = (meta?.members ?? []).slice(0, MEMBERS);
  const zero = () => [0, 0, 0, 0];
  const slots = (f) => Array.from({ length: MEMBERS }, (_, i) => (members[i] ? f(members[i]) : zero()));
  // each sky kind → [first slot, how many] of its type
  const kinds = SKY_KINDS.map((k) => {
    const type = SKY_KIND_TYPE[k];
    const at = members.map((m, i) => (m.kind === type ? i : -1)).filter((i) => i >= 0);
    return at.length ? [at[0], at.length, 0, 0] : [0, 0, 0, 0];
  });
  const sersicB = (n) => 2 * n - 1 / 3 + 0.009876 / n;
  return {
    gamma: meta?.gamma ?? 2.6,
    extent: meta?.extent ?? 1.1,
    tile: meta?.tile ?? 4096,
    globularTile: meta?.globularTile ?? 3,
    globularScale: [...(meta?.globularScales ?? [0, 0, 0])],
    kinds,
    scaleA: slots((m) => [...(m.scaleA ?? [0, 0, 0]), 0]),
    scaleB: slots((m) => [...(m.scaleB ?? [0, 0, 0]), 0]),
    heights: slots((m) => [m.heights.old, m.heights.thick, m.heights.young, m.heights.dust]),
    bulge: slots((m) => [m.bulge.re, m.bulge.n, m.bulge.ie, sersicB(m.bulge.n)]),
    axes: slots((m) => [m.axes[0], m.axes[1], m.axes[2], m.tile]),
    globular: slots((m) => [m.globular.channel, m.globular.light, 0, 0]),
  };
}
