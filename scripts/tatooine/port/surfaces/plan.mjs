// The surface sets as the site's real-time Tatooine reads them: which files
// each set becomes, at which sizes, encoded how. Pure; convert.mjs runs it.
//
// A set (textures/tatooine/<set>/ on the bucket: colour, normal, ARM, height)
// becomes three KTX2 files a size:
//   colorh  colour in RGB (sRGB) with the height in alpha (linear), UASTC
//   normal  the tangent-space normal, OpenGL's +Y, UASTC
//   arm     occlusion, roughness, metalness, ETC1S (Basis-LZ)
// so the ground reads a layer through three samplers, not four.

export const SIZES = Object.freeze({ '4k': 4096, '2k': 2048, '1k': 1024 })

// The size each quality loads (the brief: 4K on Ultra and High, 2K Mid, 1K Low).
export const QUALITY_SIZE = Object.freeze({ ultra: '4k', high: '4k', mid: '2k', low: '1k' })

export const MAPS = Object.freeze(['colorh', 'normal', 'arm'])

// What the land wears and what the town is built of (the bucket's 19 sets).
export const LAND_SETS = Object.freeze([
  'sand', 'lag', 'ripples', 'pavement', 'gravel', 'rubble', 'hardpan', 'outcrop',
  'mudstone', 'bedded', 'sandstone', 'softrock', 'badlands', 'saltcrust', 'saltmargin',
])
export const TOWN_SETS = Object.freeze(['adobe', 'stucco', 'paintedmetal', 'baremetal'])
export const ALL_SETS = Object.freeze([...LAND_SETS, ...TOWN_SETS])

/** A set's web file for a map at a size: `sand/colorh.4k.ktx2`. */
export const webFile = (set, map, size) => `${set}/${map}.${size}.ktx2`

/** The bucket's 4K source of a set's map (index.json's names). */
export const sourceFile = (set, map) => `${set}/${map}.webp`

/**
 * The arguments to `ktx create` for one map: the input PNG already at its
 * size and channel layout. Colour and normal take UASTC with a light RDO and
 * Zstandard (UASTC goes to ASTC 4x4 or BC7 on the GPU, the finest the
 * transcoder has); ARM takes ETC1S, which is a twelfth the size and loses
 * nothing roughness or occlusion would show.
 */
export function ktxArgs(map, input, output, { threads = 0 } = {}) {
  const t = threads ? ['--threads', String(threads)] : []
  const mips = ['--generate-mipmap', '--mipmap-filter', 'lanczos4', '--mipmap-wrap', 'wrap']
  if (map === 'colorh')
    return ['create', '--format', 'R8G8B8A8_SRGB', '--assign-tf', 'srgb', ...mips, '--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', '1.25', '--zstd', '18', ...t, input, output]
  if (map === 'normal')
    return ['create', '--format', 'R8G8B8_UNORM', '--assign-tf', 'linear', ...mips, '--normalize', '--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', '0.75', '--zstd', '18', ...t, input, output]
  if (map === 'arm')
    return ['create', '--format', 'R8G8B8_UNORM', '--assign-tf', 'linear', ...mips, '--encode', 'basis-lz', '--clevel', '4', '--qlevel', '230', ...t, input, output]
  throw new Error(`unknown map ${map}`)
}

/** sRGB 0..255 to linear 0..1. */
export const linear = (v) => {
  const c = v / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

/**
 * What the shader needs to know of a set, measured from its pixels (RGBA8,
 * colour sRGB): the mean linear colour (the binding divides the scan by it, so
 * the palette holds), its mean luminance, the mean occlusion and roughness from
 * ARM, and the height's mean and spread (the height blend's offset and scale).
 */
export function measure(colour, arm, height, step = 61) {
  let r = 0, g = 0, b = 0, n = 0
  for (let k = 0; k < colour.length; k += 4 * step) {
    r += linear(colour[k])
    g += linear(colour[k + 1])
    b += linear(colour[k + 2])
    n++
  }
  const mean = [r / n, g / n, b / n]
  let ao = 0, ro = 0, me = 0, m = 0
  for (let k = 0; k < arm.length; k += 4 * step) {
    ao += arm[k] / 255
    ro += arm[k + 1] / 255
    me += arm[k + 2] / 255
    m++
  }
  let hs = 0, hq = 0, q = 0
  for (let k = 0; k < height.length; k += 4 * step) {
    const h = height[k] / 255
    hs += h
    hq += h * h
    q++
  }
  const hMean = hs / q
  const round = (x) => Math.round(x * 1e4) / 1e4
  return {
    meanLinear: mean.map(round),
    meanLum: round(0.2126 * mean[0] + 0.7152 * mean[1] + 0.0722 * mean[2]),
    ao: round(ao / m),
    roughness: round(ro / m),
    metalness: round(me / m),
    height: { mean: round(hMean), sd: round(Math.sqrt(Math.max(0, hq / q - hMean * hMean))) },
  }
}
