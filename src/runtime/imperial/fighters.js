import * as T from 'three'
import { imperialHull } from '../../lib/three/imperial'
import { loadGltf } from '../../lib/three/gltf'
import { berthsOf, fitFighter, mountOf } from './berths'

// The racked fighters are the site's own TIE fighter model (public/models/imperial/, named only by
// src/lib/three/imperial.js, whose cut the shared loader lightens by the detail level), at its true
// size on the ruler (./berths.js), one instanced draw a part of the file for all eight berths. Until
// 2026-12-17 they were built here from primitives and a painted canvas (audit W3).
export async function fighters(scene, { load = loadGltf, renderer = null } = {}) {
  const berths = berthsOf()
  const { url, nose } = imperialHull('tie', 'near')
  let got = null
  try { got = await load(url, { renderer }) } catch { got = null }
  // (a file that never comes leaves the racks empty: no stand-in is drawn in its place)
  if (!got?.scene) return { berths, fleet: [], dispose() {} }
  const root = got.scene
  root.updateMatrixWorld(true)
  const box = new T.Box3().setFromObject(root, true)
  const fit = fitFighter({ min: box.min.toArray(), max: box.max.toArray() })
  const turn = new T.Matrix4().makeRotationY(nose)
  const mounts = berths.map((b) => new T.Matrix4().fromArray(mountOf(b, fit)).multiply(turn))
  const fleet = []
  const matrix = new T.Matrix4()
  root.traverseVisible((part) => {
    if (!part.isMesh) return
    // The loader's geometry and materials are shared with every other user of the file: only the
    // instance holders are this room's.
    const mesh = new T.InstancedMesh(part.geometry, part.material, mounts.length)
    mesh.name = 'hangar-fighter'
    mounts.forEach((mount, i) => mesh.setMatrixAt(i, matrix.multiplyMatrices(mount, part.matrixWorld)))
    mesh.computeBoundingSphere()
    scene.add(mesh)
    fleet.push(mesh)
  })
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
