// dust.js on the node renderer: MeshBasicNodeMaterial with TSL vertex/fragment
// nodes. Shared pool logic lives in ./dustCore.js (free of GLSL).

import { MeshBasicNodeMaterial } from 'three/webgpu';
import { Fn, attribute, cameraProjectionMatrix, cameraViewMatrix, clamp, cos, length, materialOpacity, materialReference, modelWorldMatrix, positionGeometry, sin, smoothstep, step, texture, uniform, uv, varyingProperty, vec2, vec4 } from 'three/tsl';
import { createDustBase } from './dustCore';
import { instanceMatrixOf } from './hookNodes';

function nodeDustMaterial({ colour, texture: dustMap, life, rise }) {
  const uniforms = { uDustTime: uniform(0), uDustLife: uniform(life), uDustRise: uniform(rise) };
  const material = new MeshBasicNodeMaterial({ color: colour, map: dustMap, transparent: true, depthWrite: false });
  const fade = varyingProperty('float', 'vDustFade');
  material.vertexNode = Fn((builder) => {
    const age = uniforms.uDustTime.sub(attribute('aStart', 'float')).div(uniforms.uDustLife);
    const seed = attribute('aSeed', 'float');
    const live = step(0, age).mul(step(age, 1));
    const a = clamp(age, 0, 1);
    fade.assign(live.mul(smoothstep(0, 0.08, a)).mul(a.oneMinus()).mul(a.oneMinus()));
    const up = uniforms.uDustRise.mul(a.oneMinus().mul(a.oneMinus()).oneMinus());
    const im = instanceMatrixOf(builder);
    const local = vec4(0, up, 0, 1);
    const mv = cameraViewMatrix.mul(modelWorldMatrix).mul(im ? im.mul(local) : local);
    const turn = seed.mul(6.2831853).add(a.mul(seed.sub(0.5)).mul(2));
    const c = cos(turn);
    const s = sin(turn);
    const g = positionGeometry;
    const xy = vec2(c.mul(g.x).sub(s.mul(g.y)), s.mul(g.x).add(c.mul(g.y))).mul(a.add(1)).mul(length(modelWorldMatrix.element(0).xyz));
    return cameraProjectionMatrix.mul(vec4(mv.xy.add(xy.mul(live)), mv.z, mv.w));
  })();
  material.colorNode = materialReference('color', 'color');
  const alpha = materialOpacity.mul(texture(dustMap, uv()).r).mul(fade);
  material.opacityNode = alpha;
  material.maskNode = alpha.greaterThanEqual(0.01);
  return { material, uniforms };
}

export const createDust = (opts) => createDustBase(nodeDustMaterial, opts);
