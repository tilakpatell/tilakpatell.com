// NeDO (Neural Deformable Optimizer, Zhou et al., 2026, Apache-2.0) in pure JS
// and TypedArrays: no three.js here, so it runs and is tested directly in Node.
//
// Weights are loaded from a compact NEDW v1 binary (`public/cloth/
// nedo-2026-12-08.fp16.nedw`, 227 KB, 113,574 parameters, fp16) exported from
// `zhojyu/nedo` (`checkpoints/2026-12-08.pt`) and decoded once into Float32Array
// buffers. Every scratch buffer for the GNN forward pass, physical gradient, and
// non-adjacent self-collision spatial hash is allocated once per cloth instance
// in `createNedoState`, so `nedoStep` allocates nothing on the heap per frame.
//
// Units are metres, seconds, kg/m², and N/m (the upstream checkpoint's native
// scale). The GNN mirrors `LearnedOptimizer(width=96, depth=1)` in
// `nedo/nn/network.py`: 9-channel soft-clipped features, SiLU input encoder,
// one `MeanGraphBlock` over the CSR mesh graph (undirected edges + self-loops),
// output LayerNorm, tanh direction head, and global mean-pooled log-scale head.

export const NEDW_MAGIC = 0x5744454e; // 'NEDW' little-endian
export const NEDW_HEADER_BYTES = 32;
export const NEDO_WIDTH = 96;
export const NEDO_DEPTH = 1;
export const NEDO_PARAM_COUNT = 113574;
export const NEDO_LAYER_NORM_EPS = 1e-5;
export const NEDO_MIN_LOG_SCALE = -20.0;
export const NEDO_MAX_LOG_SCALE = 2.0;
export const NEDO_DEFAULT_URL = '/cloth/nedo-2026-12-08.fp16.nedw';

const F32_TINY = 1.1754943508222875e-38;
const INV_SQRT2 = 0.7071067811865475;

// Exact flat offsets into the 113,574-parameter LearnedOptimizer(width=96, depth=1)
// array, row-major [outFeatures, inFeatures] matching PyTorch Linear layers.
export const WEIGHT_OFFSETS = Object.freeze({
  inputEnc0W: 0, // [96, 9]
  inputEnc0B: 864, // [96]
  inputEnc2W: 960, // [96, 96]
  inputEnc2B: 10176, // [96]
  norm1W: 10272, // [96]
  norm1B: 10368, // [96]
  projW: 10464, // [96, 96]
  projB: 19680, // [96]
  norm2W: 19776, // [96]
  norm2B: 19872, // [96]
  mlp0W: 19968, // [384, 96]
  mlp0B: 56832, // [384]
  mlp2W: 57216, // [96, 384]
  mlp2B: 94080, // [96]
  outNormW: 94176, // [96]
  outNormB: 94272, // [96]
  dir0W: 94368, // [96, 96]
  dir0B: 103584, // [96]
  dir2W: 103680, // [3, 96]
  dir2B: 103968, // [3]
  scale0W: 103971, // [96, 96]
  scale0B: 113187, // [96]
  scale2W: 113283, // [3, 96]
  scale2B: 113571, // [3]
  totalParams: NEDO_PARAM_COUNT,
});

export const NEDO_MATERIAL = Object.freeze({
  density: 0.2, // kg/m² (upstream default garment fabric)
  triKe: 10.0, // N/m membrane shear/stretch modulus
  triKa: 20.0, // N/m membrane area modulus
  edgeKe: 1e-3, // N·m dihedral hinge stiffness per metre of crease
  pinStiffness: 250.0, // N/m soft-pin spring scale at w = 0.5
  strainClamp: 1e6, // safeguard against degenerate rest triangles
});

// ── IEEE 802.3 CRC32 and fp16 decoding ──

const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC32_TABLE[i] = c >>> 0;
}

