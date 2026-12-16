// Tatooine's ground colours: linear albedo, pale and low in saturation, from
// the owner's reference pictures (#3001, 7775621704) and the deserts the
// films used (Chott el Djerid, Ong Jmel, Tozeur). The light lane meters for
// GROUND_MEAN_ALBEDO. Pure.

export const ALBEDO = Object.freeze({
  // the landing's salt pan and hardpan: grey-beige, near white at noon
  hardpan: Object.freeze([0.56, 0.5, 0.41]),
  // fine dune sand: cream to pale ochre
  sand: Object.freeze([0.55, 0.45, 0.33]),
  // the far dune cores, older and redder
  oldSand: Object.freeze([0.47, 0.35, 0.23]),
  // the gully's soft rock: weathered mudstone and soft sandstone
  softRock: Object.freeze([0.5, 0.47, 0.42]),
  // the reg: gravel, varnished a little darker
  reg: Object.freeze([0.42, 0.37, 0.3]),
  // the Jundland's sandstone, warmer
  sandstone: Object.freeze([0.52, 0.4, 0.29]),
  // the pan's damp margin
  damp: Object.freeze([0.36, 0.33, 0.28]),
})

// Each baked class's albedo, in the bake's class order (bake/regions.js's CLASSES).
export const CLASS_ALBEDO = Object.freeze({
  pan: ALBEDO.hardpan,
  hardpan: ALBEDO.hardpan,
  reg: ALBEDO.reg,
  sand: ALBEDO.sand,
  softRock: ALBEDO.softRock,
  sandstone: ALBEDO.sandstone,
  damp: ALBEDO.damp,
  town: ALBEDO.hardpan,
})

/** Rec. 709 luminance of a linear colour. */
export const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b

/** Saturation as (max - min) / max, 0 for grey. */
export const saturation = (c) => {
  const hi = Math.max(...c)
  return hi > 0 ? (hi - Math.min(...c)) / hi : 0
}

// The landing view's mix: mostly pan and hardpan, a share of sand and rock.
export const LANDING_MIX = Object.freeze({ hardpan: 0.7, sand: 0.2, softRock: 0.1 })

export const GROUND_MEAN_ALBEDO = Object.entries(LANDING_MIX).reduce((s, [k, w]) => s + w * luminance(ALBEDO[k]), 0)
