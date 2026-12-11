// A prototype of the proposed space light (docs/superpowers/specs/2026-12-11-space-light-design.md),
// for scripts/preview/space-light.html only: nothing in src/ imports it. Each part is
// switched by a uniform or a flag, so "today" is the map's own rig, untouched.

import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Spherical harmonics, three's order and basis (SphericalHarmonics3.getBasisAt):
// radiance coefficients, which three's LightProbe takes and turns to irradiance.
export function shBasis(x, y, z, out = new Float64Array(9)) {
  out[0] = 0.282095;
  out[1] = 0.488603 * y;
  out[2] = 0.488603 * z;
  out[3] = 0.488603 * x;
  out[4] = 1.092548 * x * y;
  out[5] = 1.092548 * y * z;
  out[6] = 0.315392 * (3 * z * z - 1);
  out[7] = 1.092548 * x * z;
  out[8] = 0.546274 * (x * x - y * y);
  return out;
}
export const shZero = () => Array.from({ length: 9 }, () => [0, 0, 0]);
export function shAdd(a, b, k = 1) {
  for (let i = 0; i < 9; i++) for (let c = 0; c < 3; c++) a[i][c] += k * b[i][c];
  return a;
}
// irradiance at a direction, as three's shGetIrradianceAt
export function shIrradiance(sh, x, y, z) {
  const out = [0, 0, 0];
  for (let c = 0; c < 3; c++)
    out[c] =
      sh[0][c] * 0.886227 +
      2 * 0.511664 * (sh[1][c] * y + sh[2][c] * z + sh[3][c] * x) +
      2 * 0.429043 * (sh[4][c] * x * y + sh[5][c] * y * z + sh[7][c] * x * z) +
      sh[6][c] * (0.743125 * z * z - 0.247708) +
      sh[8][c] * 0.429043 * (x * x - y * y);
  return out;
}

const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const linearOf = (hex) => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};

// The sky's light as SH: its picture read once (a sphere's UVs, as the space
// environment's sky sphere wears it), each texel by the solid angle it covers.
export function skySH(image, { w = 128, h = 64, gain = 1 } = {}) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d', { willReadFrequently: true });
  // (decoded flipped for the GPU, lib/three/textures.js: put upright to read)
  g.translate(0, h);
  g.scale(1, -1);
  g.drawImage(image, 0, 0, w, h);
  const px = g.getImageData(0, 0, w, h).data;
  const sh = shZero();
  const b = new Float64Array(9);
  for (let j = 0; j < h; j++) {
    const theta = ((j + 0.5) / h) * Math.PI; // from +y down
    const dA = ((2 * Math.PI) / w) * (Math.PI / h) * Math.sin(theta);
    for (let i = 0; i < w; i++) {
      const phi = ((i + 0.5) / w) * 2 * Math.PI;
      // SphereGeometry: x = −cos(phi) sin(theta), y = cos(theta), z = sin(phi) sin(theta)
      const x = -Math.cos(phi) * Math.sin(theta);
      const y = Math.cos(theta);
      const z = Math.sin(phi) * Math.sin(theta);
      shBasis(x, y, z, b);
      const k = (j * w + i) * 4;
      const rgb = [lin(px[k] / 255), lin(px[k + 1] / 255), lin(px[k + 2] / 255)];
      for (let n = 0; n < 9; n++) for (let c = 0; c < 3; c++) sh[n][c] += rgb[c] * gain * b[n] * dA;
    }
  }
  return sh;
}