function crc32Bytes(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

const _f32Tmp = new Float32Array(1);
const _u32Tmp = new Uint32Array(_f32Tmp.buffer);

export function float16BitsToFloat32(h) {
  const sign = (h & 0x8000) << 16;
  const exp = (h >>> 10) & 0x1f;
  const frac = h & 0x03ff;
  if (exp === 0) {
    if (frac === 0) _u32Tmp[0] = sign;
    else {
      let m = frac;
      let e = -14;
      while ((m & 0x0400) === 0) {
        m <<= 1;
        e--;
      }
      _u32Tmp[0] = sign | ((e + 127) << 23) | ((m & 0x03ff) << 13);
    }
  } else if (exp === 31) {
    _u32Tmp[0] = sign | 0x7f800000 | (frac << 13);
  } else {
    _u32Tmp[0] = sign | ((exp + 112) << 23) | (frac << 13);
  }
  return _f32Tmp[0];
}

// ── Weights parsing and singleton loader ──

export function parseNedoWeights(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.byteLength < NEDW_HEADER_BYTES) {
    throw new Error(`NEDW buffer too small (${bytes.byteLength} bytes; need at least ${NEDW_HEADER_BYTES}).`);
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = view.getUint32(0, true);
  if (magic !== NEDW_MAGIC) {
    throw new Error(`Invalid NEDW magic: 0x${magic.toString(16)}.`);
  }
  const version = view.getUint32(4, true);
  if (version !== 1) {
    throw new Error(`Unsupported NEDW version ${version} (expected 1).`);
  }
  const dtypeCode = view.getUint32(8, true);
  if (dtypeCode !== 0 && dtypeCode !== 1) {
    throw new Error(`Unsupported NEDW dtype code ${dtypeCode}.`);
  }
  const dtype = dtypeCode === 0 ? 'fp32' : 'fp16';
  const width = view.getUint32(12, true);
  const depth = view.getUint32(16, true);
  const paramCount = view.getUint32(20, true);
  const initialScale = view.getFloat32(24, true);
  const expectedCrc = view.getUint32(28, true);

  if (width !== NEDO_WIDTH || depth !== NEDO_DEPTH || paramCount !== NEDO_PARAM_COUNT) {
    throw new Error(`Unsupported NEDW architecture: width=${width}, depth=${depth}, params=${paramCount}.`);
  }
  if (!(Number.isFinite(initialScale) && initialScale > 0)) {
    throw new Error(`Invalid NEDW initialScale=${initialScale}.`);
  }
  const elemBytes = dtype === 'fp32' ? 4 : 2;
  const expectedLen = NEDW_HEADER_BYTES + paramCount * elemBytes;
  if (bytes.byteLength !== expectedLen) {
    throw new Error(`NEDW size mismatch: got ${bytes.byteLength}, expected ${expectedLen}.`);
  }
  const payload = bytes.subarray(NEDW_HEADER_BYTES);
  const actualCrc = crc32Bytes(payload);
  if (actualCrc !== expectedCrc) {
    throw new Error(`NEDW CRC32 mismatch: got 0x${actualCrc.toString(16)}, expected 0x${expectedCrc.toString(16)}.`);
  }
  const fp32 = new Float32Array(paramCount);
  const f64 = new Float64Array(paramCount);
  const dv = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  for (let i = 0; i < paramCount; i++) {
    const v = dtype === 'fp32' ? dv.getFloat32(i * 4, true) : float16BitsToFloat32(dv.getUint16(i * 2, true));
    if (!Number.isFinite(v)) throw new Error(`Non-finite weight at index ${i}.`);
    fp32[i] = v;
    f64[i] = v;
  }
  return { version, dtype, width, depth, paramCount, initialScale, payloadCrc32: actualCrc, fp32, f64 };
}

let cachedWeights = null;
let inflightLoad = null;
let inflightUrl = null;

export function getNedoWeights() {
  return cachedWeights;
}

export function setNedoWeights(weights) {
  cachedWeights = weights ?? null;
  if (!weights) {
    inflightLoad = null;
    inflightUrl = null;
  }
  return cachedWeights;
}

export function loadNedoWeights(url = NEDO_DEFAULT_URL) {
  if (cachedWeights) return Promise.resolve(cachedWeights);
  if (inflightLoad && inflightUrl === url) return inflightLoad;
  if (typeof fetch !== 'function') return Promise.resolve(null);
  inflightUrl = url;
  inflightLoad = fetch(url)
    .then((res) => (res && res.ok ? res.arrayBuffer() : null))
    .then((buf) => (buf ? setNedoWeights(parseNedoWeights(buf)) : null))
    .catch(() => null)
    .finally(() => {
      if (inflightUrl === url) {
        inflightLoad = null;
        inflightUrl = null;
      }
    });
  return inflightLoad;
}

// ── Activations ──

export const softClip = (x) => 10.0 * Math.tanh(x * 0.1);

function erfApprox(x) {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1.0 / (1.0 + 0.3275911 * ax);
  const y = 1.0 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-ax * ax);
  return sign * y;
}

const geluExact = (x) => 0.5 * x * (1.0 + erfApprox(x * INV_SQRT2));

// ── MeshGraph CSR (undirected edges + self-loops) ──

export function buildMeshGraph(count, edges) {
  const edgeCount = Math.floor((edges?.length ?? 0) / 2);
  const counts = new Uint32Array(count);
  counts.fill(1); // self-loop per vertex
  for (let e = 0; e < edgeCount; e++) {
    const u = edges[e * 2];
    const v = edges[e * 2 + 1];
    if (u >= count || v >= count) continue;
    counts[u]++;
    counts[v]++;
  }
  const rowPtr = new Uint32Array(count + 1);
  for (let i = 0; i < count; i++) rowPtr[i + 1] = rowPtr[i] + counts[i];
  const colIndices = new Uint32Array(rowPtr[count]);
  const cursor = rowPtr.slice(0, count);
  for (let e = 0; e < edgeCount; e++) {
    const u = edges[e * 2];
    const v = edges[e * 2 + 1];
    if (u >= count || v >= count) continue;
    colIndices[cursor[v]++] = u;
    colIndices[cursor[u]++] = v;
  }
  for (let i = 0; i < count; i++) colIndices[cursor[i]++] = i;
  for (let i = 0; i < count; i++) colIndices.subarray(rowPtr[i], rowPtr[i + 1]).sort();
  return { count, rowPtr, colIndices };
}

// ── Rest geometry for membrane + dihedral hinge bending ──

