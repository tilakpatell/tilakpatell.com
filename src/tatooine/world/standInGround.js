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
  abs, attribute, Break, cameraPosition, clamp, cross, dot, float, floor, fract, Fn, If, int, ivec2, length, Loop, max, min, mix,
  mx_noise_float, normalize, positionLocal, positionWorld, select, smoothstep, texture, textureLoad, transformNormalToView,
  uniform, varying, vec2, vec3, vec4,
} from 'three/tsl'
import { WIND_TOWARD } from '../air/wind.js'
import { CLASS_ALBEDO } from '../land/albedo.js'
import { BED_WARP, BEDS, BRINK_M, CRAGS, JOINTS, MAX_CLIFF_GRADIENT, OCTAVE_KEEP, ROCK_SHARE, ROCK_SLOPE, SHEER_SLOPE, THIN_BED } from '../land/cliffRelief.js'
import { sandstoneFace } from '../ecology/ecologyMaterials.js'
import {
  bumpNormal, desertRimSheen, heightBlend2, looseRelief, quartzGlint, SHADOW_TAN, talusScreeDetail, wanderWind, windNode, windRipples, withGlint,
} from '../materials/weathering.js'
import { packGroundLayers } from './groundLayers.js'

const WIND_DIR = WIND_TOWARD
// how far upwind the lee is looked for, metres (the vertex reads the heights there)
const LEE_REACH = [4, 10, 24]

