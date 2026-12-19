// ./cruiserFlume.js’s materials on the node renderer, for ./cruiserNodes.js:
// the flume’s tube, its sparks and the far mouth’s portal, their shaders
// line for line in TSL, their `uniforms` nodes (so `.value` writes them as
// before). And the street’s lit panes (./cruiserStreet.js’s windowGlow) as
// colour and emissive nodes.
//
//   flumeLook() → { tube, sparks, disc }, as ./cruiserFlume.js’s
//   windowGlow(m)

import * as THREE from 'three';
import { MeshBasicNodeMaterial, PointsNodeMaterial } from 'three/webgpu';
import { Fn, abs, attribute, clamp, cos, exp, float, fract, materialColor, max, mix, mod, modelViewMatrix, positionLocal, pow, sin, smoothstep, step, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { rf_fbm, rf_paint } from '../../../lib/three/rickPortalFaceNodes';
import { FLUME } from './cruiserFlume';
import { portalDisc } from './cruiserNodesParts';

const { LEN, RAD, GOO } = FLUME;
const paint = (c) => rf_paint(vec3(...c));

export function flumeLook() {
  const u = { t: uniform(0), fade: uniform(1) };
  const tube = new MeshBasicNodeMaterial({ side: THREE.BackSide, toneMapped: false, fog: false });
  const vZ = float(LEN / 2).sub(positionLocal.z).toVarying('vZ');
  tube.colorNode = Fn(() => {
    const a = uv().x.mul(6.2831853);
    const flow = vZ.add(u.t.mul(42));
    const wound = a.add(flow.mul(0.045)).sub(u.t.mul(0.6));
    const ring = vec2(cos(wound), sin(wound));
    const q = ring.mul(1.4).add(vec2(flow.mul(0.035), u.t.mul(-0.3)));
    const n = rf_fbm(q);
    const n2 = rf_fbm(q.mul(3).add(vec2(n.mul(1.7), u.t.mul(0.25))));
    const fine = rf_fbm(q.mul(6.5).sub(vec2(n2.mul(1.3), u.t.mul(0.4))));
    const arms = sin(a.mul(3).add(flow.mul(0.11)).sub(u.t.mul(2.2)).add(n.mul(5))).mul(0.5).add(0.5);
    const gas = arms.mul(0.46).add(n.mul(0.26)).add(n2.mul(0.18)).add(fine.mul(0.1));
    const dens = smoothstep(0.26, 0.82, gas);
    const deep = smoothstep(0.34, 0.86, rf_fbm(vec2(ring.y.negate(), ring.x).mul(2.2).add(vec2(u.t.mul(0.35), flow.mul(0.014)))));
    const c = mix(paint(GOO.pocket), paint(GOO.emerald), smoothstep(0, 0.42, dens).mul(0.85).add(deep.mul(deep).mul(0.6).mul(dens.oneMinus()))).toVar();
    c.assign(mix(c, paint(GOO.lime), smoothstep(0.34, 0.8, dens)));
    c.mulAssign(dens.mul(0.75).add(0.55));
    const crest = gas.sub(0.7).div(0.035);
    const thread = pow(abs(n2.mul(2).sub(1)).oneMinus(), 7);
    const ripple = sin(flow.mul(0.9).add(n.mul(9))).mul(0.14).add(0.86);
    c.addAssign(paint(GOO.crest).mul(exp(crest.mul(crest).negate()).mul(0.45).add(thread.mul(dens).mul(0.4))).mul(ripple));
    const near = smoothstep(30, 90, vZ).oneMinus();
    c.assign(mix(mix(paint(GOO.pocket), paint(GOO.emerald), 0.55).mul(0.68), c, near.mul(0.65).add(0.35)));
    const rr = fract(flow.div(16).add(n.mul(0.08))).sub(0.5).div(0.05);
    c.addAssign(mix(paint(GOO.lime), paint(GOO.crest), 0.6).mul(exp(rr.mul(rr).negate()).mul(0.74).add(exp(abs(rr).mul(-0.45)).mul(0.16))).mul(near.mul(0.7).add(0.3)));
    c.assign(mix(c, mix(paint(GOO.crest), paint(GOO.core), 0.7).mul(1.28), smoothstep(LEN * 0.45, LEN * 0.95, vZ)));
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
    return mix(vec3(0.6, 1.0, 0.1), vec3(1.0, 1.0, 0.75), exp(r.mul(-7))).mul(exp(r.mul(-3.2)).mul(1.5).sub(0.06)).mul(vK).mul(su.fade);
  })();
  sparks.opacityNode = step(uv().mul(2).sub(1).dot(uv().mul(2).sub(1)), 1);
  sparks.uniforms = su;

  return { tube, sparks, disc: portalDisc() };
}

// the houses’ pale blue panes lit warm, as ./cruiserStreet.js’s
export function windowGlow(m) {
  const colour = vec4(materialColor);
  const p = colour.rgb;
  const pane = step(0.5, p.b).mul(step(0.17, p.b.sub(p.r))).mul(step(p.g, p.b.add(0.02)));
  m.emissiveNode = vec3(1.0, 0.67, 0.26).mul(pane).mul(1.06);
  m.colorNode = vec4(mix(p, vec3(1.0, 0.83, 0.47), pane.mul(0.66)), colour.a);
  return m;
}
