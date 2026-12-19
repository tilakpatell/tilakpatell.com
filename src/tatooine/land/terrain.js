// The ground of the whole world, drawn in real time on three's node renderer
// (WebGPU, or WebGL 2 where there is none): the land's height tiles and the
// planet's past them (./tileStore.js), one quadtree of mesh nodes (./tiles.js)
// drawn as one instanced grid, each vertex lifted from the tiles in the
// vertex shader and morphed onto its parent's grid as it nears its parent's
// reach, so there is no crack and no pop; then laid on the sphere (./curve.js).
//
//   createTerrain({ renderer, store, quality, masks, material }) → {
//     mesh,                      add it to the scene
//     update(camera),            once a frame, before drawing: picks the nodes, streams the tiles
//     heightAt(x, z), normalAt(x, z)   the drawn ground on the CPU, from the same tiles
//     ctx,                       the TSL nodes the ground material is built from (the contract's groundMaterial(ctx))
//     stats,                     nodes, triangles, tiles in, layers used, uploads
//     dispose()
//   }
//
// Each drawn node reads two tiles: its own level's (A), whose samples are its
// vertices, and its parent's (B), which it morphs to; both are layers of one
// float array texture (heights) and one RGBA8 array (the baked light). The
// fragment's normal comes from the tiles themselves (the Catmull-Rom surface's
// own slope), never from the triangles. At Ultra and High it reads two more:
// the land's finest tile at the node's own size (D, 8x finer than its
// vertices) and its parent's (E), so the normal keeps the land's metre-scale
// ledges and gullies far past where the mesh does.

import {
  BufferAttribute, DataArrayTexture, DataTexture, DynamicDrawUsage, FloatType, Frustum, InstancedBufferAttribute,
  InstancedBufferGeometry, Matrix4, Mesh, NearestFilter, RedFormat, Sphere, Vector3,
} from 'three'
import { MeshStandardNodeMaterial } from 'three/webgpu'
import {
  Fn, If, attribute, clamp, float, floor, fwidth, int, ivec2, length, max, mix, normalize, smoothstep, textureLoad,
  transformNormalToView, varying, vec2, vec3, vec4,
} from 'three/tsl'
import { curveEye, curved, curvedNormal, curvePoint, setCurveEye } from './curve.js'
import { PLANET_R } from './chart.js'
import { MASK_SAMPLES } from './planetSurface.js'
import { CELLS, MORPH_A, MORPH_B, SAMPLES, dataLevelOf, heightFrom, normalFrom, selectNodes, tileKey } from './tiles.js'
import { plainGround } from './plainGround.js'
import { bilinearLoad, packedArray, packedTexture, unpack } from './texelReads.js'
import { applyTerrainCutoutNode } from '../interiors/cutoutMask.js'
import { tileSkirtDepth } from './v003Tile.js'

export const QUALITY = {
  ultra: { cells: 32, layers: 512, finest: 22, uploads: 12, detail: true },
  high: { cells: 32, layers: 448, finest: 22, uploads: 8, detail: true },
  mid: { cells: 16, layers: 320, finest: 21, uploads: 6, detail: false },
  low: { cells: 16, layers: 192, finest: 20, uploads: 4, detail: false },
}

// one grid of `cells` cells, its vertices (gx, gz, skirt), and a skirt hung round its edge
function gridGeometry(cells) {
  const g = new InstancedBufferGeometry()
  const n = cells + 1
  const pos = []
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) pos.push(x, z, 0)
  const ring = []
  for (let x = 0; x < cells; x++) ring.push([x, 0])
  for (let z = 0; z < cells; z++) ring.push([cells, z])
  for (let x = cells; x > 0; x--) ring.push([x, cells])
  for (let z = cells; z > 0; z--) ring.push([0, z])
  const skirt0 = pos.length / 3
  for (const [x, z] of ring) pos.push(x, z, 1)
  const idx = []
  for (let z = 0; z < cells; z++) {
    for (let x = 0; x < cells; x++) {
      const a = z * n + x, b = a + 1, c = a + n, d = c + 1
      // alternate the diagonal, so a morphed grid folds evenly
      if ((x + z) & 1) idx.push(a, c, b, b, c, d)
      else idx.push(a, c, d, a, d, b)
    }
  }
  for (let k = 0; k < ring.length; k++) {
    const [x0, z0] = ring[k], [x1, z1] = ring[(k + 1) % ring.length]
    const a = z0 * n + x0, b = z1 * n + x1, c = skirt0 + k, d = skirt0 + ((k + 1) % ring.length)
    idx.push(a, b, c, b, d, c)
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setIndex(idx)
  return g
}

