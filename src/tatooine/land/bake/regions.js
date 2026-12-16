// The land's layout: one region, laid out as the films' Tatooine reads in
// the owner's pictures (#3001, 7775621704). The camera lands on the flat
// land; the dunes and the canyons are at its edges.
//
// - The chott: a salt pan, flat to a few centimetres, with a darker damp margin
//   (Chott el Djerid; A New Hope's binary sunset).
// - The hardpan round it: low mounds and an earth berm (the Lars homestead's ground).
// - The gully to the west: soft, rounded mudstone in low beds, sand banked in
//   the hollows (the Kenobi series' gully).
// - The reg to the south: a gravel plain, gently rolling.
// - The dune sea to the east: barchans at its edge, linear dunes, then star
//   dunes in its core. Grown by dunes.js, cut by sculpt.js (seas.js), laid
//   here as tiles; the star dunes are two linear seas crossed.
// - The Jundland to the north: sandstone mesas, buttes and canyons, in beds
//   drawn by Astra's bed step (strata.js's maths, carried here).
// - Mos Eisley's basin to the north-west: flat ground for the town. The game's
//   own terrain replaces it once it is baked in.
//
// landAt(x, z) gives the height in metres and the share of each ground class.
// Pure.

import { fbm, smooth } from '../noise.js'

export const CLASSES = Object.freeze(['pan', 'hardpan', 'reg', 'sand', 'softRock', 'sandstone', 'damp', 'town'])

// Where each province is, in metres from the landing (x east, z south).
export const SITES = Object.freeze({
  pan: Object.freeze({ x: 0, z: 0, rx: 3600, rz: 2300, level: 2 }),
  gully: Object.freeze({ x: -4400, z: 1600, r: 1300 }),
  town: Object.freeze({ x: -6200, z: -3200, r: 1100 }),
  dunes: Object.freeze({ from: 5200, full: 7000 }),
  jundland: Object.freeze({ from: 5600, full: 7600 }),
  reg: Object.freeze({ from: 4200, full: 6000 }),
})

// The gully's soft beds: low steps, worn round (their cliffs widened).
const GULLY_BEDS = Object.freeze([
  [-0.1, 9],
  [0.15, 12],
  [0.38, 10],
])
// The Jundland's sandstone beds: [contour of the slow field, height in metres].
const JUNDLAND_BEDS = Object.freeze([
  [-0.05, 60],
  [0.18, 85],
  [0.4, 70],
])

// One bed's step at d metres past its contour (negative below it), 0..height:
// a cliff (STRATA_CLIFF of the step, its half-width STRATA_STEEP of its height)
// over an apron of its own waste at the angle waste rests at. The maths of
// Astra's strata.js bedStep and its constants, carried here: a Tatooine file
// that imports Astra must first import the site's Astra switches (src/lib),
// which the world's fence keeps out.
const STRATA_CLIFF = 0.62, STRATA_STEEP = 0.28, STRATA_APRON = 2.3
export function bedStep(d, height) {
  const w = STRATA_STEEP * STRATA_CLIFF * height, apron = STRATA_APRON * (1 - STRATA_CLIFF) * height
  return height * (STRATA_CLIFF * smooth(-w, w, d) + (1 - STRATA_CLIFF) * smooth(-w - apron, -w, d))
}

const t3 = [0, 0, 0]

// the distance past a contour of a slow field, in metres: (value less contour) over the field's grade
function contourDistance(x, z, seed, top, contour) {
  fbm(x, z, seed, top, 1, 5, 0.62, 0, t3)
  return (t3[0] - contour) / Math.max(1.2e-4, Math.hypot(t3[1], t3[2]))
}

function beds(x, z, seed, top, list, soften) {
  let h = 0
  for (const [contour, height] of list) h += bedStep(contourDistance(x, z, seed, top, contour) / soften, height)
  return h
}

// Each sea is laid at its own angle (radians) and bent by a slow warp, so no
// crest runs ruler-straight or lines up with the grid it grew on. The star
// dunes are the linear sea laid twice, 60° apart, the higher of the two kept:
// where the ridges cross they stand as peaks with arms (a cellular star sea
// on a square grid grows a maze of right angles instead).
export const SEA_TURN = Object.freeze({ barchan: 0.32, linear: -0.21, star: 0.61, star2: 0.61 + Math.PI / 3 })
export const SEA_WARP = Object.freeze({ wave: 1600, reach: 160 })

const w3 = [0, 0, 0]
/** A sea's height at world (x, z): its tile, turned and warped. */
export function seaAt(name, tile, x, z, seed) {
  const a = SEA_TURN[name] ?? 0, c = Math.cos(a), s = Math.sin(a)
  const u = c * x - s * z + SEA_WARP.reach * fbm(x, z, seed + 71, SEA_WARP.wave, 1, 3, 0.5, 0, w3)[0]
  const v = s * x + c * z + SEA_WARP.reach * fbm(x, z, seed + 73, SEA_WARP.wave, 1, 3, 0.5, 0, w3)[0]
  return tileAt(tile, u, v)
}

