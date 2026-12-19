// The walker's collision shapes for web/models/<version>: hull planes in each
// model's own frame (src/tatooine/models/collide.js pushes against them),
// written into index.json as `collider: { hulls: [[[nx, ny, nz, d], ...], ...] }`.
//
//   node scripts/tatooine/port/models/colliders.mjs [--version v001]
//
// Where they come from:
//   - a film model or stone with physics/collision/<current>/<name>/collision.glb: its primary proxy
//     (a hull, the convex parts of a concave model, or a box), each mesh one hull;
//   - a wall kit piece or a stone without one: the hull of its own vertices;
//   - the town's houses (merged in blocks): each house its own box, in the stage frame, on the block
//     (`colliders: [planes...]`, world planes, no instance transform);
//   - nothing for what a walker steps over (under 0.35 m) or walks under or through (arches, the
//     docking bay's ring, stalls, the courtyard, shrubs): left out.

import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js'
import { Vector3 } from 'three'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { boxPlanes, planesToWorld } from '../../../../src/tatooine/models/collide.js'
import { composeInto, decompose } from '../../../../src/tatooine/models/pack.js'

const SHARED = resolve(process.env.TAT_SHARED ?? join(homedir(), 'tatooine-master'))
const WORK = join(SHARED, 'web', '_work', 'models')
const args = Object.fromEntries(process.argv.slice(2).map((a, i, all) => (a.startsWith('--') ? [a.slice(2), all[i + 1]] : null)).filter(Boolean))
const OUT = join(SHARED, 'web', 'models', args.version ?? 'v001')
const STEP = 0.35
const WALK_THROUGH = /eisleyarch|dockingbay|stall|courtyard|plants|shrub|bay_\d+|people|figure|footings/
const safe = (key) => key.replace(/[^A-Za-z0-9_.-]+/g, '__')
const typed = (T, b) => new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))

/** The planes of the convex hull of points (Float32Array xyz), merged where faces share a plane. */
export function hullPlanes(pos, maxPoints = 20000) {
  const n = pos.length / 3
  const stride = Math.max(1, Math.floor(n / maxPoints))
  const pts = []
  for (let i = 0; i < n; i += stride) pts.push(new Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]))
  const hull = new ConvexHull().setFromPoints(pts)
  const planes = []
  for (const f of hull.faces) {
    const { normal, constant } = f
    if (planes.some((p) => p[0] * normal.x + p[1] * normal.y + p[2] * normal.z > 0.999 && Math.abs(p[3] - constant) < 0.01)) continue
    planes.push([+normal.x.toFixed(5), +normal.y.toFixed(5), +normal.z.toFixed(5), +constant.toFixed(4)])
  }
  // three's ConvexHull keeps n·p = constant on the face: inside is n·p - constant <= 0
  return planes.map(([x, y, z, c]) => [x, y, z, -c])
}

function geoPositions(key) {
  const f = join(WORK, 'geo', safe(key), 'pos.f32')
  return existsSync(f) ? typed(Float32Array, readFileSync(f)) : null
}

async function physicsHulls(io, name) {
  const cur = JSON.parse(readFileSync(join(SHARED, 'physics', 'collision', 'current.json'), 'utf8'))
  const f = join(SHARED, 'physics', 'collision', cur.path ?? cur.version, name, 'collision.glb')
  if (!existsSync(f)) return null
  const doc = await io.read(f)
  const hulls = []
  for (const node of doc.getRoot().listNodes()) {
    if (!node.getMesh() || !node.getExtras()?.primary) continue
    const m = node.getWorldMatrix()
    for (const prim of node.getMesh().listPrimitives()) {
      const a = prim.getAttribute('POSITION')
      const pos = new Float32Array(a.getCount() * 3)
      const v = [0, 0, 0]
      for (let i = 0; i < a.getCount(); i++) {
        a.getElement(i, v)
        pos[i * 3] = m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12]
        pos[i * 3 + 1] = m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13]
        pos[i * 3 + 2] = m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]
      }
      hulls.push(hullPlanes(pos))
    }
  }
  return hulls.length ? hulls : null
}

async function main() {
  await MeshoptDecoder.ready
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  const idxFile = join(OUT, 'index.json')
  const index = JSON.parse(readFileSync(idxFile, 'utf8'))
  const src = JSON.parse(readFileSync(join(WORK, 'sources.json'), 'utf8')).models
  let n = 0, planes = 0
  for (const [key, m] of Object.entries(index.models)) {
    delete m.collider
    delete m.colliders
    if (m.batch) {
      // each house its box, in the stage frame
      m.colliders = []
      for (const hk of m.houses) {
        const meta = join(WORK, 'geo', safe(hk), 'mesh.json')
        if (!existsSync(meta)) continue
        const { bounds: [lo, hi] } = JSON.parse(readFileSync(meta, 'utf8'))
        const raw = typed(Float32Array, readFileSync(join(WORK, src[hk].raw)))
        const e = composeInto(new Float32Array(16), 0, decompose(raw.subarray(0, 12)))
        const c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]
        const h = [(hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2]
        m.colliders.push(planesToWorld(boxPlanes(c, h), e).map((p) => p.map((v) => +v.toFixed(4))))
        planes += 6
      }
      n += m.colliders.length
      continue
    }
    const [lo, hi] = m.bounds
    if (hi[1] - lo[1] < STEP || WALK_THROUGH.test(key)) continue
    const name = key.startsWith('models/') ? key.split('/')[1] : null
    let hulls = name ? await physicsHulls(io, name) : null
    if (!hulls) {
      const pos = geoPositions(key)
      if (!pos) continue
      hulls = [hullPlanes(pos)]
    }
    m.collider = { hulls, source: hulls && name ? 'physics/collision' : 'hull of the mesh' }
    n += hulls.length
    planes += hulls.reduce((s, h) => s + h.length, 0)
  }
  writeFileSync(idxFile, JSON.stringify(index, null, 1))
  console.log(`${n} hulls, ${planes} planes into ${idxFile}`)
}

main()
