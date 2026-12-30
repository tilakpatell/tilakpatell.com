// Hyperspace traffic in the sky (../skyStreaks.js) on the node renderer:
// shared quad buffer and update core in ../skyStreaksCore.js; TSL streak
// material here.

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { Fn, If, attribute, clamp, float, length, max, mix, modelViewMatrix, cameraProjectionMatrix, select, smoothstep, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { createSkyStreaksCore } from '../skyStreaksCore';

function streakMaterial() {
  const u = { uHalf: uniform(new THREE.Vector2(1, 1)), uWidth: uniform(1.3), uColor: uniform(new THREE.Color(1.6, 1.8, 2.4)) };
  const mat = new MeshBasicNodeMaterial({ blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false });
  const aHead = attribute('aHead', 'vec3');
  const aTail = attribute('aTail', 'vec3');
  const aCorner = attribute('aCorner', 'vec3'); // x: 0 the tail, 1 the head; y: -1 or 1 across; z: how bright
  mat.vertexNode = Fn(() => {
    const h = modelViewMatrix.mul(vec4(aHead, 1)).toVar();
    const t = modelViewMatrix.mul(vec4(aTail, 1)).toVar();
    const out = vec4(2, 2, 2, 1).toVar();
    // (behind the camera: none of it; part behind: cut off at the near side)
    const NEAR = float(-0.2);
    If(h.z.greaterThan(NEAR).and(t.z.greaterThan(NEAR)).or(aCorner.z.lessThanEqual(0)).not(), () => {
      If(h.z.greaterThan(NEAR), () => {
        h.assign(vec4(mix(t.xyz, h.xyz, NEAR.sub(t.z).div(h.z.sub(t.z))), h.w));
      });
      If(t.z.greaterThan(NEAR), () => {
        t.assign(vec4(mix(h.xyz, t.xyz, NEAR.sub(h.z).div(t.z.sub(h.z))), t.w));
      });
      const ch = cameraProjectionMatrix.mul(h);
      const ct = cameraProjectionMatrix.mul(t);
      const d = ch.xy.div(ch.w).sub(ct.xy.div(ct.w)).mul(u.uHalf);
      const l = length(d);
      const along = select(l.greaterThan(1e-4), d.div(l), vec2(1, 0));
      const across = vec2(along.y.negate(), along.x);
      const c = mix(ct, ch, aCorner.x).toVar();
      // a few pixels wide, more close to; and out past each end by as much,
      // so a streak seen end on is a spark, not nothing
      const w = u.uWidth.mul(clamp(float(160).div(max(mix(t.z, h.z, aCorner.x).negate(), 1)), 1, 2.6));
      const off = across.mul(aCorner.y).add(along.mul(aCorner.x.mul(2).sub(1))).mul(w).div(u.uHalf).mul(c.w);
      out.assign(vec4(c.xy.add(off), c.z, c.w));
    });
    return out;
  })();
  const side = aCorner.y;
  const a = aCorner.x;
  const core = side.mul(side).oneMinus().pow(3);
  const tail = a.mul(a);
  const head = smoothstep(0.8, 1, a);
  mat.colorNode = u.uColor.mul(core).mul(tail).add(vec3(1.6).mul(core).mul(head)).mul(aCorner.z);
  mat.opacityNode = float(1);
  mat.uniforms = u;
  return mat;
}

export function createSkyStreaks(opts) {
  return createSkyStreaksCore(opts, streakMaterial);
}
