// plumeVolume.js on the node renderer: the same march through the same bake, with the same uniforms and the
// same instance attributes, as a MeshBasicNodeMaterial whose fragment is the march (nodes).
//
//   createPlumeMaterial({ vacuum, air, steps, gas }) → the material; `uniforms` the same names as the classic one's
//   PLUME_STEPS, plumeBox, loadPlumeBake: plumeVolume.js's own (they draw nothing)

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { Discard, Fn, If, Loop, atan, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, clamp, dot, exp, float, fract, inverse, length, max, min, mix, modelWorldMatrix, normalize, positionGeometry, screenCoordinate, sin, smoothstep, step, texture, texture3D, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { instanceMatrixOf } from './hookNodes';
import { PLUME_STEPS, bodyTexture, loadPlumeBake, plumeBox } from './plumeVolume';

export { PLUME_STEPS, loadPlumeBake, plumeBox };

export function createPlumeMaterial({ vacuum, air, steps = PLUME_STEPS.ultra, gas = false }) {
  const u = { uTime: uniform(0), uGain: uniform(1), uKey: uniform(new THREE.Vector3(0, 1, 0)), uKeyColour: uniform(new THREE.Color(1, 1, 1)), uBody: { value: bodyTexture() } };
  const media = {};
  for (const [n, bake] of [
    ['V', vacuum],
    ['A', air ?? vacuum],
  ]) {
    const m = bake.meta;
    u[`uMean${n}`] = { value: bake.mean };
    u[`uDetail${n}`] = { value: bake.detail };
    u[`uSize${n}`] = uniform(new THREE.Vector4(m.length, m.width, m.detail.from, m.detail.window));
    u[`uMore${n}`] = uniform(new THREE.Vector4(m.detail.rMax, m.medium === 'air' ? 0.8 : 0.55, 1, m.mean.r));
    media[n] = { mean: bake.mean, detail: bake.detail, size: u[`uSize${n}`], more: u[`uMore${n}`] };
  }
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.FrontSide });
  material.toneMapped = false;
  material.blending = THREE.CustomBlending;
  material.blendSrc = THREE.OneFactor;
  material.blendDst = THREE.OneMinusSrcAlphaFactor;
  material.uniforms = u; // (the classic material's names, so a caller drives either alike)

  const vAt = varyingProperty('vec3', 'vPlumeAt');
  const vEye = varyingProperty('vec3', 'vPlumeEye');
  const vKey = varyingProperty('vec3', 'vPlumeKey');
  const vColour = varyingProperty('vec3', 'vPlumeColour');
  const vThrust = varyingProperty('vec4', 'vPlumeThrust');
  const vFlow = varyingProperty('vec4', 'vPlumeFlow');
  // the vertex: the box at its instance's place; the eye and the key in the plume's own room, in nozzle radii
  material.vertexNode = Fn((builder) => {
    const im = instanceMatrixOf(builder);
    const m = im ? modelWorldMatrix.mul(im) : modelWorldMatrix;
    const back = inverse(m);
    vAt.assign(positionGeometry);
    vEye.assign(back.mul(vec4(cameraPosition, 1)).xyz);
    vKey.assign(normalize(back.mul(vec4(u.uKey, 0)).xyz));
    vColour.assign(attribute('instanceColor', 'vec3'));
    vThrust.assign(attribute('aThrust', 'vec4'));
    vFlow.assign(attribute('aFlow', 'vec4'));
    return cameraProjectionMatrix.mul(cameraViewMatrix).mul(m).mul(vec4(positionGeometry, 1));
  })();

  // one medium's sample at (s, r, theta): emission, temperature share, density (plumeVolume.js's gas<n>)
  const gasOf = (n) => {
    const { mean, detail, size, more } = media[n];
    const meanAt = (s, r, level) => {
      const at = vec2(s.div(size.x), r.div(size.y));
      const rows = more.w;
      const v = level.mul(rows).add(clamp(at.y.mul(rows), 0.5, rows.sub(0.5))).div(rows.mul(3));
      return texture(mean, vec2(clamp(at.x, 0, 1), v)).mul(step(at.x, 1)).mul(step(at.y, 1));
    };
    return (s, r, theta, thrust, scroll) => {
      const m = mix(meanAt(s, r, thrust.x), meanAt(s, r, thrust.y), thrust.z);
      const e = m.r.mul(m.r);
      const halfWidth = max(m.a.mul(size.y), 0.05);
      const dx = theta.mul(0.15915494);
      const dy = r.div(halfWidth).div(more.x);
      const dz = s.sub(size.z).div(size.w);
      const one = texture3D(detail, vec3(dx, dy, dz.sub(scroll.x))).rg;
      const two = texture3D(detail, vec3(dx.add(0.37), dy, dz.mul(0.83).sub(scroll.y))).rg;
      const turb = more.y.mul(smoothstep(size.z.mul(0.4), size.z, s));
      const ratio = max(0, mix(1, one.x.add(two.x), turb));
      const heat = clamp(m.g.mul(mix(1, one.y.add(two.y), turb.mul(0.5))), 0, 1);
      // (T to the fourth, as the classic one's)
      return vec3(e.mul(ratio).mul(more.z).mul(heat).mul(heat), heat, m.b.mul(m.b));
    };
  };
  const gasV = gasOf('V');
  const gasA = gasOf('A');
  const STEPS = Math.max(4, Math.round(steps));

  material.fragmentNode = Fn(() => {
    const sV = media.V.size;
    const sA = media.A.size;
    const dir = normalize(vAt.sub(vEye));
    const w = max(sV.y, sA.y);
    const lo = vec3(w.negate(), w.negate(), 0);
    const hi = vec3(w, w, max(sV.x, sA.x));
    const inv = vec3(1).div(dir);
    const t0 = lo.sub(vEye).mul(inv);
    const t1 = hi.sub(vEye).mul(inv);
    const tn = min(t0, t1);
    const tf = max(t0, t1);
    const near = max(max(max(tn.x, tn.y), tn.z), 0);
    const far = min(min(tf.x, tf.y), tf.z);
    If(far.lessThanEqual(near), () => {
      Discard();
    });
    const step1 = far.sub(near).div(STEPS);
    // (a little white noise a pixel, as the classic one's)
    const p = screenCoordinate.xy.add(vFlow.z.mul(17));
    const ign = fract(fract(dot(p, vec2(0.06711056, 0.00583715))).mul(52.9829189));
    const t = near.add(step1.mul(ign)).toVar();
    const airK = vFlow.y;
    const flicker = sin(u.uTime.mul(151).add(vFlow.z.mul(7))).mul(sin(u.uTime.mul(97).add(vFlow.z.mul(3)))).mul(0.04).add(1);
    const scroll = vec2(vFlow.x, fract(vFlow.x.mul(0.61).add(0.37)));
    const light = vec3(0).toVar();
    const through = float(1).toVar();
    Loop(STEPS, () => {
      const q = vEye.add(dir.mul(t));
      const s = q.z;
      const r = length(q.xy);
      const theta = atan(q.y, q.x);
      const g = gasV(s, r, theta, vThrust, scroll).mul(airK.oneMinus()).add(gasA(s, r, theta, vThrust, scroll).mul(airK));
      const hue = gas
        ? texture(u.uBody.value, vec2(clamp(vFlow.w.mul(g.y.mul(0.55).add(0.45)).sub(500).div(4000), 0, 1), 0.5)).rgb
        : mix(mix(vColour.mul(vColour), vColour, smoothstep(0.2, 0.55, g.y)), vec3(1), smoothstep(0.55, 0.95, g.y).mul(0.85));
      light.addAssign(hue.mul(g.x).mul(through).mul(step1));
      const fog = g.z.mul(airK).mul(0.35).mul(step1);
      light.addAssign(vec3(u.uKeyColour).mul(max(0, dot(vKey, dir.negate())).mul(0.75).add(0.25)).mul(fog).mul(0.02).mul(through));
      through.mulAssign(exp(fog.negate()));
      t.addAssign(step1);
    });
    const c = light.mul(u.uGain).mul(vThrust.w).mul(flicker);
    return vec4(c, through.oneMinus());
  })();
  return material;
}
