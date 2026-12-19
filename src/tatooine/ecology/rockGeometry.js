// The ecology's meshes, built in code: fractured sandstone, scrub, bone,
// vaporators and the town's small things. Rocks are one metre wide, centred,
// and ROCK_ASPECT tall, each with an `aBase` (0 at its foot, 1 at its top)
// for the material's skirt of sand and an `aSand` (1 where the mesh is loose
// sand, the drift in a rock's lee; 0 on rock), so every rock shares one
// batch; the standing things have their base at y = 0 and are in metres (the
// ribcage is one metre long). All are smooth-normalled: a rock's edges are
// planes cut through a welded sphere, so each crease is a narrow chamfer and
// never a hard CG facet.

import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { hash2 } from '../land/noise.js'
import { ROCK_ASPECT } from './desertGeology.js'

const TAU = Math.PI * 2
const DEG = Math.PI / 180
const smooth = (a, b, x) => ease(Math.min(1, Math.max(0, (x - a) / (b - a))))
const lerp = (a, b, t) => a + (b - a) * t
const ease = (t) => t * t * (3 - 2 * t)

function noise3(x, y, z, seed) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z)
  const u = ease(x - ix), v = ease(y - iy), w = ease(z - iz)
  const h = (dx, dy, dz) => hash2(ix + dx, iz + dz, seed + (iy + dy) * 7919)
  const face = (dy) => lerp(lerp(h(0, dy, 0), h(1, dy, 0), u), lerp(h(0, dy, 1), h(1, dy, 1), u), w)
  return lerp(face(0), face(1), v) * 2 - 1
}

const octaves = (p, freq, seed) =>
  noise3(p.x * freq, p.y * freq, p.z * freq, seed) * 0.62 +
  noise3(p.x * freq * 2.1, p.y * freq * 2.1, p.z * freq * 2.1, seed + 17) * 0.26 +
  noise3(p.x * freq * 4.3, p.y * freq * 4.3, p.z * freq * 4.3, seed + 31) * 0.12

// An icosphere welded into an indexed mesh, so its normals come out smooth.
function weldedSphere(detail) {
  const g = new THREE.IcosahedronGeometry(1, detail)
  g.deleteAttribute('normal')
  g.deleteAttribute('uv')
  const welded = mergeVertices(g)
  g.dispose()
  return welded
}

