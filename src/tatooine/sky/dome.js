// Houdini's sky dome (sky/v003's dome.exr, exported by web-port as dome.f16:
// RGBA half, row 0 the zenith, column 0 north, azimuth clockwise, cd/m2)
// turned into three's equirectangular layout (equirectUV: u from atan2(z, x),
// v from the elevation, v 0 the nadir), so one texture is the background and
// the environment. Pure.

/** A half float's value. */
export function halfToFloat(h) {
  const s = h & 0x8000 ? -1 : 1
  const e = (h >> 10) & 0x1f
  const f = h & 0x3ff
  if (e === 0) return s * 2 ** -14 * (f / 1024)
  if (e === 31) return f ? NaN : s * Infinity
  return s * 2 ** (e - 15) * (1 + f / 1024)
}

/** The world direction (x east, y up, z = -north) of three's equirect uv. */
export function equirectDirection(u, v) {
  const theta = (u - 0.5) * 2 * Math.PI, phi = (v - 0.5) * Math.PI
  return [Math.cos(phi) * Math.cos(theta), Math.sin(phi), Math.cos(phi) * Math.sin(theta)]
}

/** Houdini's dome pixel (fractional column, row) looking along a world direction, the dome turned clockwise by `turn` radians. */
export function domePixel(d, w, h, turn = 0) {
  const el = Math.asin(Math.max(-1, Math.min(1, d[1])))
  const az = (Math.atan2(d[0], -d[2]) - turn + 4 * Math.PI) % (2 * Math.PI)
  return [(az / (2 * Math.PI)) * w - 0.5, ((Math.PI / 2 - el) / Math.PI) * h - 0.5]
}

/** The direction to read a setting's sky along for a world direction, the setting turned clockwise from north by `turn` (radians). */
export function turnDirection(d, turn) {
  const c = Math.cos(turn), s = Math.sin(turn)
  return [d[0] * c + d[2] * s, d[1], d[2] * c - d[0] * s]
}

/** A dome's halves as floats, to repack again and again. */
export const decodeDome = (half) => Float32Array.from(half, halfToFloat)

/**
 * The dome as three's equirect, Float32 RGBA of outW x outH: a bilinear read of Houdini's
 * pixels, wrapping in azimuth, turned clockwise from north by `turn` (radians: the setting's
 * suns brought round to where they stand), scaled by `scale` and added into `out`.
 * @param {Uint16Array|Float32Array} half the dome's RGBA, halves or decodeDome's floats
 */
export function repackDome(half, w, h, outW = w, outH = h, scale = 1, turn = 0, out = new Float32Array(outW * outH * 4)) {
  const src = half instanceof Float32Array ? half : decodeDome(half)
  for (let j = 0; j < outH; j++) {
    for (let i = 0; i < outW; i++) {
      const [x, y] = domePixel(equirectDirection((i + 0.5) / outW, (j + 0.5) / outH), w, h, turn)
      const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0
      const o = (j * outW + i) * 4
      for (let c = 0; c < 3; c++) {
        const at = (a, b) => src[(Math.min(h - 1, Math.max(0, b)) * w + (((a % w) + w) % w)) * 4 + c]
        const top = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx
        const bottom = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx
        out[o + c] += (top * (1 - fy) + bottom * fy) * scale
      }
      out[o + 3] = 1
    }
  }
  return out
}

/**
 * Radiance from real spherical harmonics (sky.json's sh9: order 00, 1-1, 10, 11, 2-2, 2-1, 20, 21, 22
 * in y, z, x of the graphics basis, with x east, y up, z = -north), for a sky without its dome.
 */
export function sh9Radiance(sh, d) {
  const [x, y, z] = d
  const b = [0.282095, 0.488603 * y, 0.488603 * z, 0.488603 * x, 1.092548 * x * y, 1.092548 * y * z, 0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y)]
  return [0, 1, 2].map((c) => Math.max(0, sh.reduce((s, k, i) => s + k[c] * b[i], 0)))
}

/** A sky from its harmonics as three's equirect, turned and scaled as repackDome's, added into `out`. */
export function harmonicsDome(sh, outW, outH, scale = 1, turn = 0, out = new Float32Array(outW * outH * 4)) {
  for (let j = 0; j < outH; j++) {
    for (let i = 0; i < outW; i++) {
      const l = sh9Radiance(sh, turnDirection(equirectDirection((i + 0.5) / outW, (j + 0.5) / outH), turn))
      const o = (j * outW + i) * 4
      for (let c = 0; c < 3; c++) out[o + c] += l[c] * scale
      out[o + 3] = 1
    }
  }
  return out
}

/**
 * Fill a dome's holes in place: texels above the horizon that came out black or not finite
 * (the export's halves overflowing round a sun) take the line between the nearest good
 * texels either side in their row, wrapping round. A stopgap until the export carries a scale.
 * @param {Float32Array} data RGBA floats, Houdini's layout
 */
export function fillHoles(data, w, h) {
  const bad = (k) => !(Number.isFinite(data[k]) && Number.isFinite(data[k + 1]) && Number.isFinite(data[k + 2])) || data[k] + data[k + 1] + data[k + 2] <= 0
  let filled = 0
  for (let j = 0; j < h / 2; j++) {
    const row = j * w
    const good = []
    for (let i = 0; i < w; i++) if (!bad((row + i) * 4)) good.push(i)
    if (good.length === w || good.length === 0) continue
    for (let i = 0; i < w; i++) {
      const k = (row + i) * 4
      if (!bad(k)) continue
      let a = i, b = i
      while (bad((row + ((a + w) % w)) * 4)) a--
      while (bad((row + (b % w)) * 4)) b++
      const t = (i - a) / (b - a)
      const ka = (row + ((a + w) % w)) * 4, kb = (row + (b % w)) * 4
      for (let c = 0; c < 3; c++) data[k + c] = data[ka + c] * (1 - t) + data[kb + c] * t
      filled++
    }
  }
  return filled
}
