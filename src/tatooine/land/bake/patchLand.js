// The land from a Houdini patch (scripts/tatooine/houdini.mjs reads it; the
// spec is #3001, 7784230249): the patch's height is the ground, the dunes
// grow on its loose sand, and its masks say what each texel is made of.
//
// - Dunes: as tall as the sand allows (0.4 of its depth, up to 120 m), of the
//   kind its supply grows (barchans where the sand is thin, linear dunes, then
//   star dunes where it lies deepest, as real seas are), each field turned to
//   the local wind.
// - Classes: salt is the pan, wet salt the damp margin, loose sand the sand,
//   rock at the surface sandstone where it stands steep and soft rock where it
//   is rounded, scree and washes the reg, and the rest hardpan.
//
// Pure: the same patch and tiles give the same land.

import { CLASSES, tileAt } from './regions.js'
import { smooth } from '../noise.js'

// a dune field's crest, as a share of the sand's depth: a field holds about 0.45 of its crest
// height as sand on average (crests to bare interdunes), so the crest stands 2.2 times the depth
export const DUNE_SHARE = 2.2
export const DUNE_TOP = 120 // metres
// the depth (m) at which each kind of dune holds: barchans where the sand is thin and patchy,
// linear (seif) ridges over a continuous sand body, star dunes where it is thickest
export const SUPPLY = Object.freeze({ linear: [3, 12], star: [45, 80] })

const DEG = Math.PI / 180
// the direction each tile's wind blows on its own grid, radians (dunes.js's DIRS; seas.js's leeWinds)
export const TILE_WIND = Object.freeze({ barchan: 0, linear: -45 * DEG, star: -45 * DEG })

/** The highest point of a tile, so its heights can be read as a share. */
export function tileTop(tile) {
  let top = 0
  for (const v of tile.h) top = Math.max(top, v)
  return top || 1
}

/**
 * A dune field's height, 0..1 of its own top, at (x, z) with the wind blowing
 * toward (wx, wz): the tile turned so its wind runs with the local one.
 */
export function duneShare(name, tile, top, x, z, wx, wz) {
  const a = Math.atan2(wz, wx) - TILE_WIND[name], c = Math.cos(a), s = Math.sin(a)
  return tileAt(tile, c * x + s * z, -s * x + c * z) / top
}

/**
 * The land at patch sample (i, j), j counted from the south: { h, w }.
 * `patch`: { n, metres, height, masks, wind }; `tiles`: { barchan, linear }.
 * The land's x runs east and z south, centred on the patch.
 */
export function patchLandAt(patch, tiles, i, j, out = { h: 0, w: new Float32Array(CLASSES.length) }) {
  const { n, metres, height, masks, wind } = patch
  const k = j * n + i
  const half = ((n - 1) * metres) / 2
  const x = -half + i * metres, z = half - j * metres // row 0 is the south edge, +z
  const m = (name) => masks[name]?.[k] ?? 0

  // the dunes on the loose sand
  const depth = Math.max(0, m('sandDepth'))
  let dune = 0
  if (depth > 0.5 && tiles.barchan) {
    const amp = Math.min(DUNE_TOP, DUNE_SHARE * depth)
    // the wind blows toward (east, north); the land's z runs south
    const wx = wind ? wind[0][k] : 1, wz = wind ? -wind[1][k] : 0
    const lin = smooth(SUPPLY.linear[0], SUPPLY.linear[1], depth), star = smooth(SUPPLY.star[0], SUPPLY.star[1], depth)
    const b = duneShare('barchan', tiles.barchan, tiles.barchanTop ?? tileTop(tiles.barchan), x, z, wx, wz)
    const l = tiles.linear ? duneShare('linear', tiles.linear, tiles.linearTop ?? tileTop(tiles.linear), x, z, wx, wz) : b
    // star dunes: the linear field crossed with itself, 60° apart
    const s2 = tiles.linear ? duneShare('linear', tiles.linear, tiles.linearTop ?? tileTop(tiles.linear), x + 911, z - 437, wx * 0.5 - wz * 0.866, wx * 0.866 + wz * 0.5) : l
    const kind = (1 - lin) * b + lin * ((1 - star) * l + star * Math.max(l, s2))
    dune = amp * kind
  }
  out.h = height[k] + dune

  // what the ground is made of
  const w = out.w
  w.fill(0)
  // the slope of the patch's own ground, for rock that stands steep
  const at = (a, b) => height[Math.min(n - 1, Math.max(0, b)) * n + Math.min(n - 1, Math.max(0, a))]
  const slope = Math.hypot(at(i + 1, j) - at(i - 1, j), at(i, j + 1) - at(i, j - 1)) / (2 * metres)
  const salt = m('salt'), wet = m('wetness')
  const sand = smooth(0.3, 2, depth) * (1 - salt)
  const rock = m('bedrock') * (1 - sand) * (1 - salt)
  const steep = smooth(0.4, 1.0, slope)
  const scree = Math.min(1, m('talus') + 0.5 * m('flow')) * (1 - sand) * (1 - salt) * (1 - rock)
  w[CLASSES.indexOf('pan')] = salt * (1 - wet)
  w[CLASSES.indexOf('damp')] = salt * wet + wet * (1 - salt) * (1 - sand) * (1 - rock) * 0.5
  w[CLASSES.indexOf('sand')] = sand
  w[CLASSES.indexOf('sandstone')] = rock * steep
  w[CLASSES.indexOf('softRock')] = rock * (1 - steep)
  w[CLASSES.indexOf('reg')] = scree
  let sum = 0
  for (const v of w) sum += v
  w[CLASSES.indexOf('hardpan')] += Math.max(0, 1 - sum)
  sum = 0
  for (const v of w) sum += v
  for (let c = 0; c < w.length; c++) w[c] /= sum
  return out
}