// Sculpt a welded sphere into a rock: bent toward a block (`boxy`), roughened,
// ridged (`ridge`: crisp crests), stepped by its beds (`strata`, `layers`,
// `steps`: how square each ledge is; `thick` = [layers, strata, steps], a
// second set of a few thick beds over the thin ones), cut by joint planes
// (`planes` of them at `cut` = [distance, spread], pulled `cleave` of the way
// back onto each; `sets` = [bearing, planes a set]: two systematic sets of
// near-vertical joints at right angles, as a bedded rock fractures), tapered
// by `profile(t)`, stepped back in `tiers` ([at, inset, dx, dz]: above `at`
// of its height it is `inset` narrower and moved over by dx, dz, a hard bed's
// ledge with the softer bed above weathered back) and leant by `lean`.
// Cavities are shaded into its colours; it is fitted to one metre wide and
// `aspect` tall.
function sculptRock({
  detail, seed, rough, cleave = 0, planes = 6, cut = [0.74, 0.16], strata = 0, layers = 6, steps = 2.5,
  ridge = 0, boxy = 0, lean = 0, profile, aspect, tilt = 0.9, tops = [], thick = null, sets = null, tiers = [],
}) {
  const g = weldedSphere(detail)
  const pos = g.attributes.position
  const colors = new Float32Array(pos.count * 3)
  const p = new THREE.Vector3()
  const joints = Array.from({ length: cleave ? planes : 0 }, (_, i) =>
    new THREE.Vector3(hash2(i, 1, seed) - 0.5, (hash2(i, 2, seed) - 0.5) * tilt, hash2(i, 3, seed) - 0.5).normalize())
  const cuts = joints.map((_, k) => cut[0] + cut[1] * hash2(k, 4, seed))
  // the systematic joints: two sets at right angles, near vertical, each plane on alternate sides, so the
  // faces step back en echelon instead of closing into a box
  for (let k = 0; cleave && sets && k < 2 * sets[1]; k++) {
    const set = k % 2, i = k >> 1
    const a = (sets[0] + set * 90 + (hash2(k, 8, seed) - 0.5) * 16) * DEG + (i % 2) * Math.PI
    joints.push(new THREE.Vector3(Math.cos(a), (hash2(k, 9, seed) - 0.5) * 0.14, Math.sin(a)).normalize())
    cuts.push(cut[0] + cut[1] * hash2(k, 10, seed))
  }
  // a crag's summit: bedding planes and shoulders across its top, [x lean, z lean, how far up], so it ends in facets, not a dome
  for (const [x, z, at] of cleave ? tops : []) {
    joints.push(new THREE.Vector3(x + (hash2(joints.length, 6, seed) - 0.5) * 0.2, 1, z + (hash2(joints.length, 7, seed) - 0.5) * 0.2).normalize())
    cuts.push(at)
  }
  const bend = 1 - boxy * 0.65
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i)
    if (boxy) p.set(Math.sign(p.x) * Math.abs(p.x) ** bend, Math.sign(p.y) * Math.abs(p.y) ** bend, Math.sign(p.z) * Math.abs(p.z) ** bend)
    const t = Math.min(1, Math.max(0, (p.y + 1) / 2))
    const bump = octaves(p, 1.6, seed)
    let r = 1 + bump * rough
    let crest = 0
    if (ridge) {
      crest = 1 - Math.abs(noise3(p.x * 2.6, p.y * 2.6, p.z * 2.6, seed + 41))
      r += (crest * crest - 0.45) * ridge
    }
    // sedimentary beds: hard layers stand proud, soft ones cut back, in ledges as square as `steps`
    const bed = Math.sin(t * layers * TAU + noise3(p.x, p.y, p.z, seed + 5) * 1.4)
    r *= 1 + strata * Math.tanh(bed * steps)
    const bed2 = thick ? Math.sin(t * thick[0] * TAU + noise3(p.x * 0.6, p.y * 0.6, p.z * 0.6, seed + 9) * 0.9) : 0
    if (thick) r *= 1 + thick[1] * Math.tanh(bed2 * thick[2])
    p.multiplyScalar(r)
    // joints: pull what lies past a plane most of the way back onto it
    for (let k = 0; k < joints.length; k++) {
      const over = p.dot(joints[k]) - cuts[k]
      if (over > 0) p.addScaledVector(joints[k], -over * cleave)
    }
    if (profile) {
      const w = profile(t)
      p.x *= w
      p.z *= w
    }
    for (const [at, inset, dx, dz] of tiers) {
      const k = smooth(at - 0.02, at + 0.02, t)
      p.x = p.x * (1 - inset * k) + dx * k
      p.z = p.z * (1 - inset * k) + dz * k
    }
    if (lean) p.x += (t - 0.5) * lean
    pos.setXYZ(i, p.x, p.y, p.z)
    const shade = Math.min(1, Math.max(0.42, 0.82 + bump * 0.3 + (bed * strata + bed2 * (thick?.[1] ?? 0)) * 0.9 - (1 - t) * 0.18 + t * 0.1 - (ridge ? (1 - crest) * 0.12 : 0)))
    colors.set([shade, shade * 0.97, shade * 0.93], i * 3)
  }
  return finish(g, colors, aspect)
}

// Fit a sculpted mesh to one metre wide (`ratio`: first its width across, z,
// made that share of its length along x) and `aspect` tall, and give it the
// attributes every rock in the batch carries: its colours, `aBase` and `aSand`.
function finish(g, colors, aspect, opts) {
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return fit(g, aspect, opts)
}