/** A periodic tile's height at (x, z) metres, read bilinearly: tile = { n, cell, h }. */
export function tileAt(tile, x, z) {
  const gx = x / tile.cell, gz = z / tile.cell
  const ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz
  const n = tile.n, w = (i) => ((i % n) + n) % n
  const a = tile.h[w(iz) * n + w(ix)], b = tile.h[w(iz) * n + w(ix + 1)]
  const c = tile.h[w(iz + 1) * n + w(ix)], d = tile.h[w(iz + 1) * n + w(ix + 1)]
  return (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz
}

/**
 * The land at (x, z): out.h in metres and out.w the class shares (summing to 1),
 * from the seed and the dune tiles ({ barchan, linear }, either may be absent).
 */
export function landAt(x, z, seed, tiles = {}, out = { h: 0, w: new Float32Array(CLASSES.length) }) {
  const w = out.w
  w.fill(0)
  // the old surface: a slow swell and low mounds
  let h = 8 + fbm(x, z, seed, 6000, 10, 4, 0.5, 0, t3)[0] + 1.4 * fbm(x, z, seed + 7, 420, 1, 3, 0.5, 0, t3)[0]
  let rest = 1 // the share still unclaimed

  // the chott: held to its level inside an uneven ellipse, the join a smooth step
  const P = SITES.pan
  const e = Math.hypot((x - P.x) / P.rx, (z - P.z) / P.rz) * (1 + 0.12 * fbm(x, z, seed + 31, 1400, 1, 3, 0.5, 0, t3)[0])
  const inPan = 1 - smooth(0.92, 1.08, e)
  h += (P.level + 0.04 * fbm(x, z, seed + 33, 40, 1, 3, 0.5, 0, t3)[0] - h) * inPan
  const damp = inPan * smooth(0.78, 0.95, e) * (1 - smooth(0.95, 1.02, e))
  w[0] = inPan - damp
  w[6] = damp
  rest -= inPan

  // the earth berm across the landing (A New Hope's sunset)
  const bx = x - 40 * Math.sin(z / 260) - 3900
  h += 1.4 * Math.exp(-(bx * bx) / 60) * smooth(1400, 600, Math.abs(z))

  // the gully: soft beds, rounded
  const G = SITES.gully
  const gully = (1 - smooth(G.r * 0.6, G.r, Math.hypot(x - G.x, z - G.z))) * (1 - inPan)
  if (gully > 0) {
    h += gully * beds(x, z, seed + 41, 900, GULLY_BEDS, 2.6)
    const rock = gully * 0.7
    w[4] += rock * rest
    w[3] += (gully - rock) * rest
    rest *= 1 - gully
  }

  // the town's basin: flat, eased in
  const T = SITES.town
  const town = 1 - smooth(T.r * 0.7, T.r, Math.hypot(x - T.x, z - T.z))
  if (town > 0) {
    h += (9 - h) * town
    w[7] += town * rest
    rest *= 1 - town
  }

  // the dune sea to the east: barchans at its edge, linear dunes, star dunes in its core
  const D = SITES.dunes
  const sea = smooth(D.from, D.full, x + 0.25 * Math.abs(z)) * (1 - town)
  if (sea > 0) {
    const core = smooth(D.full, D.full + 3000, x)
    const barchan = tiles.barchan ? seaAt('barchan', tiles.barchan, x, z, seed) : 0
    const linear = tiles.linear ? seaAt('linear', tiles.linear, x, z, seed) : 0
    const star = tiles.linear ? Math.max(seaAt('star', tiles.linear, x, z, seed), seaAt('star2', tiles.linear, x + 911, z - 437, seed)) : 0
    const deep = smooth(D.full + 2500, D.full + 4500, x)
    const dunes = (1 - core) * barchan + core * ((1 - deep) * linear + deep * star)
    h += sea * dunes
    w[3] += sea * rest
    rest *= 1 - sea
  }

  // the Jundland to the north: sandstone beds
  const J = SITES.jundland
  const jund = smooth(J.from, J.full, -z + 0.2 * x) * (1 - sea) * (1 - town)
  if (jund > 0) {
    const s = beds(x, z, seed + 53, 2400, JUNDLAND_BEDS, 1)
    h += jund * s
    const cliff = Math.min(1, s > 1 ? 0.6 : 0.2)
    w[5] += jund * cliff * rest
    w[2] += jund * (1 - cliff) * rest
    rest *= 1 - jund
  }

  // the reg to the south
  const R = SITES.reg
  const reg = smooth(R.from, R.full, z + 0.1 * Math.abs(x)) * rest
  w[2] += reg
  rest -= reg
  w[1] += Math.max(0, rest)

  // normalise: rounding can leave the shares a hair off 1
  let sum = 0
  for (const v of w) sum += v
  for (let i = 0; i < w.length; i++) w[i] /= sum
  out.h = h
  return out
}
