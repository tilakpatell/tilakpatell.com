// The ground's scanned surfaces: which of the assets lane's sets
// (public/textures/tatooine/, CC0 scans, index.json) each baked class wears,
// in the order of their layers in the ground's texture arrays. Pure.

// Each class's set, in the bake's class order (bake/regions.js's CLASSES).
export const CLASS_SET = Object.freeze({
  pan: 'saltcrust',
  hardpan: 'hardpan',
  reg: 'pavement',
  sand: 'sand',
  softRock: 'mudstone',
  sandstone: 'sandstone',
  damp: 'saltmargin',
  town: 'hardpan',
})

// The layers: each set once, in the order the classes first ask for it.
export function layersOf(classes) {
  const layers = []
  for (const c of classes) {
    const set = CLASS_SET[c] ?? 'hardpan'
    if (!layers.includes(set)) layers.push(set)
  }
  return layers
}

/** Each class's layer index, in class order. */
export const classLayers = (classes, layers = layersOf(classes)) => classes.map((c) => layers.indexOf(CLASS_SET[c] ?? 'hardpan'))

// The texture size each quality loads (the sets ship at 4096, 2048 and 1024).
export const SURFACE_PX = Object.freeze({ ultra: 4096, high: 2048, mid: 2048, low: 1024 })

/** A set's file for a map at a size: color.webp, color.2k.webp, color.1k.webp. */
export const surfaceFile = (set, map, px) => `${set}/${map}${px >= 4096 ? '' : px >= 2048 ? '.2k' : '.1k'}.webp`

// The maps the ground reads, in the order of its texture arrays.
export const MAPS = Object.freeze(['color', 'normal', 'arm', 'height'])

/**
 * The factor that brings a scan's mean colour to its class's measured
 * albedo, per channel, so a scan keeps its detail and loses its own tint
 * and exposure (a photograph's sand is as bright as its camera made it).
 * `mean`: the scan's mean colour, linear 0..1.
 */
export function calibrate(mean, albedo) {
  return albedo.map((a, i) => (mean[i] > 1e-4 ? a / mean[i] : 1))
}

/** sRGB 0..255 to linear 0..1. */
export const linear = (v) => {
  const c = v / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}
