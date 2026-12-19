// The ground's material on the node renderer, until site-terrain's TSL ground
// (src/tatooine/land/) lands: the land lane's patch mesh keeps its geometry
// and its quadtree (groundMesh.js's update), and this lifts each vertex by
// the baked height field. It is what the site draws whenever the Houdini port
// is not there (the deployed site has none), so it is dressed, not plain:
//
// - the floor wears the scanned sand, the wind's ripples (with parallax) and
//   the packed flats, each calibrated to its class's measured albedo (a scan's
//   last mip is its mean), at two scales so nothing tiles, with a finer sand
//   normal over the top for the grain, and streams of blown sand running
//   downwind over it;
// - the wind (air/wind.js: from 250°, turned along the contour by the slope)
//   lays it out: ripples square across it, a long stoss and a short lee
//   (materials/weathering.js), smooth grain-flow streaks down the slip
//   faces, sand banked in the lee of every rise and cliff (the 15° wind
//   shadow, found from the heights upwind), and its quartz glinting when the
//   suns are low; the pans, flats, gravels and muds keep their own small
//   relief (salt ridges, open mud cracks, a pebble pavement over the plain
//   and rubble on the talus), and the scan's dried-mud polygons show whole
//   only on the pan and its damp margin;
// - where the land is rock and steep (land/cliffRelief.js), the vertices are
//   stepped into the sandstone's beds and ridged into crags down the face, the
//   normal found from the lifted surface, and the face wears the rocks' own
//   fractured sandstone (ecology/ecologyMaterials.js's sandstoneFace): its
//   beds and joints, its desert varnish and wash streaks, the wind's scour on
//   the faces that meet it and the dust on its ledges. Flats, pans and dunes
//   are never lifted.
//
// `sets` are the scans the ecology loaded (its `textures`); until they come
// the floor is its classes' albedo and the cliffs the sandstone's own beds.
// They are read from one packed array (groundLayers.js), and the classes and
// the baked light without a sampler at all: a fragment stage binds sixteen,
// and the sky's light and air take ten of them.

import * as THREE from 'three'
import { MeshStandardNodeMaterial } from 'three/webgpu'
import {
  abs, attribute, cameraPosition, clamp, cross, dot, float, floor, fract, Fn, If, int, ivec2, length, max, min, mix,
  mx_noise_float, normalize, positionLocal, positionWorld, smoothstep, textureLoad, transformNormalToView,
  uniform, varying, vec2, vec3, vec4,
} from 'three/tsl'
import { WIND_TOWARD } from '../air/wind.js'
import { CLASS_ALBEDO } from '../land/albedo.js'
import { BED_WARP, BEDS, CRAGS, JOINTS, OCTAVE_KEEP, ROCK_SHARE, ROCK_SLOPE, SHEER_SLOPE, THIN_BED } from '../land/cliffRelief.js'
import { sandstoneFace } from '../ecology/ecologyMaterials.js'
import { bumpNormal, looseRelief, quartzGlint, SHADOW_TAN, wanderWind, windNode, windRipples, withGlint } from '../materials/weathering.js'
import { packGroundLayers } from './groundLayers.js'

const WIND_DIR = WIND_TOWARD
// how far upwind the lee is looked for, metres (the vertex reads the heights there)
const LEE_REACH = [4, 10, 24]
// how far uphill a cliff's vertex looks for the plateau behind its rim, metres
const BRINK_M = 4

// each scan's metres across (public/textures/tatooine/index.json)
const TILE = { sand: 1.8, ripples: 30, hardpan: 4, rock: 2 }
// how deep the ripples' parallax reads, metres
const RIPPLE_DEPTH = 0.05

const vec3Of = (c) => vec3(c[0], c[1], c[2])

// a texture with no sampler (nearest, so textureLoad), filtered here: g in texels, their centres on the integers
function bilinear(tex, res, g) {
  const i = g.floor()
  const f = g.sub(i)
  const q = ivec2(int(i.x), int(i.y))
  const load = (dx, dz) => textureLoad(tex, clamp(q.add(ivec2(dx, dz)), ivec2(0, 0), ivec2(res - 1, res - 1)))
  return mix(mix(load(0, 0), load(1, 0), f.x), mix(load(0, 1), load(1, 1), f.x), f.y)
}

