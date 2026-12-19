// Camera-relative rendering: the world is drawn about an origin snapped near
// the camera, so world positions in a shader stay small (metre-exact 30 km
// out and past it). Everything the world draws hangs under one root group;
// the frame is drawn with the root and the camera both moved by -origin, then
// put back, so every lane's logic reads the stage frame as it is. A shader
// that wants the stage frame adds ORIGIN to positionWorld.

import * as THREE from 'three'
import { uniform } from 'three/tsl'

/** The origin moves in steps of this many metres (a power of two: exact in a float). */
export const ORIGIN_CELL = 1024

/** The origin the frame is drawn about, stage frame; positionWorld + ORIGIN is the stage position. */
export const ORIGIN = uniform(new THREE.Vector3())

/** The snapped origin for a camera position. Pure. */
export const originFor = (p, cell = ORIGIN_CELL) => p.map((v) => Math.round(v / cell) * cell)

/**
 * Draw with the world rebased: root and camera moved by -origin around draw(), then put back.
 * Returns true when the origin moved this frame (a temporal history may want resetting).
 */
export function drawRebased(root, camera, draw) {
  const o = originFor([camera.position.x, camera.position.y, camera.position.z])
  const moved = o[0] !== ORIGIN.value.x || o[1] !== ORIGIN.value.y || o[2] !== ORIGIN.value.z
  ORIGIN.value.set(o[0], o[1], o[2])
  root.position.set(-o[0], -o[1], -o[2])
  camera.position.sub(ORIGIN.value)
  root.updateMatrixWorld(true)
  camera.updateMatrixWorld(true)
  try {
    draw()
  } finally {
    camera.position.add(ORIGIN.value)
    root.position.set(0, 0, 0)
    root.updateMatrixWorld(true)
    camera.updateMatrixWorld(true)
  }
  return moved
}
