import { execFile } from 'node:child_process'
import { access, copyFile, mkdir, mkdtemp, readFile, readdir, rename, rm, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, extname, join, relative, resolve } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)
const formats = new Set(['.png', '.jpg', '.jpeg', '.webp', '.hdr', '.exr'])
const ktx2Magic = Buffer.from([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a])
const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const jpegSOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf])

/** The desktop/fallback GPU formats used for exact mip allocation estimates. */
export const TEXTURE_TARGETS = Object.freeze({
  normal: Object.freeze({ codec: 'uastc', gpuFormat: 'BC7 / ASTC 4×4', blockBytes: 16, sourceTexelBytes: 4, transfer: 'linear' }),
  color: Object.freeze({ codec: 'uastc', gpuFormat: 'BC7 / ASTC 4×4', blockBytes: 16, sourceTexelBytes: 4, transfer: 'srgb' }),
  orm: Object.freeze({ codec: 'etc1s', gpuFormat: 'BC1 / ETC2 RGB', blockBytes: 8, sourceTexelBytes: 4, transfer: 'linear' }),
  hdr: Object.freeze({ codec: 'uastc-hdr', gpuFormat: 'BC6H', blockBytes: 16, sourceTexelBytes: 8, transfer: 'linear' }),
})

export function classifyTexture(file) {
  const extension = extname(file).toLowerCase()
  if (extension === '.hdr' || extension === '.exr') return 'hdr'
  const names = file.replaceAll('\\', '/').split('/').slice(-2).join('/')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase()
  if (/(?:^|[^a-z])(?:normal(?:dx|gl)?|normals?|nrm|nor|tangent[-_ ]normal|n)(?:[^a-z]|$)/.test(names)) return 'normal'
  if (/(?:^|[^a-z])(?:orm|arm|rma|occlusion|roughness|metalness|metallic|ao)(?:[^a-z]|$)/.test(names)) return 'orm'
  return 'color'
}

function jpegDimensions(buffer) {
  if (buffer.readUInt16BE(0) !== 0xffd8) return
  let cursor = 2
  while (cursor < buffer.length) {
    if (buffer[cursor++] !== 0xff) break
    while (buffer[cursor] === 0xff) cursor++
    const type = buffer[cursor++]
    if (type === 0xd9 || type === 0xda || cursor + 2 > buffer.length) break
    if (type === 0x01 || (type >= 0xd0 && type <= 0xd7)) continue
    const bytes = buffer.readUInt16BE(cursor)
    if (bytes < 2 || cursor + bytes > buffer.length) break
    if (jpegSOF.has(type) && bytes >= 7) {
      return { width: buffer.readUInt16BE(cursor + 5), height: buffer.readUInt16BE(cursor + 3) }
    }
    cursor += bytes
  }
}

function webpDimensions(buffer) {
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WEBP') return
  for (let i = 12; i + 8 <= buffer.length;) {
    const type = buffer.toString('ascii', i, i + 4)
    const bytes = buffer.readUInt32LE(i + 4)
    const first = i + 8
    if (first + bytes > buffer.length) return
    if (type === 'VP8X' && bytes >= 10) {
      return { width: 1 + buffer.readUIntLE(first + 4, 3), height: 1 + buffer.readUIntLE(first + 7, 3) }
    }
    if (type === 'VP8L' && bytes >= 5 && buffer[first] === 0x2f) {
      const packed = buffer.readUInt32LE(first + 1)
      return { width: (packed & 0x3fff) + 1, height: ((packed >>> 14) & 0x3fff) + 1 }
    }
    if (type === 'VP8 ' && bytes >= 10 && buffer.readUIntLE(first + 3, 3) === 0x2a019d) {
      return { width: buffer.readUInt16LE(first + 6) & 0x3fff, height: buffer.readUInt16LE(first + 8) & 0x3fff }
    }
    i = first + bytes + (bytes % 2)
  }
}

function exrDimensions(buffer) {
  if (buffer.readUInt32LE(0) !== 20000630) return
  for (let cursor = 8; cursor < buffer.length && buffer[cursor] !== 0;) {
    const nameEnd = buffer.indexOf(0, cursor)
    if (nameEnd < 0) return
    const name = buffer.toString('ascii', cursor, nameEnd)
    const typeEnd = buffer.indexOf(0, nameEnd + 1)
    if (typeEnd < 0 || typeEnd + 5 > buffer.length) return
    const length = buffer.readUInt32LE(typeEnd + 1)
    const start = typeEnd + 5
    if (start + length > buffer.length) return
    if (name === 'dataWindow' && length === 16) {
      return {
        width: 1 + buffer.readInt32LE(start + 8) - buffer.readInt32LE(start),
        height: 1 + buffer.readInt32LE(start + 12) - buffer.readInt32LE(start + 4),
      }
    }
    cursor = start + length
  }
}

