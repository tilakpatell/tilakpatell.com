// Jagged mountain rock in TSL, shared by Mordor, Moria, Minas Tirith and the
// map: ridged-multifractal relief, stepped sedimentary strata, 3D Voronoi
// fracture crags (F2 - F1, its gradient analytic), a slope mask that leaves
// flat ground, roads, snow and water alone, soot / talus darkening in the
// cavities, and a snow dusting above a snow line. Read in world space from the
// position (a 3D lattice, so nothing is stretched on a cliff), pure TSL.
//
//   ROCKS                      palettes: basalt, limestone, slate ({ dark, mid, light } linear rgb)
//   jaggedRockNodes(opts)      → { color, normal, roughness, ao, mask, snow, height }  (the pieces)
//   applyJaggedRock(material, opts) → the node material, rock drawn over its colour where the surface is steep
//   rockHeight(x, y, z, opts)  → CPU twin of the relief (metres, 0..~1 * amp) for vertex displacement
//   jaggedPeak(x, z, opts)     → CPU: a broken ridged height field in 0..1 (peak shape * crag ridges)
//   displaceJagged(geometry, fn, opts) → welded, displaced geometry with smooth recomputed normals
//
// opts (all optional): palette ('basalt'|'limestone'|'slate' or { dark, mid, light }),
//   scale (m per crag, 4), strata (layers per metre, 0.35), relief (normal strength, 1),
//   slopeLo/slopeHi (steepness where rock starts / is full, 0.18/0.5),
//   snowLine (world y; Infinity = none), snowSoft (m), seed (number), soot (0..1 cavity darkening).

import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  Fn,
  If,
  abs,
  cameraViewMatrix,
  clamp,
  dot,
  float,
  floor,
  fract,
  materialColor,
  materialNormal,
  mix,
  normalize,
  normalWorldGeometry,
  positionWorld,
  smoothstep,
  sqrt,
  vec3,
  vec4,
} from 'three/tsl';
import { noiseWith } from '../../../../lib/three/noiseNodes';
import { asNode, keyed } from '../../../../lib/three/hookNodes';

const rgb = (r, g, b) => [r, g, b];
export const ROCKS = {
  basalt: { dark: rgb(0.012, 0.011, 0.012), mid: rgb(0.05, 0.045, 0.046), light: rgb(0.13, 0.115, 0.11) },
  limestone: { dark: rgb(0.2, 0.18, 0.15), mid: rgb(0.46, 0.42, 0.35), light: rgb(0.74, 0.7, 0.62) },
  slate: { dark: rgb(0.03, 0.036, 0.046), mid: rgb(0.1, 0.115, 0.14), light: rgb(0.24, 0.27, 0.31) },
};
export const JAGGED = { scale: 4, strata: 0.35, relief: 1, slopeLo: 0.18, slopeHi: 0.5, snowLine: Infinity, snowSoft: 3, seed: 1, soot: 0.6 };

// ---------------------------------------------------------------- TSL pieces
const seedOf = (s) => [s * 17.13, s * 3.71 + 5.3, s * 9.27 + 1.1];

// 3D Voronoi, F2 - F1 (distance in cells) and the gradient of F1 (analytic)
const voronoiFn = (hash33) =>
  Fn(
    ([p, seed]) => {
      const ip = floor(p).toVar();
      const fp = fract(p).toVar();
      const d1 = vec3(8).toVar();
      const d2 = vec3(8).toVar();
      const m1 = float(64).toVar();
      const m2 = float(64).toVar();
      for (let x = -1; x <= 1; x++) {
        for (let y = -1; y <= 1; y++) {
          for (let z = -1; z <= 1; z++) {
            const o = vec3(x, y, z);
            const d = o.add(hash33(ip.add(o), seed).mul(0.9)).sub(fp).toVar();
            const m = dot(d, d).toVar();
            If(m.lessThan(m1), () => {
              m2.assign(m1);
              d2.assign(d1);
              m1.assign(m);
              d1.assign(d);
            }).ElseIf(m.lessThan(m2), () => {
              m2.assign(m);
              d2.assign(d);
            });
          }
        }
      }
      const f1 = sqrt(m1);
      const f2 = sqrt(m2);
      // d(F2-F1)/dp = (p-c2)/F2 - (p-c1)/F1, p-c = -d
      const g = d1.div(f1.add(1e-4)).sub(d2.div(f2.add(1e-4)));
      return vec4(f2.sub(f1), g);
    },
    { p: 'vec3', seed: 'vec3', return: 'vec4' },
  );

