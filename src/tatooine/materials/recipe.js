// What the ground is made of, as Houdini's binding mixes it (binding.py on
// claude/tatooine-surfaces-2, surfaces/binding_<place>/vNNN): the three
// looks of loose ground, the sets each look is detailed with and the masks
// that bring each set in, the salt, the rock, the palette and the broad
// patches. Pure: the node material (ground.js) builds its graph from these
// tables, and the tests and the material check run the same sums in plain
// numbers. The web export's binding.json, when given, overrides the numbers.

// The land's sets in the order of the layers of its texture arrays
// (scripts/tatooine/port/surfaces/plan.mjs's LAND_SETS).
export const LAND_LAYERS = Object.freeze([
  'sand', 'lag', 'ripples', 'pavement', 'gravel', 'rubble', 'hardpan', 'outcrop',
  'mudstone', 'bedded', 'sandstone', 'softrock', 'badlands', 'saltcrust', 'saltmargin',
])

// The recipe's numbers (surfaces.json rockColumn on claude/tatooine-surfaces-2,
// 17 Dec), linear albedo.
export const RECIPE = Object.freeze({
  palette: {
    wash_sand_rippled: [0.5, 0.37, 0.24],
    desert_pavement: [0.36, 0.27, 0.18],
    limestone_cap: [0.52, 0.43, 0.31],
    salt: [0.74, 0.7, 0.63],
  },
  broad: { sizeM: 220, darkFrom: 0.25, paleFrom: 0.3, dark: [0.16, 0.115, 0.08], darkMix: 0.55, paleMix: 0.6 },
  varnish: [0.12, 0.092, 0.07],
  varnishCover: 0.45,
  freshGain: 1.25,
  faceFromDeg: [40, 55],
  roughness: 0.82,
  jointBlockM: 1.3,
  macro: { strength: 0.55 },
  detail: {
    strength: 0.8,
    normal: 0.8,
    ground: {
      desert_pavement: [{ set: 'pavement' }, { set: 'gravel', mask: 'gravel' }, { set: 'rubble', mask: 'talus' }, { set: 'hardpan', mask: 'deposit' }],
      wash_sand_rippled: [{ set: 'sand' }, { set: 'lag', mask: 'silt' }, { set: 'ripples', mode: 'lum', strength: 0.5, rotationDeg: [-8, 8] }],
      limestone_cap: [{ set: 'outcrop' }, { set: 'mudstone', mask: 'fresh' }],
    },
    salt: { crust: 'saltcrust', margin: 'saltmargin' },
    rock: {
      hard: [{ set: 'mudstone' }, { set: 'bedded' }],
      soft: [{ set: 'sandstone' }, { set: 'softrock' }],
      gentle: { set: 'badlands', widthM: 20, slopeDeg: [30, 50] },
    },
  },
})

// The three looks of loose ground: the masks that call each, and a floor so
// bare ground is never empty (binding.py's GROUND).
export const LOOKS = Object.freeze([
  { name: 'desert_pavement', masks: ['pavement', 'gravel', 'deposit', 'fresh'], floor: 0.15 },
  { name: 'wash_sand_rippled', masks: ['sand', 'silt'], floor: 0 },
  { name: 'limestone_cap', masks: ['rock', 'ledge', 'talus'], floor: 0 },
])

// How sharp a border between looks is, in score (binding.py's EDGE), and how
// far a set's own height moves it (the binding leaves it at 0; the site's
// borders are height-blended, the brief's order).
export const EDGE = 0.08
export const HEIGHT_BLEND = 0.22

// Where the site departs from the binding, and why: the binding lays hardpan
// on the deposit mask beyond the close patches, but every close Houdini frame
// (the ground, walk and wall patches, surfaces/ground-v3/<shot>/ground.json)
// lays wash gravel there, pebbles to 3 cm, and those frames are the bar the site is held to.
// Of the bucket's sets the pavement scan is the pebbled one (the gravel scan is fine grit).
export const SITE_SWAPS = Object.freeze({ desert_pavement: { deposit: 'pavement' } })

function swapped(ground) {
  const out = {}
  for (const [look, layers] of Object.entries(ground)) {
    const sw = SITE_SWAPS[look] ?? {}
    out[look] = layers.map((ly) => (ly.mask && sw[ly.mask] ? { ...ly, set: sw[ly.mask] } : ly))
  }
  return out
}

/** The bucket names of the recipe's sets, `tat_mudstone` -> `mudstone`. */
export const setName = (s) => String(s.set ?? s.asset ?? s).replace(/^tat_/, '')

/**
 * The recipe from the web export's binding.json (its `recipe`), filled from
 * RECIPE where it says nothing. Rock sets come as `{ asset: 'tat_x', widthM }`.
 */
export function recipeFrom(binding) {
  const r = binding?.recipe ?? {}
  const d = r.detail ?? {}
  const rock = d.rock ?? {}
  const sets = (list, fallback) => (list ? list.map((s) => ({ set: setName(s), widthM: s.widthM })) : fallback)
  return {
    ...RECIPE,
    ...r,
    palette: { ...RECIPE.palette, ...r.palette },
    broad: { ...RECIPE.broad, ...r.broad },
    macro: { ...RECIPE.macro, ...r.macro },
    detail: {
      ...RECIPE.detail,
      strength: d.strength ?? RECIPE.detail.strength,
      normal: d.normal ?? RECIPE.detail.normal,
      ground: swapped(d.ground ?? RECIPE.detail.ground),
      salt: d.salt ?? RECIPE.detail.salt,
      rock: {
        hard: sets(rock.hard, RECIPE.detail.rock.hard),
        soft: sets(rock.soft, RECIPE.detail.rock.soft),
        gentle: rock.gentle ? { ...rock.gentle, set: setName(rock.gentle) } : RECIPE.detail.rock.gentle,
      },
    },
  }
}