// A lit planet's light at a point, as SH: the cap of it seen from there,
// sampled evenly in solid angle; each ray's spot on the ground Lambertian
// under the star (albedo · E · cos / π). Exact at any distance, crescent and
// terminator included. `toCentre`: from the point to the planet's centre;
// `sun`: the way toward its star; `E`: the star's irradiance there, linear RGB.
export function planetSH({ toCentre, R, sun, albedo, E, rings = 10, spokes = 20 }) {
  const sh = shZero();
  const d = Math.hypot(toCentre[0], toCentre[1], toCentre[2]);
  if (d <= R) return sh;
  const w = [toCentre[0] / d, toCentre[1] / d, toCentre[2] / d];
  const cosT = Math.sqrt(1 - (R / d) ** 2);
  // a frame round w
  const a = Math.abs(w[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = norm(cross(a, w));
  const v = cross(w, u);
  const omega = 2 * Math.PI * (1 - cosT);
  const n = rings * spokes;
  const b = new Float64Array(9);
  for (let i = 0; i < rings; i++) {
    const cz = 1 - ((i + 0.5) / rings) * (1 - cosT);
    const sz = Math.sqrt(Math.max(0, 1 - cz * cz));
    for (let j = 0; j < spokes; j++) {
      const ph = ((j + (i % 2) * 0.5) / spokes) * 2 * Math.PI;
      const dir = [u[0] * Math.cos(ph) * sz + v[0] * Math.sin(ph) * sz + w[0] * cz, u[1] * Math.cos(ph) * sz + v[1] * Math.sin(ph) * sz + w[1] * cz, u[2] * Math.cos(ph) * sz + v[2] * Math.sin(ph) * sz + w[2] * cz];
      // the near hit on the sphere: t = d·cz − sqrt(R² − d²(1 − cz²))
      const t = d * cz - Math.sqrt(Math.max(0, R * R - d * d * (1 - cz * cz)));
      const nrm = [(dir[0] * t - toCentre[0]) / R, (dir[1] * t - toCentre[1]) / R, (dir[2] * t - toCentre[2]) / R];
      const lit = Math.max(0, nrm[0] * sun[0] + nrm[1] * sun[1] + nrm[2] * sun[2]) / Math.PI;
      if (lit <= 0) continue;
      shBasis(dir[0], dir[1], dir[2], b);
      for (let m = 0; m < 9; m++) for (let c = 0; c < 3; c++) sh[m][c] += albedo[c] * E[c] * lit * b[m] * (omega / n);
    }
  }
  return sh;
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

// Light that is mostly from one side rings negative on the other in nine
// coefficients: a soft window on bands 1 and 2 (Sloan's), so no face goes
// below black.
export function shWindow(sh, k = [1, 0.9, 0.65]) {
  for (let i = 0; i < 9; i++) {
    const band = i === 0 ? 0 : i < 4 ? 1 : 2;
    for (let c = 0; c < 3; c++) sh[i][c] *= k[band];
  }
  return sh;
}

export function toProbe(sh, probe) {
  for (let i = 0; i < 9; i++) probe.sh.coefficients[i].set(sh[i][0], sh[i][1], sh[i][2]);
  return probe;
}

// ---------------------------------------------------------------------------
// The star as a planet's limb covers it: how much of its disc is seen, and
// the colour of what's left after the air it passes through (Rayleigh, by
// λ⁻⁴ at 680, 550 and 440 nm). Two circles on the sky, small-angle.
export function starSeen({ sun, sunRadius, planets }) {
  let k = 1;
  const tint = [1, 1, 1];
  for (const p of planets) {
    const d = Math.hypot(...p.toCentre);
    const to = p.toCentre.map((x) => x / d);
    const gamma = Math.acos(Math.max(-1, Math.min(1, to[0] * sun[0] + to[1] * sun[1] + to[2] * sun[2])));
    const rp = Math.asin(Math.min(1, p.R / d));
    k *= 1 - overlap(sunRadius, rp, gamma) / (Math.PI * sunRadius * sunRadius);
    // the ray to the star: its nearest pass to the centre, through the air's shell
    if (p.air && gamma < Math.PI / 2) {
      const h = d * Math.sin(gamma);
      const top = p.R * p.air.top;
      if (h < top) {
        const deep = Math.min(1, (top - Math.max(h, p.R)) / (top - p.R));
        const tau = p.air.density * 6 * deep ** 1.5;
        const beta = [0.175, 0.41, 1];
        for (let c = 0; c < 3; c++) tint[c] *= Math.exp(-tau * beta[c]);
      }
    }
  }
  return { k: Math.max(0, k), tint };
}
function overlap(r1, r2, d) {
  if (d >= r1 + r2) return 0;
  if (d <= Math.abs(r2 - r1)) return Math.PI * Math.min(r1, r2) ** 2;
  const a = r1 * r1 * Math.acos((d * d + r1 * r1 - r2 * r2) / (2 * d * r1));
  const b = r2 * r2 * Math.acos((d * d + r2 * r2 - r1 * r1) / (2 * d * r2));
  const c = 0.5 * Math.sqrt((-d + r1 + r2) * (d + r1 - r2) * (d - r1 + r2) * (d + r1 + r2));
  return a + b - c;
}

// ---------------------------------------------------------------------------
// Occlusion baked to the corners: rays from each vertex over its hemisphere
// (cosine-weighted), against a tree of the model's own triangles, `reach`
// long. In the real thing this is a script at build time, into the GLB.
export function bakeAO(root, { rays = 32, reach = 0.06, lift = 0.01, again = false, cull = true } = {}) {
  root.updateMatrixWorld(true);
  const meshes = [];
  const tris = [];
  const p = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position || o.userData.noPaint) return;
    meshes.push(o);
    const g = o.geometry;
    const pos = g.attributes.position;
    const idx = g.index;
    const at = (i) => p.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).toArray();
    const n = idx ? idx.count : pos.count;
    for (let i = 0; i < n; i += 3) {
      const a = at(idx ? idx.getX(i) : i);
      const b = at(idx ? idx.getX(i + 1) : i + 1);
      const c = at(idx ? idx.getX(i + 2) : i + 2);
      tris.push(...a, ...b, ...c);
    }
  });
  const bvh = buildBVH(Float32Array.from(tris));
  const nrm = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  let total = 0;
  for (const o of meshes) {
    const g = o.geometry;
    if (g.attributes.aoBake && !again) continue;
    const pos = g.attributes.position;
    const nor = g.attributes.normal;
    nm.getNormalMatrix(o.matrixWorld);
    const ao = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      if (nor) nrm.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      else nrm.set(0, 1, 0);
      const n = [nrm.x, nrm.y, nrm.z];
      const a = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
      const t = norm(cross(a, n));
      const s = cross(n, t);
      const ox = p.x + n[0] * reach * lift;
      const oy = p.y + n[1] * reach * lift;
      const oz = p.z + n[2] * reach * lift;
      let open = 0;
      for (let r = 0; r < rays; r++) {
        // (a Hammersley set turned per vertex: even, and no two corners alike)
        const u1 = (r + 0.5) / rays;
        let bits = r;
        bits = ((bits << 16) | (bits >>> 16)) >>> 0;
        bits = (((bits & 0x55555555) << 1) | ((bits & 0xaaaaaaaa) >>> 1)) >>> 0;
        bits = (((bits & 0x33333333) << 2) | ((bits & 0xcccccccc) >>> 2)) >>> 0;
        bits = (((bits & 0x0f0f0f0f) << 4) | ((bits & 0xf0f0f0f0) >>> 4)) >>> 0;
        bits = (((bits & 0x00ff00ff) << 8) | ((bits & 0xff00ff00) >>> 8)) >>> 0;
        const u2 = (bits / 4294967296 + i * 0.618034) % 1;
        const rr = Math.sqrt(u1);
        const ph = 2 * Math.PI * u2;
        const lx = rr * Math.cos(ph);
        const ly = rr * Math.sin(ph);
        const lz = Math.sqrt(Math.max(0, 1 - u1));
        const dx = t[0] * lx + s[0] * ly + n[0] * lz;
        const dy = t[1] * lx + s[1] * ly + n[1] * lz;
        const dz = t[2] * lx + s[2] * ly + n[2] * lz;
        if (!anyHit(bvh, ox, oy, oz, dx, dy, dz, reach, cull)) open++;
      }
      ao[i] = open / rays;
    }
    g.setAttribute('aoBake', new THREE.BufferAttribute(ao, 1));
    total += pos.count;
  }
  return { vertices: total, triangles: tris.length / 9 };
}

