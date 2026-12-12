// ./cruiserFlume.js’s materials on the node renderer, for ./cruiserNodes.js:
// the flume’s tube, its sparks and the far mouth’s portal, their shaders
// line for line in TSL, their `uniforms` nodes (so `.value` writes them as
// before). And the street’s lit panes (./cruiserStreet.js’s windowGlow) as
// an emissive node.
//
//   flumeLook() → { tube, sparks, disc }, as ./cruiserFlume.js’s
//   windowGlow(m)

import * as THREE from 'three';
import { MeshBasicNodeMaterial, PointsNodeMaterial } from 'three/webgpu';
import { Fn, abs, attribute, clamp, cos, float, fract, fwidth, max, min, mix, mod, modelViewMatrix, positionLocal, sin, smoothstep, step, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { rf_fbm, rf_paint } from '../../../lib/three/rickPortalFaceNodes';
import { FLUME } from './cruiserFlume';
import { portalDisc } from './cruiserNodesParts';

const { LEN, RAD } = FLUME;
const ink = (r, g, b) => rf_paint(vec3(r, g, b));
const PIT = [0.04, 0.3, 0.1];
const ARM = [0.13, 0.56, 0.14];
const BODY = [0.36, 0.8, 0.2];
const LIME = [0.62, 0.92, 0.22];
const PALE = [0.86, 0.98, 0.42];
const CORE = [0.97, 1.0, 0.72];

export function flumeLook() {
  const u = { t: uniform(0), fade: uniform(1) };
  const tube = new MeshBasicNodeMaterial({ side: THREE.BackSide, toneMapped: false, fog: false });
  const vZ = float(LEN / 2).sub(positionLocal.z).toVarying('vZ');
  tube.colorNode = Fn(() => {
    const a = uv().x.mul(6.2831853);
    const ring = vec2(cos(a), sin(a));
    const flow = vZ.add(u.t.mul(42));
    const n = rf_fbm(ring.mul(1.4).add(vec2(flow.mul(0.035), u.t.mul(-0.3))));
    const arms = sin(a.mul(3).add(flow.mul(0.11)).sub(u.t.mul(2.2)).add(n.mul(5))).mul(0.5).add(0.5);
    const v = arms.mul(0.55).add(n.mul(0.62));
    const c = ink(...PIT).toVar();
    c.assign(mix(c, ink(...ARM), step(0.36, v)));
    c.assign(mix(c, ink(...BODY), step(0.54, v)));
    c.assign(mix(c, ink(...LIME), step(0.7, v)));
    c.assign(mix(c, ink(...PALE), step(0.84, v)));
    const e = min(min(abs(v.sub(0.36)), abs(v.sub(0.54))), min(abs(v.sub(0.7)), abs(v.sub(0.84))));
    const w = fwidth(v).mul(1.4).add(1e-4);
    const near = smoothstep(30, 90, vZ).oneMinus();
    c.assign(mix(c, vec3(0.012, 0.03, 0.016), smoothstep(w.mul(0.5), w, e).oneMinus().mul(0.8).mul(near)));
    const rr = fract(flow.div(16).add(n.mul(0.08)));
    c.assign(mix(c, ink(...CORE).mul(1.25), step(0.93, rr).mul(0.65).mul(near)));
    c.assign(mix(c, ink(...CORE).mul(1.6), smoothstep(LEN * 0.45, LEN * 0.95, vZ)));
    return c.mul(u.fade);
  })();
  tube.uniforms = u;

  const su = { t: uniform(0), fade: uniform(1), px: uniform(1) };
  const sparks = new PointsNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false });
  const seed = attribute('position', 'vec3');
  const d = mod(seed.z.mul(LEN).add(su.t.mul(60)), LEN - 14);
  const z = d.sub(LEN - 16);
  const ang = seed.x.add(su.t.mul(0.8).mul(seed.y.sub(0.7)));
  const rad = seed.y.mul(RAD).mul(mix(1, 0.28, clamp(z.negate().div(LEN), 0, 1)));
  sparks.positionNode = vec3(cos(ang).mul(rad), sin(ang).mul(rad), z);
  const mvz = modelViewMatrix.mul(vec4(sparks.positionNode, 1)).z;
  sparks.sizeNode = su.px.mul(90).div(max(1, mvz.negate()));
  const vK = smoothstep(0, 0.25, d.div(LEN)).toVarying('vK');
  sparks.colorNode = Fn(() => {
    const q = uv().mul(2).sub(1);
    const r = q.dot(q);
    return mix(vec3(0.62, 1.0, 0.3), vec3(1.0, 1.0, 0.75), step(r, 0.25)).mul(vK).mul(su.fade);
  })();
  sparks.opacityNode = step(uv().mul(2).sub(1).dot(uv().mul(2).sub(1)), 1);
  sparks.uniforms = su;

  return { tube, sparks, disc: portalDisc() };
}

// the houses’ pale blue panes lit warm, as ./cruiserStreet.js’s
export function windowGlow(m) {
  if (!m.map) return m;
  const p = texture(m.map).rgb;
  const pane = step(0.5, p.b).mul(step(0.17, p.b.sub(p.r))).mul(step(p.g, p.b.add(0.02)));
  m.emissiveNode = vec3(1.0, 0.72, 0.34).mul(pane).mul(0.95);
  return m;
}
