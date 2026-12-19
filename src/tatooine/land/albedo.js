// Tatooine's ground colours: linear albedo, measured. Copernicus Sentinel-2
// surface reflectance (B4, B3, B2 as R, G, B; the 2024 cloud-masked median,
// sunlit and bare: NDVI under 0.15) over the deserts the films used and their
// kin (Grand Erg Oriental, Chott el Djerid, the Tataouine plain and mesas,
// Sidi Bouhlel, Wadi Rum, the Needles, Jebel Orbata): the ground-truth
// lane's targets.json. The renderer meters by an incident meter (an 18% card
// lands at 0.18: port/develop.js), so these are the ground as it is, not as
// bright as a photograph made it. A photograph's sand is pale because its
// camera was opened for the shadows. Pure.

// The measured medians, and where each came from.
export const MEASURED = Object.freeze({
  // Grand Erg Oriental, sunlit (p10..p90 0.465..0.523 R)
  sand: Object.freeze([0.493, 0.302, 0.179]),
  // the Tataouine plain under 3 degrees: silt and fine gravel over a crust
  hardpan: Object.freeze([0.41, 0.266, 0.168]),
  // Chott el Djerid's brightest quartile: a dirty tan crust, not white halite
  saltCrust: Object.freeze([0.326, 0.241, 0.174]),
  // the whole chott, its damp mud and brine stain: the p10
  damp: Object.freeze([0.265, 0.192, 0.135]),
  // five rocky sites, slopes over 20 degrees (p10 0.219, p90 0.383 R)
  rock: Object.freeze([0.3, 0.209, 0.143]),
  // the darkest tenth of the rocky sites' sunlit gentle ground: varnished pavement
  varnish: Object.freeze([0.259, 0.188, 0.126]),
  // Jebel Orbata's marls and soft limestones
  softRock: Object.freeze([0.317, 0.228, 0.154]),
})

export const ALBEDO = Object.freeze({
  // the landing's hardpan
  hardpan: MEASURED.hardpan,
  // the salt pan's crust
  saltCrust: MEASURED.saltCrust,
  // dune sand: warm ochre
  sand: MEASURED.sand,
  // the far dune cores, older and redder: below the erg's p10 (not measured; iron-stained older sand)
  oldSand: Object.freeze([0.45, 0.262, 0.148]),
  // the gully's soft rock: weathered mudstone and soft sandstone
  softRock: MEASURED.softRock,
  // the reg: gravel, varnished, halfway from the plain to the varnished pavement (not measured)
  reg: Object.freeze([0.335, 0.227, 0.147]),
  // the Jundland's sandstone
  sandstone: MEASURED.rock,
  // the pan's damp margin
  damp: MEASURED.damp,
})

// The sandstone's beds, all inside the rocky sites' measured spread: a pale
// hard bed near the p90, the median, a rust bed (Sidi Bouhlel's redder canyon
// walls) and a purple-brown near the p10; the varnish, thin (the proxy's p10)
// and dense (a close-up manganese skin, darker than 30 m pixels show it).
export const ROCK_BEDS = Object.freeze({
  pale: Object.freeze([0.37, 0.262, 0.18]),
  median: MEASURED.rock,
  rust: Object.freeze([0.3, 0.183, 0.124]),
  purple: Object.freeze([0.228, 0.152, 0.112]),
  varnishThin: Object.freeze([0.207, 0.12, 0.079]),
  varnishDense: Object.freeze([0.085, 0.052, 0.034]),
})

// Each baked class's albedo, in the bake's class order (bake/regions.js's CLASSES).
export const CLASS_ALBEDO = Object.freeze({
  pan: ALBEDO.saltCrust,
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
