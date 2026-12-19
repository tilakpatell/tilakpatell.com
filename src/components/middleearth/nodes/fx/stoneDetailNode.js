// Gondor's white stone up close, in TSL: ashlar laid in courses over whatever
// the material already draws, weathered limestone in three octaves, dark
// mortar in the joints, the roughness broken up, and a fine relief in the
// normal (its gradient worked out, not sampled), all read in world space from
// three sides, so a stretched picture still has stone in it. It fades out
// where a course is too small on the screen to draw.
//
//   applyStoneDetail(material, { course, block, mortar, relief, streak }) → the node material
//     (course and block in metres; it also streaks and patinas the wall in big swathes, streak 0 indoors)
//   applyCobbleDetail(material, { mean, from, to }) → the node material, for the road

import {
  abs,
  cameraViewMatrix,
  cos,
  dot,
  float,
  floor,
  fract,
  fwidth,
  length,
  materialColor,
  materialNormal,
  max,
  mix,
  mx_noise_float,
  normalize,
  normalViewGeometry,
  normalWorldGeometry,
  positionView,
  positionWorld,
  pow,
  sin,
  smoothstep,
  vec3,
  vec4,
} from 'three/tsl';
import { asNode, keyed } from '../../../../lib/three/hookNodes';

export const STONE = { course: 0.55, block: 1.3, mortar: 0.34, relief: 0.05, streak: 1 };
const BED = 40;
const HEAD = 90;
// the grain's three octaves: a direction, waves a metre, height (m)
const GRAIN = [[[0.82, 0.31, 0.48], 9, 0.006], [[-0.37, 0.74, 0.56], 23, 0.0026], [[0.29, -0.58, 0.76], 57, 0.001]];
const PI = Math.PI;

export function applyStoneDetail(material, opts = {}) {
  const { course, block, mortar, relief, streak } = { ...STONE, ...opts };
  const n = asNode(material);
  const P = positionWorld;
  const N = normalWorldGeometry;
  const w0 = pow(abs(N), vec3(6));
  const W = w0.div(w0.x.add(w0.y).add(w0.z));
  const near = smoothstep(0.14, 0.55, length(fwidth(P)).div(course)).oneMinus();

  // one face of the wall: `a` along the course, `b` across it → the joint, and its slope along each
  const face = (a, b) => {
    const row = b.div(course);
    const bed = cos(row.mul(PI));
    // (every other course set half a block along, and each a little more)
    const u = a.div(block).add(floor(row.add(0.5)).mul(0.5)).add(fract(sin(floor(row.add(0.5)).mul(12.9898)).mul(437.5)).mul(0.3));
    const head = cos(u.mul(PI));
    const bedJ = pow(abs(bed), BED);
    const headJ = pow(abs(head), HEAD);
    // (a joint is a groove: its height −relief·cos^n, its slope that's derivative)
    const slope = (c, x, k, size) => pow(abs(c), k - 1).mul(c.sign()).mul(sin(x.mul(PI))).mul((relief * k * PI) / size / 8);
    return { joint: max(bedJ, headJ), da: slope(head, u, HEAD, block), db: slope(bed, row, BED, course) };
  };
  const fx = face(P.z, P.y);
  const fz = face(P.x, P.y);
  const fy = face(P.x, P.z);
  const joint = fx.joint.mul(W.x).add(fz.joint.mul(W.z)).add(fy.joint.mul(W.y)).mul(near);
  let grad = vec3(0, fx.db, fx.da).mul(W.x).add(vec3(fz.da, fz.db, 0).mul(W.z)).add(vec3(fy.da, 0, fy.db).mul(W.y));
  for (const [dir, waves, high] of GRAIN) {
    const d = vec3(...dir);
    const at = dot(P, d).mul(waves).add(sin(dot(P, d.zxy).mul(waves * 0.63)).mul(1.7));
    grad = grad.add(d.mul(cos(at).mul(high * waves)));
  }
  const coarse = mx_noise_float(P.mul(0.23));
  const mid = mx_noise_float(P.mul(1.7));
  const fine = mx_noise_float(P.mul(7.3)).mul(near);
  const weather = coarse.mul(0.12).add(mid.mul(0.07)).add(fine.mul(0.05)).add(1);
  const tone = weather.mul(joint.mul(mortar).oneMinus());
  // the wall's own weather, in big swathes (so it never reads as a repeat): water
  // running down from the copings in streaks, grime pooled where it stops, and
  // the stone warm in one patch and cool in the next
  const wall = smoothstep(0.55, 0.9, abs(N.y).oneMinus());
  const across = P.x.add(P.z).mul(1.7);
  const sheet = mx_noise_float(vec3(across, P.y.mul(0.07), P.x.sub(P.z).mul(0.31)));
  const rills = mx_noise_float(vec3(across.mul(5.1), P.y.mul(0.35), P.z.sub(P.x).mul(0.2)));
  const run = smoothstep(0.05, 0.75, sheet.add(rills.mul(0.45))).mul(wall);
  const patina = smoothstep(-0.35, 0.35, coarse.add(mid.mul(0.3)));
  const tint = mix(vec3(1.06, 1.0, 0.9), vec3(0.9, 0.96, 1.05), patina).mul(run.mul(0.24 * streak).oneMinus());

  const base = vec4(n.colorNode ?? materialColor);
  n.colorNode = vec4(base.rgb.mul(tone).mul(tint), base.a);
  n.roughnessNode = mix(float(0.68), float(0.94), smoothstep(-0.6, 0.7, mid.add(fine.mul(0.5)).add(joint)));
  const flat = grad.sub(N.mul(dot(grad, N))).mul(near);
  n.normalNode = normalize((n.normalNode ?? materialNormal).sub(cameraViewMatrix.mul(vec4(flat, 0)).xyz));
  return keyed(n, `stone:${course}:${block}:${mortar}:${relief}:${streak}`);
}

// The cobbled road: world-space patches of wear and damp over its picture, and
// what is too small to read at a distance (the dark joints, the normal map's
// relief) averaged out before it can beat against the pixel grid, so a long
// ramp of cobbles stays quiet instead of flickering in stripes.
//   applyCobbleDetail(material, { mean, from, to }) → the node material
//     (mean: the road's average colour, linear; from, to: metres over which it takes over)
export function applyCobbleDetail(material, { mean = [0.15, 0.135, 0.12], from = 12, to = 55 } = {}) {
  const n = asNode(material);
  const P = positionWorld;
  const far = smoothstep(from, to, length(positionView));
  const patch = mx_noise_float(P.mul(0.27)).mul(0.12).add(mx_noise_float(P.mul(1.6)).mul(0.07)).add(1);
  const base = vec4(n.colorNode ?? materialColor);
  n.colorNode = vec4(mix(base.rgb, vec3(...mean), far).mul(patch), base.a);
  // (toward the surface's own normal, normalViewGeometry: inside a normalNode, three's normalView is the
  // material's finished normal, this very node, so the road read itself and drew NaN that the bloom spread
  // over the whole of Minas Tirith, black)
  n.normalNode = normalize(mix(n.normalNode ?? materialNormal, normalViewGeometry, far.mul(0.85)));
  return keyed(n, `cobbles:${from}:${to}`);
}