// each scan's metres across (public/textures/tatooine/index.json): 3-scale near/mid/macro keeps ground crisp at all heights
const TILE = { sand: 2.2, sandMid: 14, sandMacro: 70, ripples: 26, hardpan: 4.5, hardMid: 18, rock: 2.4 }
// steep POM relief depths (metres) & per-quality march step counts (RDR2 / Frostbite tiering)
const POM_DEPTH = 0.055
const POM_TIER = Object.freeze({
  ultra: { steps: 24, refine: 4, shadow: 8 },
  high: { steps: 16, refine: 3, shadow: 4 },
  mid: { steps: 6, refine: 0, shadow: 0 },
  low: { steps: 0, refine: 0, shadow: 0 },
})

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
export function standInGround(ground, { cells = 64, sets = null, quality = 'high', maxAnisotropy = 16, deviceLimits = null, sharedHeights = null } = {}) {
  // the procedural relief, the glints and the rock's fractures are Ultra's and High's (a few ms of a big card's frame)
  const fine = quality === 'ultra' || quality === 'high'
  const pom = POM_TIER[quality] ?? POM_TIER.high
  const { field } = ground
  const owned = []
  let heights = sharedHeights
  if (!heights) {
    heights = new THREE.DataTexture(field.data, field.n, field.n, THREE.RedFormat, THREE.FloatType)
    heights.minFilter = heights.magFilter = THREE.NearestFilter
    heights.generateMipmaps = false
    heights.needsUpdate = true
  }
  owned.push(heights)
  const n = field.n, size = field.size, cell = size / (n - 1)

  const at = (q) => textureLoad(heights, clamp(q, ivec2(0, 0), ivec2(n - 1, n - 1))).r
  // Catmull-Rom bicubic height and exact analytical slope: eliminates all 12 m grid creases across dunes, talus & cliffs
  const crW = (t) => {
    const t2 = t.mul(t), t3 = t2.mul(t)
    return vec4(t3.mul(-0.5).add(t2).sub(t.mul(0.5)), t3.mul(1.5).sub(t2.mul(2.5)).add(1), t3.mul(-1.5).add(t2.mul(2)).add(t.mul(0.5)), t3.mul(0.5).sub(t2.mul(0.5)))
  }
  const crD = (t) => {
    const t2 = t.mul(t)
    return vec4(t2.mul(-1.5).add(t.mul(2)).sub(0.5), t2.mul(4.5).sub(t.mul(5)), t2.mul(-4.5).add(t.mul(4)).add(0.5), t2.mul(1.5).sub(t))
  }
  const comp = ['x', 'y', 'z', 'w']
  const sampleBicubic = Fn(([p]) => {
    const g = p.add(size / 2).div(cell)
    const i = g.floor()
    const f = g.sub(i)
    const wx = crW(f.x), wz = crW(f.y), dxw = crD(f.x), dzw = crD(f.y)
    const q = ivec2(int(i.x), int(i.y))
    let h = float(0), gx = float(0), gz = float(0)
    for (let b = 0; b < 4; b++) {
      let row = float(0), drow = float(0)
      for (let a = 0; a < 4; a++) {
        const s = at(q.add(ivec2(a - 1, b - 1)))
        row = row.add(s.mul(wx[comp[a]]))
        drow = drow.add(s.mul(dxw[comp[a]]))
      }
      h = h.add(row.mul(wz[comp[b]]))
      gx = gx.add(drow.mul(wz[comp[b]]))
      gz = gz.add(row.mul(dzw[comp[b]]))
    }
    return vec3(h, gx.div(cell), gz.div(cell))
  })
  // fast bilinear height & slope for upwind lee taps and cliff finite-difference relief probes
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
    // Fade coarse-patch vertex displacement smoothly past mid-range so far skylines have zero sawtooth teeth.
    const distKeep = smoothstep(14, 3.2, spacing)
    // the beds dip and undulate across the land; horizontal fracture breakup prevents wedding-cake banding
    const warp = mx_noise_float(vec3(p.x.div(BED_WARP.metres), 0.37, p.y.div(BED_WARP.metres))).mul(BED_WARP.beds)
    const bedBreak = mx_noise_float(vec3(p.x.div(22), 1.9, p.y.div(22))).mul(0.42).add(0.68)
    let d = float(0)
    for (const bed of BEDS) {
      const u = s.x.div(bed.thick).add(warp)
      const below = floor(u)
      // thin beds fade first; thick beds also fade on coarse far patches so distant mesas never stair-step jaggedly
      const keep = bed.thick < THIN_BED
        ? smoothstep(OCTAVE_KEEP[0], OCTAVE_KEEP[1], float(bed.thick).div(spacing))
        : smoothstep(OCTAVE_KEEP[0], OCTAVE_KEEP[1], float(bed.thick * 3).div(spacing))
      d = d.add(below.add(smoothstep(bed.riser[0], bed.riser[1], u.sub(below))).sub(u).mul(bed.thick * bed.weight).mul(keep).mul(bedBreak))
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
    d = d.sub(cleft.mul(JOINTS.depth * 1.35).mul(cleftKeep))
    // crags: ridged noise in world x, z and height, quick across the land and slow in height, so on a steep
    // face its ridges run down it as gullies and spurs
    let crag = float(0)
    CRAGS.octaves.forEach(([along, down], i) => {
      const r = float(1).sub(abs(mx_noise_float(vec3(p.x.div(along), s.x.div(down).add(13.7 * (i + 1)), p.y.div(along)))))
      const keep = smoothstep(OCTAVE_KEEP[0], OCTAVE_KEEP[1], float(along).div(spacing))
      crag = crag.add(r.mul(r).sub(0.45).mul(CRAGS.weights[i]).mul(keep))
    })
    return d.add(crag.mul(CRAGS.metres)).mul(distKeep)
  }

  const patch = attribute('aPatch', 'vec4')
  const xz = patch.xy.add(positionLocal.xz.mul(patch.z))
  const spacing = patch.z.div(cells)
  const uCamXZ = uniform(new THREE.Vector2(0, 0))
  // (height, normal x, normal z, cliff): C1 bicubic base + distance-faded cliff relief, clamped against shadow-terminator teeth
  const lift = Fn(() => {
    const s0 = sampleBicubic(xz)
    const h = s0.x.toVar()
    const nx = s0.y.negate().toVar()
    const nz = s0.z.negate().toVar()
    const mask = cliffAt(xz, s0).toVar()
    const vDist = length(xz.sub(uCamXZ))
    // Fade vertex cliff displacement smoothly over 110-320 m so far skylines stay clean geological silhouettes with zero jagged spikes
    const distKeep = smoothstep(320, 110, vDist)
    If(mask.greaterThan(0.001).and(distKeep.greaterThan(0.002)).and(spacing.lessThan(14)), () => {
      const e = max(spacing, 0.35)
      const lifted = (p) => {
        const s = sampleBicubic(p)
        const r = relief(p, s, spacing).mul(distKeep)
        const uphill = normalize(vec2(s.y, s.z).add(vec2(1e-5, 0))).mul(BRINK_M)
        const behind = sample(p.add(uphill))
        const rise = smoothstep(0.15, 0.7, cliffAt(p.add(uphill), behind))
        return s.x.add(min(r, 0).add(max(r, 0).mul(rise)).mul(cliffAt(p, s)))
      }
      h.assign(lifted(xz))
      nx.assign(lifted(xz.sub(vec2(e, 0))).sub(lifted(xz.add(vec2(e, 0)))).div(e.mul(2)))
      nz.assign(lifted(xz.sub(vec2(0, e))).sub(lifted(xz.add(vec2(0, e)))).div(e.mul(2)))
    })
    // Clamp horizontal gradient smoothly so steep risers/overhangs never invert normals or form black shadow-terminator teeth
    const gLen = length(vec2(nx, nz))
    const gScale = min(float(1), float(MAX_CLIFF_GRADIENT).div(gLen.max(1e-5)))
    return vec4(h, nx.mul(gScale), nz.mul(gScale), mask)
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

  // Keep Sentinel-2 warm sand on base material.color and pass PBR maps via userData.ptFallback
  // so @pmndrs/pathtracer renders textured desert sand without adding extra WebGPU samplers or uv() lookups during raster.
  const material = new MeshStandardNodeMaterial({ roughness: 0.88, metalness: 0 })
  material.color.setRGB(CLASS_ALBEDO.sand[0], CLASS_ALBEDO.sand[1], CLASS_ALBEDO.sand[2], THREE.LinearSRGBColorSpace)
  if (sets?.sand?.colorMap || sets?.ripples?.colorMap) {
    // Pass Sentinel-2 rippled sand albedo + tangent normal map for @pmndrs/pathtracer (omit armMap whose B channel holds height)
    material.userData.ptFallback = {
      color: [1.0, 0.96, 0.90],
      map: sets.ripples?.colorMap ?? sets.sand?.colorMap ?? null,
      normalMap: sets.ripples?.normalMap ?? sets.sand?.normalMap ?? null,
    }
  }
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
  // multi-octave macro anti-tiling (7 m + 50 m + 400 m + 2 km) so vast desert plains read with natural wadi/pavement sweeps
  const macro = mx_noise_float(vec3(P.x.div(50), 0.5, P.z.div(50))).mul(0.115)
    .add(mx_noise_float(vec3(P.x.div(11), 1.5, P.z.div(11))).mul(0.055))
    .add(mx_noise_float(vec3(P.x.div(400), 2.3, P.z.div(400))).mul(0.085))
    .add(mx_noise_float(vec3(P.x.div(2000), 4.1, P.z.div(2000))).mul(0.055))
    .add(1)

  const uTime = uniform(0)
  const uWind = uniform(6)
  const uSunDir = uniform(new THREE.Vector3(0.5, 0.4, 0.5).normalize())
  const view = normalize(cameraPosition.sub(positionWorld))
  const distance = length(cameraPosition.sub(positionWorld))
  // the scans, packed at tier resolution & max hardware anisotropy (ARM.B carries height for all 4 sets)
  const packed = sets ? packGroundLayers(sets, { quality, maxAnisotropy, deviceLimits }) : null
  if (packed) owned.push(packed)
  const detail = (set, uv) => set.read('colorMap', uv).rgb.div(set.mean.max(0.02))
  const unpack = (set, uv) => set.read('normalMap', uv).xyz.mul(2).sub(1)

  const sand = packed?.set('sand'), ripples = packed?.set('ripples'), hardpan = packed?.set('hardpan')
  let floorDetail = vec3(1)
  let floorTangent = vec3(0, 0, 1)
  let floorRough = float(0.93)
  let floorAo = float(1)
  let floorHeight = float(0.5)
  let pomShadow = float(1)
  if (sand?.colorMap && sand.mean && hardpan?.colorMap && hardpan.mean) {
    const windR = vec2(WIND_DIR[0], WIND_DIR[1]), acrossR = vec2(-WIND_DIR[1], WIND_DIR[0])
    // Fast single-tap Steep POM + 4-tap binary refinement + analytical sun self-shadowing (1 tap/step instead of 3 -> 4x faster on 4K array!)
    let uvGround = ground_
    if (pom.steps > 0 && ripples?.heightMap && sand.heightMap) {
      const pomFade = smoothstep(28, 12, distance)
      const shFade = smoothstep(22, 10, distance)
      const ripMixMask = smoothstep(-0.25, 0.45, mx_noise_float(vec3(P.x.div(45), 2.5, P.z.div(45)))).mul(0.85).mul(slip.oneMinus())
      const useRip = sandy.mul(ripMixMask).greaterThan(0.35)
      const useSand = sandy.greaterThan(0.45)
      const pomLayer = select(useRip, int(ripples.armIndex), select(useSand, int(sand.armIndex), int(hardpan.armIndex)))
      const pomScale = select(useSand, float(TILE.sand), float(TILE.hardpan))
      const hField = (gPos) => {
        const u = select(useRip, vec2(dot(gPos, windR), dot(gPos, acrossR)).div(TILE.ripples), gPos.div(pomScale))
        // Explicit LOD 0 (`textureSampleLevel`) is required in WGSL inside non-uniform If/Loop/Break control flow.
        return texture(packed.texture, u).depth(pomLayer).level(0).z
      }
      const vz = max(view.y, 0.18)
      const shift = view.xz.div(vz).mul(POM_DEPTH).mul(pomFade)
      const pomRes = Fn(() => {
        const cur = ground_.toVar()
        const prev = ground_.toVar()
        const sunk = float(0).toVar()
        const h = float(0.5).toVar()
        const step = float(1 / pom.steps)
        If(pomFade.greaterThan(0.005), () => {
          h.assign(hField(ground_))
          Loop(pom.steps, () => {
            If(sunk.greaterThanEqual(h.oneMinus()), () => {
              Break()
            })
            prev.assign(cur)
            cur.subAssign(shift.mul(step))
            sunk.addAssign(step)
            h.assign(hField(cur))
          })
          // 4-tap binary refinement for razor-sharp close-up ripple crests & pebbles
          if (pom.refine > 0) {
            const lo = prev.toVar()
            const hi = cur.toVar()
            const sLo = sunk.sub(step).toVar()
            const sHi = sunk.toVar()
            Loop(pom.refine, () => {
              const mid = lo.add(hi).mul(0.5)
              const sMid = sLo.add(sHi).mul(0.5)
              const hMid = hField(mid)
              If(sMid.greaterThanEqual(hMid.oneMinus()), () => {
                hi.assign(mid)
                sHi.assign(sMid)
                h.assign(hMid)
              }).Else(() => {
                lo.assign(mid)
                sLo.assign(sMid)
              })
            })
            cur.assign(hi)
          }
        })
        // Analytical sun self-shadow march across ripple/pebble heightfield
        const sh = float(1).toVar()
        if (pom.shadow > 0) {
          If(shFade.greaterThan(0.01).and(uSunDir.y.greaterThan(0.02)), () => {
            const sunStep = uSunDir.xz.div(max(uSunDir.y, 0.16)).mul(POM_DEPTH * 0.9 / pom.shadow)
            const occ = float(0).toVar()
            const pRay = cur.toVar()
            const zRay = h.toVar()
            const dz = float(1 / pom.shadow)
            Loop(pom.shadow, () => {
              pRay.addAssign(sunStep)
              zRay.addAssign(dz)
              occ.assign(max(occ, hField(pRay).sub(zRay).mul(2.1)))
            })
            sh.assign(float(1).sub(clamp(occ, 0, 0.4).mul(shFade)))
          })
        }
        return vec4(cur, h, sh)
      })()
      uvGround = pomRes.xy
      pomShadow = pomRes.w
    }

    const uvSand = uvGround.div(TILE.sand)
    // Shared rotated mid-scale (14 m) tap keeps ground richly pebbled/drifted at 10-80 m without bloating WGSL/DXC compile
    const rot37 = (v) => vec2(v.x.mul(0.7986).sub(v.y.mul(0.6018)), v.x.mul(0.6018).add(v.y.mul(0.7986)))
    const uvMid = rot37(uvGround).div(TILE.sandMid)
    const uvHard = uvGround.div(TILE.hardpan)
    const contrast = (c, k) => clamp(c.sub(1).mul(k).add(1), 0.35, 1.75)
    const midCol = contrast(detail(hardpan, uvMid), 1.48)
    const midNorm = unpack(hardpan, uvMid)
    // Blend near & mid hardpan/gravel crust so town & canyon floors stay visibly textured at 10-80 m
    const dustCover = smoothstep(-0.25, 0.5, mx_noise_float(vec3(P.x.div(18), 3.1, P.z.div(18))))
    const cracked = texels
      ? clamp(share(texels, 'pan').add(share(texels, 'damp')).mul(0.42).add(0.16), 0, 0.58).mul(mix(float(1), float(0.55), dustCover))
      : float(0.32)
    const hardDetail = mix(vec3(1), mix(contrast(detail(hardpan, uvHard), 1.42), midCol, 0.44), cracked.max(0.38))
    const uvRip = vec2(dot(uvGround, windR), dot(uvGround, acrossR)).div(TILE.ripples)
    const rippledRaw = ripples?.colorMap ? sandy.mul(smoothstep(-0.35, 0.4, mx_noise_float(vec3(P.x.div(42), 2.5, P.z.div(42))))).mul(0.9).mul(slip.oneMinus()) : float(0)
    const hSand = sand.heightMap ? sand.read('heightMap', uvSand).r : float(0.5)
    const hRip = ripples?.heightMap ? ripples.read('heightMap', uvRip).r : float(0.5)
    const hHard = hardpan.heightMap ? hardpan.read('heightMap', uvHard).r : float(0.5)
    // True Frostbite/RDR2 height-lerp blending between sand, ripples, and hardpan
    const rippled = heightBlend2(rippledRaw, hSand, hRip, 0.22)
    const sandWeight = heightBlend2(sandy, hHard, mix(hSand, hRip, rippled), 0.2)
    floorHeight = mix(hHard, mix(hSand, hRip, rippled), sandWeight)
    const midMix = smoothstep(6, 48, distance).mul(0.52).add(0.24)
    const sandNear = contrast(detail(sand, uvSand), 1.4)
    const sandDetail = mix(sandNear, midCol, midMix)
    const ripCol = ripples?.colorMap ? mix(contrast(detail(ripples, uvRip), 1.38), midCol, midMix.mul(0.45)) : sandDetail
    const loose = ripples?.colorMap ? mix(sandDetail, ripCol, rippled) : sandDetail
    floorDetail = mix(hardDetail, loose, sandWeight)
    // Strong near + mid normal relief (1.55x) kept crisp across 2-85 m — zero smooth tan ground
    const nNear = mix(mix(vec3(0, 0, 1), unpack(hardpan, uvHard), cracked.max(0.4)), unpack(sand, uvSand), sandWeight)
    let tn = vec3(
      nNear.x.add(midNorm.x.mul(0.75)).mul(1.55),
      nNear.y.add(midNorm.y.mul(0.75)).mul(1.55),
      nNear.z,
    )
    if (ripples?.normalMap) {
      const rn = unpack(ripples, uvRip)
      tn = mix(tn, vec3(rn.x.add(midNorm.x.mul(0.4)).mul(1.6), rn.y.add(midNorm.y.mul(0.4)).mul(1.6), rn.z), rippled)
    }
    // Fine grain normal kept alive out to 85 m (not cut off early at 45 m)
    const grain = unpack(sand, uvGround.div(TILE.sand / 3.5)).mul(smoothstep(85, 8, distance).mul(0.55))
    floorTangent = vec3(tn.x.add(grain.x), tn.y.add(grain.y), tn.z)
    const arm = mix(hardpan.read('armMap', uvHard).rgb, sand.read('armMap', uvSand).rgb, sandWeight)
    floorRough = clamp(arm.y, 0.65, 1)
    floorAo = mix(float(1), clamp(arm.x, 0.28, 1), mix(cracked.max(0.4), float(1), sandWeight))
  }
  const tangent = normalize(vec3(1, 0, 0).sub(N.mul(N.x)))
  const bitangent = cross(tangent, N)
  let floorNormal = normalize(tangent.mul(floorTangent.x).add(bitangent.mul(floorTangent.y)).add(N.mul(floorTangent.z)))

  // the small relief the scans are too coarse to hold, by cause (materials/weathering.js)
  let floorShade = pomShadow
  const fragSlope = length(vec2(N.x, N.z)).div(max(N.y, 0.08))
  if (fine) {
    // the wind's own ripples near the eye: square to the local wind, stoss and lee, gone on slip faces and in the smooth lee banks
    const rip = windRipples(ground_, wind)
    const keep = sandy.mul(slip.oneMinus()).mul(drift.mul(0.6).oneMinus()).mul(flatness.mul(0.7).add(0.3))
    // grain flows down a slip face: smooth tongues along the fall line
    const tongues = smoothstep(-0.3, 0.6, mx_noise_float(vec3(dot(ground_, vec2(-WIND_DIR[1], WIND_DIR[0])).mul(1.6), dot(ground_, vec2(WIND_DIR[0], WIND_DIR[1])).mul(0.12), 4.4)))
    let H = rip.h.mul(keep)
    floorShade = floorShade.mul(mix(float(1), rip.shade, keep)).mul(mix(float(1), mix(float(0.95), float(1.04), tongues), slip))
    if (texels) {
      const gravel = share(texels, 'reg').add(share(texels, 'softRock')).add(share(texels, 'hardpan').mul(0.4)).min(1)
      const loose = looseRelief(ground_, { salt: share(texels, 'pan'), hardpan: share(texels, 'hardpan'), mud: share(texels, 'damp'), gravel })
      H = H.add(loose.h.mul(sandy.oneMinus()))
      floorShade = floorShade.mul(mix(float(1), loose.shade, sandy.oneMinus()))
      floorRough = mix(floorRough, loose.rough, loose.roughShare.mul(sandy.oneMinus()))
      // Crisp downslope-anisotropic gravel/scree micro-normal + roughness on grazing talus slopes (distance-faded so zero speckles)
      const screeDist = smoothstep(38, 10, distance)
      const talusMask = smoothstep(0.2, 0.42, fragSlope).mul(smoothstep(0.55, 0.85, sandy).oneMinus())
        .mul(share(texels, 'softRock').add(share(texels, 'sandstone')).add(share(texels, 'reg')).add(0.35).min(1)).mul(screeDist)
      const scree = talusScreeDetail(P, N)
      H = H.add(scree.h.mul(talusMask))
      floorShade = floorShade.mul(mix(float(1), scree.shade, talusMask))
      floorRough = mix(floorRough, scree.rough, talusMask.mul(0.8))
    }
    floorNormal = bumpNormal(floorNormal, P, H)
    // dual-scale quartz glints on the sand (zero temporal shimmer)
    const g = quartzGlint(ground_)
    const glinted = withGlint(floorNormal, floorRough, { k: g.k.mul(sandy).mul(slip.mul(0.5).oneMinus()), tilt: g.tilt })
    floorNormal = glinted.normal
    floorRough = glinted.roughness
  }

  // blown sand: streams that run downwind over the sand, brighter where they pass
  const downwind = dot(ground_, vec2(WIND_DIR[0], WIND_DIR[1])).sub(uTime.mul(uWind).mul(0.7))
  const crosswind = dot(ground_, vec2(-WIND_DIR[1], WIND_DIR[0]))
  const streams = smoothstep(0.5, 0.9, mx_noise_float(vec3(downwind.mul(0.08), crosswind.mul(0.55), uTime.mul(0.12))))
  const wisp = streams.mul(sandy.max(0.25)).mul(smoothstep(3, 9, uWind)).mul(smoothstep(160, 30, distance)).mul(0.09)
  // Journey / Dune / Geonosis warm grazing rim backlight on sunlit dune crests & ridges
  const sheen = desertRimSheen(floorNormal, view, uSunDir).mul(sandy.mul(0.7).add(0.3)).mul(0.11)
  const floorColour = albedo.mul(floorDetail).mul(macro).mul(wisp.add(1)).mul(floorShade).add(vec3Of(CLASS_ALBEDO.sand).mul(sheen))

  // --- World-space 3-octave triplanar stratified sandstone on ALL steep slopes (> 22 deg) to 20+ km horizon
  const rockSet = packed?.set('rock') ?? null
  const face = sandstoneFace(P, N, { maps: rockSet, tileM: TILE.rock, wind: windNode(vec3(0, 1, 0)), fractures: fine })
  const bench = smoothstep(0.84, 0.96, N.y)
  const ragged = mx_noise_float(P.mul(0.33)).mul(0.18)
  const sandRaw = texels ? share(texels, 'sand') : float(0)
  const rockShare = texels ? share(texels, 'sandstone').add(share(texels, 'softRock')) : float(0)
  // tan(22 deg) = 0.404: every steep non-sand slope AND rocky mountain terrace tread all the way to the horizon gets full 3-octave triplanar rock
  const steepHorizonRock = smoothstep(0.32, 0.54, fragSlope).mul(smoothstep(0.62, 0.92, sandRaw).oneMinus())
  const rockTerrace = rockShare.mul(smoothstep(0.14, 0.34, fragSlope)).mul(0.9)
  // Keep cliff benches weathered dusty bedrock (0.58 floor) so stepped mesas never zebra-stripe into alternating white/black bands
  const rockMaskRaw = smoothstep(0.22, 0.5, max(max(vCliff, steepHorizonRock), rockTerrace).add(ragged)).mul(bench.oneMinus().mul(0.42).add(0.58))
  // Height-lerp rock vs floor so sand pools crisply into rock crevices and rock ledges stand proud (softened beyond 40 m to prevent sub-pixel speckle)
  const rock = mix(heightBlend2(rockMaskRaw, floorHeight, face.height, 0.24), rockMaskRaw, smoothstep(25, 65, distance))
  // Keep crisp rocky contrast to the horizon (no washed-out clay brightening)
  const rockColor = face.colour

  material.colorNode = mix(floorColour, rockColor, rock)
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
    // Preserve deep geological crevice & canyon-overhang occlusion (floor 0.22, never clay-washed)
    const lightAo = clamp(l.r.mul(l.g).mul(mix(float(1), l.b, 0.72)), 0.22, 1)
    ao = ao.mul(lightAo)
  }
  const finalAo = clamp(ao, 0.18, 1)
  material.aoNode = finalAo
  // Subtle physical secondary sand bounce only (0.04, down from 1.25): shadowed cliffs rely on real sky IBL + crisp cavity AO
  const dayFactor = smoothstep(-0.04, 0.22, uSunDir.y)
  const shadowFace = smoothstep(0.32, -0.35, dot(face.normal ?? N, uSunDir)).mul(0.7).add(0.3)
  const sandBounce = vec3Of(CLASS_ALBEDO.sand)
  const bounceCavity = face.cavity ? face.cavity.mul(0.75).oneMinus() : float(1)
  material.emissiveNode = rockColor.mul(sandBounce).mul(rock).mul(shadowFace).mul(finalAo).mul(bounceCavity).mul(dayFactor).mul(0.04)
  material.name = 'tatooine_ground'
  material.userData.tatooine = {
    groundField: { heights, n, size },
    layerStats: packed ? { size: packed.size, anisotropy: packed.anisotropy, layers: packed.layers } : null,
    tick(t, wind = 6, sunDir = null, camPos = null) {
      // (an hour's wrap keeps the clock inside a float's precision)
      uTime.value = t % 3600
      uWind.value = wind
      if (sunDir) uSunDir.value.fromArray(sunDir).normalize()
      if (camPos) uCamXZ.value.set(camPos.x, camPos.z)
    },
    dispose({ keepHeights = false } = {}) {
      for (const t of owned) {
        if (keepHeights && t === heights) continue
        t.dispose()
      }
    },
  }
  return material
}
