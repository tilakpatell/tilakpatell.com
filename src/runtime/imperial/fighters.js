import * as T from 'three'
import { HULLS } from '../../data/hulls'
import { imperialHull } from '../../lib/three/imperial'
import { loadGltf } from '../../lib/three/gltf'
import { fitFighter, mountOf } from './berths'
import { buildHangarBerths } from './hangarCraft'

// The racked fighters are the site's own TIE models (public/models/imperial/, named only by
// src/lib/three/imperial.js, whose cut the shared loader lightens by the detail level), each fitted
// to its canon size on the ruler (./berths.js and src/data/hulls.js: TIE/ln 6.4m L × 6.4m W × 7.5m H,
// TIE Advanced x1 9.2m), grouped by kind into one instanced draw per part, casting real deck shadows.
export async function fighters(scene, { load = loadGltf, renderer = null, berths = buildHangarBerths() } = {}) {
  const byKind = new Map()
  for (const b of berths) {
    const kind = b.kind ?? 'tie'
    if (!byKind.has(kind)) byKind.set(kind, [])
    byKind.get(kind).push(b)
  }
  const fleet = []
  const matrix = new T.Matrix4()
  const loaded = await Promise.all([...byKind.entries()].map(async ([kind, list]) => {
    const info = imperialHull(kind, 'near') ?? imperialHull('tie', 'near')
    let got = null
    try { got = await load(info.url, { renderer }) } catch { got = null }
    return { kind, list, info, got }
  }))
  // Add instanced meshes strictly in berth-kind order so roomLight's monotonic traversal match is deterministic across browsers.
  for (const { kind, list, info, got } of loaded) {
    if (!got?.scene) continue
    const root = got.scene
    root.updateMatrixWorld(true)
    const box = new T.Box3().setFromObject(root, true)
    const metres = HULLS[kind]?.metres ?? HULLS.tie.metres
    const fit = fitFighter({ min: box.min.toArray(), max: box.max.toArray() }, metres)
    const turn = new T.Matrix4().makeRotationY(info.nose)
    const mounts = list.map((b) => new T.Matrix4().fromArray(mountOf(b, fit)).multiply(turn))
    root.traverseVisible((part) => {
      if (!part.isMesh) return
      const mesh = new T.InstancedMesh(part.geometry, part.material, mounts.length)
      mesh.name = kind === 'tieadvanced' ? 'hangar-fighter-advanced' : 'hangar-fighter'
      mesh.castShadow = true
      mesh.receiveShadow = true
      mounts.forEach((mount, i) => mesh.setMatrixAt(i, matrix.multiplyMatrices(mount, part.matrixWorld)))
      mesh.computeBoundingSphere()
      scene.add(mesh)
      fleet.push(mesh)
    })
  }
  return {
    berths,
    fleet,
    dispose() {
      for (const mesh of fleet) {
        mesh.removeFromParent()
        mesh.dispose()
      }
    },
  }
}
