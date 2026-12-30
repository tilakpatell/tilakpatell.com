// The storm in a level’s area of its own (../areaWeather.js) on the node
// renderer: shared data/bolt/storm lifecycle in ../areaWeatherCore.js; TSL
// glow sprites, rain and lightning node materials here.

import * as THREE from 'three';
import { LineBasicNodeMaterial, PointsNodeMaterial } from 'three/webgpu';
import { attribute, cameraProjectionMatrix, cameraViewMatrix, dot, exp, floor, fract, instancedBufferAttribute, max, min, normalize, positionView, screenDPR, select, step, uniform, uv, vec3, vec4 } from 'three/tsl';
import { createAreaWeatherCore } from '../areaWeatherCore';

// GLSL’s mod (floored, for the negatives too)
const mod = (a, b) => a.sub(b.mul(floor(a.div(b))));

// the largest point WebGL draws where it’s ANGLE’s (D3D11, SwiftShader: 1024
// and 1023 pixels), the gl_PointSize the GLSL’s clouds were clamped to
const MAX_POINT = 1024;

function glowMaterial(u, { position, color, size, phase }) {
  const material = new PointsNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, sizeAttenuation: false });
  material.positionNode = position;
  const on = select(u.uBlink.greaterThan(0.5), step(0.66, fract(u.uTime.div(1.6).add(phase))), 1);
  const vOn = on.mul(u.uFlash.add(1)).toVarying('vOn');
  material.sizeNode = min(size.mul(u.uScale).div(max(0.001, positionView.z.negate())), MAX_POINT).div(screenDPR);
  const p = uv().sub(0.5);
  const d = dot(p, p).mul(4);
  const a = exp(d.mul(-4));
  material.maskNode = a.greaterThanEqual(0.01).and(vOn.greaterThan(0));
  material.colorNode = color.toVarying('vColor').mul(a).mul(u.uGain).mul(vOn);
  return material;
}

function rainMaterial(u) {
  const material = new LineBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  const end = attribute('aEnd', 'float');
  const p0 = attribute('position', 'vec3').add(u.uFall.mul(u.uTime));
  const half = vec3(u.uBox.mul(0.5));
  const p1 = mod(p0.sub(u.uCam).add(half), vec3(u.uBox)).add(u.uCam).sub(half);
  const p = p1.sub(normalize(u.uFall).mul(end).mul(u.uBox).mul(0.035));
  material.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(p, 1));
  material.colorNode = u.uColor.mul(u.uFlash.mul(2).add(1));
  material.opacityNode = end.toVarying('vEnd').oneMinus().mul(0.35);
  return material;
}

const BACKEND = {
  makePoints(group, { n, pos, col, sz, ph, gain, blink }) {
    const geo = new THREE.BufferGeometry();
    const attr = (name, array, k) => {
      const b = new THREE.InstancedBufferAttribute(array, k);
      geo.setAttribute(name, b);
      return b;
    };
    const position = instancedBufferAttribute(attr('position', pos, 3));
    const aColor = instancedBufferAttribute(attr('aColor', col, 3));
    const aSize = instancedBufferAttribute(attr('aSize', sz, 1));
    const aPhase = instancedBufferAttribute(attr('aPhase', ph, 1));
    const uniforms = { uTime: uniform(0), uScale: uniform(600), uBlink: uniform(blink ? 1 : 0), uFlash: uniform(0), uGain: uniform(gain) };
    const material = glowMaterial(uniforms, { position, color: aColor, size: aSize, phase: aPhase });
    material.uniforms = uniforms;
    const mesh = new THREE.Sprite(material);
    mesh.count = n;
    mesh.frustumCulled = false;
    group.add(mesh);
    return { mesh, uniforms, geo };
  },
  makeRain({ fall, box }) {
    const uniforms = { uCam: uniform(new THREE.Vector3()), uFall: uniform(fall), uTime: uniform(0), uBox: uniform(box), uColor: uniform(new THREE.Color(0.55, 0.62, 0.7)), uFlash: uniform(0) };
    const material = rainMaterial(uniforms);
    material.uniforms = uniforms;
    return { material, uniforms };
  },
  makeBolt() {
    const uniforms = { uOn: uniform(0) };
    const material = new LineBasicNodeMaterial({ fog: false });
    material.colorNode = vec3(5, 6, 9).mul(uniforms.uOn);
    material.uniforms = uniforms;
    return { material, uniforms };
  },
};

export function createAreaWeather(group, opts) {
  return createAreaWeatherCore(group, opts, BACKEND);
}