export function buildClothRestData(positions, tris, edges, material = NEDO_MATERIAL) {
  const count = Math.floor(positions.length / 3);
  const mat = { ...NEDO_MATERIAL, ...material };
  const triCount = Math.floor((tris?.length ?? 0) / 3);
  const dmInv = new Float32Array(triCount * 4);
  const faceArea = new Float32Array(triCount);
  const vertexArea = new Float32Array(count);
  const edgeMap = new Map(); // canonical edge -> [opp0, opp1, shared0, shared1]

  for (let f = 0; f < triCount; f++) {
    const a = tris[f * 3];
    const b = tris[f * 3 + 1];
    const c = tris[f * 3 + 2];
    const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2];
    const e1x = positions[b * 3] - ax, e1y = positions[b * 3 + 1] - ay, e1z = positions[b * 3 + 2] - az;
    const e2x = positions[c * 3] - ax, e2y = positions[c * 3 + 1] - ay, e2z = positions[c * 3 + 2] - az;
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    const area2 = Math.hypot(nx, ny, nz);
    const l1 = Math.hypot(e1x, e1y, e1z);
    if (area2 > 1e-12 && l1 > 1e-8) {
      const u1x = e1x / l1, u1y = e1y / l1, u1z = e1z / l1;
      const unx = nx / area2, uny = ny / area2, unz = nz / area2;
      const u2x = uny * u1z - unz * u1y;
      const u2y = unz * u1x - unx * u1z;
      const u2z = unx * u1y - uny * u1x;
      const x2 = e2x * u1x + e2y * u1y + e2z * u1z;
      const y2 = e2x * u2x + e2y * u2y + e2z * u2z;
      if (Math.abs(y2) > 1e-8) {
        dmInv[f * 4] = 1.0 / l1;
        dmInv[f * 4 + 1] = -x2 / (l1 * y2);
        dmInv[f * 4 + 2] = 0.0;
        dmInv[f * 4 + 3] = 1.0 / y2;
        const area = 0.5 * area2;
        faceArea[f] = area;
        vertexArea[a] += area / 3;
        vertexArea[b] += area / 3;
        vertexArea[c] += area / 3;
      }
    }
    const triEdges = [[a, b, c], [b, c, a], [c, a, b]];
    for (let k = 0; k < 3; k++) {
      const u = triEdges[k][0], v = triEdges[k][1], opp = triEdges[k][2];
      const lo = u < v ? u : v;
      const hi = u < v ? v : u;
      const key = lo * count + hi;
      let list = edgeMap.get(key);
      if (!list) {
        list = [lo, hi];
        edgeMap.set(key, list);
      }
      if (list.length < 4) list.push(opp);
    }
  }

  const hingeIds = [];
  const hingeWeight = [];
  for (const entry of edgeMap.values()) {
    if (entry.length !== 4 || entry[2] === entry[3]) continue;
    const s0 = entry[0], s1 = entry[1], o0 = entry[2], o1 = entry[3];
    const len = Math.hypot(
      positions[s1 * 3] - positions[s0 * 3],
      positions[s1 * 3 + 1] - positions[s0 * 3 + 1],
      positions[s1 * 3 + 2] - positions[s0 * 3 + 2],
    );
    if (len < 1e-8) continue;
    hingeIds.push(o0, o1, s0, s1);
    hingeWeight.push(mat.edgeKe * len);
  }

  // Fallback vertex mass for vertices not touching any valid triangle
  let avgMass = 0;
  let valid = 0;
  const vertexMass = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    vertexMass[i] = vertexArea[i] * mat.density;
    if (vertexMass[i] > 0) {
      avgMass += vertexMass[i];
      valid++;
    }
  }
  const fallbackMass = valid > 0 ? avgMass / valid : 1e-3;
  for (let i = 0; i < count; i++) if (!(vertexMass[i] > 0)) vertexMass[i] = fallbackMass;

  // Fallback edge list if no triangles supplied
  const edgeLen = new Float32Array(Math.floor((edges?.length ?? 0) / 2));
  for (let e = 0; e < edgeLen.length; e++) {
    const a = edges[e * 2] * 3;
    const b = edges[e * 2 + 1] * 3;
    edgeLen[e] = Math.hypot(positions[a] - positions[b], positions[a + 1] - positions[b + 1], positions[a + 2] - positions[b + 2]);
  }

  const bulk = mat.triKa + mat.triKe;
  const slope = (bulk * (1e-10 - 1.0) - mat.triKe) / 2e-10;
  return {
    count,
    tris: tris ? Uint32Array.from(tris) : new Uint32Array(0),
    edges: edges ? Uint32Array.from(edges) : new Uint32Array(0),
    edgeLen,
    dmInv,
    faceArea,
    vertexMass,
    hinges: Uint32Array.from(hingeIds),
    hingeWeight: Float32Array.from(hingeWeight),
    mu: mat.triKe,
    bulk,
    slope,
    pinStiffness: mat.pinStiffness,
    strainClamp: mat.strainClamp,
  };
}

// ── Physical incremental potential and gradient ──

