// An area of its own for a space level (../levelArea.js) on the node
// renderer: shared light lookup, fog scoping and lifecycle in
// ../levelAreaCore.js; TSL sky dome and sea node materials here.

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { asin, atan, cameraPosition, clamp, dot, exp, float, max, mix, normalize, positionLocal, positionWorld, pow, select, sin, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl';
import { createAreaWeather } from './areaWeather';
import { createLevelAreaCore, lookOf } from '../levelAreaCore';

export { lookOf };

// (the sky’s panorama before it has loaded: uHas keeps it out of the sum)
const blank = () => {
  const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
};

function domeMaterial(u) {
  const material = new MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false });
  const vDir = normalize(positionLocal).toVarying('vDir');
  const d = normalize(vDir);
  const el = asin(clamp(d.y, -1, 1));
  const uu = atan(d.x, d.z).div(6.2831853).add(0.5);
  const full = u.uFull.greaterThan(0.5);
  const v = select(full, el.div(3.1415927).add(0.5), clamp(el.div(1.5707963), 0, 1));
  const sky = select(u.uHas.greaterThan(0.5), u.uSky.sample(vec2(uu, v)).rgb.mul(u.uGain), u.uFog);
  const c = select(full, sky, mix(u.uFog, sky, smoothstep(0, 0.22, v)));
  material.colorNode = c.mul(u.uFlash.mul(2.5).add(1));
  return material;
}

function seaMaterial(u) {
  const material = new MeshBasicNodeMaterial({ fog: false });
  const vWorld = positionWorld.toVarying('vWorld');
  const h = (p) => sin(p.x.mul(1.7).add(u.uTime.mul(1.1))).mul(sin(p.y.mul(1.3).sub(u.uTime.mul(0.8)))).add(sin(p.x.mul(3.9).sub(p.y.mul(2.7)).add(u.uTime.mul(1.9))).mul(0.5));
  const p = vWorld.xz.mul(u.uScale);
  const e = 0.05;
  const h0 = h(p);
  const n = normalize(vec3(h0.sub(h(p.add(vec2(e, 0)))), float(6 * e), h0.sub(h(p.add(vec2(0, e))))));
  const toEye = cameraPosition.sub(vWorld);
  const dist = toEye.length();
  const V = toEye.div(dist);
  const fres = pow(max(dot(n, V), 0).oneMinus(), 4);
  const c = mix(u.uDeep, u.uSea.mul(u.uFlash.mul(3).add(1)), fres.mul(0.65).add(0.35));
  const f = exp(pow(u.uDensity.mul(dist), 2).negate()).oneMinus();
  material.colorNode = mix(c, u.uFog, clamp(f, 0, 1));
  return material;
}

const BACKEND = {
  createAreaWeather,
  makeDome({ sky, fogColor }) {
    const placeholder = blank();
    const uniforms = { uSky: texture(placeholder), uGain: uniform(sky?.gain ?? 1), uHas: uniform(0), uFog: uniform(fogColor), uFlash: uniform(0), uFull: uniform(sky?.full ? 1 : 0) };
    const material = domeMaterial(uniforms);
    material.uniforms = uniforms;
    return { uniforms, material, dispose: () => placeholder.dispose() };
  },
  makeSea({ fog, fogColor, needed }) {
    const uniforms = { uFlash: uniform(0), uTime: uniform(0), uScale: uniform(0.9), uDensity: uniform(fog?.density ?? 0), uDeep: uniform(new THREE.Color(fog?.deep ?? '#16262e')), uSea: uniform(new THREE.Color(fog?.sea ?? '#3e525c')), uFog: uniform(fogColor) };
    let material = null;
    if (needed) {
      material = seaMaterial(uniforms);
      material.uniforms = uniforms;
    }
    return { uniforms, material };
  },
};

export function createLevelArea(scene, opts) {
  return createLevelAreaCore(scene, opts, BACKEND);
}