// Jimenez's multi-bounce fit (as the shader's), for a grey albedo
export function multiBounce(ao, albedo = 0.5) {
  const a = 2.0404 * albedo - 0.3324;
  const b = -4.7951 * albedo + 0.6417;
  const c = 2.7552 * albedo + 0.6903;
  return Math.min(1, Math.max(0, ao * ((ao * a + b) * ao + c)));
}

// The model's occlusion as its surface sees it: each triangle by its area,
// the fit applied. 1 / this is how far the ambient is raised, capped.
export function aoLevel(root, { cap = 1.35 } = {}) {
  let area = 0;
  let sum = 0;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  root.traverse((o) => {
    const g = o.isMesh && o.geometry;
    const ao = g?.attributes?.aoBake?.array;
    if (!ao) return;
    const pos = g.attributes.position;
    const idx = g.index;
    const n = idx ? idx.count : pos.count;
    for (let i = 0; i < n; i += 3) {
      const i0 = idx ? idx.getX(i) : i;
      const i1 = idx ? idx.getX(i + 1) : i + 1;
      const i2 = idx ? idx.getX(i + 2) : i + 2;
      a.fromBufferAttribute(pos, i0);
      b.fromBufferAttribute(pos, i1).sub(a);
      c.fromBufferAttribute(pos, i2).sub(a);
      const ar = b.cross(c).length() / 2;
      area += ar;
      sum += (ar * (multiBounce(ao[i0]) + multiBounce(ao[i1]) + multiBounce(ao[i2]))) / 3;
    }
  });
  const mean = area ? sum / area : 1;
  return { mean, lift: Math.min(cap, 1 / Math.max(mean, 1e-3)) };
}