// the classes' shares (8 per texel) as two RGBA textures, filtered by bilinear() so the masks run smooth
function shareTextures(ground) {
  const { m, data } = ground.classes
  return [0, 1].map((half) => {
    const texels = new Uint8Array(m * m * 4)
    for (let k = 0; k < m * m; k++) for (let c = 0; c < 4; c++) texels[k * 4 + c] = data[k * 8 + half * 4 + c]
    const t = new THREE.DataTexture(texels, m, m, THREE.RGBAFormat, THREE.UnsignedByteType)
    t.minFilter = t.magFilter = THREE.NearestFilter
    t.generateMipmaps = false
    t.needsUpdate = true
    return t
  })
}

/**
 * The material, and what it owns (`material.userData.tatooine`: `tick(t, wind)`
 * moves the blown sand, `dispose()` its textures). `cells`: the patch's grid,
 * for the crags' footprint; `sets`: the scans; `quality`: Mid and Low leave
 * out the small procedural relief, the glints and the rock's fractures.
 */
export function standInGround(ground, { cells = 64, sets = null, quality = 'high' } = {}) {
  // the procedural relief, the glints and the rock's fractures are Ultra's and High's (a few ms of a big card's frame)
  const fine = quality === 'ultra' || quality === 'high'
  const { field } = ground
  const owned = []
  const heights = new THREE.DataTexture(field.data, field.n, field.n, THREE.RedFormat, THREE.FloatType)
  heights.minFilter = heights.magFilter = THREE.NearestFilter
  heights.generateMipmaps = false
  heights.needsUpdate = true
  owned.push(heights)
  const n = field.n, size = field.size, cell = size / (n - 1)

  const at = (q) => textureLoad(heights, clamp(q, ivec2(0, 0), ivec2(n - 1, n - 1))).r
  // bilinear height and its slope at a point in metres
  const sample = Fn(([p]) => {
    const g = p.add(size / 2).div(cell)
    const i = g.floor()
    const f = g.sub(i)
    const q = ivec2(int(i.x), int(i.y))
    const h00 = at(q), h10 = at(q.add(ivec2(1, 0))), h01 = at(q.add(ivec2(0, 1))), h11 = at(q.add(ivec2(1, 1)))
    const h = mix(mix(h00, h10, f.x), mix(h01, h11, f.x), f.y)
    const dx = mix(h10.sub(h00), h11.sub(h01), f.y).div(cell)
    const dz = mix(h01.sub(h00), h11.sub(h10), f.x).div(cell)
    return vec3(h, dx, dz)
  })

  // the classes at a point: the share of each by name (0 where the land has none)
  const names = ground.classes?.names ?? []
  const shareTex = ground.classes ? shareTextures(ground) : null
  if (shareTex) owned.push(...shareTex)
  const m = ground.classes?.m ?? 1
  const sharesAt = (p) => shareTex.map((t) => bilinear(t, m, p.add(size / 2).div(size).mul(m - 1)))
  const share = (texels, name) => {
    const i = names.indexOf(name)
    return i < 0 ? float(0) : texels[i >> 2][['x', 'y', 'z', 'w'][i & 3]]
  }

  // --- the cliffs: which ground is rock, and how it is lifted (land/cliffRelief.js's numbers)
  const cliffAt = (p, s) => {
    if (!shareTex) return float(0)
    const texels = sharesAt(p)
    const rock = share(texels, 'sandstone').add(share(texels, 'softRock'))
    const sand = share(texels, 'sand')
    const slope = length(vec2(s.y, s.z))
    const fromRock = smoothstep(ROCK_SHARE[0], ROCK_SHARE[1], rock).mul(smoothstep(ROCK_SLOPE[0], ROCK_SLOPE[1], slope))
    const sheer = smoothstep(SHEER_SLOPE[0], SHEER_SLOPE[1], slope).mul(sand.oneMinus())
    return clamp(max(fromRock, sheer).mul(smoothstep(0.5, 0.9, sand).oneMinus()), 0, 1)
  }
  const relief = (p, s, spacing) => {
    // the beds dip and undulate across the land
    const warp = mx_noise_float(vec3(p.x.div(BED_WARP.metres), 0.37, p.y.div(BED_WARP.metres))).mul(BED_WARP.beds)
    let d = float(0)
    for (const bed of BEDS) {
      const u = s.x.div(bed.thick).add(warp)
      const below = floor(u)
      // a thin bed is left out where the grid is too coarse to step it (cliffRelief.js's bedKeep)
      const keep = bed.thick < THIN_BED ? smoothstep(OCTAVE_KEEP[0], OCTAVE_KEEP[1], float(bed.thick).div(spacing)) : float(1)
      d = d.add(below.add(smoothstep(bed.riser[0], bed.riser[1], u.sub(below))).sub(u).mul(bed.thick * bed.weight).mul(keep))
    }
    // joint clefts: the vertical joints opened into recesses down the face, in the stone's two systematic
    // sets (a fixed strike each, so the coordinate never turns with the slope), most of them open
    const cleftKeep = smoothstep(JOINTS.keep[0], JOINTS.keep[1], float(JOINTS.width * 2).div(spacing))
    let cleft = float(0)
    JOINTS.strikes.forEach((deg, j) => {
      const across = vec2(Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180))
      const js = dot(p, across).div(JOINTS.spacing).add(mx_noise_float(vec3(p.x.div(41), 2.9 + j, p.y.div(41))).mul(JOINTS.wander))
      const jd = abs(fract(js.add(0.5)).sub(0.5)).mul(JOINTS.spacing)
      const jOpen = smoothstep(0.25, 0.45, mx_noise_float(vec3(floor(js.add(0.5)).mul(1.7), s.x.div(JOINTS.length), 6.1 + 3 * j)).add(0.5))
      cleft = max(cleft, smoothstep(JOINTS.width, 0, jd).mul(jOpen))
    })
    d = d.sub(cleft.mul(JOINTS.depth).mul(cleftKeep))
    // crags: ridged noise in world x, z and height, quick across the land and slow in height, so on a steep
    // face its ridges run down it as gullies and spurs
    let crag = float(0)
    CRAGS.octaves.forEach(([along, down], i) => {
      const r = float(1).sub(abs(mx_noise_float(vec3(p.x.div(along), s.x.div(down).add(13.7 * (i + 1)), p.y.div(along)))))
      const keep = smoothstep(OCTAVE_KEEP[0], OCTAVE_KEEP[1], float(along).div(spacing))
      crag = crag.add(r.mul(r).sub(0.45).mul(CRAGS.weights[i]).mul(keep))
    })
    return d.add(crag.mul(CRAGS.metres))
  }

  const patch = attribute('aPatch', 'vec4')
  const xz = patch.xy.add(positionLocal.xz.mul(patch.z))
  const spacing = patch.z.div(cells)
  // (height, normal x, normal z, cliff): the normal from the lifted surface wherever it is lifted
  const lift = Fn(() => {
    const s0 = sample(xz)
    const h = s0.x.toVar()
    const nx = s0.y.negate().toVar()
    const nz = s0.z.negate().toVar()
    const mask = cliffAt(xz, s0).toVar()
    If(mask.greaterThan(0.001), () => {
      const e = max(spacing, 0.3)
      const lifted = (p) => {
        const s = sample(p)
        const r = relief(p, s, spacing)
        // at the rim a crag or a bed may cut the brink back but never stand above the plateau behind it: the
        // relief only rises where the ground a few metres uphill is cliff too (no row of spikes along the top)
        const uphill = normalize(vec2(s.y, s.z).add(vec2(1e-5, 0))).mul(BRINK_M)
        const behind = sample(p.add(uphill))
        const rise = smoothstep(0.15, 0.7, cliffAt(p.add(uphill), behind))
        return s.x.add(min(r, 0).add(max(r, 0).mul(rise)).mul(cliffAt(p, s)))
      }
      h.assign(lifted(xz))
      nx.assign(lifted(xz.sub(vec2(e, 0))).sub(lifted(xz.add(vec2(e, 0)))).div(e.mul(2)))
      nz.assign(lifted(xz.sub(vec2(0, e))).sub(lifted(xz.add(vec2(0, e)))).div(e.mul(2)))
    })
    return vec4(h, nx, nz, mask)
  })()

  // the wind's shadow: how far this ground lies in the lee of ground upwind (air/wind.js's windShadow), so sand banks there
  const lee = Fn(() => {
    const h = sample(xz).x
    let most = float(0)
    for (const d of LEE_REACH) {
      const rise = sample(xz.sub(vec2(WIND_DIR[0] * d, WIND_DIR[1] * d))).x.sub(h)
      most = max(most, smoothstep(0, 0.6, rise.div(d).sub(SHADOW_TAN)))
    }
    return most
  })()

  const material = new MeshStandardNodeMaterial({ roughness: 0.93, metalness: 0 })
  material.positionNode = vec3(xz.x, lift.x, xz.y)
  const vNormal = varying(normalize(vec3(lift.y, 1, lift.z)))
  const vCliff = varying(lift.w)
  const ground_ = varying(xz)
  const vHeight = varying(lift.x)
  const vLee = varying(lee)

  const N = normalize(vNormal)
  const P = vec3(ground_.x, vHeight, ground_.y)
  const texels = shareTex ? sharesAt(ground_) : null
  // the floor's albedo: each class's measured albedo by its share
  let albedo = vec3Of(CLASS_ALBEDO.hardpan)
  let sandy = float(0)
  const flatness = smoothstep(0.62, 0.9, N.y)
  // sand banked in the lee: on gentle ground downwind of a rise, cliff or ridge
  const drift = vLee.mul(flatness).mul(0.85)
  if (texels) {
    albedo = vec3(0)
    for (const name of names) albedo = albedo.add(vec3Of(CLASS_ALBEDO[name] ?? CLASS_ALBEDO.hardpan).mul(share(texels, name)))
    sandy = share(texels, 'sand')
  }
  albedo = mix(albedo, vec3Of(CLASS_ALBEDO.sand), drift.mul(sandy.oneMinus()))
  sandy = max(sandy, drift)
  // the wind here: the region's, turned by the slope, wandering a few degrees
  const wind = wanderWind(windNode(N), ground_)
  // a slip face: sand at its angle of repose on the lee of a dune, its ripples wiped by the grain flows
  const fall = normalize(vec2(N.x, N.z).add(vec2(1e-5, 0)))
  const slip = smoothstep(0.91, 0.85, N.y).mul(smoothstep(0, 0.4, dot(fall, wind))).mul(sandy)
  // slow and quick unevenness, so no stretch of ground is one flat colour
  const macro = mx_noise_float(vec3(P.x.div(38), 0.5, P.z.div(38))).mul(0.06).add(mx_noise_float(vec3(P.x.div(7), 1.5, P.z.div(7))).mul(0.035)).add(1)

  const view = normalize(cameraPosition.sub(positionWorld))
  const distance = length(cameraPosition.sub(positionWorld))
  // the scans, packed: a scan's detail about 1 (divided by its mean)
  const packed = sets ? packGroundLayers(sets) : null
  if (packed) owned.push(packed)
  const detail = (set, uv) => set.read('colorMap', uv).rgb.div(set.mean.max(0.02))
  const unpack = (set, uv) => set.read('normalMap', uv).xyz.mul(2).sub(1)

  const sand = packed?.set('sand'), ripples = packed?.set('ripples'), hardpan = packed?.set('hardpan')
  let floorDetail = vec3(1)
  let floorTangent = vec3(0, 0, 1)
  let floorRough = float(0.93)
  let floorAo = float(1)
  if (sand?.colorMap && sand.mean && hardpan?.colorMap && hardpan.mean) {
    const uvSand = ground_.div(TILE.sand)
    // the same sand turned and larger, so its tiles never line up
    const uvSand2 = vec2(ground_.x.mul(0.6).sub(ground_.y.mul(0.8)), ground_.x.mul(0.8).add(ground_.y.mul(0.6))).div(TILE.sand * 2.3)
    const uvHard = ground_.div(TILE.hardpan)
    // the hardpan scan is a dried mud's polygons: whole on the pan and its damp margin, a ghost of them on the
    // plain, the reg and the soft rock's talus, which are silt and gravel over a crust (Sentinel-2's plain)
    const cracked = texels ? clamp(share(texels, 'pan').add(share(texels, 'damp')).mul(0.75).add(0.25), 0, 1) : float(0.5)
    const hardDetail = mix(vec3(1), detail(hardpan, uvHard), cracked)
    // the scan's ripples lie across the region's wind, in patches over the sand, and not on a slip face (read in its
    // fixed frame: in the local wind's, metres from the origin, a degree's turn would slide the scan by tiles; the
    // procedural ripples near the eye follow the local wind)
    const windR = vec2(WIND_DIR[0], WIND_DIR[1]), acrossR = vec2(-WIND_DIR[1], WIND_DIR[0])
    let uvRip = vec2(dot(ground_, windR), dot(ground_, acrossR)).div(TILE.ripples)
    if (ripples?.heightMap) {
      const lean = view.xz.div(max(view.y, 0.3))
      const along = vec2(dot(lean, windR), dot(lean, acrossR))
      uvRip = uvRip.add(along.mul(ripples.read('heightMap', uvRip).r.sub(0.5)).mul(RIPPLE_DEPTH / TILE.ripples))
    }
    const rippled = ripples?.colorMap ? sandy.mul(smoothstep(-0.25, 0.45, mx_noise_float(vec3(P.x.div(45), 2.5, P.z.div(45))))).mul(0.85).mul(slip.oneMinus()) : float(0)
    const sandDetail = mix(detail(sand, uvSand), detail(sand, uvSand2), 0.35)
    const loose = ripples?.colorMap ? mix(sandDetail, detail(ripples, uvRip), rippled) : sandDetail
    floorDetail = mix(hardDetail, loose, sandy)
    let tn = mix(mix(vec3(0, 0, 1), unpack(hardpan, uvHard), cracked), unpack(sand, uvSand), sandy)
    if (ripples?.normalMap) tn = mix(tn, unpack(ripples, uvRip), rippled)
    // the grain: the sand's normal again at a quarter of the size, faded with distance
    const grain = unpack(sand, ground_.div(TILE.sand / 4)).mul(smoothstep(40, 6, distance).mul(0.35))
    floorTangent = vec3(tn.x.add(grain.x), tn.y.add(grain.y), tn.z)
    const arm = mix(hardpan.read('armMap', uvHard).rgb, sand.read('armMap', uvSand).rgb, sandy)
    floorRough = clamp(arm.y, 0.7, 1)
    floorAo = mix(float(1), clamp(arm.x, 0.4, 1), mix(cracked, float(1), sandy))
  }
  const tangent = normalize(vec3(1, 0, 0).sub(N.mul(N.x)))
  const bitangent = cross(tangent, N)
  let floorNormal = normalize(tangent.mul(floorTangent.x).add(bitangent.mul(floorTangent.y)).add(N.mul(floorTangent.z)))

  // the small relief the scans are too coarse to hold, by cause (materials/weathering.js)
  let floorShade = float(1)
  if (fine) {
    // the wind's own ripples near the eye: square to the local wind, stoss and lee, gone on slip faces and in the smooth lee banks
    const rip = windRipples(ground_, wind)
    const keep = sandy.mul(slip.oneMinus()).mul(drift.mul(0.6).oneMinus()).mul(flatness.mul(0.7).add(0.3))
    // grain flows down a slip face: smooth tongues along the fall line. A slip face falls downwind, so they are read
    // in the region's wind frame (fixed: a frame turned with the local slope would slide them, metres from the origin)
    const tongues = smoothstep(-0.3, 0.6, mx_noise_float(vec3(dot(ground_, vec2(-WIND_DIR[1], WIND_DIR[0])).mul(1.6), dot(ground_, vec2(WIND_DIR[0], WIND_DIR[1])).mul(0.12), 4.4)))
    let H = rip.h.mul(keep)
    floorShade = mix(float(1), rip.shade, keep).mul(mix(float(1), mix(float(0.95), float(1.04), tongues), slip))
    if (texels) {
      // the reg's pavement, the rubble on the soft rock's talus, and a sparser pavement over the plain's crust
      const gravel = share(texels, 'reg').add(share(texels, 'softRock')).add(share(texels, 'hardpan').mul(0.4)).min(1)
      const loose = looseRelief(ground_, { salt: share(texels, 'pan'), hardpan: share(texels, 'hardpan'), mud: share(texels, 'damp'), gravel })
      H = H.add(loose.h.mul(sandy.oneMinus()))
      floorShade = floorShade.mul(mix(float(1), loose.shade, sandy.oneMinus()))
      floorRough = mix(floorRough, loose.rough, loose.roughShare.mul(sandy.oneMinus()))
    }
    floorNormal = bumpNormal(floorNormal, P, H)
    // quartz glints on the sand
    const g = quartzGlint(ground_)
    const glinted = withGlint(floorNormal, floorRough, { k: g.k.mul(sandy).mul(slip.mul(0.5).oneMinus()), tilt: g.tilt })
    floorNormal = glinted.normal
    floorRough = glinted.roughness
  }

  // blown sand: streams that run downwind over the sand, brighter where they pass
  const uTime = uniform(0)
  const uWind = uniform(6)
  const downwind = dot(ground_, vec2(WIND_DIR[0], WIND_DIR[1])).sub(uTime.mul(uWind).mul(0.7))
  const crosswind = dot(ground_, vec2(-WIND_DIR[1], WIND_DIR[0]))
  const streams = smoothstep(0.5, 0.9, mx_noise_float(vec3(downwind.mul(0.08), crosswind.mul(0.55), uTime.mul(0.12))))
  const wisp = streams.mul(sandy.max(0.25)).mul(smoothstep(3, 9, uWind)).mul(smoothstep(160, 30, distance)).mul(0.08)
  const floorColour = albedo.mul(floorDetail).mul(macro).mul(wisp.add(1)).mul(floorShade)

  // --- the cliffs' face, and where it shows: not on the flat tops of the beds, which hold sand
  const face = sandstoneFace(P, N, { maps: packed?.set('rock') ?? null, tileM: TILE.rock, wind: windNode(vec3(0, 1, 0)), fractures: fine })
  const bench = smoothstep(0.8, 0.94, N.y)
  const ragged = mx_noise_float(P.mul(0.33)).mul(0.22)
  const rock = smoothstep(0.3, 0.62, vCliff.add(ragged)).mul(bench.oneMinus().mul(0.85).add(0.15))

  material.colorNode = mix(floorColour, face.colour, rock)
  material.roughnessNode = mix(floorRough, face.roughness, rock)
  material.normalNode = transformNormalToView(normalize(mix(floorNormal, face.normal ?? N, rock)))
  let ao = mix(floorAo, face.ao ?? float(1), rock)
  if (ground.light) {
    const lm = ground.light.m
    const t = new THREE.DataTexture(ground.light.data, lm, lm, THREE.RGBAFormat, THREE.UnsignedByteType)
    t.minFilter = t.magFilter = THREE.NearestFilter
    t.generateMipmaps = false
    t.needsUpdate = true
    owned.push(t)
    const l = bilinear(t, lm, ground_.add(size / 2).div(size).mul(lm).sub(0.5))
    ao = ao.mul(l.r.mul(l.g).mul(mix(float(1), l.b, 0.85)))
  }
  material.aoNode = min(ao, 1)
  material.name = 'tatooine_ground'
  material.userData.tatooine = {
    tick(t, wind = 6) {
      // (an hour's wrap keeps the clock inside a float's precision)
      uTime.value = t % 3600
      uWind.value = wind
    },
    dispose() {
      for (const t of owned) t.dispose()
    },
  }
  return material
}
