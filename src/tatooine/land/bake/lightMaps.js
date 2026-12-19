// Houdini's light maps (#3001, 7785197438), packed for the game on its class
// grid: light.bin's four bytes a texel (sky visibility, occlusion at 2 m and
// at 50 m, 255) and horizon.bin's eight (horizon.js's bytes, h0 north then
// clockwise). The patch's fields have row 0 at the south edge (houdini.mjs);
// the class grid runs east and south from the north-west corner, a texel
// every `step` samples. Pure.
import { horizonByte } from '../horizon.js'

/** { light, horizon }: Uint8Arrays on an m×m class grid, or null where the patch has none of that map. */
export function packLight({ n, masks }, m, step) {
  if ((m - 1) * step !== n - 1) throw new Error(`a class grid of ${m} every ${step} samples does not span the patch's ${n}`)
  const at = (i, j) => (n - 1 - step * j) * n + step * i
  const has = ['skyVisibility', 'ao2', 'ao50'].some((k) => masks[k])
  const light = has ? new Uint8Array(m * m * 4) : null
  const horizon = masks.horizon ? new Uint8Array(m * m * 8) : null
  for (let j = 0; j < m; j++) {
    for (let i = 0; i < m; i++) {
      const k = at(i, j), t = j * m + i
      if (light) {
        light[t * 4] = Math.round(255 * (masks.skyVisibility?.[k] ?? 1))
        light[t * 4 + 1] = Math.round(255 * (masks.ao2?.[k] ?? 1))
        light[t * 4 + 2] = Math.round(255 * (masks.ao50?.[k] ?? 1))
        light[t * 4 + 3] = 255
      }
      if (horizon) for (let d = 0; d < 8; d++) horizon[t * 8 + d] = horizonByte(masks.horizon[d][k])
    }
  }
  return { light, horizon }
}