function fit(g, aspect, { sand = 0, ratio = 0 } = {}) {
  const pos = g.attributes.position
  g.computeBoundingBox()
  const size = g.boundingBox.getSize(new THREE.Vector3())
  if (ratio) {
    g.scale(1, 1, (ratio * size.x) / size.z)
    g.computeBoundingBox()
    g.boundingBox.getSize(size)
  }
  const centre = g.boundingBox.getCenter(new THREE.Vector3())
  const wide = 1 / Math.max(size.x, size.z)
  g.translate(-centre.x, -centre.y, -centre.z)
  g.scale(wide, aspect / size.y, wide)
  const base = new Float32Array(pos.count)
  for (let i = 0; i < pos.count; i++) base[i] = Math.min(1, Math.max(0, pos.getY(i) / aspect + 0.5))
  g.setAttribute('aBase', new THREE.BufferAttribute(base, 1))
  g.setAttribute('aSand', new THREE.BufferAttribute(new Float32Array(pos.count).fill(sand), 1))
  g.computeVertexNormals()
  g.computeBoundingBox()
  g.computeBoundingSphere()
  return g
}

// A rock that is several blocks: each part [a sculpted block, its size [x, y, z] as a share of one metre wide and
// its own height, its centre], merged and fitted again to one metre wide and `aspect` tall, its foot taken anew
// over the whole, so the blocks read as one jointed mass with clefts between them
function cluster(parts, aspect) {
  const placed = parts.map(([g, size, at]) => g.scale(...size).translate(...at))
  const g = mergeGeometries(placed)
  for (const part of placed) part.dispose()
  return fit(g, aspect)
}

const pick = (forms, variant) => forms[((variant % forms.length) + forms.length) % forms.length]

// Talus boulders: blocks fallen from the beds above, split along their joints.
const BOULDERS = [
  { boxy: 0.5, planes: 8, cut: [0.66, 0.16], rough: 0.14, ridge: 0.1, strata: 0.05, layers: 4, steps: 3 },
  { boxy: 0.3, planes: 6, cut: [0.6, 0.22], rough: 0.2, ridge: 0.08, strata: 0.04, layers: 3, steps: 2.5 },
]
export const createStratifiedBoulderGeometry = (seed = 1, variant = 0, detail = 3) =>
  sculptRock({ detail, seed: seed + variant * 101, cleave: 0.94, aspect: ROCK_ASPECT.boulder, ...pick(BOULDERS, variant) })

// Scree: angular chips off the face.
const CHIPS = [
  { boxy: 0.4, planes: 7, cut: [0.6, 0.2], rough: 0.22, strata: 0.03, layers: 3 },
  { boxy: 0.2, planes: 5, cut: [0.55, 0.25], rough: 0.26, strata: 0.02, layers: 2 },
]
export const createTalusScreeGeometry = (seed = 2, variant = 0) =>
  sculptRock({ detail: 2, seed: seed + variant * 101, cleave: 0.95, aspect: ROCK_ASPECT.scree, ...pick(CHIPS, variant) })

// The apron's fractured blocks round a fallen boulder: squarer, thinner slabs.
const BLOCKS = [
  { boxy: 0.6, planes: 6, cut: [0.64, 0.14], rough: 0.12, strata: 0.05, layers: 2, steps: 4 },
  { boxy: 0.45, planes: 7, cut: [0.58, 0.2], rough: 0.16, strata: 0.04, layers: 3, steps: 3 },
]
export const createTalusBlockGeometry = (seed = 5, variant = 0) =>
  sculptRock({ detail: 2, seed: seed + variant * 101, cleave: 0.95, aspect: ROCK_ASPECT.block, ...pick(BLOCKS, variant) })

// Crags on the ridges: a jointed fin, a squat ledged block and a leaning
// spire, tapering as they rise (never pinched at the waist and capped: no
// mushroom), their beds stepped into ledges and their faces cut flat.
// fin: a wedge with a ridge of two shoulders; block: a tilted table top, its edge broken; spire: a summit of three facets
const CRAGS = [
  { boxy: 0.45, planes: 9, cut: [0.62, 0.16], rough: 0.1, ridge: 0.16, strata: 0.07, layers: 7, steps: 4, profile: (t) => 1.14 - 0.4 * t, lean: 0.06,
    tilt: 1.6, tops: [[0.9, 0.1, 0.5], [-0.85, -0.05, 0.56]] },
  { boxy: 0.7, planes: 7, cut: [0.66, 0.12], rough: 0.08, ridge: 0.12, strata: 0.08, layers: 5, steps: 5, profile: (t) => 1.12 - 0.32 * t,
    tilt: 1.3, tops: [[0.18, -0.12, 0.62], [1.1, 0.4, 0.74]] },
  { boxy: 0.35, planes: 8, cut: [0.58, 0.2], rough: 0.12, ridge: 0.18, strata: 0.06, layers: 9, steps: 3.5, profile: (t) => 1.16 - 0.56 * t, lean: 0.14,
    tilt: 1.8, tops: [[1, 0.2, 0.46], [-0.6, 0.9, 0.48], [-0.5, -1, 0.5]] },
]
export const createSandstoneCragGeometry = (seed = 3, variant = 0, detail = 4) =>
  sculptRock({ detail, seed: seed + variant * 101, cleave: 0.95, aspect: ROCK_ASPECT.crag, ...pick(CRAGS, variant) })

