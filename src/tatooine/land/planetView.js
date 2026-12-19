import { PLANET_R } from './chart.js'
import { GRID, RHO } from './tiles.js'

export function fitPlanetCamera(camera, shot) {
  const height = Math.max(0, camera.position.y)
  const horizon = Math.sqrt(height * (height + 2 * PLANET_R))
  const far = Math.max(300000, shot?.far ?? 0, horizon + 250000)
  const near = shot?.near ?? Math.max(0.1, (height - 9000) / 1000)
  if (camera.near === near && camera.far === far) return
  camera.near = near
  camera.far = far
  camera.updateProjectionMatrix()
}

export function primeDepth(height, finest) {
  if (!(height > 9000)) return finest
  const node = Math.ceil(Math.log2(GRID * RHO / (height - 9000)))
  return Math.min(finest, Math.max(0, node - 3))
}
