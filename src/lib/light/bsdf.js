// The reference surface: how the reference renderer (scripts/light/) has a
// hull's metal, paint and glass take light. It is the physically based model
// the real-time materials approximate (glTF's metallic-roughness, three's
// MeshStandardMaterial), carried to where they stop, so the bench can say
// how far each real-time path is from right. Pure, no three: directions are
// [x, y, z] in the surface's own frame, z its normal.
//
// The specular lobe is GGX (Walter et al. 2007) with the height-correlated
// Smith shadowing (Heitz 2014) and Schlick's Fresnel, α = roughness² as glTF
// has it. One bounce off the microfacets loses energy as roughness grows (a
// rough white metal under a white sky comes out grey), so the reference adds
// back the light that scatters between facets as Kulla and Conty do
// (“Revisiting Physically Based Shading at Imageworks”, SIGGRAPH 2017): a
// lobe of (1 − E(μo))(1 − E(μi)) / (π (1 − Eavg)), coloured by the average
// Fresnel. A dielectric's diffuse is what the coat lets through on the way in
// and out, the same paper's coupling, so a white paint is never brighter than
// white. A white metal under a white sky is then white at every roughness:
// the white-furnace test (bsdf.test.js).
//
// GGX_MIN: the least α (a mirror is drawn as a very sharp lobe)
// ggxD(cosH, a), smithV(cosL, cosV, a) (G / 4 cosL cosV), schlick(f0, cosD) → the lobe's terms
// albedoE(mu, rough) → the GGX lobe's directional albedo with F = 1 (a table, made once)
// albedoAvg(rough) → its cosine-weighted average over the hemisphere
// surfaceOf({ base, metal, rough, f0? }) → { spec: F0, diffuse, rough, a }: glTF's metallic-roughness read as
//   the reference reads it (F0 mixed from 0.04 by metalness, diffuse base·(1 − metal))
// evaluate(s, wo, wi) → [r, g, b], the BSDF times cos(wi) (wo toward the eye, wi toward the light)
// sampleDir(s, wo, u1, u2, u3) → { wi, pdf }: a direction drawn from the lobes in proportion to how much
//   each sends back (visible normals, Heitz 2018, for the specular; cosine for the diffuse)
// pdfOf(s, wo, wi) → that draw's density

export const GGX_MIN = 1e-3;
const PI = Math.PI;
const clamp01 = (v) => Math.min(1, Math.max(0, v));

export function ggxD(cosH, a) {
  if (cosH <= 0) return 0;
  const a2 = a * a;
  const t = cosH * cosH * (a2 - 1) + 1;
  return a2 / (PI * t * t);
}

export function smithV(cosL, cosV, a) {
  if (cosL <= 0 || cosV <= 0) return 0;
  const a2 = a * a;
  const gv = cosL * Math.sqrt(cosV * cosV * (1 - a2) + a2);
  const gl = cosV * Math.sqrt(cosL * cosL * (1 - a2) + a2);
  return 0.5 / (gv + gl);
}

export const schlick = (f0, cosD) => f0 + (1 - f0) * (1 - clamp01(cosD)) ** 5;