export function computeClothGradient(x, inertial, targets, pins, rest, dt, gravity, gradOut, { computeEnergy = false } = {}) {
  const { count, tris, edges, edgeLen, dmInv, faceArea, vertexMass, hinges, hingeWeight, mu, bulk, slope, pinStiffness } = rest;
  const invDt2 = dt > 1e-8 ? 1.0 / (dt * dt) : 0;
  const gx = gravity[0], gy = gravity[1], gz = gravity[2];
  let energy = 0;

  for (let i = 0; i < count; i++) {
    const o = i * 3;
    const m = vertexMass[i];
    const xi = x[o], yi = x[o + 1], zi = x[o + 2];
    const dx = xi - inertial[o];
    const dy = yi - inertial[o + 1];
    const dz = zi - inertial[o + 2];
    let fx = m * dx * invDt2 - m * gx;
    let fy = m * dy * invDt2 - m * gy;
    let fz = m * dz * invDt2 - m * gz;
    if (computeEnergy) energy += 0.5 * m * (dx * dx + dy * dy + dz * dz) * invDt2 - m * (gx * xi + gy * yi + gz * zi);
    const w = pins ? pins[i] : 0;
    if (w > 0 && w < 1 && targets) {
      const k = pinStiffness * (w / (1 - w));
      const tx = xi - targets[o];
      const ty = yi - targets[o + 1];
      const tz = zi - targets[o + 2];
      fx += k * tx;
      fy += k * ty;
      fz += k * tz;
      if (computeEnergy) energy += 0.5 * k * (tx * tx + ty * ty + tz * tz);
    }
    gradOut[o] = fx;
    gradOut[o + 1] = fy;
    gradOut[o + 2] = fz;
  }

  // 2D membrane stretching (matching zhojyu/nedo/nedo/energy/kernels.py)
  const triCount = tris.length / 3;
  for (let f = 0; f < triCount; f++) {
    const area = faceArea[f];
    if (area <= 0) continue;
    const i = tris[f * 3] * 3;
    const j = tris[f * 3 + 1] * 3;
    const k = tris[f * 3 + 2] * 3;
    const ax = x[j] - x[i], ay = x[j + 1] - x[i + 1], az = x[j + 2] - x[i + 2];
    const bx = x[k] - x[i], by = x[k + 1] - x[i + 1], bz = x[k + 2] - x[i + 2];
    const d00 = dmInv[f * 4], d01 = dmInv[f * 4 + 1], d10 = dmInv[f * 4 + 2], d11 = dmInv[f * 4 + 3];
    const f0x = ax * d00 + bx * d10, f0y = ay * d00 + by * d10, f0z = az * d00 + bz * d10;
    const f1x = ax * d01 + bx * d11, f1y = ay * d01 + by * d11, f1z = az * d01 + bz * d11;
    const crx = f0y * f1z - f0z * f1y;
    const cry = f0z * f1x - f0x * f1z;
    const crz = f0x * f1y - f0y * f1x;
    const det = crx * crx + cry * cry + crz * crz;
    const ratio = Math.sqrt(det > 1e-20 ? det : 1e-20);
    if (computeEnergy) {
      const inv = f0x * f0x + f0y * f0y + f0z * f0z + f1x * f1x + f1y * f1y + f1z * f1z;
      let dens = 0.5 * mu * (inv - 2.0 * ratio) + 0.5 * bulk * (ratio - 1.0) * (ratio - 1.0);
      if (det < 1e-20) dens += slope * (det - 1e-20);
      energy += area * dens;
    }
    const deriv = det < 1e-20 ? slope : (bulk * (ratio - 1.0) - mu) / (2.0 * ratio);
    const c1x = f1y * crz - f1z * cry, c1y = f1z * crx - f1x * crz, c1z = f1x * cry - f1y * crx;
    const c0x = cry * f0z - crz * f0y, c0y = crz * f0x - crx * f0z, c0z = crx * f0y - cry * f0x;
    const p0x = area * (mu * f0x + 2.0 * deriv * c1x);
    const p0y = area * (mu * f0y + 2.0 * deriv * c1y);
    const p0z = area * (mu * f0z + 2.0 * deriv * c1z);
    const p1x = area * (mu * f1x + 2.0 * deriv * c0x);
    const p1y = area * (mu * f1y + 2.0 * deriv * c0y);
    const p1z = area * (mu * f1z + 2.0 * deriv * c0z);
    const g1x = p0x * d00 + p1x * d01, g1y = p0y * d00 + p1y * d01, g1z = p0z * d00 + p1z * d01;
    const g2x = p0x * d10 + p1x * d11, g2y = p0y * d10 + p1y * d11, g2z = p0z * d10 + p1z * d11;
    gradOut[i] -= g1x + g2x;
    gradOut[i + 1] -= g1y + g2y;
    gradOut[i + 2] -= g1z + g2z;
    gradOut[j] += g1x;
    gradOut[j + 1] += g1y;
    gradOut[j + 2] += g1z;
    gradOut[k] += g2x;
    gradOut[k + 1] += g2y;
    gradOut[k + 2] += g2z;
  }

  // Fallback spring stretch if a sheet was supplied without triangles
  if (triCount === 0) {
    for (let e = 0, m = 0; e < edges.length; e += 2, m++) {
      const l0 = edgeLen[m];
      if (l0 < 1e-8) continue;
      const i = edges[e] * 3;
      const j = edges[e + 1] * 3;
      const dx = x[j] - x[i], dy = x[j + 1] - x[i + 1], dz = x[j + 2] - x[i + 2];
      const len = Math.hypot(dx, dy, dz);
      if (len < 1e-8) continue;
      const k = mu * (len - l0) / l0;
      const fx = (dx / len) * k, fy = (dy / len) * k, fz = (dz / len) * k;
      gradOut[i] -= fx;
      gradOut[i + 1] -= fy;
      gradOut[i + 2] -= fz;
      gradOut[j] += fx;
      gradOut[j + 1] += fy;
      gradOut[j + 2] += fz;
      if (computeEnergy) energy += 0.5 * mu * ((len - l0) * (len - l0)) / l0;
    }
  }

  // Dihedral hinge bending (matching zhojyu/nedo/nedo/energy/kernels.py)
  for (let h = 0; h < hingeWeight.length; h++) {
    const w = hingeWeight[h];
    if (w <= 0) continue;
    const i0 = hinges[h * 4] * 3;
    const i1 = hinges[h * 4 + 1] * 3;
    const i2 = hinges[h * 4 + 2] * 3;
    const i3 = hinges[h * 4 + 3] * 3;
    const ax = x[i2] - x[i0], ay = x[i2 + 1] - x[i0 + 1], az = x[i2 + 2] - x[i0 + 2];
    const bx = x[i3] - x[i0], by = x[i3 + 1] - x[i0 + 1], bz = x[i3 + 2] - x[i0 + 2];
    const cx = x[i3] - x[i1], cy = x[i3 + 1] - x[i1 + 1], cz = x[i3 + 2] - x[i1 + 2];
    const dx = x[i2] - x[i1], dy = x[i2 + 1] - x[i1 + 1], dz = x[i2 + 2] - x[i1 + 2];
    const f1x = ay * bz - az * by, f1y = az * bx - ax * bz, f1z = ax * by - ay * bx;
    const f2x = cy * dz - cz * dy, f2y = cz * dx - cx * dz, f2z = cx * dy - cy * dx;
    const ex = x[i3] - x[i2], ey = x[i3 + 1] - x[i2 + 1], ez = x[i3 + 2] - x[i2 + 2];
    const al = Math.hypot(f1x, f1y, f1z);
    const bl = Math.hypot(f2x, f2y, f2z);
    const el = Math.hypot(ex, ey, ez);
    if (al < 1e-6 || bl < 1e-6 || el < 1e-6) continue;
    const n1x = f1x / al, n1y = f1y / al, n1z = f1z / al;
    const n2x = f2x / bl, n2y = f2y / bl, n2z = f2z / bl;
    const tx = ex / el, ty = ey / el, tz = ez / el;
    const crx = n1y * n2z - n1z * n2y, cry = n1z * n2x - n1x * n2z, crz = n1x * n2y - n1y * n2x;
    const cosA = n1x * n2x + n1y * n2y + n1z * n2z;
    const sinA = tx * crx + ty * cry + tz * crz;
    const angle = Math.atan2(sinA, cosA);
    if (computeEnergy) energy += 0.5 * w * angle * angle;
    const denom = cosA * cosA + sinA * sinA;
    if (denom < 1e-12) continue;
    const sc = (w * angle) / denom;
    const dc = -sinA * sc;
    const ds = cosA * sc;
    const r1x = dc * n2x + ds * (n2y * tz - n2z * ty);
    const r1y = dc * n2y + ds * (n2z * tx - n2x * tz);
    const r1z = dc * n2z + ds * (n2x * ty - n2y * tx);
    const d1 = n1x * r1x + n1y * r1y + n1z * r1z;
    const g1x = (r1x - n1x * d1) / al, g1y = (r1y - n1y * d1) / al, g1z = (r1z - n1z * d1) / al;
    const r2x = dc * n1x + ds * (ty * n1z - tz * n1y);
    const r2y = dc * n1y + ds * (tz * n1x - tx * n1z);
    const r2z = dc * n1z + ds * (tx * n1y - ty * n1x);
    const d2 = n2x * r2x + n2y * r2y + n2z * r2z;
    const g2x = (r2x - n2x * d2) / bl, g2y = (r2y - n2y * d2) / bl, g2z = (r2z - n2z * d2) / bl;
    const rex = ds * crx, rey = ds * cry, rez = ds * crz;
    const de = tx * rex + ty * rey + tz * rez;
    const gex = (rex - tx * de) / el, gey = (rey - ty * de) / el, gez = (rez - tz * de) / el;
    const gax = by * g1z - bz * g1y, gay = bz * g1x - bx * g1z, gaz = bx * g1y - by * g1x;
    const gbx = g1y * az - g1z * ay, gby = g1z * ax - g1x * az, gbz = g1x * ay - g1y * ax;
    const gcx = dy * g2z - dz * g2y, gcy = dz * g2x - dx * g2z, gcz = dx * g2y - dy * g2x;
    const gdx = g2y * cz - g2z * cy, gdy = g2z * cx - g2x * cz, gdz = g2x * cy - g2y * cx;
    gradOut[i0] -= gax + gbx;
    gradOut[i0 + 1] -= gay + gby;
    gradOut[i0 + 2] -= gaz + gbz;
    gradOut[i1] -= gcx + gdx;
    gradOut[i1 + 1] -= gcy + gdy;
    gradOut[i1 + 2] -= gcz + gdz;
    gradOut[i2] += gax + gdx - gex;
    gradOut[i2 + 1] += gay + gdy - gey;
    gradOut[i2 + 2] += gaz + gdz - gez;
    gradOut[i3] += gbx + gcx + gex;
    gradOut[i3 + 1] += gby + gcy + gey;
    gradOut[i3 + 2] += gbz + gcz + gez;
  }

  return energy;
}