// Outcrops on a cliff's face: broad slabs of the beds standing out of it.
const OUTCROPS = [
  { boxy: 0.75, planes: 8, cut: [0.6, 0.18], rough: 0.1, ridge: 0.2, strata: 0.09, layers: 6, steps: 5, tilt: 1.4, tops: [[0.3, 0.1, 0.6]] },
  { boxy: 0.55, planes: 10, cut: [0.56, 0.22], rough: 0.12, ridge: 0.16, strata: 0.08, layers: 8, steps: 4, tilt: 1.4, tops: [[-0.5, 0.4, 0.55], [0.7, -0.2, 0.62]] },
]
export const createCliffOutcropGeometry = (seed = 6, variant = 0, detail = 4) =>
  sculptRock({ detail, seed: seed + variant * 101, cleave: 0.95, aspect: ROCK_ASPECT.outcrop, ...pick(OUTCROPS, variant) })

// Wadi cobbles stay round: water wore them.
export const createWadiCobbleGeometry = (seed = 4) =>
  sculptRock({ detail: 2, seed, rough: 0.09, aspect: ROCK_ASPECT.cobble })

// The cliff's own kitbash: a slab of the face itself, set into a cliff so the
// heightfield's wall reads as jointed rock. Many thin beds and a few thick
// ones step out as ledges, two sets of near-vertical joints at right angles
// cut its sides back en echelon, and its beds step back in tiers, each over a
// little from the one below, so it breaks the skyline in benches and blocks,
// never as one bevelled box.
const SLABS = [
  { boxy: 0.6, planes: 5, sets: [12, 4], cut: [0.58, 0.2], rough: 0.12, ridge: 0.12, strata: 0.08, layers: 11, steps: 6,
    thick: [3, 0.1, 6], tilt: 0.7, tops: [[0.2, 0.1, 0.62], [-0.5, 0.3, 0.52]], tiers: [[0.42, 0.14, 0.08, -0.05], [0.74, 0.16, -0.06, 0.04]] },
  { boxy: 0.55, planes: 6, sets: [-25, 3], cut: [0.54, 0.24], rough: 0.13, ridge: 0.14, strata: 0.07, layers: 14, steps: 5,
    thick: [2, 0.11, 7], tilt: 0.8, tops: [[-0.3, 0.2, 0.58], [0.4, -0.1, 0.6]], tiers: [[0.55, 0.2, -0.1, 0.06]] },
  { boxy: 0.65, planes: 6, sets: [40, 4], cut: [0.56, 0.2], rough: 0.1, ridge: 0.1, strata: 0.09, layers: 9, steps: 7,
    thick: [4, 0.08, 5], tilt: 0.6, lean: 0.05, tops: [[0, 0, 0.6]], tiers: [[0.3, 0.1, 0.05, 0.05], [0.6, 0.14, -0.04, 0.08], [0.85, 0.12, 0.06, -0.03]] },
]
// Each slab is three of those blocks, jumbled as a face breaks: the face's own block, one stepped back above it and
// over a little, and one split off down a joint beside it, with chips of scree at its foot. [preset, size, centre]
const SLAB_BLOCKS = [
  [[0, [1, 1, 0.75], [0, 0, 0]], [1, [0.68, 0.62, 0.6], [0.12, 0.6, -0.04]], [2, [0.36, 0.8, 0.4], [-0.62, -0.08, 0.12]]],
  [[1, [0.62, 1, 0.8], [-0.24, 0, 0]], [0, [0.52, 0.82, 0.7], [0.34, -0.07, 0.06]], [2, [0.42, 0.45, 0.5], [-0.18, 0.6, -0.05]]],
  [[2, [0.82, 1.15, 0.7], [0, 0, 0]], [0, [0.5, 0.42, 0.52], [0.56, -0.32, 0.2]], [1, [0.56, 0.45, 0.5], [-0.08, 0.68, 0.05]]],
]
const SLAB_CHIPS = [[0.18, [0.5, -0.36, 0.34]], [0.14, [-0.34, -0.38, 0.4]], [0.2, [0.1, -0.35, -0.42]]]
export function createCliffSlabGeometry(seed = 8, variant = 0, detail = 4) {
  const sd = seed + variant * 101
  const blocks = pick(SLAB_BLOCKS, variant).map(([preset, size, at], k) => [
    sculptRock({ detail: k ? Math.max(2, detail - 1) : detail, seed: sd + k * 37, cleave: 0.96, aspect: ROCK_ASPECT.slab, ...SLABS[preset] }),
    size, at,
  ])
  const chips = SLAB_CHIPS.map(([w, at], k) => [createTalusScreeGeometry(sd + 211 + k, k), [w, w, w], at])
  return cluster([...blocks, ...chips], ROCK_ASPECT.slab)
}