export function jaggedRockNodes(opts = {}) {
  const o = { ...JAGGED, ...opts };
  const pal = typeof o.palette === 'object' ? o.palette : ROCKS[o.palette || 'basalt'];
  const N = noiseWith(vec3(...seedOf(o.seed)), { octaves: 4 });
  const sd = N.seed;
  const voronoi = voronoiFn(N.raw.hash33);
  const P = (o.position ?? positionWorld).toVar();
  const Ng = o.normal ?? normalWorldGeometry;
  const s = 1 / o.scale;

  // ridged multifractal, 4 octaves, each weighted by the last (valleys stay smooth, crests crack)
  let ridge = float(0);
  let rGrad = vec3(0);
  let w = float(1);
  let amp = 0.5;
  let q = P.mul(s * 0.5);
  for (let k = 0; k < 4; k++) {
    const n = N.raw.noised(q, sd).toVar();
    const r = float(1).sub(abs(n.x)).toVar();
    const rr = r.mul(r);
    ridge = ridge.add(rr.mul(w).mul(amp));
    rGrad = rGrad.add(r.mul(n.x.sign()).mul(n.yzw).mul(-2 * amp).mul(w).mul(Math.pow(2, k) * s * 0.5));
    w = clamp(rr.mul(1.6), 0.05, 1);
    amp *= 0.5;
    q = q.mul(2.07).add(3.7);
  }

  // strata: terraced, ledges warped by low-frequency noise
  const warp = N.noise(P.mul(s * 0.35));
  const t = P.y.mul(o.strata).add(warp.mul(0.9)).add(N.noise(P.mul(s * 1.3)).mul(0.12));
  const fr = fract(t);
  const u = clamp(fr.sub(0.62).div(0.3), 0, 1);
  const terrace = floor(t).add(u.mul(u).mul(float(3).sub(u.mul(2))));
  const dStep = u.mul(float(1).sub(u)).mul(6 / 0.3).mul(o.strata);

  // fracture crags: plates between the cells' bisectors
  const vor = voronoi(P.mul(s), sd).toVar();
  const crack = smoothstep(0.0, 0.16, vor.x); // 0 on a fracture line
  const crag = vor.x.mul(0.5);

  const height = ridge.mul(0.5).add(terrace.mul(0.08 / o.strata)).add(crag.mul(0.5));
  const grad = rGrad
    .mul(0.5)
    .add(vec3(0, dStep.mul(0.08 / o.strata), 0))
    .add(vor.yzw.mul(0.25 * s))
    .mul(o.relief);
  // the gradient, with the part along the surface normal removed, tilts the normal
  const flat = grad.sub(Ng.mul(dot(grad, Ng)));
  const dir = normalize(Ng.sub(flat.mul(1.6)));

  // slope mask: steep surfaces only (the geometry's own normal, so a perturbed one never makes holes)
  const steep = float(1).sub(abs(Ng.y));
  const mask = smoothstep(o.slopeLo, o.slopeHi, steep.add(ridge.mul(0.06)));

  // colour: strata bands + crag tone, dark in fracture lines, soot in cavities, talus warm-grey low down
  const band = fract(t.mul(1.0)).mul(0.5).add(N.noise(P.mul(s * 2.3)).mul(0.25));
  const tone = clamp(ridge.mul(0.55).add(band.mul(0.4)).add(crag.mul(0.5)), 0, 1);
  const lo = mix(vec3(...pal.dark), vec3(...pal.mid), smoothstep(0.1, 0.5, tone));
  let col = mix(lo, vec3(...pal.light), smoothstep(0.5, 0.95, tone));
  const cavity = clamp(float(1).sub(crack).mul(0.8).add(float(1).sub(ridge.mul(0.9)).mul(0.35)), 0, 1);
  const ao = float(1).sub(cavity.mul(o.soot));
  col = col.mul(ao.mul(0.5).add(0.5));
  // snow: dusts the ledges (flat-ish bits of rock) above the line, thinner in the cracks
  const sn = isFinite(o.snowLine) ? smoothstep(o.snowLine, o.snowLine + o.snowSoft, P.y.add(warp.mul(o.snowSoft * 0.8))).mul(smoothstep(0.75, 0.2, steep.add(crack.oneMinus().mul(0.25)))).mul(crack) : float(0);
  col = mix(col, vec3(0.8, 0.84, 0.9), sn.mul(0.92));
  const roughness = mix(float(0.88).sub(crack.oneMinus().mul(0.1)), float(0.55), sn);
  return { color: col, normal: dir, roughness, ao, mask, snow: sn, height, crack };
}