// ── Preallocated GNN + Self-Collision Workspace ──

function layerNormAll(src, dst, count, weights, gammaOff, betaOff, w = NEDO_WIDTH) {
  for (let n = 0; n < count; n++) {
    const off = n * w;
    let sum = 0;
    for (let c = 0; c < w; c++) sum += src[off + c];
    const mean = sum / w;
    let vs = 0;
    for (let c = 0; c < w; c++) {
      const d = src[off + c] - mean;
      vs += d * d;
    }
    const invStd = 1.0 / Math.sqrt(vs / w + NEDO_LAYER_NORM_EPS);
    for (let c = 0; c < w; c++) dst[off + c] = (src[off + c] - mean) * invStd * weights[gammaOff + c] + weights[betaOff + c];
  }
}

// Weight-stationary 8-vertex batched matmul: loads each weight once per 8 vertices.
// Monomorphic inner loop (no activation/residual branch inside the dot product).
function matmulBatch(x, out, count, weights, wOff, bOff, inDim, outDim) {
  for (let o = 0; o < outDim; o++) {
    const r = wOff + o * inDim;
    const b = weights[bOff + o];
    let n = 0;
    for (; n + 7 < count; n += 8) {
      let s0 = b, s1 = b, s2 = b, s3 = b, s4 = b, s5 = b, s6 = b, s7 = b;
      const x0 = n * inDim;
      const x1 = x0 + inDim, x2 = x1 + inDim, x3 = x2 + inDim;
      const x4 = x3 + inDim, x5 = x4 + inDim, x6 = x5 + inDim, x7 = x6 + inDim;
      for (let i = 0; i < inDim; i++) {
        const wv = weights[r + i];
        s0 += wv * x[x0 + i];
        s1 += wv * x[x1 + i];
        s2 += wv * x[x2 + i];
        s3 += wv * x[x3 + i];
        s4 += wv * x[x4 + i];
        s5 += wv * x[x5 + i];
        s6 += wv * x[x6 + i];
        s7 += wv * x[x7 + i];
      }
      out[n * outDim + o] = s0;
      out[(n + 1) * outDim + o] = s1;
      out[(n + 2) * outDim + o] = s2;
      out[(n + 3) * outDim + o] = s3;
      out[(n + 4) * outDim + o] = s4;
      out[(n + 5) * outDim + o] = s5;
      out[(n + 6) * outDim + o] = s6;
      out[(n + 7) * outDim + o] = s7;
    }
    for (; n < count; n++) {
      let s = b;
      const x0 = n * inDim;
      for (let i = 0; i < inDim; i++) s += weights[r + i] * x[x0 + i];
      out[n * outDim + o] = s;
    }
  }
}

function addInPlace(dst, src, len) {
  for (let i = 0; i < len; i++) dst[i] += src[i];
}

function applySilu(buf, len) {
  for (let i = 0; i < len; i++) {
    const x = buf[i];
    buf[i] = x / (1.0 + Math.exp(-x));
  }
}

function applyGelu(buf, len) {
  for (let i = 0; i < len; i++) buf[i] = geluExact(buf[i]);
}

function applyTanh(buf, len) {
  for (let i = 0; i < len; i++) buf[i] = Math.tanh(buf[i]);
}

const HASH_SIZE = 1024;
const HASH_MASK = HASH_SIZE - 1;