// Catmull-Rom weights and their slopes at t
const crW = (t) => {
  const t2 = t.mul(t), t3 = t2.mul(t)
  return vec4(t3.mul(-0.5).add(t2).sub(t.mul(0.5)), t3.mul(1.5).sub(t2.mul(2.5)).add(1), t3.mul(-1.5).add(t2.mul(2)).add(t.mul(0.5)), t3.mul(0.5).sub(t2.mul(0.5)))
}
const crD = (t) => {
  const t2 = t.mul(t)
  return vec4(t2.mul(-1.5).add(t.mul(2)).sub(0.5), t2.mul(4.5).sub(t.mul(5)), t2.mul(-4.5).add(t.mul(4)).add(0.5), t2.mul(1.5).sub(t))
}
const W = ['x', 'y', 'z', 'w']

export function createTerrain({ renderer, store, quality = 'ultra', masks = null, maskTiles = null, material = null, cutoutMask = null, v003 = null }) {
  const Q = QUALITY[quality] ?? QUALITY.ultra
  const cells = Q.cells
  // WebGPU's default limit is 256 layers; a device asked for more (requiredLimits) gives more
  const limit = renderer.backend?.device?.limits?.maxTextureArrayLayers ?? 256
  const LAYERS = Math.min(Q.layers, limit)

  // the pools: heights (R32F, read texel by texel) and light (RGBA8, filtered)
  const heightArr = new DataArrayTexture(new Float32Array(SAMPLES * SAMPLES * LAYERS), SAMPLES, SAMPLES, LAYERS)
  heightArr.format = RedFormat
  heightArr.type = FloatType
  heightArr.minFilter = heightArr.magFilter = NearestFilter
  heightArr.generateMipmaps = false
  heightArr.needsUpdate = true
  // the light, RGBA8 packed into r32uint (./texelReads.js: no sampler)
  const lightArr = packedArray(SAMPLES, SAMPLES, LAYERS)
  // open sky, no occlusion, the bent normal straight up: the light of a tile that has no bake
  const openSky = new Uint8Array(SAMPLES * SAMPLES * 4)
  for (let q = 0; q < openSky.length; q += 4) {
    openSky[q] = 255; openSky[q + 1] = 255; openSky[q + 2] = 128; openSky[q + 3] = 128
  }
  const openTex = packedTexture(openSky, SAMPLES, SAMPLES)
  // the masks, when the land's tiles carry them (manifest.mask_tiles): plus optional .t3tile v4 weather & wind rows (zero extra samplers)
  const maskSets = maskTiles?.sets.length ?? 0
  const extraSets = maskTiles ? 2 : 0 // [weather: dust, streak, drift, wearVarnish], [wind: windEast, windNorth, wind2East, wind2North]
  const totalMaskSets = maskSets + extraSets
  const maskArr = maskTiles ? packedArray(MASK_SAMPLES, MASK_SAMPLES * totalMaskSets, LAYERS) : null
  const noMasksBytes = new Uint8Array(MASK_SAMPLES * MASK_SAMPLES * totalMaskSets * 4)
  if (maskTiles) noMasksBytes.fill(128, MASK_SAMPLES * MASK_SAMPLES * (maskSets + 1) * 4) // neutral (0,0) wind fallback for v3 tiles
  const noMasks = maskTiles ? packedTexture(noMasksBytes, MASK_SAMPLES, MASK_SAMPLES * totalMaskSets) : null

  const layerOf = new Map() // tileKey → layer
  const keyOf = new Array(LAYERS).fill(null)
  const lastUsed = new Float64Array(LAYERS).fill(-1)
  const free = Array.from({ length: LAYERS }, (_, k) => LAYERS - 1 - k)
  let frame = 0
  let inited = false
  const tmpPos = new Vector3()

  function upload(tile, key) {
    let layer = free.pop()
    if (layer === undefined) {
      let best = -1, oldest = Infinity
      for (let k = 0; k < LAYERS; k++) {
        if (lastUsed[k] < oldest && lastUsed[k] < frame - 1) {
          oldest = lastUsed[k]
          best = k
        }
      }
      if (best < 0) return -1
      layerOf.delete(keyOf[best])
      layer = best
    }
    const h = new DataTexture(tile.h, SAMPLES, SAMPLES, RedFormat, FloatType)
    h.needsUpdate = true
    tmpPos.set(0, 0, layer)
    renderer.copyTextureToTexture(h, heightArr, null, tmpPos)
    h.dispose()
    let lt = openTex
    // tile.light: the decoded PNG's RGBA bytes (./png.js)
    if (tile.light?.length === SAMPLES * SAMPLES * 4) lt = packedTexture(tile.light, SAMPLES, SAMPLES)
    renderer.copyTextureToTexture(lt, lightArr, null, tmpPos)
    if (lt !== openTex) lt.dispose()
    if (maskArr) {
      const planeBytes = MASK_SAMPLES * MASK_SAMPLES * 4
      const mainBytes = planeBytes * maskSets
      const hasMain = Boolean(tile.masks?.length)
      const hasWeather = tile.weather?.length === planeBytes
      const hasWind = tile.wind?.length === planeBytes
      let m = noMasks
      if (hasMain || hasWeather || hasWind) {
        const buf = new Uint8Array(planeBytes * totalMaskSets)
        if (hasMain) buf.set(tile.masks.subarray(0, Math.min(tile.masks.length, mainBytes)), 0)
        if (hasWeather) buf.set(tile.weather, mainBytes)
        if (hasWind) buf.set(tile.wind, mainBytes + planeBytes)
        else buf.fill(128, mainBytes + planeBytes)
        m = packedTexture(buf, MASK_SAMPLES, MASK_SAMPLES * totalMaskSets)
      }
      renderer.copyTextureToTexture(m, maskArr, null, tmpPos)
      if (m !== noMasks) m.dispose()
    }
    layerOf.set(key, layer)
    keyOf[layer] = key
    lastUsed[layer] = frame
    return layer
  }

  // ---- the instances
  const geometry = gridGeometry(cells)
  let capacity = 0
  let iNode, iA, iB, iD, iE
  function ensureCapacity(n) {
    if (n <= capacity) return
    capacity = Math.max(256, 2 ** Math.ceil(Math.log2(n)))
    iNode = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
    iA = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
    iB = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
    iD = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
    iE = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
    for (const a of [iNode, iA, iB, iD, iE]) a.setUsage(DynamicDrawUsage)
    geometry.setAttribute('iNode', iNode)
    geometry.setAttribute('iA', iA)
    geometry.setAttribute('iB', iB)
    geometry.setAttribute('iD', iD)
    geometry.setAttribute('iE', iE)
  }
  ensureCapacity(256)
  geometry.instanceCount = 0

  // ---- the shaders
  const grid = attribute('position', 'vec3')
  const nodeA = attribute('iNode', 'vec4') // x0, z0 (from the eye), size, skirt depth
  const tileA = attribute('iA', 'vec4') // layer, x0, z0 (from the eye), step
  const tileB = attribute('iB', 'vec4')
  // the detail tiles: the land's finest at the node's own size (8x the mesh's) and its parent's, for the normal
  const tileD = attribute('iD', 'vec4')
  const tileE = attribute('iE', 'vec4')

  const heightCR = (layer, u, v) => {
    const c0 = clamp(floor(u), 0, CELLS - 1), r0 = clamp(floor(v), 0, CELLS - 1)
    const wx = crW(u.sub(c0)), wz = crW(v.sub(r0))
    const ci = int(c0), ri = int(r0), L = int(layer.add(0.5))
    let sum = float(0)
    for (let b = 0; b < 4; b++) {
      const r = clamp(ri.add(b - 1), 0, CELLS)
      let row = float(0)
      for (let a = 0; a < 4; a++) {
        const c = clamp(ci.add(a - 1), 0, CELLS)
        row = row.add(textureLoad(heightArr, ivec2(c, r)).depth(L).x.mul(wx[W[a]]))
      }
      sum = sum.add(row.mul(wz[W[b]]))
    }
    return sum
  }

  // the height and its slope (metres a metre east, south) at (u, v)
  const heightSlopeCR = (layer, u, v, step) => {
    const c0 = clamp(floor(u), 0, CELLS - 1), r0 = clamp(floor(v), 0, CELLS - 1)
    const fu = u.sub(c0), fv = v.sub(r0)
    const wx = crW(fu), wz = crW(fv), dx = crD(fu), dz = crD(fv)
    const ci = int(c0), ri = int(r0), L = int(layer.add(0.5))
    let h = float(0), gx = float(0), gz = float(0)
    for (let b = 0; b < 4; b++) {
      const r = clamp(ri.add(b - 1), 0, CELLS)
      let row = float(0), drow = float(0)
      for (let a = 0; a < 4; a++) {
        const c = clamp(ci.add(a - 1), 0, CELLS)
        const s = textureLoad(heightArr, ivec2(c, r)).depth(L).x
        row = row.add(s.mul(wx[W[a]]))
        drow = drow.add(s.mul(dx[W[a]]))
      }
      h = h.add(row.mul(wz[W[b]]))
      gx = gx.add(drow.mul(wz[W[b]]))
      gz = gz.add(row.mul(dz[W[b]]))
    }
    return vec3(h, gx.div(step), gz.div(step))
  }

  const sizeN = nodeA.z
  const spacing = sizeN.div(cells)
  // the vertex before its morph, from the eye (level parts) and its height from A, for its distance
  const rel0 = vec2(nodeA.x, nodeA.y).add(grid.xy.mul(spacing))
  const uv0 = rel0.sub(tileA.yz).div(tileA.w)
  const h0 = heightCR(tileA.x, uv0.x, uv0.y)
  const dist = length(vec3(rel0.x, h0.sub(curveEye.y), rel0.y))
  const k = clamp(dist.sub(sizeN.mul(MORPH_A)).div(sizeN.mul(MORPH_B - MORPH_A)), 0, 1)
  // odd vertices slide onto their even neighbours (the parent's grid)
  const odd = grid.xy.mul(0.5).fract().mul(2)
  const g = grid.xy.sub(odd.mul(k))
  const rel = vec2(nodeA.x, nodeA.y).add(g.mul(spacing))
  const uvA = rel.sub(tileA.yz).div(tileA.w)
  const uvB = rel.sub(tileB.yz).div(tileB.w)
  const hA = heightCR(tileA.x, uvA.x, uvA.y)
  const hB = heightCR(tileB.x, uvB.x, uvB.y)
  const hV = mix(hA, hB, k).sub(grid.z.mul(nodeA.w))
  const flatWorld = vec3(rel.x.add(curveEye.x), hV, rel.y.add(curveEye.z))

  // to the fragment: the level position from the eye, the morph, the two tiles
  const vRel = varying(vec4(rel.x, hV, rel.y, k), 'vTerrainRel')
  const vA = varying(tileA, 'vTerrainA')
  const vB = varying(tileB, 'vTerrainB')

  const fRel = vec2(vRel.x, vRel.z)
  const fA = vA, fB = vB
  const fuvA = fRel.sub(fA.yz).div(fA.w), fuvB = fRel.sub(fB.yz).div(fB.w)
  // the parent's tile is read only where the vertex has begun to morph
  const s = Fn(() => {
    const r = heightSlopeCR(fA.x, fuvA.x, fuvA.y, fA.w).toVar()
    If(vRel.w.greaterThan(0.002), () => {
      r.assign(mix(r, heightSlopeCR(fB.x, fuvB.x, fuvB.y, fB.w), vRel.w))
    })
    return r
  })()
  // the slope from the detail tiles where they are finer than the mesh's (cliffs keep their 1 m ledges and gullies
  // at hundreds of metres), morphed to the parent's detail as the vertices morph, so a split never pops
  const vD = varying(tileD, 'vTerrainD')
  const vE = varying(tileE, 'vTerrainE')
  const fuvD = fRel.sub(vD.yz).div(vD.w), fuvE = fRel.sub(vE.yz).div(vE.w)
  // The detail fades out where its samples come closer than about two pixels (they would alias into stripes),
  // and on faces steeper than 45-60 degrees: a height field cannot hold a cliff, its samples alternate between
  // the top and the foot, and the walls' own meshes draw the cliffs.
  const footprint = length(fwidth(fRel)).max(1e-4)
  const coarse = vec2(s.y, s.z)
  const steep = smoothstep(1.0, 1.73, length(coarse))
  const detailW = smoothstep(1.2, 2.5, vD.w.div(footprint)).mul(float(1).sub(steep))
  const slope = Fn(() => {
    const g = coarse.toVar()
    If(vD.w.lessThan(fA.w.mul(0.75)).and(detailW.greaterThan(0.002)), () => {
      const d = heightSlopeCR(vD.x, fuvD.x, fuvD.y, vD.w).toVar()
      If(vRel.w.greaterThan(0.002), () => {
        d.assign(mix(d, heightSlopeCR(vE.x, fuvE.x, fuvE.y, vE.w), vRel.w))
      })
      g.assign(mix(coarse, d.yz, detailW))
    })
    return g
  })()
  const normalFlat = normalize(vec3(slope.x.negate(), 1, slope.y.negate()))
  const positionFlat = vec3(fRel.x.add(curveEye.x), s.x, fRel.y.add(curveEye.z))
  const lightAt = (t, uv) => bilinearLoad(lightArr, uv.add(0.5).div(SAMPLES), SAMPLES, int(t.x.add(0.5)))
  const light = mix(lightAt(fA, fuvA), lightAt(fB, fuvB), vRel.w)
  // the bent normal: east and north parts baked, up made whole; the stage's z is south
  const be = light.z.mul(2).sub(1), bn = light.w.mul(2).sub(1)
  const bent = normalize(vec3(be, max(float(1).sub(be.mul(be)).sub(bn.mul(bn)), 0.0001).sqrt(), bn.negate()))
  const normalWorld = curvedNormal(normalFlat, positionFlat)

  // the masks from the finest tiles in (the detail pair where there is one), morphed as the vertices are
  let tileMasks = null
  if (maskArr) {
    const maskAt = (t, uv, k) => {
      // uv in the tile's height samples; the mask's samples are every other one
      const p = uv.mul(0.5)
      const f = p.sub(floor(p))
      const i0 = clamp(floor(p), 0, MASK_SAMPLES - 1), i1 = clamp(floor(p).add(1), 0, MASK_SAMPLES - 1)
      const L = int(t.x.add(0.5))
      const at = (x, y) => unpack(textureLoad(maskArr, ivec2(int(x), int(y).add(k * MASK_SAMPLES))).depth(L).x)
      return mix(mix(at(i0.x, i0.y), at(i1.x, i0.y), f.x), mix(at(i0.x, i1.y), at(i1.x, i1.y), f.x), f.y)
    }
    // each set its own branch: the parent's tile is read only where the vertex has begun to morph
    tileMasks = { masks: {}, inside: float(1) }
    const allMaskSets = [...maskTiles.sets, ['dust', 'streak', 'drift', 'wearVarnish'], ['windEast', 'windNorth', null, null]]
    allMaskSets.forEach((names, k) => {
      const v = Fn(() => {
        const r = maskAt(vD, fuvD, k).toVar()
        If(vRel.w.greaterThan(0.002), () => {
          r.assign(mix(r, maskAt(vE, fuvE, k), vRel.w))
        })
        return r
      })()
      names.forEach((name, c) => {
        if (name) tileMasks.masks[name] = v['xyzw'[c]]
      })
    })
  }
  const distanceNode = length(vec3(fRel.x, s.x.sub(curveEye.y), fRel.y))

  const ctx = {
    positionWorld: positionFlat, // the flat frame (x east, y up, z south): masks and textures read it in metres
    normalWorld,
    normalFlat,
    slope: normalFlat.y.acos(),
    height: s.x,
    masks: masks?.nodes(positionFlat, tileMasks) ?? tileMasks?.masks ?? {},
    uvMetres: positionFlat.xz,
    ao: light.y,
    skyVisibility: light.x,
    bentNormal: curvedNormal(bent, positionFlat),
    distance: distanceNode,
  }

  let mat = material ? material(ctx) : null
  if (!mat || !mat.isMaterial) {
    const nodes = mat ?? plainGround(ctx)
    mat = new MeshStandardNodeMaterial()
    for (const [name, node] of Object.entries(nodes)) mat[name] = node
  }
  mat.positionNode = curved(flatWorld)
  if (!mat.normalNode) mat.normalNode = transformNormalToView(normalWorld)
  if (!mat.aoNode) mat.aoNode = light.x.mul(light.y)
  if (cutoutMask?.length) applyTerrainCutoutNode(mat, cutoutMask, positionFlat.xz)

  const mesh = new Mesh(geometry, mat)
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.name = 'tatooine-ground'

  // ---- each frame
  const frustum = new Frustum()
  const pv = new Matrix4()
  const sphere = new Sphere()
  const corner = [0, 0, 0], cp = [0, 0, 0]
  const pts = []
  for (let q = 0; q < 9; q++) pts.push(new Vector3())
  const eyeArr = [0, 0, 0]
  const nodes = []
  const stats = { nodes: 0, triangles: 0, tiles: 0, layers: 0, uploads: 0, waiting: 0 }

  // the tile of data level q holding node (n, i, j)
  const tileOfNode = (q, n, i, j) => (q >= n ? [q, i << (q - n), j << (q - n)] : [q, i >> (n - q), j >> (n - q)])
  const dl = (n) => Math.max(0, dataLevelOf(n, cells))
  const resolveNode = (q, n, i, j) => {
    const [d, ti, tj] = tileOfNode(Math.max(0, q), n, i, j)
    return store.resolve(d, ti, tj)
  }

  function bounds(n, i, j) {
    const r = resolveNode(dl(n), n, i, j)
    const t = r && store.get(r.d, r.i, r.j)
    return t ? [t.lo - 1, t.hi + 1] : [-1000, 9000]
  }

  function canSplit(n, i, j) {
    const q = dl(n + 1)
    let ok = true
    for (const qq of [q, q - 1]) {
      if (qq < 0) continue
      const [d, ti, tj] = tileOfNode(qq, n, i, j)
      if (!store.ready(d, ti, tj)) {
        store.want(d, ti, tj, n * -1e3)
        ok = false
      }
    }
    return ok
  }

  function visible(node) {
    let m = 0
    for (const x of [node.x0, node.x0 + node.size]) {
      for (const z of [node.z0, node.z0 + node.size]) {
        for (const y of [node.lo, node.hi]) {
          corner[0] = x; corner[1] = y; corner[2] = z
          curvePoint(corner, eyeArr, PLANET_R, cp)
          pts[m++].set(cp[0], cp[1], cp[2])
        }
      }
    }
    corner[0] = node.x0 + node.size / 2; corner[1] = node.hi; corner[2] = node.z0 + node.size / 2
    curvePoint(corner, eyeArr, PLANET_R, cp)
    pts[8].set(cp[0], cp[1], cp[2])
    sphere.setFromPoints(pts)
    return frustum.intersectsSphere(sphere)
  }

  function update(camera) {
    frame++
    if (!inited) {
      renderer.initTexture(heightArr)
      renderer.initTexture(lightArr)
      if (maskArr) renderer.initTexture(maskArr)
      inited = true
    }
    camera.updateMatrixWorld()
    setCurveEye(camera.position)
    eyeArr[0] = camera.position.x; eyeArr[1] = camera.position.y; eyeArr[2] = camera.position.z
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(pv, camera.coordinateSystem)

    if (!store.ready(0, 0, 0)) store.want(0, 0, 0, -1e9)
    selectNodes({ eye: eyeArr, finest: Q.finest, bounds, canSplit, radius: Math.PI * PLANET_R, visible, out: nodes })

    ensureCapacity(nodes.length)
    let count = 0, uploads = 0, waiting = 0, detail = 0
    const ex = eyeArr[0], ez = eyeArr[2]
    for (const node of nodes) {
      const ra = resolveNode(dl(node.n), node.n, node.i, node.j)
      const rb = resolveNode(dl(node.n) - 1, node.n, node.i, node.j) ?? ra
      if (!ra) continue
      const ta = store.get(ra.d, ra.i, ra.j), tb = store.get(rb.d, rb.i, rb.j)
      if (!ta || !tb) {
        store.want(ra.d, ra.i, ra.j, node.dist)
        store.want(rb.d, rb.i, rb.j, node.dist)
        waiting++
        continue
      }
      const la = layerFor(ta, uploads < Q.uploads)
      if (la === -2) uploads++
      const lb = layerFor(tb, uploads < Q.uploads)
      if (lb === -2) uploads++
      const A = layerOf.get(tileKey(ta.d, ta.i, ta.j)), B = layerOf.get(tileKey(tb.d, tb.i, tb.j))
      if (A === undefined || B === undefined) {
        waiting++
        continue
      }
      lastUsed[A] = lastUsed[B] = frame
      // the detail pair, where the land has finer tiles than the mesh's (else A and B again: the shader skips it)
      let D = A, td = ta, E = B, te = tb
      if (Q.detail) {
        const rd = resolveNode(node.n, node.n, node.i, node.j)
        const re = resolveNode(node.n - 1, node.n, node.i, node.j)
        if (rd && re && rd.d > ra.d && store.land(rd.d, rd.i, rd.j)) {
          const gd = store.get(rd.d, rd.i, rd.j), ge = store.get(re.d, re.i, re.j)
          if (!gd || !ge) {
            store.want(rd.d, rd.i, rd.j, node.dist + 5000)
            store.want(re.d, re.i, re.j, node.dist + 5000)
          } else {
            if (layerFor(gd, uploads < Q.uploads) === -2) uploads++
            if (layerFor(ge, uploads < Q.uploads) === -2) uploads++
            const ld = layerOf.get(tileKey(gd.d, gd.i, gd.j)), le = layerOf.get(tileKey(ge.d, ge.i, ge.j))
            if (ld !== undefined && le !== undefined) {
              D = ld; td = gd; E = le; te = ge
              lastUsed[ld] = lastUsed[le] = frame
              detail++
            }
          }
        }
      }
      const o = count * 4
      iNode.array[o] = node.x0 - ex
      iNode.array[o + 1] = node.z0 - ez
      iNode.array[o + 2] = node.size
      iNode.array[o + 3] = Math.max(v003 ? tileSkirtDepth(node.size) : 2, (node.size / cells) * 2)
      if (v003) for (const tile of [ta, tb]) if (tile.center) v003.layerOf(tile.center.key)
      iA.array[o] = A
      iA.array[o + 1] = ta.rect.x0 - ex
      iA.array[o + 2] = ta.rect.z0 - ez
      iA.array[o + 3] = ta.rect.step
      iB.array[o] = B
      iB.array[o + 1] = tb.rect.x0 - ex
      iB.array[o + 2] = tb.rect.z0 - ez
      iB.array[o + 3] = tb.rect.step
      iD.array[o] = D
      iD.array[o + 1] = td.rect.x0 - ex
      iD.array[o + 2] = td.rect.z0 - ez
      iD.array[o + 3] = td.rect.step
      iE.array[o] = E
      iE.array[o + 1] = te.rect.x0 - ex
      iE.array[o + 2] = te.rect.z0 - ez
      iE.array[o + 3] = te.rect.step
      count++
    }
    for (const a of [iNode, iA, iB, iD, iE]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, count * 4)
      a.needsUpdate = true
    }
    geometry.instanceCount = count
    store.trim(LAYERS)
    store.pump()
    stats.nodes = count
    stats.triangles = count * (cells * cells * 2 + cells * 8)
    stats.tiles = store.size
    stats.layers = layerOf.size
    stats.uploads = uploads
    if (v003) {
      stats.uploads += v003.uploadFrame(Math.max(0, 12 - uploads))
      stats.v003 = v003.stats
    }
    stats.waiting = waiting
    stats.detail = detail
    stats.loading = store.loading.size
  }

  // the tile's layer: -2 when uploaded now, -1 when it must wait a frame
  function layerFor(tile, mayUpload) {
    const key = tileKey(tile.d, tile.i, tile.j)
    const have = layerOf.get(key)
    if (have !== undefined) return have
    if (!mayUpload) return -1
    return upload(tile, key) >= 0 ? -2 : -1
  }

  const heightAt = (x, z) => heightFrom(store.heights, x, z)
  const normalAt = (x, z) => normalFrom(store.heights, x, z)

  function dispose() {
    geometry.dispose()
    mat.dispose()
    heightArr.dispose()
    lightArr.dispose()
    openTex.dispose()
    maskArr?.dispose()
    noMasks?.dispose()
  }

  return { mesh, update, heightAt, normalAt, ctx, stats, dispose, material: mat }
}