// the material's colour, roughness and normal replaced by rock where the surface is steep
export function applyJaggedRock(material, opts = {}) {
  const n = asNode(material);
  const r = jaggedRockNodes(opts);
  const base = vec4(n.colorNode ?? materialColor);
  const m = r.mask;
  n.colorNode = vec4(mix(base.rgb, r.color, m), base.a);
  n.roughnessNode = mix(float(n.roughness ?? 0.9), r.roughness, m);
  const viewN = cameraViewMatrix.mul(vec4(r.normal, 0)).xyz;
  const baseN = n.normalNode ?? materialNormal;
  n.normalNode = normalize(mix(baseN, viewN, m.mul(opts.relief === 0 ? 0 : 1)));
  n.aoNode = mix(float(1), r.ao, m);
  return keyed(n, `jagged:${JSON.stringify({ ...JAGGED, ...opts, position: undefined, normal: undefined })}`);
}

// ------------------------------------------------------------------ CPU twin
const fh = (x, y, z, s) => {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
const sm = (t) => t * t * t * (t * (t * 6 - 15) + 10);
export function valueNoise3(x, y, z, seed = 1) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = sm(x - ix), fy = sm(y - iy), fz = sm(z - iz);
  const L = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => fh(ix + dx, iy + dy, iz + dz, seed);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), fx), L(c(0, 1, 0), c(1, 1, 0), fx), fy), L(L(c(0, 0, 1), c(1, 0, 1), fx), L(c(0, 1, 1), c(1, 1, 1), fx), fy), fz) * 2 - 1;
}

// ridged multifractal 0..~1 at a point, `scale` metres per crag
export function rockHeight(x, y, z, opts = {}) {
  const { scale = 4, seed = 1, octaves = 4, strata = 0, sharp = 1 } = opts;
  let f = 1 / scale, w = 1, a = 0.5, sum = 0;
  for (let i = 0; i < octaves; i++) {
    const r = 1 - Math.abs(valueNoise3(x * f, y * f, z * f, seed + i));
    const rr = Math.pow(r, 1 + sharp) * w;
    sum += rr * a;
    w = Math.min(1, Math.max(0.05, rr * 1.6));
    f *= 2.07; a *= 0.5;
  }
  if (strata > 0) {
    const t = y * strata + valueNoise3(x / scale * 0.35, y / scale * 0.35, z / scale * 0.35, seed + 9) * 0.9;
    const fr = t - Math.floor(t);
    const u = Math.min(1, Math.max(0, (fr - 0.62) / 0.3));
    sum += (Math.floor(t) + u * u * (3 - 2 * u)) * (0.05 / strata) * 0.15;
  }
  return sum;
}

// a broken peak height field, 0..1: cone envelope x ridged crags with sharp asymmetric spurs
// (x, z relative to the peak centre, `radius` where it meets the plain)
export function jaggedPeak(x, z, opts = {}) {
  const { radius = 100, seed = 1, crag = 1, spurs = 7, steps = 7 } = opts;
  const r = Math.hypot(x, z) / radius;
  if (r >= 1) return 0;
  const ang = Math.atan2(z, x);
  // ridge spurs: lobes of the angle, the sharp side one-sided
  const spur = Math.abs(Math.sin(ang * spurs * 0.5 + valueNoise3(ang * 2, 0, 0, seed) * 2.2));
  const env = Math.pow(1 - r, 1.25 + 0.5 * (1 - spur));
  const terr = Math.floor(env * steps) / steps;
  const stepped = terr + (env * steps - Math.floor(env * steps)) ** 3 / steps;
  const rough = rockHeight(x, 0, z, { scale: radius * 0.09, seed, octaves: 5, sharp: 1.3 });
  const h = (stepped * 0.8 + env * 0.2) * (0.62 + 0.55 * spur) + (rough - 0.35) * 0.22 * crag * Math.min(1, env * 3);
  return Math.max(0, h);
}

// weld, displace each vertex along `fn(vertex) → offset (Vector3 into out)`, then smooth weighted normals
export function displaceJagged(geometry, fn, { weld = 1e-4 } = {}) {
  const g = mergeVertices(geometry.clone(), weld);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    fn(v, i);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}