export function createNedoState({ positions, tris, edges, pins }, options = {}) {
  const count = Math.floor(positions.length / 3);
  const W = NEDO_WIDTH;
  const graph = buildMeshGraph(count, edges);
  const rest = buildClothRestData(positions, tris, edges, options.material);
  const pinned = new Uint8Array(count);
  for (let i = 0; i < count; i++) pinned[i] = (pins?.[i] ?? 0) >= 1 ? 1 : 0;
  const initialScale = options.initialScale ?? 1e-4;
  const logScale = new Float32Array(3).fill(Math.log(initialScale));

  // Build sorted 1-ring + 2-ring adjacency exclusion table for self-collision
  const excludeSets = Array.from({ length: count }, (_, i) => {
    const s = new Set([i]);
    for (let k = graph.rowPtr[i]; k < graph.rowPtr[i + 1]; k++) {
      const nb = graph.colIndices[k];
      s.add(nb);
      for (let m = graph.rowPtr[nb]; m < graph.rowPtr[nb + 1]; m++) s.add(graph.colIndices[m]);
    }
    return s;
  });
  const exPtr = new Uint32Array(count + 1);
  for (let i = 0; i < count; i++) exPtr[i + 1] = exPtr[i] + excludeSets[i].size;
  const exIds = new Uint32Array(exPtr[count]);
  for (let i = 0; i < count; i++) {
    let off = exPtr[i];
    for (const id of excludeSets[i]) exIds[off++] = id;
  }

  return {
    count,
    graph,
    rest,
    pinned,
    initialScale,
    // Persistent optimizer history
    lastGrad: new Float32Array(count * 3),
    lastUpdate: new Float32Array(count * 3),
    logScale,
    // Preallocated Float64 scratch buffers for fast V8 batched matmul
    grad: new Float32Array(count * 3),
    rawGrad: new Float32Array(count * 3),
    features: new Float64Array(count * 9),
    encH: new Float64Array(count * W),
    h0: new Float64Array(count * W),
    v: new Float64Array(count * W),
    mean: new Float64Array(count * W),
    rBuf: new Float64Array(count * W),
    n2Buf: new Float64Array(count * W),
    mlpBuf: new Float64Array(count * 4 * W),
    xBuf: new Float64Array(count * W),
    normBuf: new Float64Array(count * W),
    dirH: new Float64Array(count * W),
    direction: new Float64Array(count * 3),
    pooled: new Float64Array(W),
    tmpScaleH: new Float64Array(W),
    tmpScaleOut: new Float64Array(3),
    update: new Float32Array(count * 3),
    inertial: new Float64Array(count * 3),
    startX: new Float64Array(count * 3),
    // Spatial hash buffers for non-adjacent self-collision
    exPtr,
    exIds,
    cellHead: new Int32Array(HASH_SIZE),
    cellStamp: new Uint32Array(HASH_SIZE),
    cellNext: new Int32Array(count),
    stamp: 0,
  };
}

export function resetNedoHistory(state) {
  state.lastGrad.fill(0);
  state.lastUpdate.fill(0);
  state.logScale.fill(Math.log(state.initialScale));
}

export function carryNedoHistory(state, m) {
  // Rotate vector history by the 3×3 linear part of 3×4 row-major matrix m
  const rotate = (buf) => {
    for (let k = 0; k < buf.length; k += 3) {
      const vx = buf[k], vy = buf[k + 1], vz = buf[k + 2];
      buf[k] = m[0] * vx + m[1] * vy + m[2] * vz;
      buf[k + 1] = m[4] * vx + m[5] * vy + m[6] * vz;
      buf[k + 2] = m[8] * vx + m[9] * vy + m[10] * vz;
    }
  };
  rotate(state.lastGrad);
  rotate(state.lastUpdate);
}