/**
 * Each set of loose ground, the look it belongs to and the mask that brings
 * it in (null for a look's base). The ripples (mode lum) only move the sand's
 * luminance and are not a layer here. Then the salt's two.
 */
export function groundSets(recipe = RECIPE) {
  const out = []
  for (const look of LOOKS) {
    for (const ly of recipe.detail.ground[look.name] ?? []) {
      if (ly.mode === 'lum') continue
      out.push({ set: setName(ly), look: look.name, mask: ly.mask ?? null })
    }
  }
  out.push({ set: recipe.detail.salt.crust, look: 'salt', mask: 'salt' })
  out.push({ set: recipe.detail.salt.margin, look: 'salt', mask: 'salt', margin: true })
  return out
}

const clamp01 = (x) => Math.min(1, Math.max(0, x))
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/**
 * The share of each look, 0..1 summing to 1, from the masks (binding.py: the
 * sum of a look's masks, clamped, with its floor; a look comes in within EDGE
 * of the strongest), each score first moved by its own detail's height
 * (`heights[name]`, -1..1 about the set's mean), so a border runs round the
 * stones and ripples instead of fading across them.
 */
export function lookShares(m, heights = {}, edge = EDGE, heightK = HEIGHT_BLEND) {
  const scores = LOOKS.map((l) => Math.max(clamp01(l.masks.reduce((s, k) => s + (m[k] ?? 0), 0)), l.floor) + heightK * (heights[l.name] ?? 0))
  const top = Math.max(...scores)
  const e = scores.map((s) => Math.max(s - (top - edge), 0))
  const tot = e.reduce((a, b) => a + b, 0) || 1
  return Object.fromEntries(LOOKS.map((l, i) => [l.name, e[i] / tot]))
}

/** Weights of a chain of mixes (base, then each layer over it by its mask): they sum to 1. */
export function chainWeights(masks) {
  const w = new Array(masks.length + 1).fill(0)
  let rest = 1
  for (let k = masks.length - 1; k >= 0; k--) {
    const m = clamp01(masks[k])
    w[k + 1] = rest * m
    rest *= 1 - m
  }
  w[0] = rest
  return w
}

/** The salt's damp band round the crust: 4 s (1 - s) (binding.py). */
export const saltBand = (s) => clamp01(4 * s * (1 - s))

/**
 * Each loose-ground set's weight at a point, summing to 1: the looks' shares,
 * each split down its chain of sets, then the salt over all of it by its mask.
 */
export function setWeights(m, recipe = RECIPE, heights = {}) {
  const shares = lookShares(m, heights)
  const w = {}
  for (const look of LOOKS) {
    const chain = (recipe.detail.ground[look.name] ?? []).filter((ly) => ly.mode !== 'lum')
    const cw = chainWeights(chain.slice(1).map((ly) => m[ly.mask] ?? 0))
    chain.forEach((ly, i) => {
      const s = setName(ly)
      w[s] = (w[s] ?? 0) + shares[look.name] * cw[i]
    })
  }
  const salt = clamp01(m.salt ?? 0)
  const band = saltBand(salt)
  for (const k of Object.keys(w)) w[k] *= 1 - salt
  w[recipe.detail.salt.crust] = (w[recipe.detail.salt.crust] ?? 0) + salt * (1 - band)
  w[recipe.detail.salt.margin] = (w[recipe.detail.salt.margin] ?? 0) + salt * band
  return w
}

/** The k strongest of `weights` (an object), as [name, weight] strongest first. */
export function strongest(weights, k) {
  return Object.entries(weights)
    .sort((a, b) => b[1] - a[1])
    .slice(0, k)
}

/**
 * A detail set's colour over its mean (binding.py's `ratio`): half by
 * luminance, half by each channel, by `strength`, clamped to 0.1..3. At the
 * set's mean colour it is 1, so the palette holds on average.
 */
export function detailRatio(colour, mean, strength = RECIPE.detail.strength) {
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
  const lr = (0.5 * lum(colour)) / Math.max(1e-4, lum(mean))
  return colour.map((c, i) => {
    const r = c / Math.max(1e-4, 2 * mean[i]) + lr
    return Math.min(3, Math.max(0.1, 1 + strength * (r - 1)))
  })
}

/** The palette colour each set's look is brought to (the rock's sets take the column's instead). */
export function setPalette(set, recipe = RECIPE) {
  const p = recipe.palette
  if (set === recipe.detail.salt.crust || set === recipe.detail.salt.margin) return p.salt
  for (const look of LOOKS) if ((recipe.detail.ground[look.name] ?? []).some((ly) => setName(ly) === set)) return p[look.name]
  return p.limestone_cap
}

/** Rock where the face is steep: 0 below faceFromDeg[0], 1 above faceFromDeg[1] (on 1 - n.y, as binding.py). */
export function rockShare(ny, recipe = RECIPE) {
  const [a, b] = recipe.faceFromDeg
  const rad = Math.PI / 180
  return smooth(1 - Math.cos(a * rad), 1 - Math.cos(b * rad), 1 - ny)
}

/** The badlands' share on a soft bed's gentler slopes (binding.py's `gentle`). */
export function gentleShare(ny, recipe = RECIPE) {
  const [a, b] = recipe.detail.rock.gentle.slopeDeg
  const rad = Math.PI / 180
  return smooth(Math.cos(b * rad), Math.cos(a * rad), ny)
}
