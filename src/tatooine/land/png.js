// A small PNG reader (8-bit grey, RGB or RGBA, not interlaced) that gives the
// bytes as written: a browser's canvas premultiplies alpha, which destroys a
// mask packed into four channels. Pure but for DecompressionStream, which
// browsers and Node both have.
//
//   decodePNG(arrayBuffer) → Promise<{ width, height, data: Uint8Array (RGBA) }>

const SIG = [137, 80, 78, 71, 13, 10, 26, 10]

async function inflate(bytes) {
  const ds = new DecompressionStream('deflate')
  const out = new Response(new Blob([bytes]).stream().pipeThrough(ds))
  return new Uint8Array(await out.arrayBuffer())
}

export async function decodePNG(buffer) {
  const b = new Uint8Array(buffer)
  for (let k = 0; k < 8; k++) if (b[k] !== SIG[k]) throw new Error('not a PNG')
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
  let p = 8, width = 0, height = 0, depth = 0, kind = 0
  const parts = []
  while (p < b.length) {
    const len = dv.getUint32(p)
    const type = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7])
    const data = b.subarray(p + 8, p + 8 + len)
    if (type === 'IHDR') {
      width = dv.getUint32(p + 8)
      height = dv.getUint32(p + 12)
      depth = b[p + 16]
      kind = b[p + 17]
      if (b[p + 20] !== 0) throw new Error('interlaced PNG')
    } else if (type === 'IDAT') parts.push(data)
    else if (type === 'IEND') break
    p += 12 + len
  }
  const channels = { 0: 1, 2: 3, 4: 2, 6: 4 }[kind]
  if (depth !== 8 || !channels) throw new Error(`PNG of depth ${depth}, colour type ${kind}`)
  const all = new Uint8Array(parts.reduce((s, x) => s + x.length, 0))
  let o = 0
  for (const x of parts) {
    all.set(x, o)
    o += x.length
  }
  const raw = await inflate(all)
  const stride = width * channels
  const rows = new Uint8Array(stride * height)
  const bpp = channels
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)]
    const src = y * (stride + 1) + 1
    const dst = y * stride
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? rows[dst + x - bpp] : 0
      const up = y > 0 ? rows[dst - stride + x] : 0
      const c = y > 0 && x >= bpp ? rows[dst - stride + x - bpp] : 0
      let v = raw[src + x]
      if (f === 1) v += a
      else if (f === 2) v += up
      else if (f === 3) v += (a + up) >> 1
      else if (f === 4) {
        const pp = a + up - c
        const pa = Math.abs(pp - a), pb = Math.abs(pp - up), pc = Math.abs(pp - c)
        v += pa <= pb && pa <= pc ? a : pb <= pc ? up : c
      }
      rows[dst + x] = v & 255
    }
  }
  const data = new Uint8Array(width * height * 4)
  for (let q = 0, s = 0; q < width * height; q++, s += channels) {
    const d = q * 4
    if (channels >= 3) {
      data[d] = rows[s]; data[d + 1] = rows[s + 1]; data[d + 2] = rows[s + 2]
      data[d + 3] = channels === 4 ? rows[s + 3] : 255
    } else {
      data[d] = data[d + 1] = data[d + 2] = rows[s]
      data[d + 3] = channels === 2 ? rows[s + 1] : 255
    }
  }
  return { width, height, data }
}