// A cliff's caprock: the hard bed on top, wider than the soft bed under it,
// which weathers back faster, so its lip overhangs; flat-topped, its edge
// broken by the joints. (An overhang is real here, hard over soft; a crag's
// is not, and crags keep their taper.)
const CAPROCKS = [
  { boxy: 0.75, planes: 3, sets: [20, 3], cut: [0.62, 0.14], rough: 0.06, strata: 0.04, layers: 4, steps: 5, thick: [1, 0.05, 4],
    tilt: 0.4, tops: [[0.05, -0.04, 0.48]], profile: (t) => 0.72 + 0.28 * smooth(0.5, 0.6, t) },
  { boxy: 0.7, planes: 4, sets: [-35, 3], cut: [0.6, 0.16], rough: 0.07, strata: 0.05, layers: 5, steps: 4, thick: [1.5, 0.04, 4],
    tilt: 0.5, tops: [[-0.06, 0.05, 0.5]], profile: (t) => 0.66 + 0.15 * smooth(0.3, 0.37, t) + 0.19 * smooth(0.58, 0.65, t) },
]
export const createCaprockGeometry = (seed = 9, variant = 0, detail = 4) =>
  sculptRock({ detail, seed: seed + variant * 101, cleave: 0.95, aspect: ROCK_ASPECT.caprock, ...pick(CAPROCKS, variant) })