// Pure forward pass of LearnedOptimizer(width=96, depth=1) with zero allocations.
// Matches PyTorch `network.py` (including unmasked `update` on pinned vertices;
// callers mask via `give` when applying displacements).
export function nedoForward(weights, gradient, state, maxLogScale = NEDO_MAX_LOG_SCALE) {
  const { count, graph, pinned, rawGrad, features, encH, h0, v, mean, rBuf, n2Buf, mlpBuf, xBuf, normBuf, dirH, direction, pooled, tmpScaleH, tmpScaleOut, update, lastGrad, lastUpdate, logScale } = state;
  const w = weights.f64 ?? weights.fp32 ?? weights;
  const W = NEDO_WIDTH;
  const NW = count * W;

  let peak = 0;
  let freeCount = 0;
  for (let i = 0; i < count; i++) {
    const o = i * 3;
    if (pinned[i]) {
      rawGrad[o] = 0; rawGrad[o + 1] = 0; rawGrad[o + 2] = 0;
      continue;
    }
    const gx = gradient[o], gy = gradient[o + 1], gz = gradient[o + 2];
    if (Number.isFinite(gx) && Number.isFinite(gy) && Number.isFinite(gz) && Math.abs(gx) < 1e30 && Math.abs(gy) < 1e30 && Math.abs(gz) < 1e30) {
      freeCount++;
      rawGrad[o] = gx; rawGrad[o + 1] = gy; rawGrad[o + 2] = gz;
      const p = Math.max(Math.abs(gx), Math.abs(gy), Math.abs(gz));
      if (p > peak) peak = p;
    } else {
      rawGrad[o] = 0; rawGrad[o + 1] = 0; rawGrad[o + 2] = 0;
    }
  }

  let sumSq = 0;
  const invPeak = peak > 0 ? 1.0 / peak : 1.0;
  for (let i = 0; i < count; i++) {
    if (pinned[i]) continue;
    const o = i * 3;
    const sx = rawGrad[o] * invPeak;
    const sy = rawGrad[o + 1] * invPeak;
    const sz = rawGrad[o + 2] * invPeak;
    sumSq += sx * sx + sy * sy + sz * sz;
  }
  const gradRms = Math.max(peak * Math.sqrt(Math.max(sumSq / Math.max(freeCount * 3, 1), F32_TINY)), F32_TINY);
  const s0 = Math.max(Math.exp(logScale[0]), F32_TINY);
  const s1 = Math.max(Math.exp(logScale[1]), F32_TINY);
  const s2 = Math.max(Math.exp(logScale[2]), F32_TINY);

  // 1. 9-channel normalized features
  for (let i = 0; i < count; i++) {
    const isPin = pinned[i];
    const pOff = i * 3;
    const fOff = i * 9;
    features[fOff] = softClip(rawGrad[pOff] / gradRms);
    features[fOff + 1] = softClip(rawGrad[pOff + 1] / gradRms);
    features[fOff + 2] = softClip(rawGrad[pOff + 2] / gradRms);
    features[fOff + 3] = softClip((isPin ? 0 : lastGrad[pOff]) / gradRms);
    features[fOff + 4] = softClip((isPin ? 0 : lastGrad[pOff + 1]) / gradRms);
    features[fOff + 5] = softClip((isPin ? 0 : lastGrad[pOff + 2]) / gradRms);
    features[fOff + 6] = softClip((isPin ? 0 : lastUpdate[pOff]) / s0);
    features[fOff + 7] = softClip((isPin ? 0 : lastUpdate[pOff + 1]) / s1);
    features[fOff + 8] = softClip((isPin ? 0 : lastUpdate[pOff + 2]) / s2);
  }

  // 2. input_encoder -> h0 -> norm1 -> v
  matmulBatch(features, encH, count, w, WEIGHT_OFFSETS.inputEnc0W, WEIGHT_OFFSETS.inputEnc0B, 9, W);
  applySilu(encH, NW);
  matmulBatch(encH, h0, count, w, WEIGHT_OFFSETS.inputEnc2W, WEIGHT_OFFSETS.inputEnc2B, W, W);
  layerNormAll(h0, v, count, w, WEIGHT_OFFSETS.norm1W, WEIGHT_OFFSETS.norm1B, W);

  // 3. MeshGraph 1-ring neighbor mean aggregation
  const { rowPtr, colIndices } = graph;
  for (let i = 0; i < count; i++) {
    const rs = rowPtr[i];
    const re = rowPtr[i + 1];
    const invDeg = 1.0 / Math.max(re - rs, 1);
    const mOff = i * W;
    for (let c = 0; c < W; c++) mean[mOff + c] = 0;
    for (let k = rs; k < re; k++) {
      const nb = colIndices[k] * W;
      for (let c = 0; c < W; c++) mean[mOff + c] += v[nb + c];
    }
    for (let c = 0; c < W; c++) mean[mOff + c] *= invDeg;
  }

  // 4. MeanGraphBlock -> output_norm -> direction_head
  matmulBatch(mean, rBuf, count, w, WEIGHT_OFFSETS.projW, WEIGHT_OFFSETS.projB, W, W);
  addInPlace(rBuf, h0, NW);
  layerNormAll(rBuf, n2Buf, count, w, WEIGHT_OFFSETS.norm2W, WEIGHT_OFFSETS.norm2B, W);
  matmulBatch(n2Buf, mlpBuf, count, w, WEIGHT_OFFSETS.mlp0W, WEIGHT_OFFSETS.mlp0B, W, 4 * W);
  applyGelu(mlpBuf, NW * 4);
  matmulBatch(mlpBuf, xBuf, count, w, WEIGHT_OFFSETS.mlp2W, WEIGHT_OFFSETS.mlp2B, 4 * W, W);
  addInPlace(xBuf, rBuf, NW);
  layerNormAll(xBuf, normBuf, count, w, WEIGHT_OFFSETS.outNormW, WEIGHT_OFFSETS.outNormB, W);
  matmulBatch(normBuf, dirH, count, w, WEIGHT_OFFSETS.dir0W, WEIGHT_OFFSETS.dir0B, W, W);
  applySilu(dirH, NW);
  matmulBatch(dirH, direction, count, w, WEIGHT_OFFSETS.dir2W, WEIGHT_OFFSETS.dir2B, W, 3);
  applyTanh(direction, count * 3);

  // 5. Global mean pool -> scale_head -> log_scale
  pooled.fill(0);
  for (let i = 0; i < count; i++) {
    const off = i * W;
    for (let c = 0; c < W; c++) pooled[c] += normBuf[off + c];
  }
  const invN = count > 0 ? 1.0 / count : 1.0;
  for (let c = 0; c < W; c++) pooled[c] *= invN;
  matmulBatch(pooled, tmpScaleH, 1, w, WEIGHT_OFFSETS.scale0W, WEIGHT_OFFSETS.scale0B, W, W);
  applySilu(tmpScaleH, W);
  matmulBatch(tmpScaleH, tmpScaleOut, 1, w, WEIGHT_OFFSETS.scale2W, WEIGHT_OFFSETS.scale2B, W, 3);
  const upperLogScale = Math.max(NEDO_MIN_LOG_SCALE, Math.min(NEDO_MAX_LOG_SCALE, maxLogScale));
  for (let c = 0; c < 3; c++) {
    const zOut = tmpScaleOut[c];
    const prev = logScale[c];
    const controller = Number.isFinite(zOut) ? 2.0 * Math.tanh(zOut * 0.5) - 1.0 : 0;
    logScale[c] = Math.min(upperLogScale, Math.max((Number.isFinite(prev) ? prev : -9.21034) + controller, NEDO_MIN_LOG_SCALE));
  }
  const ux = Math.exp(logScale[0]);
  const uy = Math.exp(logScale[1]);
  const uz = Math.exp(logScale[2]);
  for (let i = 0; i < count; i++) {
    const o = i * 3;
    update[o] = ux * direction[o];
    update[o + 1] = uy * direction[o + 1];
    update[o + 2] = uz * direction[o + 2];
  }
  return { update, rawGrad, gradRms };
}