// ── the lobe's albedo, a table over (μ, roughness), integrated once ──
const N = 32;
// (two tables, the split sum: ∫ D V cos · F = f0 · A + B for Schlick's F, so E = A + B with F = 1, and a
// coat of any f0 takes f0 · A + B on its way)
let TABLE = null;
let TA = null;
let TB = null;
let AVG = null;
let AVGA = null;
let AVGB = null;
function makeTable() {
  TABLE = new Float64Array(N * N);
  TA = new Float64Array(N * N);
  TB = new Float64Array(N * N);
  AVG = new Float64Array(N);
  AVGA = new Float64Array(N);
  AVGB = new Float64Array(N);
  const S = 48; // (a 48 × 48 midpoint quadrature over visible normals: unbiased in h, smooth in μ)
  for (let j = 0; j < N; j++) {
    const rough = (j + 0.5) / N;
    const a = Math.max(GGX_MIN, rough * rough);
    let avg = 0;
    let avgA = 0;
    let avgB = 0;
    for (let i = 0; i < N; i++) {
      const mu = (i + 0.5) / N;
      const wo = [Math.sqrt(1 - mu * mu), 0, mu];
      let sum = 0;
      let sumB = 0;
      for (let p = 0; p < S; p++) {
        for (let q = 0; q < S; q++) {
          const h = vndf(wo, a, (p + 0.5) / S, (q + 0.5) / S);
          const d = dot(wo, h);
          const wi = [2 * d * h[0] - wo[0], 2 * d * h[1] - wo[1], 2 * d * h[2] - wo[2]];
          if (wi[2] <= 0) continue;
          // (drawn from the visible normals, the estimator of ∫ D V cos is G2 / G1)
          const w = g2(wi[2], mu, a) / g1(mu, a);
          sum += w;
          sumB += w * (1 - Math.max(0, d)) ** 5;
        }
      }
      const e = sum / (S * S);
      const b = sumB / (S * S);
      TABLE[j * N + i] = e;
      TA[j * N + i] = e - b;
      TB[j * N + i] = b;
      avg += 2 * e * mu * (1 / N);
      avgA += 2 * (e - b) * mu * (1 / N);
      avgB += 2 * b * mu * (1 / N);
    }
    AVG[j] = avg;
    AVGA[j] = avgA;
    AVGB[j] = avgB;
  }
}
const lambda = (c, a) => {
  const c2 = c * c;
  return (-1 + Math.sqrt(1 + (a * a * (1 - c2)) / Math.max(1e-12, c2))) / 2;
};
const g1 = (c, a) => 1 / (1 + lambda(c, a));
const g2 = (cl, cv, a) => 1 / (1 + lambda(cl, a) + lambda(cv, a));

function lerpTable(mu, rough, table = null) {
  if (!TABLE) makeTable();
  const T = table ?? TABLE;
  const x = clamp01(mu) * N - 0.5;
  const y = clamp01(rough) * N - 0.5;
  const i = Math.max(0, Math.min(N - 2, Math.floor(x)));
  const j = Math.max(0, Math.min(N - 2, Math.floor(y)));
  const fx = clamp01(x - i);
  const fy = clamp01(y - j);
  const at = (jj, ii) => T[jj * N + ii];
  return (at(j, i) * (1 - fx) + at(j, i + 1) * fx) * (1 - fy) + (at(j + 1, i) * (1 - fx) + at(j + 1, i + 1) * fx) * fy;
}
export const albedoE = (mu, rough) => Math.min(1, lerpTable(mu, rough));
function avgOf(rough, table) {
  const y = clamp01(rough) * N - 0.5;
  const j = Math.max(0, Math.min(N - 2, Math.floor(y)));
  const f = clamp01(y - j);
  return table[j] * (1 - f) + table[j + 1] * f;
}
export function albedoAvg(rough) {
  if (!AVG) makeTable();
  return Math.min(1, avgOf(rough, AVG));
}
// the lobe's directional albedo with Schlick's F of `f0`, and its average
export const albedoF = (mu, rough, f0) => Math.min(1, f0 * lerpTable(mu, rough, TA ?? (makeTable(), TA)) + lerpTable(mu, rough, TB));
export function albedoFAvg(rough, f0) {
  if (!AVG) makeTable();
  return Math.min(1, f0 * avgOf(rough, AVGA) + avgOf(rough, AVGB));
}

export function surfaceOf({ base = [1, 1, 1], metal = 0, rough = 0.5, f0 = 0.04 }) {
  const m = clamp01(metal);
  const r = clamp01(rough);
  return {
    spec: [0, 1, 2].map((c) => f0 * (1 - m) + base[c] * m),
    diffuse: [0, 1, 2].map((c) => base[c] * (1 - m)),
    rough: r,
    a: Math.max(GGX_MIN, r * r),
  };
}