// A yardang: a ridge of soft lake beds the wind has carved and sanded into
// the shape of an upturned hull, along the wind. Its windward head (local -x)
// is short and blunt, its lee tail long and tapering; its sole sits flat, its
// crest is keeled, its flanks fluted along its length, and its beds step out
// level along its sides. One metre long on x, `ratio` of that wide.
const YARDANGS = [
  { head: 0.52, taper: 0.64, flutes: 7, flute: 0.24, keel: 0.44, layers: 6, strata: 0.065, rough: 0.065, ratio: 0.31 },
  { head: 0.66, taper: 0.72, flutes: 5, flute: 0.27, keel: 0.36, layers: 8, strata: 0.055, rough: 0.07, ratio: 0.27 },
]
export function createYardangGeometry(seed = 7, variant = 0, detail = 4) {
  const v = pick(YARDANGS, variant), sd = seed + variant * 101
  const g = weldedSphere(detail)
  const pos = g.attributes.position
  const colors = new Float32Array(pos.count * 3)
  const p = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i)
    const s = p.x
    // the head short and blunt into the wind, the cross-section falling away downwind
    const x = s < 0 ? s * v.head : s
    const taper = 1 - (v.taper * (s + 1)) / 2
    const phi = Math.atan2(p.z, p.y)
    let y = p.y >= 0 ? p.y * (1 + v.keel * (1 - Math.abs(p.z)) ** 1.3) : p.y * 0.28
    const t = Math.min(1, Math.max(0, (y + 0.28) / 1.6))
    // deep wind-carved longitudinal grooves along the flanks + secondary horizontal scour channels so flutes read boldly at 25 m
    const flank = Math.abs(Math.sin(phi)) ** 0.75 * (1 - 0.22 * Math.max(0, s))
    const rawFlute = Math.cos(phi * v.flutes + noise3(s * 1.15, t * 1.4, 0, sd) * 1.5)
    const carved = Math.sign(rawFlute) * Math.abs(rawFlute) ** 0.7
    const horizGroove = Math.sin(t * v.layers * 1.5 * TAU + noise3(s * 0.8, 0, p.z * 0.8, sd + 19) * 0.8)
    const flute = 1 + v.flute * (carved * 0.78 + horizGroove * 0.22) * flank
    // saltation abrasion undercut near the windward prow base
    const undercut = s < 0.2 ? 0.16 * smooth(-0.95, -0.08, s) * smooth(0.42, 0.06, t) * flank : 0
    const bump = 1 + v.rough * octaves(p, 1.5, sd)
    const bed = Math.tanh(Math.sin(t * v.layers * TAU + noise3(p.x * 2, p.y, p.z, sd + 5)) * 4.5)
    const r = Math.max(0.22, taper * (flute - undercut) * bump * (1 + v.strata * bed))
    y *= taper * bump * (1 + 0.05 * carved * (1 - flank))
    const z = p.z * (1 - 0.34 * Math.max(0, p.y)) * r
    pos.setXYZ(i, x, y, z)
    const grooveAo = carved * flank * 0.14 - undercut * 0.28
    const shade = Math.min(1, Math.max(0.44, 0.84 + (bump - 1) * 1.8 + bed * 0.09 + grooveAo + t * 0.05))
    colors.set([shade, shade * 0.96, shade * 0.92], i * 3)
  }
  return finish(g, colors, ROCK_ASPECT.yardang, { ratio: v.ratio })
}

// The sand tail a rock holds in its lee: a low smooth drift, highest and
// widest at its head against the rock (local -x), thinning downwind to
// nothing. Loose sand all over (`aSand` 1): no beds, no joints.
const TAILS = [
  { fall: 1.3, narrow: 0.6, ratio: 0.4 },
  { fall: 1.7, narrow: 0.45, ratio: 0.46 },
]
export function createSandTailGeometry(seed = 10, variant = 0, detail = 3) {
  const v = pick(TAILS, variant), sd = seed + variant * 101
  const g = weldedSphere(detail)
  const pos = g.attributes.position
  const colors = new Float32Array(pos.count * 3)
  const p = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i)
    const u = (p.x + 1) / 2
    const fall = (1 - u) ** v.fall
    const swell = 1 + 0.04 * octaves(p, 1.1, sd)
    const y = (p.y >= 0 ? p.y : p.y * 0.12) * fall * swell
    pos.setXYZ(i, p.x, y, p.z * (1 - v.narrow * u) * swell)
    const shade = 0.96 + 0.04 * fall
    colors.set([shade, shade, shade], i * 3)
  }
  return finish(g, colors, ROCK_ASPECT.sandtail, { sand: 1, ratio: v.ratio })
}

/** The lighter cut each big rock is drawn with past LOD_NEAR metres (its icosphere's detail). */
export const FAR_DETAIL = Object.freeze({ boulder: 2, crag: 3, outcrop: 3, slab: 3, caprock: 3, yardang: 3 })
export const LOD_NEAR = 140

/** Each rock type's builder, `(seed, variant, detail?) → geometry`. */
export const ROCK_BUILDERS = Object.freeze({
  boulder: createStratifiedBoulderGeometry, scree: createTalusScreeGeometry, block: createTalusBlockGeometry,
  crag: createSandstoneCragGeometry, outcrop: createCliffOutcropGeometry, cobble: createWadiCobbleGeometry,
  slab: createCliffSlabGeometry, caprock: createCaprockGeometry, yardang: createYardangGeometry, sandtail: createSandTailGeometry,
})

// Give a part one flat vertex colour (and any extra per-vertex number), so
// parts of different make can be merged.
function paint(g, hex, extra = {}) {
  const c = new THREE.Color(hex)
  const n = g.attributes.position.count
  const colors = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  for (const [name, value] of Object.entries(extra)) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n).fill(value), 1))
  return g
}

