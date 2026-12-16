// Cleans each fetched window (fetch.py) into a landform stamp
// (src/astra/stamps/clean.js), writes it gzipped by its hash, a manifest of
// what was built, and a shaded-relief preview of each stamp for the PICTURE.
//
//   node scripts/stamps/build.mjs --in <fetch dir> --out <dir> [--N 256] [ids...]
//
// The stamps go to R2 by hash (scripts/assets-publish.mjs), never into git.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { cleanStamp } from '../../src/astra/stamps/clean.js'
import { encodeStamp, decodeStamp } from '../../src/astra/stamps/format.js'

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2), ids = []
let input, out, N = 256
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--in') input = args[++i]
  else if (args[i] === '--out') out = args[++i]
  else if (args[i] === '--N') N = +args[++i]
  else ids.push(args[i])
}
if (!input || !out) { console.error('usage: build.mjs --in <fetch dir> --out <dir> [--N 256] [ids...]'); process.exit(1) }
mkdirSync(out, { recursive: true })
const { stamps } = JSON.parse(readFileSync(join(here, 'recipes.json'), 'utf8'))
const manifest = { version: 1, N, stamps: {} }

// Shaded relief: light from the north-west, 45 degrees up, exaggerated x2.
export function shade(height, N, cellM, reliefM) {
  const px = Buffer.alloc(N * N)
  const L = [-0.5, -0.5, 0.7071]
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const at = (a, b) => height[Math.min(N - 1, Math.max(0, b)) * N + Math.min(N - 1, Math.max(0, a))] * reliefM * 2
    const dx = (at(i + 1, j) - at(i - 1, j)) / (2 * cellM), dy = (at(i, j + 1) - at(i, j - 1)) / (2 * cellM)
    const n = [-dx, -dy, 1], l = Math.hypot(...n)
    px[j * N + i] = Math.round(255 * Math.max(0, (n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / l))
  }
  return px
}

for (const rec of stamps) {
  if (ids.length && !ids.includes(rec.id)) continue
  const file = join(input, `${rec.id}.f32`)
  if (!existsSync(file)) { console.error(`${rec.id}: not fetched`); continue }
  const meta = JSON.parse(readFileSync(join(input, `${rec.id}.json`), 'utf8'))
  const buf = readFileSync(file), data = new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4)
  const t0 = performance.now()
  const s = cleanStamp({ ...meta, data }, { N, kind: rec.kind, body: rec.body, id: rec.id, source: rec.source, radius: rec.radius ?? null })
  const bytes = encodeStamp(s), gz = gzipSync(bytes, { level: 9 })
  const hash = createHash('sha256').update(gz).digest('hex').slice(0, 12)
  writeFileSync(join(out, `${rec.id}.${hash}.asts.gz`), gz)
  const back = decodeStamp(bytes)
  const img = shade(back.height, N, back.cellM, back.reliefM)
  await sharp(img, { raw: { width: N, height: N, channels: 1 } }).resize(512, 512, { kernel: 'lanczos3' }).png().toFile(join(out, `${rec.id}.shade.png`))
  const mask = Buffer.from(back.mask)
  await sharp(mask, { raw: { width: N, height: N, channels: 1 } }).resize(512, 512).png().toFile(join(out, `${rec.id}.mask.png`))
  manifest.stamps[rec.id] = {
    file: `${rec.id}.${hash}.asts.gz`, hash, kind: rec.kind, body: rec.body, source: rec.source,
    footprintKm: s.footprintKm, reliefM: Math.round(s.reliefM), axis: s.axis.map(x => +x.toFixed(4)),
    bytes: bytes.length, gzBytes: gz.length,
  }
  console.log(`${rec.id.padEnd(14)} ${rec.kind.padEnd(20)} relief ${Math.round(s.reliefM)} m, axis [${s.axis.map(x => x.toFixed(2))}], ${(gz.length / 1024).toFixed(0)} KB gz (${(bytes.length / 1024).toFixed(0)} raw), ${(performance.now() - t0).toFixed(0)} ms`)
}
writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