const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
function norm(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

export function evaluate(s, wo, wi) {
  const cl = wi[2];
  const cv = wo[2];
  if (cl <= 0 || cv <= 0) return [0, 0, 0];
  const h = norm([wo[0] + wi[0], wo[1] + wi[1], wo[2] + wi[2]]);
  const cd = dot(wi, h);
  const dv = ggxD(h[2], s.a) * smithV(cl, cv, s.a) * cl;
  const eo = albedoE(cv, s.rough);
  const ei = albedoE(cl, s.rough);
  const eavg = albedoAvg(s.rough);
  const ms = eavg < 1 ? ((1 - eo) * (1 - ei)) / (PI * (1 - eavg)) * cl : 0;
  const out = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const f0 = s.spec[c];
    const fs = schlick(f0, cd);
    // (the average Fresnel over the hemisphere for Schlick's, f0 + (1 − f0) / 21)
    const favg = f0 + (1 - f0) / 21;
    const fms = (favg * favg * eavg) / (1 - favg * (1 - eavg));
    // (what the coat lets through, in and out, over what it lets through on average: Kulla and Conty's
    // coupling, with the coat's own albedo, so the diffuse and the coat together send back all of a white)
    const so = albedoF(cv, s.rough, f0) + (1 - eo) * fms;
    const si = albedoF(cl, s.rough, f0) + (1 - ei) * fms;
    const sa = albedoFAvg(s.rough, f0) + (1 - eavg) * fms;
    const coat = sa < 1 ? ((1 - so) * (1 - si)) / (1 - sa) : 0;
    out[c] = dv * fs + ms * fms + (s.diffuse[c] / PI) * cl * coat;
  }
  return out;
}

// Heitz 2018, “Sampling the GGX Distribution of Visible Normals”
function vndf(wo, a, u1, u2) {
  const vh = norm([a * wo[0], a * wo[1], wo[2]]);
  const lensq = vh[0] * vh[0] + vh[1] * vh[1];
  const t1 = lensq > 0 ? [-vh[1] / Math.sqrt(lensq), vh[0] / Math.sqrt(lensq), 0] : [1, 0, 0];
  const t2 = [vh[1] * t1[2] - vh[2] * t1[1], vh[2] * t1[0] - vh[0] * t1[2], vh[0] * t1[1] - vh[1] * t1[0]];
  const r = Math.sqrt(u1);
  const phi = 2 * PI * u2;
  const p1 = r * Math.cos(phi);
  let p2 = r * Math.sin(phi);
  const sv = 0.5 * (1 + vh[2]);
  p2 = (1 - sv) * Math.sqrt(Math.max(0, 1 - p1 * p1)) + sv * p2;
  const p3 = Math.sqrt(Math.max(0, 1 - p1 * p1 - p2 * p2));
  const nh = [p1 * t1[0] + p2 * t2[0] + p3 * vh[0], p1 * t1[1] + p2 * t2[1] + p3 * vh[1], p1 * t1[2] + p2 * t2[2] + p3 * vh[2]];
  return norm([a * nh[0], a * nh[1], Math.max(1e-7, nh[2])]);
}

// how much of the draw goes to the specular: its share of what the surface sends back at this angle
function specShare(s, cv) {
  const e = albedoE(cv, s.rough);
  const spec = (s.spec[0] + s.spec[1] + s.spec[2]) / 3;
  const dif = (s.diffuse[0] + s.diffuse[1] + s.diffuse[2]) / 3;
  const ws = e * spec + (1 - e) * spec;
  const wd = dif * (1 - e * spec);
  const t = ws + wd;
  return t > 0 ? Math.min(0.98, Math.max(0.02, ws / t)) : 0.5;
}

export function pdfOf(s, wo, wi) {
  if (wi[2] <= 0 || wo[2] <= 0) return 0;
  const p = specShare(s, wo[2]);
  const h = norm([wo[0] + wi[0], wo[1] + wi[1], wo[2] + wi[2]]);
  const ps = (g1(wo[2], s.a) * Math.max(0, dot(wo, h)) * ggxD(h[2], s.a)) / wo[2] / (4 * Math.max(1e-9, dot(wo, h)));
  const pd = wi[2] / PI;
  return p * ps + (1 - p) * pd;
}

export function sampleDir(s, wo, u1, u2, u3) {
  const p = specShare(s, wo[2]);
  let wi;
  if (u3 < p) {
    const h = vndf(wo, s.a, u1, u2);
    const d = dot(wo, h);
    wi = [2 * d * h[0] - wo[0], 2 * d * h[1] - wo[1], 2 * d * h[2] - wo[2]];
  } else {
    const r = Math.sqrt(u1);
    const phi = 2 * PI * u2;
    wi = [r * Math.cos(phi), r * Math.sin(phi), Math.sqrt(Math.max(0, 1 - u1))];
  }
  return { wi, pdf: pdfOf(s, wo, wi) };
}