function hdrDimensions(buffer) {
  const header = buffer.toString('ascii', 0, Math.min(buffer.length, 64 * 1024))
  if (!header.startsWith('#?RADIANCE') && !header.startsWith('#?RGBE')) return
  const size = /(?:^|\n)[+-]([XY])\s+(\d+)\s+[+-]([XY])\s+(\d+)\r?\n/.exec(header)
  if (!size || size[1] === size[3]) return
  return size[1] === 'X' ? { width: Number(size[2]), height: Number(size[4]) }
    : { width: Number(size[4]), height: Number(size[2]) }
}

export function imageDimensions(buffer, extension) {
  let dimensions
  if (buffer.length >= 8) {
    if (extension === '.png' && buffer.length >= 24 && buffer.subarray(0, 8).equals(pngMagic) && buffer.toString('ascii', 12, 16) === 'IHDR') {
      dimensions = { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
    } else if (extension === '.jpg' || extension === '.jpeg') dimensions = jpegDimensions(buffer)
    else if (extension === '.webp') dimensions = webpDimensions(buffer)
    else if (extension === '.hdr') dimensions = hdrDimensions(buffer)
    else if (extension === '.exr') dimensions = exrDimensions(buffer)
  }
  if (!dimensions || !Number.isSafeInteger(dimensions.width * dimensions.height * 8) || Math.min(dimensions.width, dimensions.height) < 1) {
    throw new Error(`Invalid or truncated ${extension} image header`)
  }
  return dimensions
}

export function textureMipBudget(width, height, kind) {
  if (!Object.hasOwn(TEXTURE_TARGETS, kind) || !Number.isSafeInteger(width * height * 8)
    || !Number.isInteger(width) || !Number.isInteger(height) || Math.min(width, height) < 1) {
    throw new RangeError('Invalid texture dimensions or format')
  }
  const target = TEXTURE_TARGETS[kind]
  let uncompressedBytes = 0
  let compressedBytes = 0
  let levels = 0
  for (;;) {
    uncompressedBytes += width * height * target.sourceTexelBytes
    compressedBytes += Math.ceil(width / 4) * Math.ceil(height / 4) * target.blockBytes
    levels++
    if (width === 1 && height === 1) break
    width = Math.max(1, Math.floor(width / 2))
    height = Math.max(1, Math.floor(height / 2))
  }
  return { levels, uncompressedBytes, compressedBytes, savingsBytes: uncompressedBytes - compressedBytes }
}

async function sourceFiles(directory) {
  const entry = await stat(directory)
  if (!entry.isDirectory()) return formats.has(extname(directory).toLowerCase()) ? [directory] : []
  const children = await readdir(directory, { withFileTypes: true })
  const all = await Promise.all(children.map(async (child) => {
    const path = join(directory, child.name)
    if (child.isDirectory()) return sourceFiles(path)
    return child.isFile() && formats.has(extname(path).toLowerCase()) ? [path] : []
  }))
  return all.flat()
}

async function availableCommand(explicit, command, fallback) {
  for (const candidate of [explicit || command, ...(explicit || !fallback ? [] : [fallback])]) {
    try {
      await run(candidate, ['--version'], { windowsHide: true, timeout: 5000 })
      return candidate
    } catch (error) {
      // Some installed builds use -version or exit nonzero on a version request.
      if (typeof error.code === 'number' && !error.killed) return candidate
    }
  }
  return null
}

async function encodeAsset(source, output, kind, tools) {
  if (kind === 'hdr' && !tools.basisu) throw new Error('HDR requires a Basis Universal encoder with -hdr support')
  if (kind !== 'hdr' && !tools.toktx && !tools.basisu) throw new Error('No toktx or basisu encoder available')
  await mkdir(dirname(output), { recursive: true })
  const staging = await mkdtemp(join(dirname(output), '.world-factory-'))
  try {
    let input = source
    const extension = extname(source).toLowerCase()
    if (extension === '.webp') {
      if (!tools.ffmpeg) throw new Error('WebP conversion requires ffmpeg')
      input = join(staging, 'source.png')
      await run(tools.ffmpeg, ['-v', 'error', '-i', source, '-frames:v', '1', input], { windowsHide: true })
    } else if (extension === '.jpeg' && tools.toktx && kind !== 'hdr') {
      // toktx's extension check accepts jpg.
      input = join(staging, 'source.jpg')
      await copyFile(source, input)
    }
    const encoded = join(staging, 'texture.ktx2')
    const { codec, transfer } = TEXTURE_TARGETS[kind]
    if (kind !== 'hdr' && tools.toktx) {
      const args = ['--t2', '--genmipmap', '--encode', codec, '--assign_oetf', transfer]
      if (kind === 'normal') args.push('--normal_mode')
      if (kind === 'orm') args.push('--target_type', 'RGB')
      await run(tools.toktx, [...args, encoded, input], { windowsHide: true })
    } else {
      const args = ['-ktx2', '-mipmap', '-file', input, '-output_file', encoded]
      if (kind === 'hdr') args.push('-hdr')
      else if (kind === 'orm') args.push('-linear', '-no_alpha')
      else if (kind === 'normal') args.push('-uastc', '-linear', '-normal_map')
      else args.push('-uastc')
      await run(tools.basisu, args, { windowsHide: true })
    }
    const data = await readFile(encoded)
    if (data.length < 80 || !data.subarray(0, 12).equals(ktx2Magic)) throw new Error('Encoder produced an invalid KTX2 file')
    await rename(encoded, output)
    return data.length
  } finally {
    await rm(staging, { recursive: true, force: true })
  }
}

const blankTotals = () => ({
  assets: 0, errors: 0, written: 0, sourceBytes: 0, outputBytes: 0,
  uncompressedBytes: 0, compressedBytes: 0, savingsBytes: 0,
})

/** Audit source images or write mipmapped KTX2 alongside them or into an output directory. */
export async function normalizeTextures(directory, { dryRun = true, outDir, toktx, basisu, ffmpeg, overwrite = false } = {}) {
  const source = resolve(directory)
  const sourceIsDirectory = (await stat(source)).isDirectory()
  const root = sourceIsDirectory ? source : dirname(source)
  const outputRoot = outDir ? resolve(outDir) : root
  const files = (await sourceFiles(source)).sort()
  const candidates = dryRun ? [] : await Promise.all([
    availableCommand(toktx, 'toktx', join(homedir(), 'tools', 'ktx', 'bin', 'toktx.exe')),
    availableCommand(basisu, 'basisu'),
    availableCommand(ffmpeg, 'ffmpeg'),
  ])
  const tools = { toktx: candidates[0], basisu: candidates[1], ffmpeg: candidates[2] }
  const assets = []
  const totals = blankTotals()
  const targets = new Map()

  for (const file of files) {
    const path = relative(root, file)
    const extension = extname(file).toLowerCase()
    const output = join(outputRoot, `${path.slice(0, -extension.length)}.ktx2`)
    const key = process.platform === 'win32' ? output.toLowerCase() : output
    targets.set(key, (targets.get(key) ?? 0) + 1)
  }
  for (const file of files) {
    const path = relative(root, file)
    const extension = extname(file).toLowerCase()
    const output = join(outputRoot, `${path.slice(0, -extension.length)}.ktx2`)
    const key = process.platform === 'win32' ? output.toLowerCase() : output
    const kind = classifyTexture(path)
    const asset = { path, kind, output, ...TEXTURE_TARGETS[kind] }
    try {
      const data = await readFile(file)
      const dimensions = imageDimensions(data, extension)
      const cost = textureMipBudget(dimensions.width, dimensions.height, kind)
      Object.assign(asset, dimensions, cost, { sourceBytes: data.length, status: 'planned' })
      if (targets.get(key) > 1) throw new Error('Multiple source images map to the same output')
      if (!dryRun) {
        const exists = await access(output).then(() => true, () => false)
        if (exists && !overwrite) asset.status = 'existing'
        else {
          asset.outputBytes = await encodeAsset(file, output, kind, tools)
          asset.status = 'written'
        }
      }
    } catch (error) {
      asset.status = 'error'
      asset.error = error.stderr?.trim() || error.message
    }
    assets.push(asset)
    totals.assets++
    if (asset.status === 'error') totals.errors++
    if (asset.status === 'written') totals.written++
    for (const field of ['sourceBytes', 'outputBytes', 'uncompressedBytes', 'compressedBytes', 'savingsBytes']) {
      totals[field] += asset[field] ?? 0
    }
  }
  return { directory: source, dryRun, assets, totals }
}