// Single NeDO optimization iteration updating `x` in place and masking by `give`.
export function nedoStep(x, inertial, targets, give, weights, state, { dt, gravity, maxStep = 0.05 }) {
  const { count, rest, grad, rawGrad, update, lastGrad, lastUpdate } = state;
  computeClothGradient(x, inertial, targets, give ? null : state.pinned, rest, dt, gravity, grad);
  // Mask pins strictly with free-weight give[i] = 1 - pin[i]
  if (give) {
    for (let i = 0; i < count; i++) {
      const g = give[i];
      if (g < 1) {
        const o = i * 3;
        grad[o] *= g; grad[o + 1] *= g; grad[o + 2] *= g;
      }
    }
  }
  const maxLogScale = Math.log(Math.max(maxStep, 1e-4));
  nedoForward(weights, grad, state, maxLogScale);
  const maxSq = maxStep * maxStep;
  for (let i = 0; i < count; i++) {
    const g = give ? give[i] : state.pinned[i] ? 0 : 1;
    const o = i * 3;
    if (g <= 0) {
      lastGrad[o] = 0; lastGrad[o + 1] = 0; lastGrad[o + 2] = 0;
      lastUpdate[o] = 0; lastUpdate[o + 1] = 0; lastUpdate[o + 2] = 0;
      continue;
    }
    let dx = update[o] * g;
    let dy = update[o + 1] * g;
    let dz = update[o + 2] * g;
    const sq = dx * dx + dy * dy + dz * dz;
    if (sq > maxSq && maxStep > 0) {
      const s = maxStep / Math.sqrt(sq);
      dx *= s; dy *= s; dz *= s;
    }
    if (Number.isFinite(dx) && Number.isFinite(dy) && Number.isFinite(dz)) {
      x[o] += dx; x[o + 1] += dy; x[o + 2] += dz;
      lastGrad[o] = rawGrad[o]; lastGrad[o + 1] = rawGrad[o + 1]; lastGrad[o + 2] = rawGrad[o + 2];
      lastUpdate[o] = dx; lastUpdate[o + 1] = dy; lastUpdate[o + 2] = dz;
    }
  }
}

// ── Spatial-hash non-adjacent self-collision & capsule guard ──

function isExcluded(state, a, b) {
  const start = state.exPtr[a];
  const end = state.exPtr[a + 1];
  for (let k = start; k < end; k++) if (state.exIds[k] === b) return true;
  return false;
}

export function resolveSelfCollisions(x, give, state, thickness = 0.012) {
  const { count, cellHead, cellStamp, cellNext } = state;
  if (count < 2 || !(thickness > 0)) return 0;
  const invCell = 1.0 / thickness;
  const minSq = thickness * thickness;
  const stamp = ++state.stamp;
  if (stamp === 0) {
    cellStamp.fill(0);
    state.stamp = 1;
  }
  const activeStamp = state.stamp;
  for (let i = 0; i < count; i++) {
    const o = i * 3;
    const cx = Math.floor(x[o] * invCell);
    const cy = Math.floor(x[o + 1] * invCell);
    const cz = Math.floor(x[o + 2] * invCell);
    const h = (Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663) ^ Math.imul(cz, 83492791)) & HASH_MASK;
    cellNext[i] = cellStamp[h] === activeStamp ? cellHead[h] : -1;
    cellHead[h] = i;
    cellStamp[h] = activeStamp;
  }
  let resolved = 0;
  for (let i = 0; i < count; i++) {
    const wi = give[i];
    const o = i * 3;
    const xi = x[o], yi = x[o + 1], zi = x[o + 2];
    const cx = Math.floor(xi * invCell);
    const cy = Math.floor(yi * invCell);
    const cz = Math.floor(zi * invCell);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const h = (Math.imul(cx + dx, 73856093) ^ Math.imul(cy + dy, 19349663) ^ Math.imul(cz + dz, 83492791)) & HASH_MASK;
          if (cellStamp[h] !== activeStamp) continue;
          for (let j = cellHead[h]; j >= 0; j = cellNext[j]) {
            if (j <= i) continue;
            const wj = give[j];
            const wSum = wi + wj;
            if (wSum <= 0) continue;
            if (isExcluded(state, i, j)) continue;
            const p = j * 3;
            const rx = x[p] - x[o];
            const ry = x[p + 1] - x[o + 1];
            const rz = x[p + 2] - x[o + 2];
            const sq = rx * rx + ry * ry + rz * rz;
            if (sq >= minSq) continue;
            const d = Math.sqrt(sq);
            let nx, ny, nz;
            if (d > 1e-8) {
              nx = rx / d; ny = ry / d; nz = rz / d;
            } else {
              nx = 0; ny = 0; nz = 1;
            }
            const push = (thickness - d) / wSum;
            x[o] -= nx * push * wi;
            x[o + 1] -= ny * push * wi;
            x[o + 2] -= nz * push * wi;
            x[p] += nx * push * wj;
            x[p + 1] += ny * push * wj;
            x[p + 2] += nz * push * wj;
            resolved++;
          }
        }
      }
    }
  }
  return resolved;
}

export function resolveCapsules(x, give, capsules, capsuleCount, thickness = 0.012) {
  let resolved = 0;
  const count = give.length;
  for (let c = 0; c < capsuleCount; c++) {
    const k = c * 7;
    const ax = capsules[k], ay = capsules[k + 1], az = capsules[k + 2];
    const abx = capsules[k + 3] - ax, aby = capsules[k + 4] - ay, abz = capsules[k + 5] - az;
    const ll = abx * abx + aby * aby + abz * abz;
    const r = capsules[k + 6] + thickness;
    const rSq = r * r;
    for (let i = 0; i < count; i++) {
      if (give[i] <= 0) continue;
      const o = i * 3;
      const px = x[o] - ax, py = x[o + 1] - ay, pz = x[o + 2] - az;
      let t = ll > 1e-18 ? (px * abx + py * aby + pz * abz) / ll : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const nx = px - abx * t, ny = py - aby * t, nz = pz - abz * t;
      const sq = nx * nx + ny * ny + nz * nz;
      if (sq >= rSq) continue;
      const d = Math.sqrt(sq);
      const out = (r - d) * give[i];
      if (d > 1e-9) {
        x[o] += (nx / d) * out;
        x[o + 1] += (ny / d) * out;
        x[o + 2] += (nz / d) * out;
      } else {
        // Pick an axis perpendicular to the capsule segment so vertical limbs push radially out
        let rx = aby, ry = -abx, rz = 0;
        let rl = Math.hypot(rx, ry, rz);
        if (rl < 1e-9) {
          rx = 0; ry = abz; rz = -aby;
          rl = Math.hypot(rx, ry, rz);
        }
        if (rl < 1e-9) {
          rx = 1; ry = 0; rz = 0; rl = 1;
        }
        x[o] += (rx / rl) * out;
        x[o + 1] += (ry / rl) * out;
        x[o + 2] += (rz / rl) * out;
      }
      resolved++;
    }
  }
  return resolved;
}