function buildBVH(tris) {
  const n = tris.length / 9;
  const order = new Uint32Array(n);
  const cen = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    order[i] = i;
    for (let k = 0; k < 3; k++) cen[i * 3 + k] = (tris[i * 9 + k] + tris[i * 9 + 3 + k] + tris[i * 9 + 6 + k]) / 3;
  }
  const box = [];
  const kids = [];
  const span = [];
  const build = (lo, hi) => {
    const id = span.length / 2;
    span.push(lo, hi);
    kids.push(-1, -1);
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = lo; i < hi; i++) {
      const t = order[i] * 9;
      for (let v = 0; v < 9; v += 3)
        for (let k = 0; k < 3; k++) {
          b[k] = Math.min(b[k], tris[t + v + k]);
          b[k + 3] = Math.max(b[k + 3], tris[t + v + k]);
        }
    }
    box.push(...b);
    if (hi - lo <= 4) return id;
    const ext = [b[3] - b[0], b[4] - b[1], b[5] - b[2]];
    const ax = ext[0] > ext[1] ? (ext[0] > ext[2] ? 0 : 2) : ext[1] > ext[2] ? 1 : 2;
    const part = Array.from(order.subarray(lo, hi)).sort((x, y) => cen[x * 3 + ax] - cen[y * 3 + ax]);
    order.set(part, lo);
    const mid = (lo + hi) >> 1;
    const l = build(lo, mid);
    const r = build(mid, hi);
    kids[id * 2] = l;
    kids[id * 2 + 1] = r;
    return id;
  };
  build(0, n);
  return { tris, order, box: Float32Array.from(box), kids: Int32Array.from(kids), span: Int32Array.from(span) };
}
const stack = new Int32Array(128);
function anyHit(T, ox, oy, oz, dx, dy, dz, tmax, cull) {
  const ix = 1 / dx;
  const iy = 1 / dy;
  const iz = 1 / dz;
  let sp = 0;
  stack[sp++] = 0;
  while (sp) {
    const id = stack[--sp];
    const b = id * 6;
    let t0 = ((ix >= 0 ? T.box[b] : T.box[b + 3]) - ox) * ix;
    let t1 = ((ix >= 0 ? T.box[b + 3] : T.box[b]) - ox) * ix;
    const y0 = ((iy >= 0 ? T.box[b + 1] : T.box[b + 4]) - oy) * iy;
    const y1 = ((iy >= 0 ? T.box[b + 4] : T.box[b + 1]) - oy) * iy;
    if (y0 > t0) t0 = y0;
    if (y1 < t1) t1 = y1;
    const z0 = ((iz >= 0 ? T.box[b + 2] : T.box[b + 5]) - oz) * iz;
    const z1 = ((iz >= 0 ? T.box[b + 5] : T.box[b + 2]) - oz) * iz;
    if (z0 > t0) t0 = z0;
    if (z1 < t1) t1 = z1;
    if (t0 > t1 || t1 < 0 || t0 > tmax) continue;
    const l = T.kids[id * 2];
    if (l < 0) {
      for (let i = T.span[id * 2]; i < T.span[id * 2 + 1]; i++) if (hitTri(T.tris, T.order[i] * 9, ox, oy, oz, dx, dy, dz, tmax, cull)) return true;
    } else {
      stack[sp++] = l;
      stack[sp++] = T.kids[id * 2 + 1];
    }
  }
  return false;
}
function hitTri(t, k, ox, oy, oz, dx, dy, dz, tmax, cull) {
  const e1x = t[k + 3] - t[k];
  const e1y = t[k + 4] - t[k + 1];
  const e1z = t[k + 5] - t[k + 2];
  const e2x = t[k + 6] - t[k];
  const e2y = t[k + 7] - t[k + 1];
  const e2z = t[k + 8] - t[k + 2];
  const px = dy * e2z - dz * e2y;
  const py = dz * e2x - dx * e2z;
  const pz = dx * e2y - dy * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  // (det > 0: the ray meets the triangle's front. A back met first means the
  // corner is under a plate laid on the hull, hidden: that ray is let through)
  if (cull ? det < 1e-12 : Math.abs(det) < 1e-12) return false;
  const inv = 1 / det;
  const sx = ox - t[k];
  const sy = oy - t[k + 1];
  const sz = oz - t[k + 2];
  const u = (sx * px + sy * py + sz * pz) * inv;
  if (u < 0 || u > 1) return false;
  const qx = sy * e1z - sz * e1y;
  const qy = sz * e1x - sx * e1z;
  const qz = sx * e1y - sy * e1x;
  const v = (dx * qx + dy * qy + dz * qz) * inv;
  if (v < 0 || u + v > 1) return false;
  const tt = (e2x * qx + e2y * qy + e2z * qz) * inv;
  return tt > 1e-6 && tt < tmax;
}

