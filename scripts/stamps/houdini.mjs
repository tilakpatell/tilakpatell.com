// The Houdini landforms as a stamp source, beside Copernicus, MOLA and LOLA:
// a folder a landform, `astra/houdini/<id>/` on R2 (or a local copy, from
// the branch claude/houdini-terrain-out), holding
//   a JSON sidecar   meta.json or <id>.json, as the orchestrator's ASK on
//                    #3001 (7782762887) gives it: { id, kind, footprintKm,
//                    metresPerPixel, reliefM, seed, houdiniVersion, licence,
//                    script }; optional here: body, height (the EXR's name),
//                    masks ({ form: 'form.png', … }), northUp
//   the height       a 32-bit EXR in metres above the patch's lowest point,
//                    row 0 north, column 0 west: height.exr or <id>.exr
//   the masks        8-bit PNGs, the height's size: form, flow, deposit,
//                    bedrock, strata (<name>.png unless the sidecar names them)
// loadHoudini(id, { root | base }) → { meta, dem: { w, h, cellM, data }, masks }
// Only `form` shapes the stamp today (clean.js's `form`); the other masks
// are kept for the bake's by-product maps.
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { readExrHeight } from './exr.mjs'

export const MASKS = ['form', 'flow', 'deposit', 'bedrock', 'strata']

async function reader(id, { root, base }) {
  if (root) {
    const dir = join(root, id)
    return { list: () => readdirSync(dir), get: async name => (existsSync(join(dir, name)) ? readFileSync(join(dir, name)) : null) }
  }
  const at = `${base.replace(/\/+$/, '')}/astra/houdini/${id}/`
  return {
    list: () => null,
    get: async name => { const r = await fetch(at + name); return r.ok ? Buffer.from(await r.arrayBuffer()) : null },
  }
}

export async function loadHoudini(id, { root, base = process.env.ASSET_BASE || 'https://assets.tilakpatell.com' } = {}) {
  const src = await reader(id, { root, base })
  let metaBytes = (await src.get('meta.json')) ?? (await src.get(`${id}.json`))
  if (!metaBytes) { const js = src.list()?.find(f => f.endsWith('.json')); if (js) metaBytes = await src.get(js) }
  if (!metaBytes) throw new Error(`houdini ${id}: no sidecar (meta.json or ${id}.json)`)
  const meta = JSON.parse(metaBytes.toString('utf8'))
  const exr = meta.height ? await src.get(meta.height) : (await src.get('height.exr')) ?? (await src.get(`${id}.exr`))
  if (!exr) throw new Error(`houdini ${id}: no height EXR`)
  const { w, h, data } = readExrHeight(new Uint8Array(exr))
  if (meta.northUp === false) flip(data, w, h)
  const cellM = meta.metresPerPixel ?? meta.cellM ?? (meta.footprintKm ? meta.footprintKm * 1000 / w : null)
  if (!cellM) throw new Error(`houdini ${id}: the sidecar gives neither metresPerPixel nor footprintKm`)
  const masks = {}
  const names = meta.masks ?? Object.fromEntries(MASKS.map(m => [m, `${m}.png`]))
  for (const [name, file] of Object.entries(names)) {
    const png = await src.get(file)
    if (!png) continue
    const raw = await sharp(png).greyscale().resize(w, h, { fit: 'fill' }).raw().toBuffer()
    const f = new Float32Array(w * h)
    for (let k = 0; k < w * h; k++) f[k] = raw[k] / 255
    if (meta.northUp === false) flip(f, w, h)
    masks[name] = f
  }
  return { meta, dem: { w, h, cellM, data }, masks }
}

function flip(a, w, h) {
  for (let j = 0; j < h >> 1; j++) for (let i = 0; i < w; i++) {
    const p = j * w + i, q = (h - 1 - j) * w + i, t = a[p]; a[p] = a[q]; a[q] = t
  }
}

// The stamp's size from the source's: the largest of 256, 512 and 1024 the
// source holds, so a fine Houdini tile keeps its detail.
export const stampN = w => (w >= 1024 ? 1024 : w >= 512 ? 512 : 256)
