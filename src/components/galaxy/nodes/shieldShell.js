// The second Death Star's shield bubble on the node renderer: ../shieldShell.js's
// GLSL line for line, as TSL (see there for the look). uOn, uHit, uT, uHitAt
// and uFeed are uniform nodes on `material.uniforms`, so the frame code
// writes `.value` as it does on the classic renderer. Like the ShaderMaterial
// it copies, it is neither tone mapped nor fogged.

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { abs, cameraPosition, clamp, dot, exp, float, fwidth, length, max, min, mod, modelWorldMatrix, normalize, positionLocal, pow, select, sin, smoothstep, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { SHIELD_CELLS } from '../shieldBeam';

export function shieldMaterial() {
  const uniforms = { uOn: uniform(1), uHit: uniform(0), uT: uniform(0), uHitAt: uniform(new THREE.Vector3()), uFeed: uniform(new THREE.Vector3(0, -1, 0)) };
  const { uOn, uHit, uT, uHitAt, uFeed } = uniforms;
  const mat = new MeshBasicNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
  // vP = position; vN = normalize(mat3(modelMatrix) * position); vW = (modelMatrix * position).xyz, on the vertex
  const vP = positionLocal.toVarying('vP');
  const vN = normalize(modelWorldMatrix.mul(vec4(positionLocal, 0)).xyz).toVarying('vN');
  const vW = modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz.toVarying('vW');
  const P = normalize(vP);
  const e = clamp(float(1).sub(abs(dot(normalize(vN), normalize(cameraPosition.sub(vW))))), 0, 1);
  const a = abs(P);
  const q = select(a.x.greaterThan(a.y).and(a.x.greaterThan(a.z)), P.yz.div(a.x), select(a.y.greaterThan(a.z), P.xz.div(a.y), P.xy.div(a.z))).mul(SHIELD_CELLS);
  const r = vec2(1, 1.7320508);
  const g1 = mod(q, r).sub(r.mul(0.5));
  const g2 = mod(q.sub(r.mul(0.5)), r).sub(r.mul(0.5));
  const gv = abs(select(dot(g1, g1).lessThan(dot(g2, g2)), g1, g2));
  const y = float(0.5).sub(max(dot(gv, vec2(0.5, 0.8660254)), gv.x));
  const w = fwidth(y);
  const line = float(1).sub(smoothstep(0, w.add(0.03), y)).mul(min(float(1), float(0.05).div(w.add(0.02))));
  const sh = float(0.7).add(sin(dot(P, vec3(5, 8, 3)).mul(2).sub(uT.mul(3))).mul(sin(dot(P, vec3(-7, 3, 9)).mul(3).add(uT.mul(2)))).mul(0.3));
  const rim = pow(e, 14).mul(0.6).add(pow(e, 5).mul(0.05)).add(e.mul(e).mul(0.006)).mul(sh);
  const edge = smoothstep(0.62, 0.97, e);
  const d = length(P.sub(uHitAt));
  const x = d.sub(float(1).sub(uHit).mul(0.45)).mul(16);
  const hit = uHit.mul(exp(d.mul(d).mul(-30)).add(exp(x.mul(x).negate()).mul(0.6)));
  const df = length(P.sub(uFeed));
  const feed = exp(df.mul(df).mul(-260));
  const cells = line.mul(edge.mul(0.09).mul(sh).add(hit.mul(0.8)).add(feed.mul(0.25)));
  mat.colorNode = vec3(0.42, 0.78, 1.0).mul(rim.add(cells).add(hit.mul(0.06)).add(feed.mul(0.05)).add(uHit.mul(e).mul(e).mul(0.05))).mul(uOn);
  mat.opacityNode = float(1);
  mat.uniforms = uniforms;
  return mat;
}