function merge(parts) {
  const g = mergeGeometries(parts)
  for (const part of parts) part.dispose()
  g.computeBoundingBox()
  g.computeBoundingSphere()
  return g
}

const UP = new THREE.Vector3(0, 1, 0)

// a tapered round bar from a to b
function bar(a, b, r0, r1, hex, sides = 5, extra) {
  const dir = new THREE.Vector3().subVectors(b, a)
  const g = new THREE.CylinderGeometry(r1, r0, dir.length(), sides, 1)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize()))
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  return paint(g, hex, extra)
}

const V = (x, y, z) => new THREE.Vector3(x, y, z)

export function createDesertScrubGeometry(seed = 5) {
  const parts = []
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU + hash2(i, 1, seed)
    const lean = 0.2 + hash2(i, 2, seed) * 0.45
    const knee = V(Math.cos(a) * lean * 0.5, 0.25 + hash2(i, 3, seed) * 0.3, Math.sin(a) * lean * 0.5)
    const tip = V(Math.cos(a + 0.5) * lean, knee.y + 0.15 + hash2(i, 4, seed) * 0.35, Math.sin(a + 0.5) * lean)
    parts.push(bar(V(0, 0, 0), knee, 0.045, 0.022, 0x6b5136), bar(knee, tip, 0.022, 0.006, 0x8a7350))
    for (let k = 0; k < 2; k++) {
      const twig = V(
        knee.x + (hash2(i, 10 + k, seed) - 0.5) * 0.35,
        knee.y + hash2(i, 12 + k, seed) * 0.28,
        knee.z + (hash2(i, 14 + k, seed) - 0.5) * 0.35)
      parts.push(bar(knee.clone().lerp(tip, k * 0.4), twig, 0.012, 0.002, 0x9b8763, 3))
    }
  }
  return merge(parts)
}

export function createRibcageGeometry() {
  const BONE = 0xe6dcc4
  const spine = new THREE.CatmullRomCurve3([V(-0.5, 0.05, 0), V(-0.2, 0.2, 0.02), V(0.1, 0.22, 0), V(0.34, 0.14, -0.02), V(0.5, 0.04, 0)])
  const parts = [paint(new THREE.TubeGeometry(spine, 28, 0.016, 7), BONE)]
  for (let i = 0; i < 9; i++) {
    const t = 0.14 + i * 0.08
    const root = spine.getPointAt(t)
    const span = 0.07 + Math.sin((i / 8) * Math.PI) * 0.1
    for (const side of [-1, 1]) {
      const rib = new THREE.CatmullRomCurve3([
        root,
        V(root.x - 0.01, root.y + 0.015, side * span * 0.7),
        V(root.x - 0.025, root.y * 0.55, side * span),
        V(root.x - 0.035, -0.015, side * span * 0.78),
      ])
      parts.push(paint(new THREE.TubeGeometry(rib, 12, 0.008, 5), BONE))
    }
    parts.push(paint(new THREE.SphereGeometry(0.024, 7, 5).translate(root.x, root.y, root.z), BONE))
  }
  const skull = new THREE.SphereGeometry(0.075, 14, 10).scale(1.45, 0.75, 0.9).translate(0.55, 0.05, 0)
  parts.push(paint(skull, BONE))
  for (const side of [-1, 1]) parts.push(bar(V(0.56, 0.08, side * 0.05), V(0.48, 0.19, side * 0.13), 0.02, 0.003, 0xcdbf9e))
  return merge(parts)
}

export function createMoistureVaporatorGeometry() {
  const METAL = 0xb9ad98, DARK = 0x6f665a
  const parts = [
    paint(new THREE.CylinderGeometry(0.42, 0.55, 0.4, 12).translate(0, 0.2, 0), DARK),
    paint(new THREE.CylinderGeometry(0.16, 0.24, 3.4, 12).translate(0, 2.1, 0), METAL),
    paint(new THREE.CylinderGeometry(0.02, 0.05, 1.1, 8).translate(0, 4.35, 0), DARK),
  ]
  for (const [y, r] of [[1.35, 0.4], [2.75, 0.34], [3.6, 0.3]]) {
    parts.push(paint(new THREE.CylinderGeometry(r, r, 0.14, 16).translate(0, y, 0), METAL))
  }
  for (let i = 0; i < 12; i++) {
    // condenser vanes, standing off the mast between the two lower dishes
    const vane = new THREE.BoxGeometry(0.025, 1.05, 0.22).translate(0, 2.05, 0.27).rotateY((i / 12) * TAU)
    parts.push(paint(vane, i % 2 ? METAL : DARK))
  }
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.BoxGeometry(0.035, 0.34, 0.5).translate(0, 3.2, 0.38).rotateY((i / 4) * TAU + 0.4)
    parts.push(paint(fin, DARK))
  }
  return merge(parts)
}