// ---------------------------------------------------------------------------
// The finish, on top of whatever the material is already taught (the livery,
// then the house look): Frostbite's Disney diffuse and its micro-occluded F90
// (Material.hlsl, MaterialDataDefinitions.hlsl), the baked occlusion with the
// multi-bounce fit and Lagarde's specular occlusion (CommonLighting.hlsl), and
// the house's shade tinted by the light probe's colour toward the face. Each
// weighted by a uniform, so 0 is the material as it was.
export const FINISH = {
  uBurley: { value: 0 },
  // (Frostbite's renormalisation, 1/1.51 at rough: 0 keeps Lambert's level, as the house look was tuned on)
  uBurleyEnergy: { value: 0 },
  uF90: { value: 0 },
  uAoBake: { value: 0 },
  uProbeShade: { value: 0 },
  uProbeMean: { value: new THREE.Vector3(1, 1, 1) },
  // (occlusion only takes light away: the ambient raised by the model's mean, so the average stays)
  uAoLift: { value: 1 },
};
const DECLARE_FS = `
uniform float uBurley;
uniform float uBurleyEnergy;
uniform float uF90;
uniform float uAoBake;
uniform float uProbeShade;
uniform vec3 uProbeMean;
uniform float uAoLift;
varying float vAoBake;
float slBurley(float nv, float nl, float lh, float lr) {
  float bias = 0.5 * lr;
  float energy = mix(1.0, mix(1.0, 1.0 / 1.51, lr), uBurleyEnergy);
  float fd90 = bias + 2.0 * lh * lh * lr;
  float ls = 1.0 + (fd90 - 1.0) * pow(1.0 - nl, 5.0);
  float vs = 1.0 + (fd90 - 1.0) * pow(1.0 - nv, 5.0);
  return ls * vs * energy;
}
vec3 slMultiBounce(vec3 alb, float ao) {
  vec3 a = 2.0404 * alb - 0.3324;
  vec3 b = -4.7951 * alb + 0.6417;
  vec3 c = 2.7552 * alb + 0.6903;
  return clamp(ao * ((ao * a + b) * ao + c), 0.0, 1.0);
}`;
const BURLEY_FROM = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );';
const BURLEY_TO = `{
  float slNV = saturate( dot( geometryNormal, geometryViewDir ) );
  float slLH = saturate( dot( directLight.direction, halfDir ) );
  float slB = mix( 1.0, slBurley( slNV, dotNL, slLH, material.roughness ), uBurley );
  reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F ) * slB;
}`;
const AO = `
#ifdef STANDARD
{
  float slAo = mix( 1.0, vAoBake, uAoBake );
  float slNV = saturate( dot( geometryNormal, geometryViewDir ) );
  reflectedLight.indirectDiffuse *= slMultiBounce( material.diffuseColor, slAo ) * uAoLift;
  reflectedLight.indirectSpecular *= computeSpecularOcclusion( slNV, slAo, material.roughness );
}
#endif`;
const SHADE_FROM = 'lkAlbedo * uLookShadow, lkShade)';
const SHADE_TO = `lkAlbedo * uLookShadow * slShade( normal ) * slMultiBounce( lkAlbedo, mix( 1.0, vAoBake, uAoBake ) ) * uAoLift, lkShade)`;
const SHADE_FN = `
vec3 slShade( vec3 nView ) {
  #if defined( USE_LIGHT_PROBES )
    vec3 n = inverseTransformDirection( nView, viewMatrix );
    vec3 irr = max( shGetIrradianceAt( n, lightProbe ), vec3( 0.0 ) );
    return mix( vec3( 1.0 ), clamp( irr / max( uProbeMean, vec3( 1e-4 ) ), 0.3, 3.0 ), uProbeShade );
  #else
    return vec3( 1.0 );
  #endif
}`;

