// Slice 1's test land, until the bake (slice 2) replaces it: a broad
// hardpan with low mounds and an earth berm at the landing, linear dunes
// past 5 km and mesas to the north-east past 6 km. Not the world's final
// shape; it is here to prove the ground's drawing at every distance. Pure.

import { fbm, smooth } from './noise.js'

const LEE = Math.tan((32 * Math.PI) / 180) // the slip face's angle of repose

/** One dune wave across phase t in [0, 1): up the back, down a lee of share `lee`. */
export function duneWave(t, lee) {
  const a = 1 - lee
  return t < a ? 0.5 - 0.5 * Math.cos((Math.PI * t) / a) : 0.5 + 0.5 * Math.cos((Math.PI * (t - a)) / lee)
}

/** The lee share that puts a cosine slip face of height h on spacing s at the angle of repose. */
export const leeShare = (h, s) => (Math.PI * h) / (2 * s * LEE)

const n3 = [0, 0, 0]

/** The test land's height in metres at (x, z). */
export function testHeight(x, z, seed) {
  const r = Math.hypot(x, z)
  let h = fbm(x, z, seed, 3000, 6, 4, 0.45, 0, n3)[0] + 6
  h += 1.6 * fbm(x, z, seed + 7, 420, 1, 3, 0.5, 0, n3)[0]
  // the berm: a low earth bank crossing the landing (A New Hope's sunset)
  const bx = x - 40 * Math.sin(z / 260)
  h += 1.4 * Math.exp(-((bx - 120) ** 2) / 50) * smooth(900, 400, Math.abs(z))
  // linear dunes, sinuous, from 5 km out
  const sand = smooth(5000, 7000, r)
  if (sand > 0) {
    const spacing = 1200, height = 38 * sand
    const bend = 180 * fbm(x, z, seed + 11, 2600, 1, 2, 0.5, 0, n3)[0]
    const t = (x + bend) / spacing
    h += height * duneWave(t - Math.floor(t), Math.min(0.4, leeShare(38, spacing)))
  }
  // mesas to the north-east: flat caps on soft slopes
  const mesa = smooth(6000, 8000, x + z) * smooth(0.15, 0.3, fbm(x, z, seed + 23, 1800, 1, 3, 0.5, 0, n3)[0])
  if (mesa > 0) h += 90 * smooth(0, 1, mesa * 1.6)
  return h
}
