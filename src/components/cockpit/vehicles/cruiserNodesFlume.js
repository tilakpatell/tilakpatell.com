// ./cruiserFlume.js’s parts on the node renderer, for ./cruiserNodes.js:
// the flume’s tunnel wall (lib/three/portal/tunnelNodes.js, the twin of
// tunnel.js), its sparks, their shader line for line in TSL, and the far
// mouth’s portal (./cruiserNodesParts.js’s portalDisc), each with its
// `uniforms` nodes (so `.value` writes them as before). And the street’s lit
// panes (./cruiserStreet.js’s windowGlow) as colour and emissive nodes.
//
//   flumeLook() → { tube, sparks, disc }, as ./cruiserFlume.js’s
//   windowGlow(m)

import * as THREE from 'three';
import { PointsNodeMaterial } from 'three/webgpu';
import { Fn, attribute, clamp, cos, exp, materialColor, max, mix, mod, modelViewMatrix, sin, smoothstep, step, uniform, uv, vec3, vec4 } from 'three/tsl';
import { createPortalTunnelNodeMaterial } from '../../../lib/three/portal/tunnelNodes';
import { FLUME } from './cruiserFlume';
import { portalDisc } from './cruiserNodesParts';

const { LEN, RAD } = FLUME;

export function flumeLook() {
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

  return { tube: createPortalTunnelNodeMaterial(FLUME.WALL), sparks, disc: portalDisc({ seed: 9.1, droplets: 0 }) };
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
