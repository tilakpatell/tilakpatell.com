// A landform stamp's file (.asts): a real place's elevation cleaned into a
// form the bake can scale, turn and set into any world (clean.js makes it,
// blend.js sets it). The container is the bake's own style (ASTB): a header,
// then fields stored row by row as differences, compressed by the caller
// (zlib in Node, DecompressionStream in a browser).
//
//   'ASTS', u8 version, u8 0, u16 header length, header (JSON, UTF-8),
//   height  u16 x N², from lo to hi in units of the form's relief
//   flow    u8  x N², log2 of the drained area in cells, x 16
//   rough   u8  x N², the relief below 4 cells, 255 = 5% of the form's relief
//   mask    u8  x N², where the form is (255) and where it ends (0)
//
// The header's `axis` is the form's own long axis (a unit vector in the
// stamp's i, j plane): a canyon's or a fjord's run, a range's strike.
// Height is detrended (the region's tilt taken out) and normalised: its rim
// stands at 0 and its relief is 1, so a volcano runs 0..1, a canyon -1..0.
export const VERSION = 1
export const KINDS = [
  'canyon', 'caldera', 'stratovolcano', 'shield', 'volcanic-chain', 'fjord', 'glacial-valley', 'cirque',
  'alpine-range', 'mesa', 'badlands', 'dunes-linear', 'dunes-star', 'dunes-barchan', 'karst-towers',
  'delta', 'alluvial-fan', 'salt-pan', 'crater-central-peak', 'rift', 'chaos-terrain',
]
export const BODIES = ['earth', 'mars', 'moon', 'icy']
const HEADER_KEYS = ['id', 'kind', 'body', 'source', 'footprintKm', 'reliefM', 'cellM', 'axis', 'lo', 'hi', 'N']

export function encodeStamp(s) {
  const { N, height } = s
  if (!KINDS.includes(s.kind)) throw new Error(`stamp kind ${s.kind} unknown`)
  if (!BODIES.includes(s.body)) throw new Error(`stamp body ${s.body} unknown`)
  const n = N * N
  let lo = Infinity, hi = -Infinity
  for (let k = 0; k < n; k++) { if (height[k] < lo) lo = height[k]; if (height[k] > hi) hi = height[k] }
  if (hi === lo) hi = lo + 1
  const head = {}
  for (const key of HEADER_KEYS) head[key] = s[key]
  head.lo = lo; head.hi = hi
  const json = new TextEncoder().encode(JSON.stringify(head))
  const out = new Uint8Array(8 + json.length + n * 5)
  out.set([65, 83, 84, 83, VERSION, 0, json.length & 255, json.length >> 8], 0)
  out.set(json, 8)
  let o = 8 + json.length
  const q = new Uint16Array(n)
  for (let k = 0; k < n; k++) q[k] = Math.round((height[k] - lo) / (hi - lo) * 65535)
  for (let j = 0; j < N; j++) {
    let prev = 0
    for (let i = 0; i < N; i++) {
      const v = q[j * N + i], d = (v - prev) & 0xffff
      out[o++] = d & 255; out[o++] = d >> 8; prev = v
    }
  }
  for (const f of [s.flow, s.rough, s.mask]) {
    for (let j = 0; j < N; j++) {
      let prev = 0
      for (let i = 0; i < N; i++) { const v = f[j * N + i]; out[o++] = (v - prev) & 255; prev = v }
    }
  }
  return out
}

export function decodeStamp(bytes) {
  if (bytes[0] !== 65 || bytes[1] !== 83 || bytes[2] !== 84 || bytes[3] !== 83) throw new Error('not an ASTS stamp')
  if (bytes[4] !== VERSION) throw new Error(`ASTS version ${bytes[4]} unknown`)
  const len = bytes[6] | bytes[7] << 8
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + len)))
  const { N, lo, hi } = head, n = N * N
  let o = 8 + len
  const height = new Float32Array(n)
  for (let j = 0; j < N; j++) {
    let v = 0
    for (let i = 0; i < N; i++) { v = (v + (bytes[o] | bytes[o + 1] << 8)) & 0xffff; o += 2; height[j * N + i] = lo + v / 65535 * (hi - lo) }
  }
  const fields = []
  for (let f = 0; f < 3; f++) {
    const a = new Uint8Array(n)
    for (let j = 0; j < N; j++) { let v = 0; for (let i = 0; i < N; i++) { v = (v + bytes[o++]) & 255; a[j * N + i] = v } }
    fields.push(a)
  }
  return { ...head, height, flow: fields[0], rough: fields[1], mask: fields[2] }
}