/** A stall: four poles and a sagging cloth. aWindPin is 0 at the poles. */
export function createMarketAwningGeometry() {
  const W = 3.6, D = 2.6, HIGH = 2.45
  const cloth = new THREE.PlaneGeometry(W, D, 16, 12)
  cloth.rotateX(-Math.PI / 2)
  const pos = cloth.attributes.position, uvs = cloth.attributes.uv
  const pin = new Float32Array(pos.count)
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const u = uvs.getX(i), v = uvs.getY(i)
    pin[i] = Math.min(1, Math.hypot(Math.min(u, 1 - u), Math.min(v, 1 - v)) / Math.SQRT1_2)
    pos.setY(i, HIGH - 0.3 * pin[i] + 0.12 * (v - 0.5))
    const stripe = Math.floor(u * 8) % 2 ? 0.78 : 1
    colors.set([stripe, stripe, stripe], i * 3)
  }
  cloth.computeVertexNormals()
  cloth.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  cloth.setAttribute('aWindPin', new THREE.BufferAttribute(pin, 1))
  cloth.setAttribute('aCloth', new THREE.BufferAttribute(new Float32Array(pos.count).fill(1), 1))
  const parts = [cloth]
  for (const x of [-W / 2, W / 2]) {
    for (const z of [-D / 2, D / 2]) {
      // the v axis runs toward -z, so the -z edge is the higher one
      const top = HIGH + (z < 0 ? 0.06 : -0.06)
      parts.push(bar(V(x, 0, z), V(x, top, z), 0.07, 0.055, 0x7a5a3a, 8, { aWindPin: 0, aCloth: 0 }))
    }
  }
  return merge(parts)
}

export function createCargoCrateGeometry() {
  const body = new THREE.CylinderGeometry(0.45, 0.45, 0.9, 48, 1)
  const pos = body.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i)
    const flute = 1 - 0.07 * Math.max(0, Math.cos(Math.atan2(z, x) * 12))
    pos.setXYZ(i, x * flute, pos.getY(i), z * flute)
  }
  body.computeVertexNormals()
  body.translate(0, 0.45, 0)
  const parts = [paint(body, 0x9a8260)]
  for (const y of [0.05, 0.45, 0.88]) parts.push(paint(new THREE.TorusGeometry(0.46, 0.035, 6, 32).rotateX(Math.PI / 2).translate(0, y, 0), 0x57493a))
  return merge(parts)
}

/** An iron brazier: its bowl, the embers in it, and the heat rising over it. */
export function createBrazierGeometry() {
  const profile = [[0.06, 0.62], [0.22, 0.66], [0.36, 0.78], [0.42, 0.94], [0.37, 0.95], [0.3, 0.82], [0.02, 0.74]]
  const parts = [paint(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 24), 0x2f2a26)]
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU
    parts.push(bar(V(Math.cos(a) * 0.38, 0, Math.sin(a) * 0.38), V(Math.cos(a) * 0.14, 0.68, Math.sin(a) * 0.14), 0.035, 0.025, 0x2f2a26, 6))
  }
  const ember = weldedSphere(3)
  const pos = ember.attributes.position
  const p = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).multiplyScalar(1 + 0.3 * noise3(p.x * 4, p.y * 4, p.z * 4, 9))
    pos.setXYZ(i, p.x * 0.29, p.y * 0.08 + 0.85, p.z * 0.29)
  }
  ember.computeVertexNormals()
  const plume = new THREE.CylinderGeometry(0.5, 0.22, 1.9, 20, 8, true).translate(0, 1.85, 0)
  return { bowl: merge(parts), ember, plume }
}
