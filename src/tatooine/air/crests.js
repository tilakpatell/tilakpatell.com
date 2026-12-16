// Where sand blows off the dunes: a mask of brinks (the sharp crests and the
// tops of slip faces) made once from the land's own height function, with the
// ground's height packed beside it, so the plumes' shader knows where sand
// leaves the crest and where the ground is under it. Pure; no three.js.

/**
 * @param {(x: number, z: number) => number} height the land's height, metres
 * @param {number[]} origin [x, z] of the mask's corner (uv 0, 0); +x to the right, +z down
 * @param {number} size the square's side, metres
 * @param {number} res texels a side
 * @returns {{ data: Float32Array, res: number, origin: number[], size: number, minY: number, maxY: number }}
 *   data: RGBA per texel: R brink share 0..1; G the lee slope's facing, as an angle over 2π;
 *   B the ground's height, scaled from minY to maxY into 0..1; A the brink share blurred over
 *   about 7 texels (a plume fans out as it rises: its shader mixes R into A with height)
 */
export function crestMask(height, origin, size, res = 512) {
  const step = size / res
  const h = new Float32Array((res + 2) * (res + 2))
  const at = (i, j) => h[(j + 1) * (res + 2) + (i + 1)]
  let minY = Infinity
  let maxY = -Infinity
  for (let j = -1; j <= res; j++) {
    for (let i = -1; i <= res; i++) {
      const y = height(origin[0] + (i + 0.5) * step, origin[1] + (j + 0.5) * step)
      h[(j + 1) * (res + 2) + (i + 1)] = y
      minY = Math.min(minY, y)
      maxY = Math.max(maxY, y)
    }
  }
  const range = Math.max(1e-3, maxY - minY)
  const data = new Float32Array(res * res * 4)
  for (let j = 0; j < res; j++) {
    for (let i = 0; i < res; i++) {
      const gx = (at(i + 1, j) - at(i - 1, j)) / (2 * step)
      const gz = (at(i, j + 1) - at(i, j - 1)) / (2 * step)
      const slope = Math.hypot(gx, gz)
      // a brink is a ridge (the ground stands above nearly all its neighbours, two texels out)
      // that tops a steep lee drop
      let lower = 0
      let drop = 0
      for (const [di, dj] of [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, -2], [2, -2], [-2, 2]]) {
        const ni = Math.min(res, Math.max(-1, i + di))
        const nj = Math.min(res, Math.max(-1, j + dj))
        const d = at(i, j) - at(ni, nj)
        if (d > 0.05) lower++
        drop = Math.max(drop, d / (step * Math.hypot(ni - i, nj - j) || 1))
      }
      // (a straight ridge has its two neighbours along it level with it: six lower is a full ridge)
      const ridge = Math.min(1, Math.max(0, (lower - 4) / 2))
      const steep = Math.min(1, Math.max(0, (drop - 0.2) / 0.25)) // from ~11° to ~24°
      const k = (j * res + i) * 4
      data[k] = ridge * steep
      data[k + 1] = slope > 1e-6 ? (Math.atan2(-gz, -gx) / (2 * Math.PI) + 1) % 1 : 0
      data[k + 2] = (at(i, j) - minY) / range
    }
  }
  fanOut(data, res)
  return { data, res, origin, size, minY, maxY }
}

/** Fills A with the brink share blurred, a box of 7 texels each way, twice (near a Gaussian): a plume's fanned-out source. */
function fanOut(data, res) {
  let src = new Float32Array(res * res)
  for (let i = 0; i < res * res; i++) src[i] = data[i * 4]
  const blur = (a, dx, dy) => {
    const out = new Float32Array(res * res)
    const r = 3
    for (let j = 0; j < res; j++) {
      for (let i = 0; i < res; i++) {
        let sum = 0
        for (let k = -r; k <= r; k++) {
          const x = Math.min(res - 1, Math.max(0, i + k * dx))
          const y = Math.min(res - 1, Math.max(0, j + k * dy))
          sum += a[y * res + x]
        }
        out[j * res + i] = sum / (2 * r + 1)
      }
    }
    return out
  }
  for (let pass = 0; pass < 2; pass++) src = blur(blur(src, 1, 0), 0, 1)
  // scaled back up, so a fanned plume is not fainter than a thin one by the blur alone
  for (let i = 0; i < res * res; i++) data[i * 4 + 3] = Math.min(1, src[i] * 4)
}

/**
 * The same mask from a brink texture the land already made (the land lane's crests.bin: RG8,
 * R the brink share, G the slip face's downhill direction as a share of a turn), with the
 * ground's height filled in from its height function and the plume's fanned-out brink blurred here.
 * @param {ArrayLike<number>} rg the texture's bytes, two a texel, rows from uv v = 0
 * @param {number} res texels a side
 * @param {number[]} origin [x, z] of uv (0, 0)
 * @param {number} size the square's side, metres
 * @param {(x: number, z: number) => number} height the land's height
 * @param {number} [out] texels a side of the mask made (the texture is sampled down to it)
 */
export function crestMaskFromTexture(rg, res, origin, size, height, out = 1024) {
  const step = size / out
  const data = new Float32Array(out * out * 4)
  let minY = Infinity
  let maxY = -Infinity
  const ys = new Float32Array(out * out)
  for (let j = 0; j < out; j++) {
    for (let i = 0; i < out; i++) {
      // the brink share is the most of the texels this one covers, so a thin line is not lost in sampling down
      const i0 = Math.floor((i / out) * res)
      const i1 = Math.max(i0 + 1, Math.floor(((i + 1) / out) * res))
      const j0 = Math.floor((j / out) * res)
      const j1 = Math.max(j0 + 1, Math.floor(((j + 1) / out) * res))
      let brink = 0
      let facing = 0
      for (let b = j0; b < j1; b++) {
        for (let a = i0; a < i1; a++) {
          const r = rg[(b * res + a) * 2] / 255
          if (r > brink) {
            brink = r
            facing = rg[(b * res + a) * 2 + 1] / 255
          }
        }
      }
      const y = height(origin[0] + (i + 0.5) * step, origin[1] + (j + 0.5) * step)
      ys[j * out + i] = y
      minY = Math.min(minY, y)
      maxY = Math.max(maxY, y)
      const k = (j * out + i) * 4
      data[k] = brink
      data[k + 1] = facing
    }
  }
  const range = Math.max(1e-3, maxY - minY)
  for (let i = 0; i < out * out; i++) data[i * 4 + 2] = (ys[i] - minY) / range
  fanOut(data, out)
  return { data, res: out, origin, size, minY, maxY }
}