export function teachFinish(material) {
  if (!material || material.userData.spaceLight || !material.isMeshStandardMaterial) return false;
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey;
  material.onBeforeCompile = function (sh, r) {
    before?.call(this, sh, r);
    Object.assign(sh.uniforms, FINISH);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aoBake;\nvarying float vAoBake;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAoBake = aoBake;');
    let fs = sh.fragmentShader.replace('#include <common>', `#include <common>${DECLARE_FS}`);
    fs = fs.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>`);
    // (expanded here so the direct diffuse line can be found)
    fs = fs.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(BURLEY_FROM, BURLEY_TO));
    fs = fs.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\nmaterial.specularF90 = mix( material.specularF90, saturate( 50.0 * dot( material.specularColor, vec3( 0.33 ) ) ), uF90 );`);
    fs = fs.replace('#include <aomap_fragment>', `#include <aomap_fragment>${AO}`);
    if (fs.includes(SHADE_FROM)) fs = fs.replace(SHADE_FROM, SHADE_TO).replace('#include <lights_pars_begin>', `#include <lights_pars_begin>${SHADE_FN}`);
    sh.fragmentShader = fs;
  };
  material.customProgramCacheKey = function () {
    return `${key ? key.call(this) : ''}|spaceLight`;
  };
  material.userData.spaceLight = true;
  material.needsUpdate = true;
  return true;
}

// ---------------------------------------------------------------------------
// The probe that flies with you: the scene round the ship (the ship itself
// and the sky hidden, the space environment behind as the sky it reflects),
// drawn into a cube a face a frame and prefiltered once the six are in.
export function createLocalProbe(renderer, { size = 128 } = {}) {
  const cube = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType });
  const cam = new THREE.CubeCamera(0.02, 60000, cube);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let out = null;
  return {
    capture(scene, at, { hide = [], background = null } = {}) {
      const was = hide.map((o) => o.visible);
      for (const o of hide) o.visible = false;
      const bg = scene.background;
      const env = scene.environment;
      scene.background = background;
      cam.position.copy(at);
      cam.update(renderer, scene);
      scene.background = bg;
      scene.environment = env;
      hide.forEach((o, i) => (o.visible = was[i]));
      const next = pmrem.fromCubemap(cube.texture, out ?? undefined);
      out = next;
      return next.texture;
    },
    dispose() {
      cube.dispose();
      out?.dispose();
      pmrem.dispose();
    },
  };
}

// The key's shadow from the ship you fly alone: an orthographic box round its
// bounding sphere along the light, snapped to whole texels so it doesn't crawl.
export function fitShadow(light, object, { size = 2048, radius = 3 } = {}) {
  const sphere = new THREE.Box3().setFromObject(object).getBoundingSphere(new THREE.Sphere());
  const r = sphere.radius * 1.05;
  const dir = light.position.clone().sub(light.target.position).normalize();
  light.target.position.copy(sphere.center);
  light.position.copy(sphere.center).addScaledVector(dir, r * 3);
  light.target.updateMatrixWorld();
  light.updateMatrixWorld();
  const c = light.shadow.camera;
  c.left = -r;
  c.right = r;
  c.top = r;
  c.bottom = -r;
  c.near = r * 0.5;
  c.far = r * 6;
  c.updateProjectionMatrix();
  light.shadow.mapSize.set(size, size);
  light.shadow.radius = radius;
  light.shadow.bias = -0.0004;
  light.shadow.normalBias = (2 * r) / size;
  light.castShadow = true;
  return sphere;
}
